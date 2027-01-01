# Run only against your own local PostgreSQL dev database after Phase 03.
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
$productId = $null
$run = [Guid]::NewGuid().ToString('N')
$name = "AgriLink Product Category $run"
$renamed = "$name Updated"
$productName = "AgriLink Product Smoke $run"
$farmName = "AgriLink Product Farm $run"
$farmerEmail = "smoke.product.farmer.$run@example.invalid"
$adminEmail = "smoke.product.admin.$run@example.invalid"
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
        firstName = 'ProductSmoke'; lastName = $run; email = $Email; password = $Password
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
    $log = Join-Path $env:TEMP ('AgriLink-product-' + $run)
    Write-Host 'Starting temporary local backend...'
    $started = Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c mvn -f backend/pom.xml spring-boot:run' `
        -WorkingDirectory (Get-Location).Path -RedirectStandardOutput "$log.out" -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
    $deadline = (Get-Date).AddSeconds(180)
    while (-not (Health)) {
        if ($started.HasExited -or (Get-Date) -gt $deadline) { throw "Backend startup failed. Log: $log.out" }
        Start-Sleep -Seconds 3
    }
    Check (Health) 'Live backend and PostgreSQL health'
    Check ((DbRead "SELECT count(*) FROM flyway_schema_history WHERE version='6' AND success;") -eq '1') 'Flyway V6 migration'
    Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$farmerEmail','$adminEmail');") -eq '0') 'Unique test account identities'
    Check ((DbRead "SELECT count(*) FROM categories WHERE name IN ('$name','$renamed');") -eq '0') 'Unique test category name'
    $mayCleanup = $true
    $farmerId = NewAccount $farmerEmail $farmerPassword 'FARMER'
    $adminId = NewAccount $adminEmail $adminPassword 'BUYER'
    # Local developer fixture setup only: public ADMIN registration remains prohibited.
    # Promote exactly the newly registered UUID/email/name tuple, never an existing user.
    $promotion = DbRead "UPDATE users SET role='ADMIN', updated_at=now(), version=version+1 WHERE id='$adminId' AND email='$adminEmail' AND first_name='ProductSmoke' AND last_name='$run' AND role='BUYER' RETURNING id;"
    Check ($promotion -eq $adminId) 'Temporary local test administrator provisioned'
    $farmerWeb = Login $farmerEmail $farmerPassword 'FARMER' $farmerId
    $adminWeb = Login $adminEmail $adminPassword 'ADMIN' $adminId
    $public = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $cat = CallApi -Path '/admin/categories' -Method POST -Web $adminWeb -Body @{name=$name;description='Disposable product smoke test';iconName='Leaf'}
    $categoryId = [Guid]::Parse([string]$cat.data.id).ToString()
    $farm = CallApi -Path '/farmer/farms' -Method POST -Web $farmerWeb -Body @{
        name=$farmName;description='Disposable product smoke test';district='Kandy';city='Kandy';address='Smoke test only';landSize=1;landSizeUnit='Acres'
    }
    $farmId = [Guid]::Parse([string]$farm.data.id).ToString()
    $product = CallApi -Path '/farmer/products' -Method POST -Web $farmerWeb -Body @{
        name=$productName;description='Disposable product smoke test';category=$name;farmId=$farmId
        price=250.50;availableQuantity=20.5;unit='kg';imageUrls=@('https://example.invalid/a.jpg','https://example.invalid/b.jpg')
        farmerId='forged';farmerName='Forged';isFeatured=$true
    }
    $productId = [Guid]::Parse([string]$product.data.id).ToString()
    Check ($product.data.farmerId -eq $farmerId -and $product.data.isFeatured -eq $false -and $product.data.farmName -eq $farmName) 'Server-derived owner and farm; farmer cannot feature product'
    Check ((DbRead "SELECT count(*) FROM products WHERE id='$productId' AND farm_id='$farmId' AND category_id='$categoryId' AND price=250.50 AND available_quantity=20.5;") -eq '1') 'Product and stock persisted in PostgreSQL'
    Check ((DbRead "SELECT count(*) FROM product_images WHERE product_id='$productId';") -eq '2') 'Product images persisted'
    $search = [Uri]::EscapeDataString($productName)
    $catalog = CallApi -Path "/products?search=$search&district=Kandy&minPrice=200&maxPrice=300&sort=price-low" -Web $public
    Check (@($catalog.data | Where-Object id -eq $productId).Count -eq 1) 'Public database marketplace search and filters'
    $read = CallApi -Path "/farmer/products/$productId" -Web $farmerWeb
    Check ($read.data.availableQuantity -eq 20.5) 'Farmer persisted detail'
    ExpectStatus 403 'Farmer cannot moderate products' { CallApi -Path "/admin/products/$productId" -Method PATCH -Web $farmerWeb -Body @{isFeatured=$true} }
    ExpectStatus 400 'Negative stock rejected' { CallApi -Path "/farmer/products/$productId" -Method PATCH -Web $farmerWeb -Body @{availableQuantity=-1} }
    $updated = CallApi -Path "/farmer/products/$productId" -Method PATCH -Web $farmerWeb -Body @{availableQuantity=0;status='AVAILABLE'}
    Check ($updated.data.status -eq 'OUT_OF_STOCK') 'Zero stock derives out-of-stock state'
    $updated = CallApi -Path "/farmer/products/$productId" -Method PATCH -Web $farmerWeb -Body @{availableQuantity=10}
    Check ($updated.data.status -eq 'AVAILABLE') 'Restocked listing becomes available'
    CallApi -Path "/admin/products/$productId" -Method PATCH -Web $adminWeb -Body @{status='ARCHIVED';isFeatured=$true} | Out-Null
    ExpectStatus 404 'Admin-hidden listing not publicly readable' { CallApi -Path "/products/$productId" -Web $public }
    $updated = CallApi -Path "/farmer/products/$productId" -Method PATCH -Web $farmerWeb -Body @{status='AVAILABLE';moderationHidden=$false;isFeatured=$false}
    Check ($updated.data.status -eq 'ARCHIVED' -and $updated.data.isFeatured -eq $true) 'Farmer cannot bypass administrator moderation'
    CallApi -Path "/admin/products/$productId" -Method PATCH -Web $adminWeb -Body @{status='AVAILABLE'} | Out-Null
    $read = CallApi -Path "/products/$productId" -Web $public
    Check ($read.data.status -eq 'AVAILABLE' -and $read.data.isFeatured -eq $true) 'Admin restores featured listing'
    $cat = CallApi -Path "/categories/$categoryId" -Web $public
    Check ($cat.data.productCount -eq 1) 'Database-backed category listing count'
    ExpectStatus 409 'Product-referenced category protected' { CallApi -Path "/admin/categories/$categoryId" -Method DELETE -Web $adminWeb }
    ExpectStatus 409 'Product-referenced farm protected' { CallApi -Path "/farmer/farms/$farmId" -Method DELETE -Web $farmerWeb }
    CallApi -Path "/admin/categories/$categoryId" -Method PATCH -Web $adminWeb -Body @{name=$renamed} | Out-Null
    $read = CallApi -Path "/products/$productId" -Web $public
    Check ($read.data.category -eq $renamed) 'Category rename propagates to listing'
    CallApi -Path "/farmer/products/$productId" -Method DELETE -Web $farmerWeb | Out-Null
    Check ((DbRead "SELECT count(*) FROM products WHERE id='$productId';") -eq '0') 'Product deletion removes database row'
    Check ((DbRead "SELECT count(*) FROM product_images WHERE product_id='$productId';") -eq '0') 'Product images removed'
    CallApi -Path "/farmer/farms/$farmId" -Method DELETE -Web $farmerWeb | Out-Null
    CallApi -Path "/admin/categories/$categoryId" -Method DELETE -Web $adminWeb | Out-Null
    $completed = $true
} finally {
    if ($mayCleanup) {
        foreach ($web in @($farmerWeb,$adminWeb)) {
            if ($web) { try { CallApi -Path '/auth/logout' -Method POST -Web $web | Out-Null } catch {} }
        }
        try {
            # Revoke temporary admin first, even if later cleanup encounters an FK.
            DbRead "UPDATE users SET role='BUYER', updated_at=now(), version=version+1 WHERE email='$adminEmail' AND first_name='ProductSmoke' AND last_name='$run' AND role='ADMIN';" | Out-Null
            DbRead "BEGIN; DELETE FROM products WHERE name='$productName' AND farm_id IN (SELECT f.id FROM farms f JOIN users u ON f.farmer_id=u.id WHERE f.name='$farmName' AND u.email='$farmerEmail' AND u.first_name='ProductSmoke' AND u.last_name='$run'); DELETE FROM farms WHERE name='$farmName' AND farmer_id IN (SELECT id FROM users WHERE email='$farmerEmail' AND first_name='ProductSmoke' AND last_name='$run'); DELETE FROM users WHERE email IN ('$farmerEmail','$adminEmail') AND first_name='ProductSmoke' AND last_name='$run'; COMMIT;" | Out-Null
            Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$farmerEmail','$adminEmail');") -eq '0') 'Disposable accounts removed'
        } catch {
            $cleanupOK = $false
            Write-Warning "Fixture cleanup incomplete. Inspect only $farmerEmail and $adminEmail."
        }
        try {
            DbRead "DELETE FROM categories WHERE name IN ('$name','$renamed') AND description='Disposable product smoke test';" | Out-Null
            Check ((DbRead "SELECT count(*) FROM categories WHERE name IN ('$name','$renamed');") -eq '0') 'Disposable category removed'
        } catch {
            $cleanupOK = $false
            Write-Warning "Category cleanup incomplete. Inspect only $name."
        }
    }
    $farmerPassword = $null; $adminPassword = $null
    if ($started -and -not $started.HasExited) {
        & taskkill.exe /PID $started.Id /T /F 2>$null | Out-Null
        Write-Host 'Stopped temporary backend.'
    }
}
if (-not ($completed -and $cleanupOK)) { throw 'Verification or cleanup incomplete.' }
Write-Host 'RESULT: PASS - Live Product API, PostgreSQL integrity and test data cleanup' -ForegroundColor Green
