param()

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$templatePath = Join-Path $repoRoot '.env.example'
$envPath = Join-Path $repoRoot '.env'

if (-not (Test-Path -LiteralPath $templatePath)) {
    throw 'Root .env.example was not found.'
}
if (-not (Test-Path -LiteralPath $envPath)) {
    Copy-Item -LiteralPath $templatePath -Destination $envPath
}

$content = [System.IO.File]::ReadAllText($envPath)

function Get-EnvValue([string]$Name) {
    $pattern = '(?m)^' + [regex]::Escape($Name) + '=(.*)$'
    $match = [regex]::Match($script:content, $pattern)
    if (-not $match.Success) { return '' }
    return $match.Groups[1].Value.Trim()
}

function Set-EnvValue([string]$Name, [string]$Value) {
    $pattern = '(?m)^' + [regex]::Escape($Name) + '=.*$'
    $match = [regex]::Match($script:content, $pattern)
    $line = $Name + '=' + $Value
    if ($match.Success) {
        $script:content = $script:content.Substring(0, $match.Index) + $line + $script:content.Substring($match.Index + $match.Length)
    } else {
        $script:content = $script:content.TrimEnd() + [Environment]::NewLine + $line + [Environment]::NewLine
    }
}

function New-RandomBytes([int]$Count) {
    $bytes = New-Object byte[] $Count
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return ,$bytes
}

function New-RandomHex([int]$Count) {
    return [BitConverter]::ToString((New-RandomBytes $Count)).Replace('-', '').ToLowerInvariant()
}

function Test-Base64Key([string]$Value) {
    if ([string]::IsNullOrWhiteSpace($Value)) { return $false }
    try {
        $bytes = [Convert]::FromBase64String($Value)
        return $bytes.Length -eq 32 -and [Convert]::ToBase64String($bytes) -ceq $Value
    } catch {
        return $false
    }
}

$regenerated = New-Object 'System.Collections.Generic.List[string]'
$base64Keys = @(
    'CSRF_HMAC_KEY',
    'RATE_LIMIT_HMAC_KEY',
    'PUBLIC_ACCESS_TOKEN_HMAC_KEY',
    'MFA_ENCRYPTION_KEY_V1',
    'IDENTITY_DELIVERY_ENCRYPTION_KEY_V1'
)
foreach ($name in $base64Keys) {
    $value = Get-EnvValue $name
    if (-not (Test-Base64Key $value)) {
        Set-EnvValue $name ([Convert]::ToBase64String((New-RandomBytes 32)))
        $regenerated.Add($name)
    }
}

$storageSigningKey = Get-EnvValue 'MEDIA_STORAGE_SIGNING_KEY'
if ([System.Text.Encoding]::UTF8.GetByteCount($storageSigningKey) -lt 32) {
    Set-EnvValue 'MEDIA_STORAGE_SIGNING_KEY' (New-RandomHex 32)
    $regenerated.Add('MEDIA_STORAGE_SIGNING_KEY')
}

$dbPassword = Get-EnvValue 'POSTGRES_PASSWORD'
$databasePasswordGenerated = $false
if ([string]::IsNullOrWhiteSpace($dbPassword) -or $dbPassword -eq 'change_me_local_only') {
    $dbPassword = New-RandomHex 32
    Set-EnvValue 'POSTGRES_PASSWORD' $dbPassword
    $databasePasswordGenerated = $true
    $regenerated.Add('POSTGRES_PASSWORD')
}

$dbUser = Get-EnvValue 'POSTGRES_USER'
$dbName = Get-EnvValue 'POSTGRES_DB'
if ([string]::IsNullOrWhiteSpace($dbUser)) { $dbUser = 'zirocraft'; Set-EnvValue 'POSTGRES_USER' $dbUser }
if ([string]::IsNullOrWhiteSpace($dbName)) { $dbName = 'zirocraft_travel'; Set-EnvValue 'POSTGRES_DB' $dbName }

$databaseUrl = Get-EnvValue 'DATABASE_URL'
if ($databaseUrl -match '^postgres(?:ql)?://[^/]+@(localhost|127\.0\.0\.1)(?::(\d+))?/') {
    $configuredPort = if ($Matches[2]) { [int]$Matches[2] } else { 5432 }
    if ($configuredPort -ne 5433) {
        Write-Warning "DATABASE_URL uses local port $configuredPort, while docker-compose.override.yml exposes PostgreSQL on host port 5433. DATABASE_URL was preserved; update it manually only if you intend to use the Compose PostgreSQL service."
    }
    if ($databasePasswordGenerated) {
        $databaseUri = [UriBuilder]::new($databaseUrl)
        $urlPassword = [Uri]::UnescapeDataString($databaseUri.Password)
        if ($urlPassword -eq 'change_me_local_only') {
            $databaseUri.Password = $dbPassword
            Set-EnvValue 'DATABASE_URL' $databaseUri.Uri.AbsoluteUri
        } else {
            Write-Warning 'POSTGRES_PASSWORD was generated, but DATABASE_URL did not contain the template password. DATABASE_URL was preserved; check the local PostgreSQL credentials before connecting.'
        }
    }
}

$mediaAdapter = Get-EnvValue 'MEDIA_STORAGE_ADAPTER'
if ($mediaAdapter -eq 'local') {
    $root = Get-EnvValue 'MEDIA_STORAGE_ROOT'
    $baseUrl = Get-EnvValue 'MEDIA_STORAGE_PUBLIC_BASE_URL'
    $variantDb = Get-EnvValue 'MEDIA_VARIANT_DATABASE_URL'
    $deliveryDb = Get-EnvValue 'MEDIA_DELIVERY_DATABASE_URL'
    $publicReadDb = Get-EnvValue 'MEDIA_PUBLIC_READ_DATABASE_URL'
    $cleanupDb = Get-EnvValue 'MEDIA_CLEANUP_DATABASE_URL'
    $scannerDb = Get-EnvValue 'MEDIA_SCANNER_DATABASE_URL'
    $scannerAdapter = Get-EnvValue 'MEDIA_SCANNER_ADAPTER'
    $scannerGatewayUrl = Get-EnvValue 'MEDIA_SCANNER_GATEWAY_URL'
    $scannerGatewayKey = Get-EnvValue 'MEDIA_SCANNER_GATEWAY_API_KEY'
    $signingKey = Get-EnvValue 'MEDIA_STORAGE_SIGNING_KEY'
    $absoluteRoot = $false
    if (-not [string]::IsNullOrWhiteSpace($root)) { $absoluteRoot = [System.IO.Path]::IsPathRooted($root) }
    $httpsBase = $false
    try { $httpsBase = ([uri]$baseUrl).Scheme -eq 'https' } catch { $httpsBase = $false }
    $scannerReady = $false
    if ($scannerAdapter -eq 'clamav' -and $scannerDb -and -not $scannerGatewayUrl -and -not $scannerGatewayKey) {
        $scannerReady = $true
    }
    if ($scannerAdapter -eq 'http' -and $scannerDb -and $scannerGatewayUrl -and $scannerGatewayKey) {
        $scannerReady = $true
    }
    if (-not $absoluteRoot -or -not $httpsBase -or -not $variantDb -or -not $deliveryDb -or -not $publicReadDb -or -not $cleanupDb -or
        [System.Text.Encoding]::UTF8.GetByteCount($signingKey) -lt 32 -or -not $scannerReady) {
        Set-EnvValue 'MEDIA_STORAGE_ADAPTER' ''
        Set-EnvValue 'MEDIA_STORAGE_ROOT' ''
        Set-EnvValue 'MEDIA_SCANNER_ADAPTER' ''
        $regenerated.Add('local media runtime (paused until storage, scanner, and worker database identities are provisioned)')
    }
}

$scannerAdapter = Get-EnvValue 'MEDIA_SCANNER_ADAPTER'
$scannerDb = Get-EnvValue 'MEDIA_SCANNER_DATABASE_URL'
$scannerGatewayUrl = Get-EnvValue 'MEDIA_SCANNER_GATEWAY_URL'
$scannerGatewayKey = Get-EnvValue 'MEDIA_SCANNER_GATEWAY_API_KEY'
$mediaAdapter = Get-EnvValue 'MEDIA_STORAGE_ADAPTER'
if (($scannerAdapter -eq 'clamav' -and ($mediaAdapter -ne 'local' -or -not $scannerDb)) -or
    ($scannerAdapter -eq 'http' -and (-not $scannerDb -or -not $scannerGatewayUrl -or -not $scannerGatewayKey))) {
    Set-EnvValue 'MEDIA_SCANNER_ADAPTER' ''
    $regenerated.Add('MEDIA_SCANNER_ADAPTER (paused; scanner configuration is incomplete)')
}

$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
[System.IO.File]::WriteAllText($envPath, $content, $utf8NoBom)

Write-Host 'Local .env prepared. Secret values were not displayed.'
if ($regenerated.Count -gt 0) {
    Write-Host ('Generated or corrected: ' + ($regenerated -join ', '))
} else {
    Write-Host 'Existing valid keys and database credentials were preserved.'
}
Write-Host 'Media runtime remains paused unless its complete local configuration is provisioned.'
