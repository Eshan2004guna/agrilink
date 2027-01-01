# Run only against your own local PostgreSQL dev database after Phase 07.
# Creates disposable accounts, temporarily promotes only the generated BUYER to ADMIN,
# verifies administration, session revocation and audit persistence, then removes the test records.
$ErrorActionPreference = 'Stop'
if (!(Test-Path 'backend/pom.xml') -or !(Test-Path 'backend/.env')) {
    throw 'Run from the AgriLink root with backend/.env configured.'
}
foreach ($line in Get-Content 'backend/.env') {
    if ($line -match '^\s*([A-Z_][A-Z0-9_]*)=(.*)$') {
        [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process')
    }
}
if ($env:SPRING_PROFILES_ACTIVE -ne 'dev' -or $env:DB_URL -notmatch '^jdbc:postgresql://') {
    throw 'Safety stop: local dev profile and PostgreSQL are required.'
}
$db = [Uri]($env:DB_URL.Substring(5))
if ($db.Host -notin @('localhost', '127.0.0.1', '[::1]', '::1')) {
    throw 'Safety stop: refusing a non-local database.'
}
$port = if ($env:SERVER_PORT) { [int]$env:SERVER_PORT } else { 8080 }
$base = "http://localhost:$port"
$started = $null
$farmerWeb = $null
$secondWeb = $null
$adminWeb = $null
$fresh = $null
$newAdmin = $null
$farmerId = $null
$adminId = $null
$categoryId = $null
$run = [Guid]::NewGuid().ToString('N')
$name = "AgriLink Admin Audit $run"
$renamed = "$name Updated"
$farmerEmail = "smoke.admin.farmer.$run@example.invalid"
$adminEmail = "smoke.admin.admin.$run@example.invalid"
$farmerPassword = "S9!" + [Guid]::NewGuid().ToString('N')
$adminPassword = "S9!" + [Guid]::NewGuid().ToString('N')
$mayCleanup = $false
$completed = $false
$cleanupOK = $true
$psql = Get-Command psql.exe -ErrorAction SilentlyContinue
$psqlPath = if ($psql) { $psql.Source } else {
    (Get-ChildItem "$env:ProgramFiles\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | Select-Object -First 1).FullName
}
if (-not $psqlPath) { throw 'psql.exe is required for direct PostgreSQL checks.' }

function Health {
    try {
        $h = Invoke-RestMethod -Uri "$base/api/health" -UseBasicParsing -TimeoutSec 5
        return ($h.success -eq $true -and $h.data.status -eq 'UP' -and $h.data.database -eq 'UP')
    } catch { return $false }
}
function Check([bool]$Condition, [string]$Message) {
    if (-not $Condition) { throw "FAIL: $Message" }
    Write-Host "PASS: $Message" -ForegroundColor Green
}
function DbRead([string]$Sql) {
    $dbPort = if ($db.Port -gt 0) { $db.Port } else { 5432 }
    $dbName = [Uri]::UnescapeDataString($db.AbsolutePath.TrimStart('/'))
    $oldPassword = $env:PGPASSWORD
    $oldTimeout = $env:PGCONNECT_TIMEOUT
    try {
        $env:PGPASSWORD = $env:DB_PASSWORD
        $env:PGCONNECT_TIMEOUT = '5'
        $result = & $psqlPath -X -w -q -t -A -h $db.Host -p "$dbPort" -U $env:DB_USERNAME -d $dbName -v ON_ERROR_STOP=1 -c $Sql
        if ($LASTEXITCODE -ne 0) { throw 'Local PostgreSQL query failed.' }
        return (($result -join "`n").Trim())
    } finally {
        $env:PGPASSWORD = $oldPassword
        $env:PGCONNECT_TIMEOUT = $oldTimeout
    }
}
function CallApi {
    param([string]$Path, [string]$Method = 'GET', [Microsoft.PowerShell.Commands.WebRequestSession]$Web, [hashtable]$Body)
    $r = @{ Uri = "$base/api$Path"; Method = $Method; WebSession = $Web; TimeoutSec = 20; UseBasicParsing = $true }
    if ($Method -ne 'GET') {
        $csrf = Invoke-RestMethod -Uri "$base/api/auth/csrf" -WebSession $Web -UseBasicParsing -TimeoutSec 15
        if (-not $csrf.data.token) { throw 'CSRF token missing.' }
        $r.Headers = @{ 'X-XSRF-TOKEN' = $csrf.data.token }
        if ($null -ne $Body) { $r.ContentType = 'application/json'; $r.Body = $Body | ConvertTo-Json -Depth 8 -Compress }
    }
    Invoke-RestMethod @r
}
function NewAccount([string]$Email, [string]$Password, [string]$Role) {
    $web = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $result = CallApi -Path '/auth/register' -Method POST -Web $web -Body @{
        firstName = 'AdminSmoke'; lastName = $run; email = $Email; password = $Password
        phone = '+94 77 123 4567'; role = $Role
    }
    $id = [Guid]::Parse([string]$result.data.id).ToString()
    Check ($result.data.role -eq $Role) "Disposable $Role registration"
    return $id
}
function Login([string]$Email, [string]$Password, [string]$Role, [string]$Id) {
    $web = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $result = CallApi -Path '/auth/login' -Method POST -Web $web -Body @{email = $Email; password = $Password}
    Check ($result.data.role -eq $Role -and $result.data.id -eq $Id) "Fresh disposable $Role login"
    return $web
}
function ExpectStatus([int]$Status, [string]$Message, [scriptblock]$Action) {
    $actual = 0
    try { & $Action | Out-Null } catch {
        if ($_.Exception.Response) { $actual = [int]$_.Exception.Response.StatusCode }
        else { throw }
    }
    Check ($actual -eq $Status) "$Message (HTTP $Status)"
}

try {
    # Require a backend started by this script with the checked local .env.
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
        throw "Stop the existing backend on port $port before running this script."
    }
    Get-Command mvn -ErrorAction Stop | Out-Null
    $log = Join-Path $env:TEMP ('AgriLink-admin-' + $run)
    Write-Host 'Starting temporary local backend...'
    $started = Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c mvn -f backend/pom.xml spring-boot:run' `
        -WorkingDirectory (Get-Location).Path -RedirectStandardOutput "$log.out" -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
    $deadline = (Get-Date).AddSeconds(180)
    while (-not (Health)) {
        if ($started.HasExited -or (Get-Date) -gt $deadline) { throw "Backend startup failed. Log: $log.out" }
        Start-Sleep -Seconds 3
    }
    Check (Health) 'Live backend and PostgreSQL health'
    Check ((DbRead "SELECT count(*) FROM flyway_schema_history WHERE version='10' AND success;") -eq '1') 'Flyway V10 migration'
    Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$farmerEmail','$adminEmail');") -eq '0') 'Unique test accounts'
    Check ((DbRead "SELECT count(*) FROM categories WHERE name IN ('$name','$renamed');") -eq '0') 'Unique category fixture'
    $mayCleanup=$true
    $farmerId=NewAccount $farmerEmail $farmerPassword 'FARMER'
    $adminId=NewAccount $adminEmail $adminPassword 'BUYER'
    $promotion=DbRead "UPDATE users SET role='ADMIN',updated_at=now(),version=version+1 WHERE id='$adminId' AND email='$adminEmail' AND first_name='AdminSmoke' AND last_name='$run' AND role='BUYER' RETURNING id;"
    Check ($promotion -eq $adminId) 'Temporary local administrator provisioned'
    $farmerWeb=Login $farmerEmail $farmerPassword 'FARMER' $farmerId
    $secondWeb=Login $farmerEmail $farmerPassword 'FARMER' $farmerId
    $adminWeb=Login $adminEmail $adminPassword 'ADMIN' $adminId
    $publicWeb=New-Object Microsoft.PowerShell.Commands.WebRequestSession
    ExpectStatus 401 'Anonymous cannot list users' { CallApi -Path '/admin/users' -Web $publicWeb }
    ExpectStatus 403 'Farmer cannot list users' { CallApi -Path '/admin/users' -Web $farmerWeb }
    ExpectStatus 403 'Farmer cannot view audit trail' { CallApi -Path '/admin/activity-logs' -Web $farmerWeb }
    ExpectStatus 403 'Farmer cannot suspend users' { CallApi -Path "/admin/users/$farmerId/status" -Method PATCH -Web $farmerWeb -Body @{status='SUSPENDED'} }
    $list=CallApi -Path '/admin/users' -Web $adminWeb
    $target=@($list.data | Where-Object { $_.id -eq $farmerId })[0]
    Check ($target -and $target.role -eq 'FARMER' -and $target.status -eq 'ACTIVE' -and -not ($target.PSObject.Properties.Name -contains 'passwordHash')) 'Admin lists real database users without password hashes'
    ExpectStatus 403 'Administrator accounts protected from suspension' { CallApi -Path "/admin/users/$adminId/status" -Method PATCH -Web $adminWeb -Body @{status='SUSPENDED'} }
    ExpectStatus 400 'Missing status rejected' { CallApi -Path "/admin/users/$farmerId/status" -Method PATCH -Web $adminWeb -Body @{} }
    $suspended=CallApi -Path "/admin/users/$farmerId/status" -Method PATCH -Web $adminWeb -Body @{status='SUSPENDED';role='ADMIN';actorId='forged'}
    Check ($suspended.data.status -eq 'SUSPENDED' -and $suspended.data.role -eq 'FARMER') 'Status-only whitelist blocks role escalation'
    Check ((DbRead "SELECT status||':'||session_revision FROM users WHERE id='$farmerId';") -eq 'SUSPENDED:1') 'Suspension and session revision persisted'
    ExpectStatus 401 'Existing session revoked after suspension' { CallApi -Path '/auth/me' -Web $farmerWeb }
    ExpectStatus 403 'Suspended account cannot log in' { CallApi -Path '/auth/login' -Method POST -Web $publicWeb -Body @{email=$farmerEmail;password=$farmerPassword} }
    CallApi -Path "/admin/users/$farmerId/status" -Method PATCH -Web $adminWeb -Body @{status='SUSPENDED'} | Out-Null
    Check ((DbRead "SELECT count(*) FROM admin_audit_events WHERE actor_id='$adminId' AND target_id='$farmerId' AND category='USER';") -eq '1') 'Idempotent suspension creates no duplicate event'
    CallApi -Path "/admin/users/$farmerId/status" -Method PATCH -Web $adminWeb -Body @{status='ACTIVE'} | Out-Null
    Check ((DbRead "SELECT status||':'||session_revision FROM users WHERE id='$farmerId';") -eq 'ACTIVE:2') 'Reactivation persisted'
    ExpectStatus 401 'Unused old session cannot revive after reactivation' { CallApi -Path '/auth/me' -Web $secondWeb }
    $fresh=Login $farmerEmail $farmerPassword 'FARMER' $farmerId
    $me=CallApi -Path '/auth/me' -Web $fresh
    Check ($me.data.id -eq $farmerId) 'Fresh login works after reactivation'
    $cat=CallApi -Path '/admin/categories' -Method POST -Web $adminWeb -Body @{name=$name;description='Disposable admin audit test';iconName='Leaf'}
    $categoryId=[Guid]::Parse([string]$cat.data.id).ToString()
    ExpectStatus 409 'Duplicate category blocked' { CallApi -Path '/admin/categories' -Method POST -Web $adminWeb -Body @{name=$name;description='Disposable admin audit test';iconName='Leaf'} }
    CallApi -Path "/admin/categories/$categoryId" -Method PATCH -Web $adminWeb -Body @{name=$renamed} | Out-Null
    CallApi -Path "/admin/categories/$categoryId" -Method DELETE -Web $adminWeb | Out-Null
    Check ((DbRead "SELECT count(*) FROM categories WHERE id='$categoryId';") -eq '0') 'Test category deleted'
    Check ((DbRead "SELECT count(*) FROM admin_audit_events WHERE actor_id='$adminId' AND target_id='$categoryId' AND category='CATEGORY';") -eq '3') 'Successful category operations audited; duplicate not audited'
    $newAdmin=Login $adminEmail $adminPassword 'ADMIN' $adminId
    $logs=CallApi -Path '/admin/activity-logs' -Web $newAdmin
    $ours=@($logs.data | Where-Object { $_.actorId -eq $adminId })
    Check ($ours.Count -eq 5 -and @($ours | Where-Object {$_.actorRole -ne 'ADMIN'}).Count -eq 0) 'Fresh admin session retrieves five database-backed events with server actor'
    Check ((DbRead "SELECT count(*) FROM admin_audit_events WHERE actor_id='$adminId';") -eq '5') 'Audit records persisted in PostgreSQL'
    $completed=$true
} finally {
    if($mayCleanup){
        foreach($web in @($farmerWeb,$secondWeb,$adminWeb,$fresh,$newAdmin)){
            if($web){try{CallApi -Path '/auth/logout' -Method POST -Web $web | Out-Null}catch{}}
        }
        try{
            $accountFilter="SELECT id FROM users WHERE email IN ('$farmerEmail','$adminEmail') AND first_name='AdminSmoke' AND last_name='$run'"
            DbRead "BEGIN; DELETE FROM admin_audit_events WHERE actor_id IN ($accountFilter); DELETE FROM categories WHERE name IN ('$name','$renamed') AND description='Disposable admin audit test'; DELETE FROM users WHERE id IN ($accountFilter); COMMIT;" | Out-Null
            Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$farmerEmail','$adminEmail');") -eq '0') 'Disposable test accounts removed'
            Check ((DbRead "SELECT count(*) FROM categories WHERE name IN ('$name','$renamed');") -eq '0') 'Disposable category removed'
            if($adminId){Check ((DbRead "SELECT count(*) FROM admin_audit_events WHERE actor_id='$adminId';") -eq '0') 'Only disposable audit events removed'}
        }catch{$cleanupOK=$false;Write-Warning "Fixture cleanup incomplete; inspect only smoke.admin accounts ending in $run@example.invalid"}
    }
    $farmerPassword=$null;$adminPassword=$null
    if($started -and -not $started.HasExited){
        & taskkill.exe /PID $started.Id /T /F 2>$null | Out-Null
        Write-Host 'Stopped temporary backend.'
    }
}
if(-not($completed -and $cleanupOK)){throw 'Verification or cleanup incomplete.'}
Write-Host 'RESULT: PASS - Live Admin User API, session revocation, persisted audit events and cleanup' -ForegroundColor Green
