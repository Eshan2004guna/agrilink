# Run only against your own local PostgreSQL dev database after Phase 04.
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
$buyerWeb = $null
$otherWeb = $null
$fresh = $null
$farmerId = $null
$adminId = $null
$buyerId = $null
$otherId = $null
$categoryId = $null
$farmId = $null
$productId = $null
$run = [Guid]::NewGuid().ToString('N')
$name = "AgriLink Order Category $run"
$renamed = "$name Updated"
$productName = "AgriLink Order Product $run"
$farmName = "AgriLink Order Farm $run"
$farmerEmail = "smoke.order.farmer.$run@example.invalid"
$adminEmail = "smoke.order.admin.$run@example.invalid"
$buyerEmail = "smoke.order.buyer.$run@example.invalid"
$otherEmail = "smoke.order.other.$run@example.invalid"
$farmerPassword = "S9!" + [Guid]::NewGuid().ToString('N')
$adminPassword = "S9!" + [Guid]::NewGuid().ToString('N')
$buyerPassword = "S9!" + [Guid]::NewGuid().ToString('N')
$otherPassword = "S9!" + [Guid]::NewGuid().ToString('N')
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
        firstName = 'OrderSmoke'; lastName = $run; email = $Email; password = $Password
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
    $log = Join-Path $env:TEMP ('AgriLink-order-' + $run)
    Write-Host 'Starting temporary local backend...'
    $started = Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c mvn -f backend/pom.xml spring-boot:run' `
        -WorkingDirectory (Get-Location).Path -RedirectStandardOutput "$log.out" -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
    $deadline = (Get-Date).AddSeconds(180)
    while (-not (Health)) {
        if ($started.HasExited -or (Get-Date) -gt $deadline) { throw "Backend startup failed. Log: $log.out" }
        Start-Sleep -Seconds 3
    }
    Check (Health) 'Live backend and PostgreSQL health'
    Check ((DbRead "SELECT count(*) FROM flyway_schema_history WHERE version='7' AND success;") -eq '1') 'Flyway V7 migration'
    Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$farmerEmail','$adminEmail','$buyerEmail','$otherEmail');") -eq '0') 'Unique test account identities'
    Check ((DbRead "SELECT count(*) FROM categories WHERE name IN ('$name','$renamed');") -eq '0') 'Unique test category name'
    $mayCleanup = $true
    $farmerId = NewAccount $farmerEmail $farmerPassword 'FARMER'
    $adminId = NewAccount $adminEmail $adminPassword 'BUYER'
    $buyerId = NewAccount $buyerEmail $buyerPassword 'BUYER'
    $otherId = NewAccount $otherEmail $otherPassword 'FARMER'
    # Local developer fixture setup only: public ADMIN registration remains prohibited.
    # Promote exactly the newly registered UUID/email/name tuple, never an existing user.
    $promotion = DbRead "UPDATE users SET role='ADMIN', updated_at=now(), version=version+1 WHERE id='$adminId' AND email='$adminEmail' AND first_name='OrderSmoke' AND last_name='$run' AND role='BUYER' RETURNING id;"
    Check ($promotion -eq $adminId) 'Temporary local test administrator provisioned'
    $farmerWeb = Login $farmerEmail $farmerPassword 'FARMER' $farmerId
    $adminWeb = Login $adminEmail $adminPassword 'ADMIN' $adminId
    $buyerWeb = Login $buyerEmail $buyerPassword 'BUYER' $buyerId
    $otherWeb = Login $otherEmail $otherPassword 'FARMER' $otherId
    $cat = CallApi -Path '/admin/categories' -Method POST -Web $adminWeb -Body @{name=$name;description='Disposable order smoke test';iconName='Leaf'}
    $categoryId = [Guid]::Parse([string]$cat.data.id).ToString()
    $farmA=CallApi -Path '/farmer/farms' -Method POST -Web $farmerWeb -Body @{name="$farmName A";description='Disposable order smoke test';district='Kandy';city='Kandy';address='Street';landSize=1;landSizeUnit='Acres'}
    $farmB=CallApi -Path '/farmer/farms' -Method POST -Web $otherWeb -Body @{name="$farmName B";description='Disposable order smoke test';district='Kandy';city='Kandy';address='Street';landSize=1;landSizeUnit='Acres'}
    $farmAId=[Guid]::Parse([string]$farmA.data.id).ToString()
    $farmBId=[Guid]::Parse([string]$farmB.data.id).ToString()
    $p=CallApi -Path '/farmer/products' -Method POST -Web $farmerWeb -Body @{name="$productName A";description='Disposable order smoke test';category=$name;farmId=$farmAId;price=250.50;availableQuantity=10;unit='kg'}
    $q=CallApi -Path '/farmer/products' -Method POST -Web $otherWeb -Body @{name="$productName B";description='Disposable order smoke test';category=$name;farmId=$farmBId;price=150;availableQuantity=7;unit='kg'}
    $productAId=[Guid]::Parse([string]$p.data.id).ToString()
    $qId=[Guid]::Parse([string]$q.data.id).ToString()
    $quote=@{requestId=[Guid]::NewGuid().ToString();deliveryName='Smoke Buyer';phone='+94 77 123 4567';district='Colombo';address='Disposable delivery street';
        items=@(@{productId=$productAId;quantity=2;expectedPrice=250.50;expectedUnit='kg';price=1},@{productId=$qId;quantity=7;expectedPrice=150;expectedUnit='kg'});buyerId='forged';totalAmount=1}
    $bad=@{requestId=[Guid]::NewGuid().ToString();deliveryName='Smoke Buyer';phone='+94 77 123 4567';district='Colombo';address='Disposable delivery street';
        items=@(@{productId=$productAId;quantity=2;expectedPrice=250.50;expectedUnit='kg'},@{productId=$qId;quantity=8;expectedPrice=150;expectedUnit='kg'})}
    ExpectStatus 409 'Excess stock rejected' { CallApi -Path '/buyer/orders' -Method POST -Web $buyerWeb -Body $bad }
    Check ((DbRead "SELECT count(*) FROM products WHERE (id='$productAId' AND available_quantity=10) OR (id='$qId' AND available_quantity=7);") -eq '2') 'Failed checkout leaves all stock unchanged'
    $bad.items=@(@{productId=$productAId;quantity=2;expectedPrice=1;expectedUnit='kg'})
    ExpectStatus 409 'Stale or spoofed quote rejected' { CallApi -Path '/buyer/orders' -Method POST -Web $buyerWeb -Body $bad }
    ExpectStatus 403 'Farmer cannot place buyer order' { CallApi -Path '/buyer/orders' -Method POST -Web $farmerWeb -Body $quote }
    $result=CallApi -Path '/buyer/orders' -Method POST -Web $buyerWeb -Body $quote
    Check (@($result.data).Count -eq 2) 'Multi-farmer cart creates two separate orders'
    $a=@($result.data | Where-Object {$_.farmerIds -contains $farmerId})[0]
    $b=@($result.data | Where-Object {$_.farmerIds -contains $otherId})[0]
    $aId=[Guid]::Parse([string]$a.id).ToString()
    $bId=[Guid]::Parse([string]$b.id).ToString()
    Check ($a.totalAmount -eq 501 -and $b.totalAmount -eq 1050 -and $a.buyerId -eq $buyerId) 'Database pricing and server-derived buyer'
    Check ((DbRead "SELECT count(*) FROM orders WHERE buyer_id='$buyerId' AND id IN ('$aId','$bId') AND status='PENDING';") -eq '2') 'Orders persisted in PostgreSQL'
    Check ((DbRead "SELECT count(*) FROM order_items WHERE (order_id='$aId' AND product_id='$productAId' AND quantity=2 AND line_total=501) OR (order_id='$bId' AND product_id='$qId' AND quantity=7 AND line_total=1050);") -eq '2') 'Order line snapshots persisted'
    Check ((DbRead "SELECT count(*) FROM products WHERE (id='$productAId' AND available_quantity=8) OR (id='$qId' AND available_quantity=0 AND status='OUT_OF_STOCK');") -eq '2') 'Stock reserved and zero stock marked out of stock'
    $retry=CallApi -Path '/buyer/orders' -Method POST -Web $buyerWeb -Body $quote
    Check (@($retry.data | Where-Object {$_.id -in @($aId,$bId)}).Count -eq 2) 'Idempotent checkout retry returns same orders'
    Check ((DbRead "SELECT count(*) FROM orders WHERE buyer_id='$buyerId';") -eq '2') 'Retry creates no duplicate orders'
    Check ((DbRead "SELECT count(*) FROM products WHERE (id='$productAId' AND available_quantity=8) OR (id='$qId' AND available_quantity=0);") -eq '2') 'Retry does not reserve stock twice'
    $own=CallApi -Path '/farmer/orders' -Web $farmerWeb
    Check (@($own.data).Count -eq 1 -and $own.data[0].id -eq $aId) 'Farmer order list scoped to own orders'
    ExpectStatus 404 'Other farmer order detail blocked' { CallApi -Path "/farmer/orders/$bId" -Web $farmerWeb }
    ExpectStatus 404 'Other farmer status mutation blocked' { CallApi -Path "/farmer/orders/$bId/status" -Method PATCH -Web $farmerWeb -Body @{status='CANCELLED'} }
    ExpectStatus 409 'Invalid status jump blocked' { CallApi -Path "/farmer/orders/$aId/status" -Method PATCH -Web $farmerWeb -Body @{status='DELIVERED'} }
    $notifs=CallApi -Path '/notifications' -Web $farmerWeb
    Check (@($notifs.data | Where-Object orderId -eq $aId).Count -eq 1) 'Persisted notification for seller'
    $notificationId=[Guid]::Parse([string](@($notifs.data | Where-Object orderId -eq $aId)[0].id)).ToString()
    ExpectStatus 404 'Other account cannot read notification' { CallApi -Path "/notifications/$notificationId/read" -Method PATCH -Web $otherWeb -Body @{} }
    CallApi -Path "/notifications/$notificationId/read" -Method PATCH -Web $farmerWeb -Body @{} | Out-Null
    Check ((DbRead "SELECT count(*) FROM order_notifications WHERE id='$notificationId' AND is_read;") -eq '1') 'Notification read state persisted'
    ExpectStatus 409 'Product with order history cannot be deleted' { CallApi -Path "/farmer/products/$productAId" -Method DELETE -Web $farmerWeb }
    foreach($state in @('CONFIRMED','PROCESSING','READY_FOR_DELIVERY','DELIVERED')){
        $updated=CallApi -Path "/farmer/orders/$aId/status" -Method PATCH -Web $farmerWeb -Body @{status=$state}
        Check ($updated.data.status -eq $state) "Order advances to $state"
    }
    ExpectStatus 409 'Delivered order cannot be cancelled' { CallApi -Path "/admin/orders/$aId/status" -Method PATCH -Web $adminWeb -Body @{status='CANCELLED'} }
    for($i=0;$i -lt 2;$i++){
        $updated=CallApi -Path "/buyer/orders/$bId/status" -Method PATCH -Web $buyerWeb -Body @{status='CANCELLED'}
        Check ($updated.data.status -eq 'CANCELLED') 'Cancellation returns cancelled state'
    }
    Check ((DbRead "SELECT count(*) FROM products WHERE (id='$productAId' AND available_quantity=8) OR (id='$qId' AND available_quantity=7 AND status='AVAILABLE');") -eq '2') 'Cancelled stock restored exactly once; delivered stock not restored'
    $fresh=Login $buyerEmail $buyerPassword 'BUYER' $buyerId
    $history=CallApi -Path '/buyer/orders' -Web $fresh
    Check (@($history.data | Where-Object {$_.id -in @($aId,$bId)}).Count -eq 2) 'Order history survives fresh login'
    $adminOrders=CallApi -Path '/admin/orders' -Web $adminWeb
    Check (@($adminOrders.data | Where-Object {$_.id -in @($aId,$bId)}).Count -eq 2) 'Admin can inspect both orders'
    $completed=$true
} finally {
    if($mayCleanup){
        foreach($web in @($farmerWeb,$otherWeb,$buyerWeb,$adminWeb,$fresh)){
            if($web){try{CallApi -Path '/auth/logout' -Method POST -Web $web | Out-Null}catch{}}
        }
        try{
            # Remove only orders belonging to this run's generated buyer AND generated sellers.
            # FK cascades remove their items and notifications. Do not touch existing users or trades.
            DbRead "UPDATE users SET role='BUYER',updated_at=now(),version=version+1 WHERE email='$adminEmail' AND first_name='OrderSmoke' AND last_name='$run' AND role='ADMIN';" | Out-Null
            DbRead "BEGIN; DELETE FROM orders WHERE buyer_id IN (SELECT id FROM users WHERE email='$buyerEmail' AND first_name='OrderSmoke' AND last_name='$run') AND farmer_id IN (SELECT id FROM users WHERE email IN ('$farmerEmail','$otherEmail') AND first_name='OrderSmoke' AND last_name='$run'); DELETE FROM products WHERE name IN ('$productName A','$productName B') AND farm_id IN (SELECT f.id FROM farms f JOIN users u ON f.farmer_id=u.id WHERE f.name IN ('$farmName A','$farmName B') AND u.email IN ('$farmerEmail','$otherEmail') AND u.first_name='OrderSmoke' AND u.last_name='$run'); DELETE FROM farms WHERE name IN ('$farmName A','$farmName B') AND farmer_id IN (SELECT id FROM users WHERE email IN ('$farmerEmail','$otherEmail') AND first_name='OrderSmoke' AND last_name='$run'); DELETE FROM users WHERE email IN ('$farmerEmail','$otherEmail','$buyerEmail','$adminEmail') AND first_name='OrderSmoke' AND last_name='$run'; COMMIT;" | Out-Null
            Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$farmerEmail','$otherEmail','$buyerEmail','$adminEmail');") -eq '0') 'Disposable accounts and order fixtures removed'
        }catch{$cleanupOK=$false;Write-Warning "Fixture cleanup incomplete; inspect only generated smoke.order accounts ending in $run@example.invalid"}
        try{
            DbRead "DELETE FROM categories WHERE name='$name' AND description='Disposable order smoke test';" | Out-Null
            Check ((DbRead "SELECT count(*) FROM categories WHERE name='$name';") -eq '0') 'Disposable category removed'
        }catch{$cleanupOK=$false;Write-Warning "Category cleanup incomplete. Inspect only $name."}
    }
    $farmerPassword=$null;$adminPassword=$null;$buyerPassword=$null;$otherPassword=$null
    if($started -and -not $started.HasExited){
        & taskkill.exe /PID $started.Id /T /F 2>$null | Out-Null
        Write-Host 'Stopped temporary backend.'
    }
}
if(-not($completed -and $cleanupOK)){throw 'Verification or cleanup incomplete.'}
Write-Host 'RESULT: PASS - Live Order API, transactional stock reservation, role scope and cleanup' -ForegroundColor Green

