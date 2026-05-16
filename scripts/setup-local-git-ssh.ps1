# =============================================================================
# setup-local-git-ssh.ps1 - One-shot SSH key setup for local Windows
# =============================================================================
# Thay PAT bang SSH key cho local PC. Sau khi chay xong + add public key
# vao GitHub, moi git pull/push/clone tu local seu khong can paste PAT nua.
#
# Steps:
#   1. Generate Ed25519 key tai $HOME\.ssh\github_pld (neu chua co)
#   2. Cau hinh ~/.ssh/config dung key do cho github.com
#   3. In public key ra man hinh -> bac copy + add vao GitHub
#   4. Switch git remote sang SSH URL (git@github.com:...)
#   5. Test ssh -T git@github.com
#
# Usage:
#   .\scripts\setup-local-git-ssh.ps1
# =============================================================================

#Requires -Version 5.1

[CmdletBinding()]
param(
    [string]$KeyName = "github_pld",
    [string]$KeyComment = "manhds-local-win"
)

# PS 5.1 (Japanese locale) treats native-command stderr as terminating errors
# when ErrorActionPreference=Stop. SSH writes warnings + GitHub welcome on
# stderr (legit success) so we explicitly check $LASTEXITCODE instead.
$ErrorActionPreference = "Continue"

# Auto-cd to repo root
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Write-Step { param([string]$Msg) Write-Host ""; Write-Host "[STEP] $Msg" -ForegroundColor Cyan }
function Write-Ok   { param([string]$Msg) Write-Host "  [OK]   $Msg" -ForegroundColor Green }
function Write-Warn { param([string]$Msg) Write-Host "  [WARN] $Msg" -ForegroundColor Yellow }
function Write-Err  { param([string]$Msg) Write-Host "  [FAIL] $Msg" -ForegroundColor Red }

Write-Host ""
Write-Host "===================================================================" -ForegroundColor White
Write-Host " Local Git SSH Setup (replace PAT)" -ForegroundColor White
Write-Host "===================================================================" -ForegroundColor White

$sshDir = Join-Path $HOME ".ssh"
$keyPath = Join-Path $sshDir $KeyName
$pubPath = "$keyPath.pub"
$configPath = Join-Path $sshDir "config"

# --- Step 1: Generate key -------------------------------------------------
Write-Step "Step 1/6 - Generate SSH key"

if (-not (Test-Path $sshDir)) {
    New-Item -ItemType Directory -Path $sshDir | Out-Null
}

if (Test-Path $keyPath) {
    Write-Warn "Key already exists: $keyPath"
    Write-Host "  Bo qua generate. Neu muon tao moi, xoa $keyPath truoc." -ForegroundColor DarkGray
} else {
    # ssh-keygen on Windows
    & ssh-keygen -t ed25519 -f $keyPath -C $KeyComment -N '""'
    if ($LASTEXITCODE -ne 0) {
        Write-Err "ssh-keygen failed. Cai OpenSSH Client (Settings -> Apps -> Optional features)."
        exit 1
    }
    Write-Ok "Generated: $keyPath"
}

# --- Step 2: SSH config ---------------------------------------------------
Write-Step "Step 2/6 - Configure ~/.ssh/config"

$configBlock = @"

# PHASE-19-deploy: GitHub SSH key for PrivateDatingLevel repo (local Windows).
Host github.com
  HostName github.com
  User git
  IdentityFile $($keyPath.Replace('\','/'))
  IdentitiesOnly yes
  StrictHostKeyChecking accept-new
"@

$hasGithubHost = $false
if (Test-Path $configPath) {
    $existing = Get-Content $configPath -Raw
    if ($existing -match "(?im)^\s*Host\s+github\.com\b") {
        $hasGithubHost = $true
    }
}

if ($hasGithubHost) {
    Write-Warn "~/.ssh/config da co Host github.com — KHONG ghi de."
    Write-Host "  Neu can replace, sua thu cong file: $configPath" -ForegroundColor DarkGray
} else {
    # PS 5.1 Add-Content -Encoding UTF8 adds a BOM at file start, which OpenSSH
    # config parser interprets as garbage on the first non-comment line.
    # Use [System.IO.File]::AppendAllText with explicit UTF8 NO BOM encoding.
    $utf8NoBom = New-Object System.Text.UTF8Encoding $false
    [System.IO.File]::AppendAllText($configPath, $configBlock, $utf8NoBom)
    Write-Ok "Appended Host github.com block to $configPath (UTF-8 no BOM)"
}

# Set permissions (best-effort on Windows)
try {
    & icacls $keyPath /inheritance:r /grant:r "${env:USERNAME}:F" 2>&1 | Out-Null
    & icacls $configPath /inheritance:r /grant:r "${env:USERNAME}:F" 2>&1 | Out-Null
    Write-Ok "Permissions tightened on key + config"
} catch {
    Write-Warn "icacls failed; permissions may be loose."
}

# --- Step 3: Print public key + GitHub instructions ----------------------
Write-Step "Step 3/6 - Public key (PASTE VAO GITHUB)"

$pubContent = Get-Content $pubPath -Raw
Write-Host ""
Write-Host "  ---BEGIN_KEY---" -ForegroundColor DarkYellow
Write-Host $pubContent.Trim() -ForegroundColor Yellow
Write-Host "  ---END_KEY---" -ForegroundColor DarkYellow
Write-Host ""

Write-Host "  Hay add public key tren vao GitHub. Chon 1 trong 2 cach:" -ForegroundColor White
Write-Host ""
Write-Host "  CACH A — Personal SSH key (recommend, dung cho moi repo):" -ForegroundColor White
Write-Host "    1. Mo:  https://github.com/settings/ssh/new" -ForegroundColor DarkGray
Write-Host "    2. Title:  PrivateDatingLevel local Win" -ForegroundColor DarkGray
Write-Host "    3. Key type:  Authentication Key" -ForegroundColor DarkGray
Write-Host "    4. Paste public key vao -> Add SSH key" -ForegroundColor DarkGray
Write-Host ""
Write-Host "  CACH B — Deploy key (chi cho repo nay, can write):" -ForegroundColor White
Write-Host "    1. Mo:  https://github.com/manhdauvn09-manhds/PrivateDatingLevel/settings/keys/new" -ForegroundColor DarkGray
Write-Host "    2. Title:  pld-local-win" -ForegroundColor DarkGray
Write-Host "    3. Paste public key + TICK 'Allow write access' (de push)" -ForegroundColor DarkGray
Write-Host "    4. Add key" -ForegroundColor DarkGray
Write-Host ""

# Try to copy to clipboard for convenience
try {
    Set-Clipboard -Value $pubContent.Trim()
    Write-Ok "Public key DA COPY vao clipboard — chi can Ctrl+V vao GitHub."
} catch {
    Write-Warn "Set-Clipboard failed; copy thu cong tu output tren."
}

$null = Read-Host "  >> Nhan ENTER sau khi da add key vao GitHub (cach A hoac B)"

# --- Step 4: Switch git remote to SSH ------------------------------------
Write-Step "Step 4/6 - Switch git remote to SSH"

$currentUrl = (& git remote get-url origin 2>&1).Trim()
Write-Host "  Current remote: $currentUrl" -ForegroundColor DarkGray

if ($currentUrl -match "^git@github\.com") {
    Write-Ok "Remote already SSH — no change."
} else {
    # Extract user/repo from https URL
    if ($currentUrl -match "github\.com[:/]([^/]+)/([^/.]+)(\.git)?") {
        $owner = $matches[1]
        $repo  = $matches[2] -replace "\.git$", ""
        $sshUrl = "git@github.com:$owner/$repo.git"
        & git remote set-url origin $sshUrl
        Write-Ok "Remote -> $sshUrl"
    } else {
        Write-Err "Could not parse remote URL. Set manually: git remote set-url origin git@github.com:OWNER/REPO.git"
        exit 1
    }
}

# --- Step 5: Test SSH to GitHub -------------------------------------------
Write-Step "Step 5/6 - Test SSH to GitHub"

# GitHub SSH returns exit 1 because no shell — that's normal. Capture stderr
# inline (2>&1) and only check the message content.
$testOutput = (& ssh -T -o "BatchMode=yes" -o "StrictHostKeyChecking=accept-new" git@github.com 2>&1) | Out-String
if ($testOutput -match "successfully authenticated") {
    $testText = $testOutput.Trim()
    Write-Ok "GitHub recognizes the key:"
    Write-Host "    $testText" -ForegroundColor DarkGray
} else {
    Write-Err "SSH test failed. Output:"
    Write-Host "    $testOutput" -ForegroundColor DarkYellow
    Write-Host "  -> Check that you actually added the public key to GitHub" -ForegroundColor DarkYellow
    Write-Host "  -> Or run manually: ssh -T git@github.com" -ForegroundColor DarkYellow
    exit 1
}

# --- Step 6: Verify git operations ---------------------------------------
Write-Step "Step 6/6 - Verify git fetch + clean up PAT credentials"

& git fetch --quiet origin 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) {
    Write-Ok "git fetch OK via SSH"
} else {
    Write-Warn "git fetch failed. Re-check key add + permissions."
}

# Optional cleanup: remove PAT from credential store
$gitCredPath = Join-Path $HOME ".git-credentials"
if (Test-Path $gitCredPath) {
    Write-Warn "Found old credentials store: $gitCredPath"
    Write-Host "  File nay co the chua PAT cu. Xoa de tranh leak?" -ForegroundColor DarkYellow
    $ans = Read-Host "  Xoa $gitCredPath? [y/N]"
    if ($ans -match "^[Yy]") {
        Remove-Item $gitCredPath -Force
        Write-Ok "Removed $gitCredPath"
    } else {
        Write-Host "  Giu lai. Bac nho revoke PAT cu tren GitHub:" -ForegroundColor DarkGray
        Write-Host "  https://github.com/settings/tokens" -ForegroundColor DarkGray
    }
}

# --- Done ----------------------------------------------------------------
Write-Host ""
Write-Host "===================================================================" -ForegroundColor White
Write-Host " [OK] LOCAL GIT SSH SETUP COMPLETE" -ForegroundColor Green
Write-Host "===================================================================" -ForegroundColor White
Write-Host ""
Write-Host " Tu lan toi:" -ForegroundColor White
Write-Host "   git pull / push / clone tu nay tu dong dung SSH key" -ForegroundColor DarkGray
Write-Host "   KHONG can paste PAT nua." -ForegroundColor DarkGray
Write-Host ""
Write-Host " Key: $keyPath" -ForegroundColor DarkGray
Write-Host " Config: $configPath" -ForegroundColor DarkGray
Write-Host ""
Write-Host " ⚠ Nho revoke PAT cu tai https://github.com/settings/tokens" -ForegroundColor Yellow
Write-Host ""
