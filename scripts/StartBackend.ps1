# Local developer startup, from the AgriLink repository root.
$ErrorActionPreference='Stop'
if(!(Test-Path 'backend/pom.xml') -or !(Test-Path 'backend/.env')){
    throw 'Run from the project root. Copy backend/.env.example to backend/.env and configure the local DB.'
}
foreach($line in Get-Content 'backend/.env'){
    if($line -match '^\s*([A-Z_][A-Z0-9_]*)=(.*)$'){
        [Environment]::SetEnvironmentVariable($matches[1],$matches[2],'Process')
    }
}
if($env:SPRING_PROFILES_ACTIVE -ne 'dev' -or $env:DB_URL -notmatch '^jdbc:postgresql://'){
    throw 'This helper is for the local PostgreSQL dev profile only.'
}
$db=[Uri]($env:DB_URL.Substring(5))
if($db.Host -notin @('localhost','127.0.0.1','[::1]','::1')){throw 'Remote database refused.'}
if(!$env:DB_USERNAME -or !$env:DB_PASSWORD){throw 'Set database username and password in backend/.env.'}
Get-Command mvn -ErrorAction Stop | Out-Null
$port=if($env:SERVER_PORT){[int]$env:SERVER_PORT}else{8080}
if(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue){throw "Port $port is already in use."}
Write-Host "Starting AgriLink local backend on port $port. Press Ctrl+C to stop."
& mvn -f backend/pom.xml spring-boot:run
if($LASTEXITCODE -ne 0){throw "Backend exited with code $LASTEXITCODE."}
