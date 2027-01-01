# Run only against your own local PostgreSQL dev database after Phase 02.3.
# Creates disposable accounts, temporarily promotes only the generated BUYER to ADMIN,
# verifies normal API permissions and FK integrity, then removes the test records.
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
$adminWeb = $null
$farmerId = $null
$adminId = $null
$categoryId = $null
$farmId = $null
$run = [Guid]::NewGuid().ToString('N')
$name = "AgriLink Category Smoke $run"
$renamed = "$name Updated"
$farmName = "AgriLink Category Farm $run"
$farmerEmail = "smoke.category.farmer.$run@example.invalid"
$adminEmail = "smoke.category.admin.$run@example.invalid"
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
        if ($null -ne $Body) { $r.ContentType = 'application/json'; $r.Body = $Body | ConvertTo-Json -Compress }
    }
    Invoke-RestMethod @r
}
function NewAccount([string]$Email, [string]$Password, [string]$Role) {
    $web = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $result = CallApi -Path '/auth/register' -Method POST -Web $web -Body @{
        firstName = 'CategorySmoke'; lastName = $run; email = $Email; password = $Password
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
    $log = Join-Path $env:TEMP ('AgriLink-category-' + $run)
    Write-Host 'Starting temporary local backend...'
    $started = Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c mvn -f backend/pom.xml spring-boot:run' `
        -WorkingDirectory (Get-Location).Path -RedirectStandardOutput "$log.out" -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
    $deadline = (Get-Date).AddSeconds(180)
    while (-not (Health)) {
        if ($started.HasExited -or (Get-Date) -gt $deadline) { throw "Backend startup failed. Log: $log.out" }
        Start-Sleep -Seconds 3
    }
    Check (Health) 'Live backend and PostgreSQL health'
    Check ((DbRead "SELECT count(*) FROM flyway_schema_history WHERE version='5' AND success;") -eq '1') 'Flyway V5 migration'
    Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$farmerEmail','$adminEmail');") -eq '0') 'Unique test account identities'
    Check ((DbRead "SELECT count(*) FROM categories WHERE name IN ('$name','$renamed');") -eq '0') 'Unique test category name'
    $mayCleanup = $true
    $farmerId = NewAccount $farmerEmail $farmerPassword 'FARMER'
    $adminId = NewAccount $adminEmail $adminPassword 'BUYER'
    # Local developer fixture setup only: public ADMIN registration remains prohibited.
    # Promote exactly the newly registered UUID/email/name tuple, never an existing user.
    $promotion = DbRead "UPDATE users SET role='ADMIN', updated_at=now(), version=version+1 WHERE id='$adminId' AND email='$adminEmail' AND first_name='CategorySmoke' AND last_name='$run' AND role='BUYER' RETURNING id;"
    Check ($promotion -eq $adminId) 'Temporary local test administrator provisioned'
    $farmerWeb = Login $farmerEmail $farmerPassword 'FARMER' $farmerId
    $adminWeb = Login $adminEmail $adminPassword 'ADMIN' $adminId
    $public = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $catalog = CallApi -Path '/categories' -Web $public
    Check (@($catalog.data).Count -ge 1) 'Public category catalog'
    ExpectStatus 403 'Farmer cannot create categories' {
        CallApi -Path '/admin/categories' -Method POST -Web $farmerWeb -Body @{name=$name;description='Forbidden'}
    }
    $created = CallApi -Path '/admin/categories' -Method POST -Web $adminWeb -Body @{name=$name;description='Disposable category smoke test';iconName='Leaf'}
    $categoryId = [Guid]::Parse([string]$created.data.id).ToString()
    Check ((DbRead "SELECT count(*) FROM categories WHERE id='$categoryId' AND name='$name';") -eq '1') 'Category persisted in PostgreSQL'
    ExpectStatus 409 'Duplicate category blocked' {
        CallApi -Path '/admin/categories' -Method POST -Web $adminWeb -Body @{name=$name.ToUpperInvariant();description='Duplicate'}
    }
    $farm = CallApi -Path '/farmer/farms' -Method POST -Web $farmerWeb -Body @{
        name=$farmName; description='Disposable category smoke test'; district='Kandy'; city='Kandy'; address='Smoke test only'; landSize=1; landSizeUnit='Acres'
    }
    $farmId = [Guid]::Parse([string]$farm.data.id).ToString()
    $cropInput = @{farmId=$farmId; cropName='Disposable Beans'; category=$name;
        plantingDate=(Get-Date).ToString('yyyy-MM-dd'); expectedHarvestDate=(Get-Date).AddDays(60).ToString('yyyy-MM-dd');
        quantity=20; unit='kg'; status='PLANTED'; notes='Disposable category verification only'}
    $crop = CallApi -Path '/farmer/crops' -Method POST -Web $farmerWeb -Body $cropInput
    $cropId = [Guid]::Parse([string]$crop.data.id).ToString()
    Check ((DbRead "SELECT count(*) FROM crops WHERE id='$cropId' AND category_id='$categoryId' AND farm_id='$farmId';") -eq '1') 'Crop foreign key persisted'
    $list = CallApi -Path '/admin/categories' -Web $adminWeb
    $cat = @($list.data | Where-Object id -eq $categoryId)
    Check ($cat.Count -eq 1 -and $cat[0].cropCount -eq 1) 'Database-backed category crop count'
    ExpectStatus 409 'Category with crop cannot be deleted' {
        CallApi -Path "/admin/categories/$categoryId" -Method DELETE -Web $adminWeb
    }
    CallApi -Path "/admin/categories/$categoryId" -Method PATCH -Web $adminWeb -Body @{name=$renamed} | Out-Null
    $read = CallApi -Path "/farmer/crops/$cropId" -Web $farmerWeb
    Check ($read.data.category -eq $renamed) 'Category rename reflected in crop'
    $catalog = CallApi -Path "/categories/$categoryId" -Web $public
    Check ($catalog.data.name -eq $renamed) 'Public category reflects rename'
    CallApi -Path "/farmer/farms/$farmId" -Method DELETE -Web $farmerWeb | Out-Null
    Check ((DbRead "SELECT count(*) FROM crops WHERE id='$cropId';") -eq '0') 'Disposable farm deletion cascades'
    CallApi -Path "/admin/categories/$categoryId" -Method DELETE -Web $adminWeb | Out-Null
    Check ((DbRead "SELECT count(*) FROM categories WHERE id='$categoryId';") -eq '0') 'Unused category deleted'
    $completed = $true
} finally {
    if ($mayCleanup) {
        foreach ($web in @($farmerWeb,$adminWeb)) {
            if ($web) { try { CallApi -Path '/auth/logout' -Method POST -Web $web | Out-Null } catch {} }
        }
        # Recover after interrupted API responses, using only unique fixture identifiers.
        # Never delete a farm/crop belonging to an unrelated account.
        try {
            DbRead "UPDATE users SET role='BUYER', updated_at=now(), version=version+1 WHERE email='$adminEmail' AND first_name='CategorySmoke' AND last_name='$run' AND role='ADMIN';" | Out-Null
            DbRead "BEGIN; DELETE FROM farms WHERE name='$farmName' AND farmer_id IN (SELECT id FROM users WHERE email='$farmerEmail' AND first_name='CategorySmoke' AND last_name='$run'); DELETE FROM users WHERE email IN ('$farmerEmail','$adminEmail') AND first_name='CategorySmoke' AND last_name='$run'; COMMIT;" | Out-Null
            Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$farmerEmail','$adminEmail');") -eq '0') 'Disposable accounts removed'
        } catch {
            $cleanupOK = $false
            Write-Warning "Account cleanup failed. Inspect only $farmerEmail and $adminEmail in the local database."
        }
        try {
            DbRead "DELETE FROM categories WHERE name IN ('$name','$renamed') AND description='Disposable category smoke test';" | Out-Null
            Check ((DbRead "SELECT count(*) FROM categories WHERE name IN ('$name','$renamed');") -eq '0') 'Disposable category removed'
        } catch {
            $cleanupOK = $false
            Write-Warning "Category cleanup failed. Inspect only $name."
        }
    }
    $farmerPassword = $null
    $adminPassword = $null
    if ($started -and -not $started.HasExited) {
        & taskkill.exe /PID $started.Id /T /F 2>$null | Out-Null
        Write-Host 'Stopped temporary backend.'
    }
}
if (-not ($completed -and $cleanupOK)) { throw 'Verification or cleanup incomplete.' }
Write-Host 'RESULT: PASS - Live Category API, PostgreSQL FK integrity and test data cleanup' -ForegroundColor Green
