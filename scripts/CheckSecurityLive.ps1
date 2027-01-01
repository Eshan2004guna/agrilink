# Run only against your own local PostgreSQL dev database after Phase 08.
# Creates one disposable BUYER, checks live auth, session revocation, rate limits,
# HTTP responses and CORS, then removes only that fixture.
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
$firstWeb = $null
$secondWeb = $null
$fresh = $null
$registrationWeb = $null
$accountId = $null
$run = [Guid]::NewGuid().ToString('N')
$email = "smoke.security.$run@example.invalid"
$otherEmail = "smoke.security.other.$run@example.invalid"
$originalPassword = "S9!" + [Guid]::NewGuid().ToString('N')
$newPassword = "T8!" + [Guid]::NewGuid().ToString('N')
$mayCleanup = $false
$completed = $false
$cleanupOK = $true
# Process-local quota only; this script starts its own backend, never changes .env.
$env:AUTH_WINDOW_SECONDS = '120'
$env:AUTH_LOGIN_LIMIT = '5'
$env:AUTH_REGISTRATION_LIMIT = '10'
$env:AUTH_PASSWORD_LIMIT = '10'
$env:CORS_ALLOWED_ORIGINS = 'http://localhost:5173'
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
    param([string]$Path, [string]$Method = 'GET', [Microsoft.PowerShell.Commands.WebRequestSession]$Web, [hashtable]$Body, [hashtable]$ExtraHeaders)
    $r = @{ Uri = "$base/api$Path"; Method = $Method; WebSession = $Web; TimeoutSec = 20; UseBasicParsing = $true }
    if ($Method -ne 'GET') {
        $csrf = Invoke-RestMethod -Uri "$base/api/auth/csrf" -WebSession $Web -UseBasicParsing -TimeoutSec 15
        if (-not $csrf.data.token) { throw 'CSRF token missing.' }
        $r.Headers = @{ 'X-XSRF-TOKEN' = $csrf.data.token }
        if ($null -ne $Body) { $r.ContentType = 'application/json; charset=utf-8'; $r.Body = $Body | ConvertTo-Json -Depth 8 -Compress }
    }
    if($ExtraHeaders){
        if(-not $r.Headers){$r.Headers=@{}}
        foreach($headerName in $ExtraHeaders.Keys){$r.Headers[$headerName]=$ExtraHeaders[$headerName]}
    }
    Invoke-RestMethod @r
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
    $log = Join-Path $env:TEMP ('AgriLink-security-' + $run)
    Write-Host 'Starting temporary local backend...'
    $started = Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c mvn -f backend/pom.xml spring-boot:run' `
        -WorkingDirectory (Get-Location).Path -RedirectStandardOutput "$log.out" -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
    $deadline = (Get-Date).AddSeconds(180)
    while (-not (Health)) {
        if ($started.HasExited -or (Get-Date) -gt $deadline) { throw "Backend startup failed. Log: $log.out" }
        Start-Sleep -Seconds 3
    }
    Check (Health) 'Live backend and PostgreSQL health'
    Check ((DbRead "SELECT count(*) FROM flyway_schema_history WHERE version='10' AND success;") -eq '1') 'Flyway V10 schema is current'
    Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$email','$otherEmail');") -eq '0') 'Unique disposable account'
    $mayCleanup=$true
    $registrationWeb=New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $registration=CallApi -Path '/auth/register' -Method POST -Web $registrationWeb -Body @{
        firstName='SecuritySmoke';lastName=$run;email=$email;password=$originalPassword;phone='+94771234567';role='BUYER'
    }
    $accountId=[Guid]::Parse([string]$registration.data.id).ToString()
    Check ($registration.data.role -eq 'BUYER') 'Real buyer account registered'
    ExpectStatus 401 'Registration does not authenticate the browser' { CallApi -Path '/auth/me' -Web $registrationWeb }
    $unicodePassword='a'+(([string][char]0x00E9)*36)+'1'
    ExpectStatus 400 'Overlong UTF-8 password rejected' { CallApi -Path '/auth/register' -Method POST -Web $registrationWeb -Body @{firstName='SecuritySmoke';lastName=$run;email=$otherEmail;password=$unicodePassword;phone='+94771234567';role='BUYER'} }
    Check ((DbRead "SELECT count(*) FROM users WHERE email='$otherEmail';") -eq '0') 'Invalid registration not persisted'
    $firstWeb=Login $email $originalPassword 'BUYER' $accountId
    $secondWeb=Login $email $originalPassword 'BUYER' $accountId
    ExpectStatus 400 'Unverified profile login-email change rejected' { CallApi -Path '/users/me' -Method PATCH -Web $firstWeb -Body @{email=$otherEmail} }
    Check ((DbRead "SELECT email FROM users WHERE id='$accountId';") -eq $email) 'Original login email retained'
    $profile=CallApi -Path '/users/me' -Method PATCH -Web $firstWeb -Body @{firstName='SecuritySmoke';district='Kandy'}
    Check ($profile.data.district -eq 'Kandy') 'Allowed profile fields still update'
    CallApi -Path '/auth/change-password' -Method POST -Web $firstWeb -Body @{currentPassword=$originalPassword;newPassword=$newPassword} | Out-Null
    Check ((DbRead "SELECT session_revision FROM users WHERE id='$accountId';") -eq '1') 'Password change revokes old session revision'
    ExpectStatus 401 'Password-change session revoked' { CallApi -Path '/auth/me' -Web $firstWeb }
    ExpectStatus 401 'Second existing session also revoked' { CallApi -Path '/auth/me' -Web $secondWeb }
    ExpectStatus 401 'Old password rejected' { CallApi -Path '/auth/login' -Method POST -Web $registrationWeb -Body @{email=$email;password=$originalPassword} }
    $fresh=Login $email $newPassword 'BUYER' $accountId
    $current=CallApi -Path '/auth/me' -Web $fresh
    Check ($current.data.id -eq $accountId) 'New password restores real authenticated session'
    ExpectStatus 401 'Fifth login attempt with wrong password rejected' { CallApi -Path '/auth/login' -Method POST -Web $registrationWeb -Body @{email=$email;password='definitely-wrong123'} }
    $statusCode=0
    $retryAfter=''
    try {
        CallApi -Path '/auth/login' -Method POST -Web $registrationWeb -Body @{email=$email;password=$newPassword} -ExtraHeaders @{'X-Forwarded-For'='192.0.2.123'} | Out-Null
    } catch {
        if(!$_.Exception.Response){throw}
        $statusCode=[int]$_.Exception.Response.StatusCode
        $retryAfter=$_.Exception.Response.Headers['Retry-After']
    }
    Check ($statusCode -eq 429 -and [int]$retryAfter -gt 0) 'Login throttled with Retry-After; forged forwarded header does not bypass limit'
    $cors=Invoke-WebRequest -Uri "$base/api/auth/login" -Method OPTIONS -UseBasicParsing -TimeoutSec 15 -Headers @{Origin='http://localhost:5173';'Access-Control-Request-Method'='POST';'Access-Control-Request-Headers'='content-type,x-xsrf-token'}
    Check ($cors.StatusCode -eq 200 -and $cors.Headers['Access-Control-Allow-Origin'] -eq 'http://localhost:5173') 'Approved frontend CORS preflight'
    ExpectStatus 403 'Unknown origin blocked' { Invoke-RestMethod -Uri "$base/api/auth/login" -Method OPTIONS -UseBasicParsing -TimeoutSec 15 -Headers @{Origin='https://unapproved.example.invalid';'Access-Control-Request-Method'='POST'} }
    $stillValid=CallApi -Path '/auth/me' -Web $fresh
    Check ($stillValid.data.id -eq $accountId) 'Throttling login does not invalidate a valid session'
    $completed=$true
} finally {
    if($mayCleanup){
        foreach($web in @($firstWeb,$secondWeb,$fresh,$registrationWeb)){
            if($web){try{CallApi -Path '/auth/logout' -Method POST -Web $web | Out-Null}catch{}}
        }
        try {
            DbRead "DELETE FROM users WHERE email IN ('$email','$otherEmail') AND first_name='SecuritySmoke' AND last_name='$run';" | Out-Null
            Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$email','$otherEmail');") -eq '0') 'Disposable security fixtures removed'
        } catch { $cleanupOK=$false; Write-Warning "Cleanup incomplete. Inspect only smoke.security accounts ending in $run@example.invalid" }
    }
    $originalPassword=$null;$newPassword=$null;$unicodePassword=$null
    if($started -and -not $started.HasExited){
        & taskkill.exe /PID $started.Id /T /F 2>$null | Out-Null
        Write-Host 'Stopped temporary backend.'
    }
}
if(-not($completed -and $cleanupOK)){throw 'Verification or cleanup incomplete.'}
Write-Host 'RESULT: PASS - Live security hardening, account sessions, authentication throttling, CORS and cleanup' -ForegroundColor Green
