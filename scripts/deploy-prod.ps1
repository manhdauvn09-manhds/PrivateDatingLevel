# =============================================================================
# deploy-prod.ps1 — Push PLD images to remote VPS (77.42.35.9) and start stack
# =============================================================================
# Two transfer modes:
#   1. Registry  (-Mode registry, requires docker login + REGISTRY env)
#   2. Save/load (-Mode save, default, no registry needed)
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File .\scripts\deploy-prod.ps1
#   powershell -ExecutionPolicy Bypass -File .\scripts\deploy-prod.ps1 -Server 77.42.35.9 -User root
#
# Flags:
#   -Server   <ip>     Target host (default 77.42.35.9)
#   -User     <name>   SSH user (default root)
#   -KeyPath  <path>   SSH private key (default $HOME\.ssh\id_rsa)
#   -Mode     save|registry
#   -RemoteDir <path>  Remote workdir (default /opt/apps/pld)
#   -DryRun           Show commands without executing
# =============================================================================

#Requires -Version 5.1

[CmdletBinding()]
param(
    [string]$Server     = "77.42.35.9",
    [string]$User       = "root",
    [string]$KeyPath    = "$HOME\.ssh\id_rsa",
    [ValidateSet("save","registry")]
    [string]$Mode       = "save",
    [string]$RemoteDir  = "/opt/apps/pld",
    [string]$Tag        = "prod",
    [string]$ComposeFile = "src/docker-compose.prod.yml",
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"

# ─── Auto-cd to repo root ────────────────────────────────────────────────────
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot
Write-Host ""
Write-Host "→ cd $repoRoot" -ForegroundColor DarkGray

function Write-Step {
    param([string]$Msg)
    Write-Host ""
    Write-Host "▶ $Msg" -ForegroundColor Cyan
}
function Write-Ok   { param([string]$Msg) Write-Host "  ✓ $Msg" -ForegroundColor Green }
function Write-Warn { param([string]$Msg) Write-Host "  ⚠ $Msg" -ForegroundColor Yellow }
function Write-Err  { param([string]$Msg) Write-Host "  ✗ $Msg" -ForegroundColor Red }

function Invoke-Ssh {
    param([string]$Cmd)
    $sshArgs = @("-i", $KeyPath, "-o", "StrictHostKeyChecking=accept-new", "${User}@${Server}", $Cmd)
    if ($DryRun) {
        Write-Host "    [DRY] ssh $($sshArgs -join ' ')" -ForegroundColor DarkGray
        return 0
    }
    & ssh @sshArgs
    return $LASTEXITCODE
}

function Invoke-Scp {
    param([string]$LocalPath, [string]$RemotePath)
    $scpArgs = @("-i", $KeyPath, "-o", "StrictHostKeyChecking=accept-new", $LocalPath, "${User}@${Server}:${RemotePath}")
    if ($DryRun) {
        Write-Host "    [DRY] scp $($scpArgs -join ' ')" -ForegroundColor DarkGray
        return 0
    }
    & scp @scpArgs
    return $LASTEXITCODE
}

$totalSw = [System.Diagnostics.Stopwatch]::StartNew()

Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════════════" -ForegroundColor White
Write-Host " PLD Deploy → ${User}@${Server}:${RemoteDir}" -ForegroundColor White
Write-Host "═══════════════════════════════════════════════════════════════════" -ForegroundColor White
if ($DryRun) {
    Write-Host " ⚠ DRY RUN — no changes will be applied" -ForegroundColor Yellow
}

# ─── Step 1: Local checks ───────────────────────────────────────────────────
Write-Step "Step 1/6 — Local prerequisites"

if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) {
    Write-Err "ssh not on PATH. Install OpenSSH client (Windows Settings → Optional Features)."
    exit 1
}
Write-Ok "ssh found"

if (-not (Test-Path $KeyPath)) {
    Write-Err "SSH key not found: $KeyPath"
    Write-Host "    Generate: ssh-keygen -t ed25519 -f $KeyPath" -ForegroundColor DarkYellow
    exit 1
}
Write-Ok "SSH key: $KeyPath"

# ─── Step 2: Remote reachability ────────────────────────────────────────────
Write-Step "Step 2/6 — Probe remote host"
$rc = Invoke-Ssh "echo READY"
if ($rc -ne 0) {
    Write-Err "Cannot ssh to ${User}@${Server}. Check firewall + key auth."
    exit 1
}
Write-Ok "SSH reachable"

# ─── Step 3: Image list ─────────────────────────────────────────────────────
Write-Step "Step 3/6 — Local images"
$services = @("web", "auth-svc", "identity-svc", "profile-svc", "matching-svc", "room-svc", "admin-svc")
$missing = @()
foreach ($svc in $services) {
    $img = "pld/${svc}:${Tag}"
    docker image inspect $img --format "{{.Id}}" 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) {
        $missing += $img
    }
}
if ($missing.Count -gt 0) {
    Write-Err "Missing image(s): $($missing -join ', ')"
    Write-Host "    Build first: .\scripts\build-prod.ps1" -ForegroundColor DarkYellow
    exit 1
}
Write-Ok "All $($services.Count) images present locally"

# ─── Step 4: Transfer images ────────────────────────────────────────────────
Write-Step "Step 4/6 — Transferring images (mode: $Mode)"

if ($Mode -eq "save") {
    $tmpDir = Join-Path $env:TEMP "pld-deploy-$(Get-Date -Format 'yyyyMMddHHmmss')"
    if (-not $DryRun) { New-Item -ItemType Directory -Path $tmpDir | Out-Null }
    Write-Host "  Staging at: $tmpDir" -ForegroundColor DarkGray

    foreach ($svc in $services) {
        $img = "pld/${svc}:${Tag}"
        $tarPath = Join-Path $tmpDir "${svc}.tar"
        $tarGz   = "${tarPath}.gz"
        Write-Host "  → save $img → ${svc}.tar.gz" -ForegroundColor White
        if (-not $DryRun) {
            docker save -o $tarPath $img
            if ($LASTEXITCODE -ne 0) { Write-Err "docker save failed for $img"; exit 1 }
            # Gzip via .NET (avoids needing 7zip)
            $inStream  = [System.IO.File]::OpenRead($tarPath)
            $outStream = [System.IO.File]::Create($tarGz)
            $gz        = New-Object System.IO.Compression.GZipStream($outStream, [System.IO.Compression.CompressionLevel]::Fastest)
            $inStream.CopyTo($gz)
            $gz.Close(); $outStream.Close(); $inStream.Close()
            Remove-Item $tarPath
        }

        Invoke-Ssh "mkdir -p ${RemoteDir}/images" | Out-Null
        $rc = Invoke-Scp $tarGz "${RemoteDir}/images/"
        if ($rc -ne 0) { Write-Err "scp failed for ${svc}.tar.gz"; exit 1 }

        Write-Host "  → loading on remote..." -ForegroundColor White
        $rc = Invoke-Ssh "gunzip -c ${RemoteDir}/images/${svc}.tar.gz | docker load"
        if ($rc -ne 0) { Write-Err "docker load failed for ${svc}"; exit 1 }
        Write-Ok "$svc loaded on remote"
    }

    if (-not $DryRun) { Remove-Item -Recurse -Force $tmpDir }
} else {
    Write-Warn "Registry mode — assumes you've already done 'docker push' for all pld/*:${Tag}"
    Write-Host "    Remote will pull on 'compose up'." -ForegroundColor DarkGray
}

# ─── Step 5: Sync config + start stack ──────────────────────────────────────
Write-Step "Step 5/6 — Sync compose config + restart stack"

# Send the compose file + nginx dir (assumes .env.prod already on server).
Invoke-Ssh "mkdir -p ${RemoteDir}/src/nginx" | Out-Null
Invoke-Scp "src/docker-compose.prod.yml" "${RemoteDir}/src/docker-compose.prod.yml" | Out-Null
Invoke-Scp "src/nginx/nginx.conf" "${RemoteDir}/src/nginx/nginx.conf" | Out-Null
Write-Ok "Config synced"

# Hot-swap app containers (no -v so volumes survive).
$composeUp = "cd ${RemoteDir}/src && docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --no-deps web auth-svc identity-svc profile-svc matching-svc room-svc admin-svc nginx"
$rc = Invoke-Ssh $composeUp
if ($rc -ne 0) {
    Write-Err "Remote 'compose up' failed. Check 'docker compose logs' on server."
    exit 1
}
Write-Ok "Stack restarted"

# ─── Step 6: Smoke check ────────────────────────────────────────────────────
Write-Step "Step 6/6 — Smoke check"

$rc = Invoke-Ssh "cd ${RemoteDir}/src && docker compose -f docker-compose.prod.yml ps --format json | head -100"
if ($rc -ne 0) {
    Write-Warn "Could not query 'ps'; smoke check skipped."
} else {
    Write-Ok "Containers reported (see output above)"
}

$rc = Invoke-Ssh "curl -fsS http://127.0.0.1:18080/healthz 2>&1 | head -5"
if ($rc -ne 0) {
    Write-Warn "Healthz probe failed on remote :18080 — verify nginx + web ready."
} else {
    Write-Ok "Local healthz on remote responds"
}

$totalSw.Stop()
Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════════════" -ForegroundColor White
Write-Host " ✓ DEPLOY COMPLETE — $($totalSw.Elapsed.ToString("mm\:ss")) elapsed" -ForegroundColor Green
Write-Host "═══════════════════════════════════════════════════════════════════" -ForegroundColor White
Write-Host ""
Write-Host " Verify externally:" -ForegroundColor White
Write-Host "   https://privatedatinglevelup.allin1site.com/healthz" -ForegroundColor DarkGray
Write-Host ""
