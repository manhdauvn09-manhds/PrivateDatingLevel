# =============================================================================
# build-prod.ps1 - Build PLD production Docker images from local Windows PC
# =============================================================================
# Usage (from anywhere; script auto-cd to repo root):
#   powershell -ExecutionPolicy Bypass -File .\scripts\build-prod.ps1
#
# Flags:
#   -NoCache         Force rebuild from scratch (skip layer cache)
#   -SkipValidate    Skip `docker compose config` validation
#   -Service <name>  Build only one service (e.g. -Service web)
#   -Tag <name>      Image tag suffix (default: prod)
# =============================================================================

#Requires -Version 5.1

[CmdletBinding()]
param(
    [string]$ComposeFile = "src/docker-compose.prod.yml",
    [string]$EnvFile     = "src/.env.prod",
    [string]$Tag         = "prod",
    [string]$Service     = "",
    [switch]$NoCache,
    [switch]$SkipValidate
)

$ErrorActionPreference = "Stop"

# Auto-cd to repo root (so relative paths work from any caller dir).
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

# Force UTF-8 output so non-ASCII (if any) renders correctly.
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# --- Helpers ----------------------------------------------------------------
function Write-Step {
    param([string]$Msg)
    Write-Host ""
    Write-Host "[STEP] $Msg" -ForegroundColor Cyan
}
function Write-Ok   { param([string]$Msg) Write-Host "  [OK]   $Msg" -ForegroundColor Green }
function Write-Warn { param([string]$Msg) Write-Host "  [WARN] $Msg" -ForegroundColor Yellow }
function Write-Err  { param([string]$Msg) Write-Host "  [FAIL] $Msg" -ForegroundColor Red }

function Test-Cmd {
    param([string]$Name)
    return [bool](Get-Command $Name -ErrorAction SilentlyContinue)
}

$totalSw = [System.Diagnostics.Stopwatch]::StartNew()
$startTime = Get-Date

Write-Host ""
Write-Host "===================================================================" -ForegroundColor White
Write-Host " PLD Production Build - $($startTime.ToString('yyyy-MM-dd HH:mm:ss'))" -ForegroundColor White
Write-Host "===================================================================" -ForegroundColor White
Write-Host " repo: $repoRoot" -ForegroundColor DarkGray

# --- Step 1: Prerequisites --------------------------------------------------
Write-Step "Step 1/6 - Checking prerequisites"

if (-not (Test-Cmd "docker")) {
    Write-Err "Docker CLI not found. Install Docker Desktop first."
    exit 1
}
Write-Ok "docker CLI found"

try {
    $dockerVersion = (docker version --format "{{.Server.Version}}" 2>&1) -join ""
    if ($LASTEXITCODE -ne 0) { throw "Docker daemon not responding" }
    Write-Ok "Docker daemon running (v$dockerVersion)"
} catch {
    Write-Err "Docker Desktop is not running. Start it from the Start menu."
    exit 1
}

# Detect compose plugin vs legacy docker-compose
$composeIsPlugin = $false
& docker compose version 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) {
    $composeIsPlugin = $true
    Write-Ok "Compose plugin available (docker compose)"
} elseif (Test-Cmd "docker-compose") {
    Write-Ok "Legacy docker-compose available"
} else {
    Write-Err "Neither 'docker compose' nor 'docker-compose' available."
    exit 1
}

function Invoke-Compose {
    param([string[]]$Args)
    if ($composeIsPlugin) {
        & docker compose @Args
    } else {
        & docker-compose @Args
    }
    return $LASTEXITCODE
}

# --- Step 2: File presence --------------------------------------------------
Write-Step "Step 2/6 - Verifying config files"

if (-not (Test-Path $ComposeFile)) {
    Write-Err "Compose file not found: $ComposeFile"
    Write-Host "    Run this script from the repo root." -ForegroundColor DarkYellow
    exit 1
}
Write-Ok "Found: $ComposeFile"

if (-not (Test-Path $EnvFile)) {
    Write-Warn "Env file not found: $EnvFile"
    Write-Host "    Build will succeed, but you need $EnvFile before deploy." -ForegroundColor DarkYellow
    Write-Host "    Copy template: Copy-Item src/.env.prod.example $EnvFile" -ForegroundColor DarkYellow
} else {
    $envSize = (Get-Item $EnvFile).Length
    Write-Ok "Found: $EnvFile ($envSize bytes)"

    $changeMeCount = (Select-String -Path $EnvFile -Pattern "CHANGE_ME" -SimpleMatch -ErrorAction SilentlyContinue | Measure-Object).Count
    if ($changeMeCount -gt 0) {
        Write-Warn "$changeMeCount placeholder(s) (CHANGE_ME) still in $EnvFile -- replace before deploy!"
    }
}

# --- Step 3: Validate compose -----------------------------------------------
if (-not $SkipValidate) {
    Write-Step "Step 3/6 - Validating compose config"
    $validateArgs = @("-f", $ComposeFile)
    if (Test-Path $EnvFile) {
        $validateArgs += @("--env-file", $EnvFile)
    }
    $validateArgs += @("config", "--quiet")

    Invoke-Compose $validateArgs 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Err "Compose validation failed. Re-run with -SkipValidate to bypass (not recommended)."
        Invoke-Compose $validateArgs 2>&1 | Write-Host
        exit 1
    }
    Write-Ok "Compose config valid"
} else {
    Write-Step "Step 3/6 - Validation SKIPPED (-SkipValidate)"
}

# --- Step 4: Build services -------------------------------------------------
Write-Step "Step 4/6 - Building images"

$buildableServices = @("web", "auth-svc", "identity-svc", "profile-svc", "matching-svc", "room-svc", "admin-svc")

if ($Service -ne "") {
    if ($buildableServices -notcontains $Service) {
        Write-Err "Unknown service: $Service. Buildable: $($buildableServices -join ', ')"
        exit 1
    }
    $buildableServices = @($Service)
    Write-Host "  -> Single-service build: $Service" -ForegroundColor DarkCyan
}

$buildResults = @()
$buildStart = Get-Date

foreach ($svc in $buildableServices) {
    $svcStart = Get-Date
    Write-Host ""
    Write-Host "  -> Building $svc..." -ForegroundColor White

    $buildArgs = @("-f", $ComposeFile)
    if (Test-Path $EnvFile) {
        $buildArgs += @("--env-file", $EnvFile)
    }
    $buildArgs += @("build")
    if ($NoCache) { $buildArgs += "--no-cache" }
    $buildArgs += @("--progress", "plain", $svc)

    Invoke-Compose $buildArgs
    $exit = $LASTEXITCODE
    $svcElapsed = (Get-Date) - $svcStart

    if ($exit -eq 0) {
        Write-Ok "$svc built in $($svcElapsed.ToString('mm\:ss'))"
        $buildResults += [PSCustomObject]@{
            Service = $svc
            Status  = "OK"
            Time    = $svcElapsed.ToString("mm\:ss")
        }
    } else {
        Write-Err "$svc FAILED (exit $exit) after $($svcElapsed.ToString('mm\:ss'))"
        $buildResults += [PSCustomObject]@{
            Service = $svc
            Status  = "FAIL"
            Time    = $svcElapsed.ToString("mm\:ss")
        }
    }
}

$buildElapsed = (Get-Date) - $buildStart

# --- Step 5: Inspect images -------------------------------------------------
Write-Step "Step 5/6 - Final image sizes"

$imageList = @()
foreach ($svc in $buildableServices) {
    $imageName = "pld/${svc}:${Tag}"
    $sizeRaw = docker image inspect $imageName --format "{{.Size}}" 2>$null
    if ($LASTEXITCODE -eq 0 -and $sizeRaw) {
        $sizeMB = [math]::Round([int64]$sizeRaw / 1MB, 1)
        $imageList += [PSCustomObject]@{
            Image     = $imageName
            SizeMB    = $sizeMB
        }
    }
}
if ($imageList.Count -gt 0) {
    $imageList | Format-Table -AutoSize | Out-String | Write-Host
} else {
    Write-Warn "No images inspected -- build may have failed or images not tagged with :$Tag"
}

# --- Step 6: Summary --------------------------------------------------------
Write-Step "Step 6/6 - Summary"

$totalSw.Stop()
$okCount = ($buildResults | Where-Object Status -eq "OK").Count
$failCount = ($buildResults | Where-Object Status -eq "FAIL").Count

Write-Host ""
Write-Host "  Total elapsed:  $($totalSw.Elapsed.ToString('mm\:ss'))" -ForegroundColor White
Write-Host "  Build elapsed:  $($buildElapsed.ToString('mm\:ss'))" -ForegroundColor White
Write-Host "  OK:    $okCount" -ForegroundColor Green
if ($failCount -gt 0) {
    Write-Host "  FAIL:  $failCount" -ForegroundColor Red
} else {
    Write-Host "  FAIL:  0" -ForegroundColor DarkGray
}
Write-Host ""

$buildResults | Format-Table -AutoSize | Out-String | Write-Host

Write-Host "===================================================================" -ForegroundColor White

if ($failCount -eq 0) {
    Write-Host " [OK] BUILD SUCCEEDED -- ready to deploy" -ForegroundColor Green
    Write-Host "===================================================================" -ForegroundColor White
    Write-Host ""
    Write-Host "Next steps:" -ForegroundColor White
    Write-Host "  1. Transfer images:     .\scripts\deploy-prod.ps1 -Server 77.42.35.9" -ForegroundColor DarkGray
    Write-Host "  2. Or push to registry: docker push pld/web:prod (after docker login)" -ForegroundColor DarkGray
    Write-Host "  3. Or smoke test local: docker compose -f $ComposeFile up -d" -ForegroundColor DarkGray
    Write-Host ""
    exit 0
} else {
    Write-Host " [FAIL] BUILD FAILED -- $failCount service(s) did not build" -ForegroundColor Red
    Write-Host "===================================================================" -ForegroundColor White
    Write-Host ""
    Write-Host "Re-run failed service(s) with verbose output:" -ForegroundColor White
    $failed = $buildResults | Where-Object Status -eq "FAIL"
    foreach ($f in $failed) {
        $svcName = $f.Service
        Write-Host "  .\scripts\build-prod.ps1 -Service $svcName -NoCache" -ForegroundColor DarkGray
    }
    Write-Host ""
    exit 1
}
