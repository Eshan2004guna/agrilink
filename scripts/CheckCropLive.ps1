# Run from the AgriLink project root after applying Phase 02.2.
# Creates one uniquely named disposable farm and crops, and cleans up that farm only.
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
$session = $null
$again = $null
$secret = $null
$farmId = $null
$name = 'AgriLink Crop Smoke ' + [Guid]::NewGuid().ToString('N').Substring(0, 10)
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
        if ($LASTEXITCODE -ne 0) { throw 'Local PostgreSQL read failed.' }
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
function LoginFarmer([string]$Email, [Security.SecureString]$Password) {
    $web = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Password)
    try {
        $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
        $result = CallApi -Path '/auth/login' -Method POST -Web $web -Body @{ email = $Email; password = $plain }
    } finally {
        $plain = $null
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    }
    if ($result.data.role -ne 'FARMER') { throw 'Use an active Farmer account.' }
    return @{ Web = $web; UserId = [string]$result.data.id }
}

try {
    if (-not (Health)) {
        if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
            throw "Port $port is already in use but AgriLink health is not UP."
        }
        Get-Command mvn -ErrorAction Stop | Out-Null
        $log = Join-Path $env:TEMP ('AgriLink-crop-' + [Guid]::NewGuid().ToString('N'))
        Write-Host 'Starting temporary local backend...'
        $started = Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c mvn -f backend/pom.xml spring-boot:run' `
            -WorkingDirectory (Get-Location).Path -RedirectStandardOutput "$log.out" -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
        $deadline = (Get-Date).AddSeconds(180)
        while (-not (Health)) {
            if ($started.HasExited -or (Get-Date) -gt $deadline) { throw "Backend startup failed. Log: $log.out" }
            Start-Sleep -Seconds 3
        }
    }
    Check (Health) 'Live backend and PostgreSQL health'
    Check ((DbRead "SELECT count(*) FROM flyway_schema_history WHERE version='4' AND success;") -eq '1') 'Flyway V4 migration'
    $email = Read-Host 'Existing Farmer email (local only)'
    $secret = Read-Host 'Farmer password (hidden)' -AsSecureString
    $login = LoginFarmer $email $secret
    $session = $login.Web
    $owner = $login.UserId
    Check (-not [string]::IsNullOrWhiteSpace($owner)) 'Farmer login'
    Write-Host "Disposable farm: $name"
    $farm = CallApi -Path '/farmer/farms' -Method POST -Web $session -Body @{
        name = $name; description = 'Disposable crop smoke test'; district = 'Kandy'; city = 'Kandy'; address = 'Smoke test only'; landSize = 1; landSizeUnit = 'Acres'
    }
    $farmId = [Guid]::Parse([string]$farm.data.id).ToString()
    $farmPath = "/farmer/farms/$farmId"
    $cropInput = @{ farmId = $farmId; cropName = 'Disposable Beans'; category = 'Vegetables';
        plantingDate = (Get-Date).ToString('yyyy-MM-dd'); expectedHarvestDate = (Get-Date).AddDays(60).ToString('yyyy-MM-dd');
        quantity = 20; unit = 'kg'; status = 'PLANTED'; notes = 'Temporary verification only' }
    $created = CallApi -Path '/farmer/crops' -Method POST -Web $session -Body $cropInput
    $cropId = [Guid]::Parse([string]$created.data.id).ToString()
    $cropPath = "/farmer/crops/$cropId"
    Check ($created.data.farmerId -eq $owner -and $created.data.farmId -eq $farmId) 'Create crop with server-derived owner'
    Check ((DbRead "SELECT count(*) FROM crops WHERE id='$cropId' AND farm_id='$farmId';") -eq '1') 'Crop stored in PostgreSQL'
    $filtered = CallApi -Path "/farmer/crops?farmId=$farmId" -Web $session
    Check (@($filtered.data | Where-Object id -eq $cropId).Count -eq 1) 'Farm-filtered crop list'
    $farmDetail = CallApi -Path $farmPath -Web $session
    Check ($farmDetail.data.cropCount -eq 1) 'Database-backed farm crop count'
    $updated = CallApi -Path $cropPath -Method PATCH -Web $session -Body @{ status = 'GROWING'; quantity = 25 }
    Check ($updated.data.status -eq 'GROWING' -and $updated.data.quantity -eq 25) 'Update crop status and quantity'
    $renamed = CallApi -Path $farmPath -Method PATCH -Web $session -Body @{ name = "$name Updated" }
    $newLogin = LoginFarmer $email $secret
    $again = $newLogin.Web
    $read = CallApi -Path $cropPath -Web $again
    Check ($read.data.status -eq 'GROWING' -and $read.data.farmName -eq "$name Updated") 'Fresh session persistence and farm-name sync'
    CallApi -Path $cropPath -Method DELETE -Web $again | Out-Null
    Check ((DbRead "SELECT count(*) FROM crops WHERE id='$cropId';") -eq '0') 'Crop deletion removes database row'
    $farmDetail = CallApi -Path $farmPath -Web $again
    Check ($farmDetail.data.cropCount -eq 0) 'Farm count decreases after crop deletion'
    $second = CallApi -Path '/farmer/crops' -Method POST -Web $again -Body $cropInput
    $secondId = [Guid]::Parse([string]$second.data.id).ToString()
    Check ((DbRead "SELECT count(*) FROM crops WHERE id='$secondId' AND farm_id='$farmId';") -eq '1') 'Second crop exists before farm deletion'
    CallApi -Path $farmPath -Method DELETE -Web $again | Out-Null
    Check ((DbRead "SELECT count(*) FROM crops WHERE id='$secondId';") -eq '0') 'Farm deletion cascades to persisted crop'
    Check ((DbRead "SELECT count(*) FROM farms WHERE id='$farmId';") -eq '0') 'Disposable farm removed'
    $farmId = $null
    Write-Host 'RESULT: PASS - Live Crop API and PostgreSQL verification' -ForegroundColor Green
} finally {
    if ($farmId -and $session) {
        try { CallApi -Path "/farmer/farms/$farmId" -Method DELETE -Web $session | Out-Null }
        catch { Write-Warning "Inspect only the disposable farm named $name if cleanup was incomplete." }
    }
    foreach ($web in @($again, $session)) {
        if ($web) { try { CallApi -Path '/auth/logout' -Method POST -Web $web | Out-Null } catch {} }
    }
    if ($secret) { $secret.Dispose() }
    if ($started -and -not $started.HasExited) {
        & taskkill.exe /PID $started.Id /T /F 2>$null | Out-Null
        Write-Host 'Stopped temporary backend.'
    }
}
