# Run only against your own local PostgreSQL dev database after Phase 05.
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
$name = "AgriLink Review Category $run"
$renamed = "$name Updated"
$productName = "AgriLink Review Product $run"
$farmName = "AgriLink Review Farm $run"
$farmerEmail = "smoke.review.farmer.$run@example.invalid"
$adminEmail = "smoke.review.admin.$run@example.invalid"
$buyerEmail = "smoke.review.buyer.$run@example.invalid"
$otherEmail = "smoke.review.other.$run@example.invalid"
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
        firstName = 'ReviewSmoke'; lastName = $run; email = $Email; password = $Password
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
    $log = Join-Path $env:TEMP ('AgriLink-review-' + $run)
    Write-Host 'Starting temporary local backend...'
    $started = Start-Process -FilePath $env:ComSpec -ArgumentList '/d /c mvn -f backend/pom.xml spring-boot:run' `
        -WorkingDirectory (Get-Location).Path -RedirectStandardOutput "$log.out" -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
    $deadline = (Get-Date).AddSeconds(180)
    while (-not (Health)) {
        if ($started.HasExited -or (Get-Date) -gt $deadline) { throw "Backend startup failed. Log: $log.out" }
        Start-Sleep -Seconds 3
    }
    Check (Health) 'Live backend and PostgreSQL health'
    Check ((DbRead "SELECT count(*) FROM flyway_schema_history WHERE version='8' AND success;") -eq '1') 'Flyway V8 migration'
    Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$farmerEmail','$adminEmail','$buyerEmail','$otherEmail');") -eq '0') 'Unique test account identities'
    Check ((DbRead "SELECT count(*) FROM categories WHERE name IN ('$name','$renamed');") -eq '0') 'Unique test category name'
    $mayCleanup = $true
    $farmerId = NewAccount $farmerEmail $farmerPassword 'FARMER'
    $adminId = NewAccount $adminEmail $adminPassword 'BUYER'
    $buyerId = NewAccount $buyerEmail $buyerPassword 'BUYER'
    $otherId = NewAccount $otherEmail $otherPassword 'BUYER'
    # Local developer fixture setup only: public ADMIN registration remains prohibited.
    # Promote exactly the newly registered UUID/email/name tuple, never an existing user.
    $promotion = DbRead "UPDATE users SET role='ADMIN', updated_at=now(), version=version+1 WHERE id='$adminId' AND email='$adminEmail' AND first_name='ReviewSmoke' AND last_name='$run' AND role='BUYER' RETURNING id;"
    Check ($promotion -eq $adminId) 'Temporary local test administrator provisioned'
    $farmerWeb = Login $farmerEmail $farmerPassword 'FARMER' $farmerId
    $adminWeb = Login $adminEmail $adminPassword 'ADMIN' $adminId
    $buyerWeb = Login $buyerEmail $buyerPassword 'BUYER' $buyerId
    $otherWeb = Login $otherEmail $otherPassword 'BUYER' $otherId

    $cat=CallApi -Path '/admin/categories' -Method POST -Web $adminWeb -Body @{name=$name;description='Disposable review smoke test';iconName='Leaf'}
    $categoryId=[Guid]::Parse([string]$cat.data.id).ToString()
    $farm=CallApi -Path '/farmer/farms' -Method POST -Web $farmerWeb -Body @{name=$farmName;description='Disposable review test';district='Kandy';city='Kandy';address='Street';landSize=1;landSizeUnit='Acres'}
    $farmId=[Guid]::Parse([string]$farm.data.id).ToString()
    $product=CallApi -Path '/farmer/products' -Method POST -Web $farmerWeb -Body @{name=$productName;description='Disposable review test';category=$name;farmId=$farmId;price=250;availableQuantity=10;unit='kg'}
    $productAId=[Guid]::Parse([string]$product.data.id).ToString()
    $reviewPath="/buyer/products/$productAId/review"
    $publicWeb=New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $public=CallApi -Path "/products/$productAId/reviews" -Web $publicWeb
    Check (@($public.data).Count -eq 0) 'Public reviews initially empty'
    ExpectStatus 403 'Farmer cannot save buyer favorites' { CallApi -Path "/buyer/favorites/$productAId" -Method PUT -Web $farmerWeb }
    for($i=0;$i -lt 2;$i++){CallApi -Path "/buyer/favorites/$productAId" -Method PUT -Web $buyerWeb | Out-Null}
    Check ((DbRead "SELECT count(*) FROM product_favorites WHERE product_id='$productAId' AND buyer_id='$buyerId';") -eq '1') 'Favorite persisted; repeated save is idempotent'
    $mine=CallApi -Path '/buyer/favorites' -Web $buyerWeb
    $foreign=CallApi -Path '/buyer/favorites' -Web $otherWeb
    Check ($mine.data -contains $productAId -and @($foreign.data).Count -eq 0) 'Favorite list account-scoped'
    CallApi -Path "/buyer/favorites/$productAId" -Method DELETE -Web $otherWeb | Out-Null
    Check ((DbRead "SELECT count(*) FROM product_favorites WHERE buyer_id='$buyerId' AND product_id='$productAId';") -eq '1') 'Another buyer cannot remove your favorite'
    $reviewInput=@{rating=4;comment='Fresh beans';userId=$otherId;userName='Forged';verifiedPurchase=$false}
    ExpectStatus 403 'Unverified purchase review rejected' { CallApi -Path $reviewPath -Method POST -Web $buyerWeb -Body $reviewInput }
    $eligible=CallApi -Path $reviewPath -Web $buyerWeb
    Check (-not $eligible.data.eligible) 'Eligibility initially false'
    $checkout=@{requestId=[Guid]::NewGuid().ToString();deliveryName='Smoke Buyer';phone='+94 77 123 4567';district='Colombo';address='Disposable delivery';items=@(@{productId=$productAId;quantity=1;expectedPrice=250;expectedUnit='kg'})}
    $placed=CallApi -Path '/buyer/orders' -Method POST -Web $buyerWeb -Body $checkout
    $orderId=[Guid]::Parse([string]$placed.data[0].id).ToString()
    ExpectStatus 403 'Pending order does not qualify' { CallApi -Path $reviewPath -Method POST -Web $buyerWeb -Body $reviewInput }
    foreach($state in @('CONFIRMED','PROCESSING','READY_FOR_DELIVERY','DELIVERED')){
        $updated=CallApi -Path "/farmer/orders/$orderId/status" -Method PATCH -Web $farmerWeb -Body @{status=$state}
        Check ($updated.data.status -eq $state) "Order advances to $state"
    }
    $eligible=CallApi -Path $reviewPath -Web $buyerWeb
    Check ($eligible.data.eligible) 'Delivered order grants review eligibility'
    ExpectStatus 403 'Other buyer cannot use your delivered order' { CallApi -Path $reviewPath -Method POST -Web $otherWeb -Body $reviewInput }
    ExpectStatus 400 'Fractional rating rejected' { CallApi -Path $reviewPath -Method POST -Web $buyerWeb -Body @{rating=1.5;comment='Invalid'} }
    $review=CallApi -Path $reviewPath -Method POST -Web $buyerWeb -Body $reviewInput
    $reviewId=[Guid]::Parse([string]$review.data.id).ToString()
    Check ($review.data.verifiedPurchase -eq $true -and $review.data.userName -ne 'Forged') 'Server-derived reviewer identity and verified purchase'
    Check ((DbRead "SELECT count(*) FROM product_reviews r JOIN order_items i ON i.id=r.purchase_item_id JOIN orders o ON i.order_id=o.id WHERE r.id='$reviewId' AND r.buyer_id='$buyerId' AND r.product_id='$productAId' AND o.id='$orderId' AND o.status='DELIVERED';") -eq '1') 'Review and delivered purchase proof persisted'
    ExpectStatus 409 'Duplicate review blocked' { CallApi -Path $reviewPath -Method POST -Web $buyerWeb -Body $reviewInput }
    ExpectStatus 404 'Other buyer cannot edit review' { CallApi -Path $reviewPath -Method PATCH -Web $otherWeb -Body @{rating=1;comment='Spoof'} }
    ExpectStatus 404 'Other buyer cannot delete review' { CallApi -Path $reviewPath -Method DELETE -Web $otherWeb }
    $catalog=CallApi -Path "/products/$productAId" -Web $publicWeb
    Check ($catalog.data.rating -eq 4 -and $catalog.data.reviewCount -eq 1) 'Database-derived average rating and review count'
    $updated=CallApi -Path $reviewPath -Method PATCH -Web $buyerWeb -Body @{rating=5;comment='Updated review'}
    Check ($updated.data.rating -eq 5 -and $updated.data.id -eq $reviewId) 'Own review can be edited'
    $catalog=CallApi -Path "/products/$productAId" -Web $publicWeb
    Check ($catalog.data.rating -eq 5 -and $catalog.data.reviewCount -eq 1) 'Rating recalculates after review edit'
    $fresh=Login $buyerEmail $buyerPassword 'BUYER' $buyerId
    $freshFavs=CallApi -Path '/buyer/favorites' -Web $fresh
    $freshReview=CallApi -Path $reviewPath -Web $fresh
    Check ($freshFavs.data -contains $productAId -and $freshReview.data.review.id -eq $reviewId) 'Favorites and review survive fresh login'
    $public=CallApi -Path "/products/$productAId/reviews" -Web $publicWeb
    Check (@($public.data).Count -eq 1 -and $public.data[0].comment -eq 'Updated review' -and -not $public.data[0].PSObject.Properties['buyerId']) 'Public review omits private buyer ID'
    ExpectStatus 403 'Buyer cannot use admin moderation' { CallApi -Path "/admin/reviews/$reviewId" -Method DELETE -Web $buyerWeb }
    CallApi -Path "/admin/reviews/$reviewId" -Method DELETE -Web $adminWeb | Out-Null
    $catalog=CallApi -Path "/products/$productAId" -Web $publicWeb
    Check ($catalog.data.reviewCount -eq 0 -and $null -eq $catalog.data.rating) 'Admin removal resets rating to unrated'
    CallApi -Path $reviewPath -Method POST -Web $buyerWeb -Body $reviewInput | Out-Null
    CallApi -Path $reviewPath -Method DELETE -Web $buyerWeb | Out-Null
    Check ((DbRead "SELECT count(*) FROM product_reviews WHERE product_id='$productAId';") -eq '0') 'Owner review deletion removes database row'
    CallApi -Path "/admin/products/$productAId" -Method PATCH -Web $adminWeb -Body @{status='ARCHIVED'} | Out-Null
    $hidden=CallApi -Path '/buyer/favorites' -Web $buyerWeb
    Check (@($hidden.data).Count -eq 0) 'Hidden listing excluded from favorites'
    ExpectStatus 404 'Hidden listing public reviews blocked' { CallApi -Path "/products/$productAId/reviews" -Web $publicWeb }
    for($i=0;$i -lt 2;$i++){CallApi -Path "/buyer/favorites/$productAId" -Method DELETE -Web $buyerWeb | Out-Null}
    Check ((DbRead "SELECT count(*) FROM product_favorites WHERE product_id='$productAId';") -eq '0') 'Favorite removal is idempotent even when product hidden'
    $disposable=CallApi -Path '/farmer/products' -Method POST -Web $farmerWeb -Body @{name="$productName Unpurchased";description='Disposable review test';category=$name;farmId=$farmId;price=100;availableQuantity=4;unit='kg'}
    $disposableId=[Guid]::Parse([string]$disposable.data.id).ToString()
    CallApi -Path "/buyer/favorites/$disposableId" -Method PUT -Web $buyerWeb | Out-Null
    CallApi -Path "/farmer/products/$disposableId" -Method DELETE -Web $farmerWeb | Out-Null
    Check ((DbRead "SELECT count(*) FROM product_favorites WHERE product_id='$disposableId';") -eq '0') 'Product deletion cascades to favorites'
    $completed=$true
} finally {
    if($mayCleanup){
        foreach($web in @($farmerWeb,$otherWeb,$buyerWeb,$adminWeb,$fresh)){
            if($web){try{CallApi -Path '/auth/logout' -Method POST -Web $web | Out-Null}catch{}}
        }
        try{
            # Restrict every delete to unique fixture accounts, products and farms.
            DbRead "UPDATE users SET role='BUYER',updated_at=now(),version=version+1 WHERE email='$adminEmail' AND first_name='ReviewSmoke' AND last_name='$run' AND role='ADMIN';" | Out-Null
            $buyerFilter="SELECT id FROM users WHERE email IN ('$buyerEmail','$otherEmail') AND first_name='ReviewSmoke' AND last_name='$run'"
            $sellerFilter="SELECT id FROM users WHERE email='$farmerEmail' AND first_name='ReviewSmoke' AND last_name='$run'"
            $productFilter="SELECT p.id FROM products p JOIN farms f ON f.id=p.farm_id WHERE f.farmer_id IN ($sellerFilter) AND f.name='$farmName' AND p.name IN ('$productName','$productName Unpurchased')"
            DbRead "BEGIN; DELETE FROM product_reviews WHERE buyer_id IN ($buyerFilter) AND product_id IN ($productFilter); DELETE FROM product_favorites WHERE buyer_id IN ($buyerFilter) AND product_id IN ($productFilter); DELETE FROM orders WHERE buyer_id IN ($buyerFilter) AND farmer_id IN ($sellerFilter); DELETE FROM products WHERE id IN ($productFilter); DELETE FROM farms WHERE name='$farmName' AND farmer_id IN ($sellerFilter); DELETE FROM users WHERE email IN ('$farmerEmail','$otherEmail','$buyerEmail','$adminEmail') AND first_name='ReviewSmoke' AND last_name='$run'; COMMIT;" | Out-Null
            Check ((DbRead "SELECT count(*) FROM users WHERE email IN ('$farmerEmail','$otherEmail','$buyerEmail','$adminEmail');") -eq '0') 'Disposable accounts and engagement fixtures removed'
        }catch{$cleanupOK=$false;Write-Warning "Fixture cleanup incomplete; inspect only smoke.review accounts ending in $run@example.invalid"}
        try{
            DbRead "DELETE FROM categories WHERE name='$name' AND description='Disposable review smoke test';" | Out-Null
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
Write-Host 'RESULT: PASS - Live Reviews and Favorites API, verified purchases, rating and cleanup' -ForegroundColor Green
