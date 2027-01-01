# Run only against your own local PostgreSQL dev database after Phase 06.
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
$name = "AgriLink Analytics Category $run"
$marketName = "AgriLink Analytics Rate $run"
$renamed = "$name Updated"
$productName = "AgriLink Analytics Product $run"
$farmName = "AgriLink Analytics Farm $run"
$farmerEmail = "smoke.analytics.farmer.$run@example.invalid"
$adminEmail = "smoke.analytics.admin.$run@example.invalid"
$buyerEmail = "smoke.analytics.buyer.$run@example.invalid"
$otherEmail = "smoke.analytics.other.$run@example.invalid"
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
        firstName = 'AnalyticsSmoke'; lastName = $run; email = $Email; password = $Password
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
    $log = Join-Path $env:TEMP ('AgriLink-analytics-' + $run)
    Write-Host 'Starting temporary local backend...'
    $started = Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c mvn -f backend/pom.xml spring-boot:run' `
        -WorkingDirectory (Get-Location).Path -RedirectStandardOutput "$log.out" -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
    $deadline = (Get-Date).AddSeconds(180)
    while (-not (Health)) {
        if ($started.HasExited -or (Get-Date) -gt $deadline) { throw "Backend startup failed. Log: $log.out" }
        Start-Sleep -Seconds 3
    }
    Check (Health) 'Live backend and PostgreSQL health'
    Check ((DbRead "SELECT count(*) FROM flyway_schema_history WHERE version='9' AND success;") -eq '1') 'Flyway V9 migration'
    Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$farmerEmail','$adminEmail','$buyerEmail','$otherEmail');") -eq '0') 'Unique test account identities'
    Check ((DbRead "SELECT count(*) FROM categories WHERE name IN ('$name','$renamed');") -eq '0') 'Unique test category name'
    Check ((DbRead "SELECT count(*) FROM market_rates WHERE crop_name='$marketName';") -eq '0') 'Unique market reference identity'
    $mayCleanup = $true
    $farmerId = NewAccount $farmerEmail $farmerPassword 'FARMER'
    $adminId = NewAccount $adminEmail $adminPassword 'BUYER'
    $buyerId = NewAccount $buyerEmail $buyerPassword 'BUYER'
    $otherId = NewAccount $otherEmail $otherPassword 'FARMER'
    # Local developer fixture setup only: public ADMIN registration remains prohibited.
    # Promote exactly the newly registered UUID/email/name tuple, never an existing user.
    $promotion = DbRead "UPDATE users SET role='ADMIN', updated_at=now(), version=version+1 WHERE id='$adminId' AND email='$adminEmail' AND first_name='AnalyticsSmoke' AND last_name='$run' AND role='BUYER' RETURNING id;"
    Check ($promotion -eq $adminId) 'Temporary local test administrator provisioned'
    $farmerWeb = Login $farmerEmail $farmerPassword 'FARMER' $farmerId
    $adminWeb = Login $adminEmail $adminPassword 'ADMIN' $adminId
    $buyerWeb = Login $buyerEmail $buyerPassword 'BUYER' $buyerId
    $otherWeb = Login $otherEmail $otherPassword 'FARMER' $otherId


    $publicWeb=New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $marketInput=@{cropName=$marketName;cropCategory='Vegetables';economicCentre='Dambulla';district='Kandy';unit='kg';imageUrl='';wholesalePrice=310;retailMarketPrice=380;agriLinkDirectPrice=280;source='FORGED';priceChange=999;trend='DOWN'}
    ExpectStatus 403 'Farmer cannot create market rates' { CallApi -Path '/admin/market-prices' -Method POST -Web $farmerWeb -Body $marketInput }
    $rate=CallApi -Path '/admin/market-prices' -Method POST -Web $adminWeb -Body $marketInput
    $rateId=[Guid]::Parse([string]$rate.data.id).ToString()
    Check ($rate.data.source -eq 'MANUAL_ADMIN' -and $rate.data.priceChange -eq 0 -and @($rate.data.history).Count -eq 1) 'Source and first observation server-derived; no invented price history'
    ExpectStatus 409 'Duplicate market rate identity blocked' { CallApi -Path '/admin/market-prices' -Method POST -Web $adminWeb -Body $marketInput }
    ExpectStatus 400 'Negative wholesale price rejected' { CallApi -Path "/admin/market-prices/$rateId" -Method PATCH -Web $adminWeb -Body @{wholesalePrice=-1} }
    ExpectStatus 409 'Rate unit cannot be changed' { CallApi -Path "/admin/market-prices/$rateId" -Method PATCH -Web $adminWeb -Body @{unit='nut'} }
    $updated=CallApi -Path "/admin/market-prices/$rateId" -Method PATCH -Web $adminWeb -Body @{wholesalePrice=350;trend='DOWN';priceChange=999}
    Check ($updated.data.priceChange -eq 40 -and $updated.data.trend -eq 'UP' -and @($updated.data.history).Count -eq 2) 'Actual price change and history computed on server'
    CallApi -Path "/admin/market-prices/$rateId" -Method PATCH -Web $adminWeb -Body @{wholesalePrice=350} | Out-Null
    Check ((DbRead "SELECT count(*) FROM market_rate_observations WHERE rate_id='$rateId' AND recorded_by='$adminId';") -eq '2') 'Real observations persisted with administrator identity; no duplicate unchanged observation'
    $publicRate=CallApi -Path "/market-prices/$rateId" -Web $publicWeb
    Check ($publicRate.data.wholesalePrice -eq 350 -and $publicRate.data.history[0].price -eq 310) 'Public price history returns actual recorded prices'
    $search=[Uri]::EscapeDataString($marketName)
    $publicList=CallApi -Path "/market-prices?economicCentre=Dambulla&search=$search" -Web $publicWeb
    Check (@($publicList.data).Count -eq 1 -and $publicList.data[0].id -eq $rateId) 'Public market filtering'
    $empty=CallApi -Path "/market-prices?economicCentre=Jaffna&search=$search" -Web $publicWeb
    Check (@($empty.data).Count -eq 0) 'Different hub filter excludes record'
    $cat=CallApi -Path '/admin/categories' -Method POST -Web $adminWeb -Body @{name=$name;description='Disposable analytics smoke test';iconName='Leaf'}
    $categoryId=[Guid]::Parse([string]$cat.data.id).ToString()
    $farm=CallApi -Path '/farmer/farms' -Method POST -Web $farmerWeb -Body @{name=$farmName;description='Disposable analytics test';district='Kandy';city='Kandy';address='Street';landSize=1;landSizeUnit='Acres'}
    $farmId=[Guid]::Parse([string]$farm.data.id).ToString()
    $crop=CallApi -Path '/farmer/crops' -Method POST -Web $farmerWeb -Body @{farmId=$farmId;cropName="$productName Crop";category=$name;plantingDate='2026-01-01';expectedHarvestDate='2026-02-01';quantity=10;unit='kg';status='GROWING'}
    $cropId=[Guid]::Parse([string]$crop.data.id).ToString()
    $product=CallApi -Path '/farmer/products' -Method POST -Web $farmerWeb -Body @{name=$productName;description='Disposable analytics test';category=$name;farmId=$farmId;price=250;availableQuantity=10;unit='kg'}
    $productAId=[Guid]::Parse([string]$product.data.id).ToString()
    $expenseInput=@{cropId=$cropId;category='Seeds & Fertilizer';amount=125;notes='Analytics test';farmerId=$otherId;cropName='Forged';farmName='Forged'}
    ExpectStatus 404 'Other farmer cannot use foreign crop' { CallApi -Path '/farmer/expenses' -Method POST -Web $otherWeb -Body $expenseInput }
    ExpectStatus 400 'Negative expense rejected' { CallApi -Path '/farmer/expenses' -Method POST -Web $farmerWeb -Body @{cropId=$cropId;category='Seeds & Fertilizer';amount=-1} }
    $expense=CallApi -Path '/farmer/expenses' -Method POST -Web $farmerWeb -Body $expenseInput
    $expenseId=[Guid]::Parse([string]$expense.data.id).ToString()
    Check ($expense.data.farmerId -eq $farmerId -and $expense.data.cropName -eq "$productName Crop") 'Expense ownership and crop label derived from authenticated farmer'
    Check ((DbRead "SELECT count(*) FROM farmer_expenses WHERE id='$expenseId' AND farmer_id='$farmerId' AND crop_id='$cropId' AND amount=125;") -eq '1') 'Expense persisted in PostgreSQL'
    ExpectStatus 404 'Other farmer cannot delete expense' { CallApi -Path "/farmer/expenses/$expenseId" -Method DELETE -Web $otherWeb }
    ExpectStatus 403 'Buyer cannot read farmer analytics' { CallApi -Path '/farmer/analytics' -Web $buyerWeb }
    $before=CallApi -Path '/farmer/analytics' -Web $farmerWeb
    Check ($before.data.overview.totalRevenue -eq 0 -and $before.data.overview.totalExpenses -eq 125 -and $before.data.overview.netContribution -eq -125) 'Empty sales and logged expenses reconcile without demo totals'
    $checkout=@{requestId=[Guid]::NewGuid().ToString();deliveryName='Smoke Buyer';phone='+94 77 123 4567';district='Colombo';address='Disposable delivery';items=@(@{productId=$productAId;quantity=2;expectedPrice=250;expectedUnit='kg'})}
    $placed=CallApi -Path '/buyer/orders' -Method POST -Web $buyerWeb -Body $checkout
    $orderId=[Guid]::Parse([string]$placed.data[0].id).ToString()
    $checkout.requestId=[Guid]::NewGuid().ToString()
    $placed=CallApi -Path '/buyer/orders' -Method POST -Web $buyerWeb -Body $checkout
    $pendingOrderId=[Guid]::Parse([string]$placed.data[0].id).ToString()
    $checkout.requestId=[Guid]::NewGuid().ToString()
    $placed=CallApi -Path '/buyer/orders' -Method POST -Web $buyerWeb -Body $checkout
    $cancelledOrderId=[Guid]::Parse([string]$placed.data[0].id).ToString()
    CallApi -Path "/buyer/orders/$cancelledOrderId/status" -Method PATCH -Web $buyerWeb -Body @{status='CANCELLED'} | Out-Null
    foreach($state in @('CONFIRMED','PROCESSING','READY_FOR_DELIVERY','DELIVERED')){
        $updated=CallApi -Path "/farmer/orders/$orderId/status" -Method PATCH -Web $farmerWeb -Body @{status=$state}
        Check ($updated.data.status -eq $state) "Order advances to $state"
    }
    $analytics=CallApi -Path '/farmer/analytics' -Web $farmerWeb
    $overview=$analytics.data.overview
    Check ($overview.totalRevenue -eq 500 -and $overview.pendingOrderValue -eq 500 -and $overview.deliveredOrders -eq 1 -and $overview.totalOrders -eq 3) 'Delivered, pending and cancelled order values correctly classified'
    Check ($overview.totalExpenses -eq 125 -and $overview.netContribution -eq 375 -and $overview.contributionMarginPercent -eq 75) 'Actual sales less logged expenses reconciles'
    Check ($analytics.data.productSales[0].quantity -eq 2 -and $analytics.data.productSales[0].totalRevenue -eq 500 -and $analytics.data.crops[0].totalExpenses -eq 125) 'Delivered product quantity and crop cost calculated from database'
    $otherAnalytics=CallApi -Path '/farmer/analytics' -Web $otherWeb
    Check ($otherAnalytics.data.overview.totalRevenue -eq 0 -and @($otherAnalytics.data.expenses).Count -eq 0) 'Farmer analytics isolated from another account'
    $fresh=Login $farmerEmail $farmerPassword 'FARMER' $farmerId
    $durable=CallApi -Path '/farmer/analytics' -Web $fresh
    Check ($durable.data.overview.netContribution -eq 375 -and $durable.data.expenses[0].id -eq $expenseId) 'Expense and analytics survive fresh login'
    CallApi -Path "/farmer/crops/$cropId" -Method DELETE -Web $farmerWeb | Out-Null
    Check ((DbRead "SELECT count(*) FROM farmer_expenses WHERE id='$expenseId' AND crop_id IS NULL AND amount=125;") -eq '1') 'Crop deletion preserves expense history'
    $after=CallApi -Path '/farmer/analytics' -Web $farmerWeb
    Check (@($after.data.crops).Count -eq 0 -and $after.data.overview.totalExpenses -eq 125 -and $after.data.expenses[0].cropName -eq "$productName Crop") 'Removed crop expense remains in total and ledger'
    CallApi -Path "/farmer/expenses/$expenseId" -Method DELETE -Web $farmerWeb | Out-Null
    Check ((DbRead "SELECT count(*) FROM farmer_expenses WHERE id='$expenseId';") -eq '0') 'Owner can correct ledger by removing expense'
    CallApi -Path "/admin/market-prices/$rateId" -Method DELETE -Web $adminWeb | Out-Null
    Check ((DbRead "SELECT count(*) FROM market_rate_observations WHERE rate_id='$rateId';") -eq '0') 'Rate deletion cascades to observations'
    $completed=$true
} finally {
    if($mayCleanup){
        foreach($web in @($farmerWeb,$otherWeb,$buyerWeb,$adminWeb,$fresh)){
            if($web){try{CallApi -Path '/auth/logout' -Method POST -Web $web | Out-Null}catch{}}
        }
        try{
            $buyerFilter="SELECT id FROM users WHERE email='$buyerEmail' AND first_name='AnalyticsSmoke' AND last_name='$run'"
            $sellerFilter="SELECT id FROM users WHERE email IN ('$farmerEmail','$otherEmail') AND first_name='AnalyticsSmoke' AND last_name='$run'"
            $adminFilter="SELECT id FROM users WHERE email='$adminEmail' AND first_name='AnalyticsSmoke' AND last_name='$run'"
            DbRead "BEGIN; DELETE FROM market_rates WHERE crop_name='$marketName' AND EXISTS(SELECT 1 FROM market_rate_observations o WHERE o.rate_id=market_rates.id AND o.recorded_by IN ($adminFilter)); DELETE FROM farmer_expenses WHERE farmer_id IN ($sellerFilter); DELETE FROM orders WHERE buyer_id IN ($buyerFilter) AND farmer_id IN ($sellerFilter); DELETE FROM products WHERE farm_id IN (SELECT id FROM farms WHERE farmer_id IN ($sellerFilter) AND name='$farmName') AND name='$productName'; DELETE FROM farms WHERE name='$farmName' AND farmer_id IN ($sellerFilter); UPDATE users SET role='BUYER',updated_at=now(),version=version+1 WHERE id IN ($adminFilter) AND role='ADMIN'; DELETE FROM users WHERE email IN ('$farmerEmail','$otherEmail','$buyerEmail','$adminEmail') AND first_name='AnalyticsSmoke' AND last_name='$run'; COMMIT;" | Out-Null
            Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$farmerEmail','$otherEmail','$buyerEmail','$adminEmail');") -eq '0') 'Disposable analytics accounts and fixtures removed'
            Check ((DbRead "SELECT count(*) FROM market_rates WHERE crop_name='$marketName';") -eq '0') 'Disposable market reference removed'
        }catch{$cleanupOK=$false;Write-Warning "Fixture cleanup incomplete; inspect only smoke.analytics accounts ending in $run@example.invalid"}
        try{
            DbRead "DELETE FROM categories WHERE name='$name' AND description='Disposable analytics smoke test';" | Out-Null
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
Write-Host 'RESULT: PASS - Live Market Rates and Farmer Analytics, actual order values, expense retention and cleanup' -ForegroundColor Green
