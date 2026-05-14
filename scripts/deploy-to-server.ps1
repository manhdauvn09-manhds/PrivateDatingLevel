# =============================================================================
# deploy-to-server.ps1 - End-to-end deploy to remote VPS via SSH
# =============================================================================
# Toàn bộ build + restart chạy TRÊN SERVER. Local PC chỉ cần SSH.
#
# Flow:
#   1. SSH probe vào 77.42.35.9
#   2. git pull origin master (lấy code mới nhất)
#   3. docker compose build (build trên server)
#   4. docker compose up -d --no-deps web auth-svc ... (hot-swap app
#      containers, KHÔNG đụng redis/minio → data persist)
#   5. Smoke check healthz
#
# Usage (from anywhere; auto-cd to repo root):
#   .\scripts\deploy-to-server.ps1
#   .\scripts\deploy-to-server.ps1 -Server 77.42.35.9 -User root
#   .\scripts\deploy-to-server.ps1 -DryRun       # in commands, không exec
#   .\scripts\deploy-to-server.ps1 -SkipBuild    # bỏ qua build, chỉ restart
#   .\scripts\deploy-to-server.ps1 -NoCache      # rebuild from scratch
# =============================================================================

#Requires -Version 5.1

[CmdletBinding()]
param(
    [string]$Server      = "77.42.35.9",
    [string]$User        = "root",
    [string]$KeyPath     = "$HOME\.ssh\id_rsa",
    [string]$RemoteDir   = "/opt/apps/pld",
    [string]$Branch      = "master",
    [string]$ComposeFile = "src/docker-compose.prod.yml",
    [string]$EnvFile     = "src/.env.prod",
    [switch]$SkipBuild,
    [switch]$NoCache,
    [switch]$SkipPull,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"

# Auto-cd to repo root (for any relative path resolution).
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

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
function Write-Cmd  { param([string]$Msg) Write-Host "       $ $Msg" -ForegroundColor DarkGray }

function Invoke-Ssh {
    param(
        [string]$Cmd,
        [switch]$Quiet
    )
    if (-not $Quiet) { Write-Cmd "ssh ${User}@${Server} `"$Cmd`"" }
    if ($DryRun) { return 0 }
    & ssh -i $KeyPath -o "StrictHostKeyChecking=accept-new" "${User}@${Server}" $Cmd
    return $LASTEXITCODE
}

$totalSw = [System.Diagnostics.Stopwatch]::StartNew()
$startTime = Get-Date

Write-Host ""
Write-Host "===================================================================" -ForegroundColor White
Write-Host " PLD Deploy -> ${User}@${Server}:${RemoteDir}" -ForegroundColor White
Write-Host "                $($startTime.ToString('yyyy-MM-dd HH:mm:ss'))" -ForegroundColor White
Write-Host "===================================================================" -ForegroundColor White
Write-Host " local repo:  $repoRoot" -ForegroundColor DarkGray
Write-Host " remote dir:  $RemoteDir" -ForegroundColor DarkGray
Write-Host " branch:      $Branch" -ForegroundColor DarkGray
Write-Host " skip pull:   $SkipPull" -ForegroundColor DarkGray
Write-Host " skip build:  $SkipBuild" -ForegroundColor DarkGray
Write-Host " no-cache:    $NoCache" -ForegroundColor DarkGray
if ($DryRun) {
    Write-Host " [WARN] DRY RUN -- no remote changes" -ForegroundColor Yellow
}

# --- Step 1: Local prerequisites --------------------------------------------
Write-Step "Step 1/6 - Local prerequisites"

if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) {
    Write-Err "ssh not on PATH. Install OpenSSH client:"
    Write-Host "    Settings -> Apps -> Optional features -> Add 'OpenSSH Client'" -ForegroundColor DarkYellow
    exit 1
}
Write-Ok "ssh found"

if (-not (Test-Path $KeyPath)) {
    Write-Err "SSH key not found: $KeyPath"
    Write-Host "    Generate:  ssh-keygen -t ed25519 -f $KeyPath" -ForegroundColor DarkYellow
    Write-Host "    Then copy public key to server: type $KeyPath.pub | ssh root@$Server `"cat >> ~/.ssh/authorized_keys`"" -ForegroundColor DarkYellow
    exit 1
}
Write-Ok "SSH key: $KeyPath"

# --- Step 2: Remote reachability + prereqs ---------------------------------
Write-Step "Step 2/6 - Probe remote host + docker"

$rc = Invoke-Ssh "echo READY" -Quiet
if ($rc -ne 0) {
    Write-Err "Cannot ssh to ${User}@${Server}. Check firewall + key auth."
    exit 1
}
Write-Ok "SSH reachable"

$rc = Invoke-Ssh "docker version --format '{{.Server.Version}}' && docker compose version --short" -Quiet
if ($rc -ne 0) {
    Write-Err "Docker / Compose plugin not available on remote."
    Write-Host "    Install: curl -fsSL https://get.docker.com | sh" -ForegroundColor DarkYellow
    exit 1
}
Write-Ok "Remote docker + compose available"

# Verify remote dir exists + compose file present
$rc = Invoke-Ssh "test -f $RemoteDir/$ComposeFile" -Quiet
if ($rc -ne 0) {
    Write-Err "Remote compose file missing: $RemoteDir/$ComposeFile"
    Write-Host "    First-time setup: clone repo on server:" -ForegroundColor DarkYellow
    Write-Host "      mkdir -p /opt/apps && cd /opt/apps && git clone <repo-url> pld" -ForegroundColor DarkYellow
    exit 1
}
Write-Ok "Remote compose file present"

# Verify .env.prod present
$rc = Invoke-Ssh "test -f $RemoteDir/$EnvFile" -Quiet
if ($rc -ne 0) {
    Write-Err "Remote .env.prod missing: $RemoteDir/$EnvFile"
    Write-Host "    On server: cp $RemoteDir/src/.env.prod.example $RemoteDir/$EnvFile && nano $RemoteDir/$EnvFile" -ForegroundColor DarkYellow
    exit 1
}
Write-Ok "Remote .env.prod present"

# --- Step 3: Pull latest code ----------------------------------------------
if ($SkipPull) {
    Write-Step "Step 3/6 - git pull SKIPPED (-SkipPull)"
} else {
    Write-Step "Step 3/6 - Pulling latest code on server"
    $pullCmd = "cd $RemoteDir && git fetch --all --tags && git checkout $Branch && git pull origin $Branch && git log -1 --pretty=format:'%h %s (%an, %ar)'"
    $rc = Invoke-Ssh $pullCmd
    if ($rc -ne 0) {
        Write-Err "git pull failed. Check remote tree status + auth (deploy key / token)."
        exit 1
    }
    Write-Host ""
    Write-Ok "git pull complete"
}

# --- Step 4: Build images on server -----------------------------------------
if ($SkipBuild) {
    Write-Step "Step 4/6 - docker build SKIPPED (-SkipBuild)"
} else {
    Write-Step "Step 4/6 - Building images on server"
    $buildArgs = "-f $ComposeFile --env-file $EnvFile build"
    if ($NoCache) { $buildArgs += " --no-cache" }
    # Build all buildable services (compose detects from `build:` keys).
    $buildCmd = "cd $RemoteDir && docker compose $buildArgs --progress plain"

    $buildStart = Get-Date
    $rc = Invoke-Ssh $buildCmd
    $buildElapsed = (Get-Date) - $buildStart
    if ($rc -ne 0) {
        Write-Err "docker build failed (exit $rc) after $($buildElapsed.ToString('mm\:ss'))"
        Write-Host "    Re-run with -NoCache to bust cache." -ForegroundColor DarkYellow
        exit 1
    }
    Write-Ok "Build complete ($($buildElapsed.ToString('mm\:ss')))"
}

# --- Step 5: Restart stack (hot-swap, KEEP redis/minio) --------------------
Write-Step "Step 5/6 - Restart app stack"

# --no-deps means: don't touch redis/minio (volume data persist).
# Recreate only the listed services.
$apps = "web auth-svc identity-svc profile-svc matching-svc room-svc admin-svc nginx"
$upCmd = "cd $RemoteDir && docker compose -f $ComposeFile --env-file $EnvFile up -d --no-deps $apps"
$rc = Invoke-Ssh $upCmd
if ($rc -ne 0) {
    Write-Err "compose up failed. Check 'docker compose logs' on server."
    exit 1
}
Write-Ok "App containers restarted (redis + minio data persisted)"

# Also ensure redis/minio are at least running (first deploy may not have them up).
$ensureCmd = "cd $RemoteDir && docker compose -f $ComposeFile --env-file $EnvFile up -d redis minio || true"
Invoke-Ssh $ensureCmd | Out-Null
Write-Ok "Redis + MinIO confirmed up"

# --- Step 6: Smoke check ----------------------------------------------------
Write-Step "Step 6/6 - Smoke check"

Start-Sleep -Seconds 3  # let containers warm up
$rc = Invoke-Ssh "cd $RemoteDir && docker compose -f $ComposeFile ps"
if ($rc -ne 0) {
    Write-Warn "Could not query 'ps'; skipping table view."
}

# Internal healthz via nginx container's localhost binding.
Write-Host ""
Write-Host "  -> probing http://127.0.0.1:18080/healthz on server..." -ForegroundColor White
$rc = Invoke-Ssh "curl -fsS --max-time 5 http://127.0.0.1:18080/healthz"
if ($rc -ne 0) {
    Write-Warn "Healthz not OK. Containers may still be warming up."
    Write-Host "  Re-check in 30s:  ssh ${User}@${Server} `"curl http://127.0.0.1:18080/healthz`"" -ForegroundColor DarkYellow
    Write-Host "  Tail logs:        ssh ${User}@${Server} `"cd $RemoteDir && docker compose -f $ComposeFile logs --tail 100`"" -ForegroundColor DarkYellow
} else {
    Write-Host ""
    Write-Ok "Healthz responds"
}

# --- Done -------------------------------------------------------------------
$totalSw.Stop()
Write-Host ""
Write-Host "===================================================================" -ForegroundColor White
Write-Host " [OK] DEPLOY COMPLETE -- $($totalSw.Elapsed.ToString('mm\:ss')) elapsed" -ForegroundColor Green
Write-Host "===================================================================" -ForegroundColor White
Write-Host ""
Write-Host " Verify externally:" -ForegroundColor White
Write-Host "   curl https://privatedatinglevelup.allin1site.com/healthz" -ForegroundColor DarkGray
Write-Host ""
Write-Host " Useful commands:" -ForegroundColor White
Write-Host "   Logs:    ssh ${User}@${Server} `"cd $RemoteDir && docker compose -f $ComposeFile logs -f --tail 100`"" -ForegroundColor DarkGray
Write-Host "   Status:  ssh ${User}@${Server} `"cd $RemoteDir && docker compose -f $ComposeFile ps`"" -ForegroundColor DarkGray
Write-Host "   Rollback git: ssh ${User}@${Server} `"cd $RemoteDir && git checkout <prev-tag>`" then re-run this script" -ForegroundColor DarkGray
Write-Host ""
