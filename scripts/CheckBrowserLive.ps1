# Local Windows acceptance test. Start only isolated temporary dev servers.
$ErrorActionPreference = 'Stop'
if (!(Test-Path 'backend/pom.xml') -or !(Test-Path 'backend/.env')) {
    throw 'Run from the project root with backend/.env configured.'
}
foreach ($line in Get-Content 'backend/.env') {
    if ($line -match '^\s*([A-Z_][A-Z0-9_]*)=(.*)$') {
        [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process')
    }
}
if ($env:SPRING_PROFILES_ACTIVE -ne 'dev' -or $env:DB_URL -notmatch '^jdbc:postgresql://') {
    throw 'Local PostgreSQL dev profile required.'
}
$db = [Uri]($env:DB_URL.Substring(5))
if ($db.Host -notin @('localhost','127.0.0.1','[::1]','::1') -or $db.Query -or $db.UserInfo -or $db.Fragment) {
    throw 'Only a simple local DB URL is allowed.'
}
if (!$env:DB_USERNAME -or !$env:DB_PASSWORD) { throw 'Configure backend/.env.' }
if ($env:SERVER_PORT -and $env:SERVER_PORT -ne '8080') { throw 'Vite proxy requires SERVER_PORT=8080.' }
$env:SERVER_PORT = '8080'
# Pin the datasource to the same checked local database used by the assertions.
if ($env:SPRING_APPLICATION_JSON -or $env:SPRING_CONFIG_LOCATION -or $env:SPRING_CONFIG_ADDITIONAL_LOCATION -or $env:SPRING_FLYWAY_URL) {
    throw 'Remove Spring configuration overrides for this local test.'
}
$env:SPRING_DATASOURCE_URL = $env:DB_URL
$env:SPRING_DATASOURCE_USERNAME = $env:DB_USERNAME
$env:SPRING_DATASOURCE_PASSWORD = $env:DB_PASSWORD
foreach ($port in @(8080,5173)) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
        throw "Stop the process already listening on port $port before testing."
    }
}
Get-Command mvn,node,npm -ErrorAction Stop | Out-Null
$psql = Get-Command psql.exe -ErrorAction SilentlyContinue
$env:AGRILINK_PSQL = if ($psql) { $psql.Source } else {
    (Get-ChildItem "$env:ProgramFiles\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | Select-Object -First 1).FullName
}
if (!$env:AGRILINK_PSQL) { throw 'psql.exe required.' }
$browserTools = Join-Path $env:TEMP 'AgriLinkBrowserTools'
$env:AGRILINK_PLAYWRIGHT = Join-Path $browserTools 'node_modules\playwright-core\index.mjs'
if (!(Test-Path $env:AGRILINK_PLAYWRIGHT)) {
    throw 'Install browser tools first: npm install --prefix "$env:TEMP\AgriLinkBrowserTools" playwright-core'
}
$backend = $null
$frontend = $null
$log = Join-Path $env:TEMP ('AgriLink-browser-' + [Guid]::NewGuid().ToString('N'))
function Wait-Health([string]$Url, $Process, [string]$LogFile, [int]$Seconds) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    do {
        try {
            $h = Invoke-RestMethod -Uri $Url -UseBasicParsing -TimeoutSec 4
            if ($h.success -eq $true -and $h.data.status -eq 'UP' -and $h.data.database -eq 'UP') { return }
        } catch {}
        if ($Process.HasExited -or (Get-Date) -gt $deadline) { throw "Startup failed. Log: $LogFile" }
        Start-Sleep -Seconds 2
    } while ($true)
}
try {
    Write-Host 'Starting temporary local backend...'
    $backend = Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c mvn -f backend/pom.xml spring-boot:run' -WorkingDirectory (Get-Location).Path -RedirectStandardOutput "$log.backend.out" -RedirectStandardError "$log.backend.err" -WindowStyle Hidden -PassThru
    Wait-Health 'http://localhost:8080/api/health' $backend "$log.backend.out" 180
    Write-Host 'Starting temporary Vite frontend...'
    $frontend = Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c npm run dev -- --host localhost --port 5173 --strictPort' -WorkingDirectory (Get-Location).Path -RedirectStandardOutput "$log.frontend.out" -RedirectStandardError "$log.frontend.err" -WindowStyle Hidden -PassThru
    Wait-Health 'http://localhost:5173/api/health' $frontend "$log.frontend.out" 90
    & node tests/browser-live.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Browser acceptance test did not pass.' }
} finally {
    foreach ($process in @($frontend,$backend)) {
        if ($process -and !$process.HasExited) {
            & taskkill.exe /PID $process.Id /T /F 2>$null | Out-Null
        }
    }
    Write-Host 'Stopped temporary frontend and backend.'
}
