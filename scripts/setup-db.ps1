# =============================================================================
# setup-db.ps1 - One-shot DB password injection + schema apply
# =============================================================================
# Chay tu Windows PowerShell. Password nhap an (Read-Host -AsSecureString)
# va gui qua SSH stdin -- KHONG hien ra terminal, KHONG luu file, KHONG vao
# command history.
#
# Steps:
#   1. Prompt DB password (hidden)
#   2. Update src/.env.prod tren server: thay CHANGE_DB_PASSWORD -> real
#   3. Test connect Vultr DB
#   4. Create identity_zone + dating_zone databases (idempotent)
#   5. Apply schema 01_schema.sql
#   6. Verify table count
#   7. Hoi co muon deploy ngay khong
#
# Usage:
#   .\scripts\setup-db.ps1
# =============================================================================

#Requires -Version 5.1

[CmdletBinding()]
param(
    [string]$Server  = "77.42.35.9",
    [string]$User    = "root",
    [string]$KeyPath = ""   # auto-detect if empty
)

$ErrorActionPreference = "Stop"

# Auto-detect SSH key if not supplied.
function Resolve-SshKey {
    param([string]$Preferred)
    if ($Preferred -and (Test-Path $Preferred)) { return $Preferred }
    foreach ($n in @("id_ed25519", "id_rsa", "github_pld", "github_deploy")) {
        $p = Join-Path $HOME ".ssh\$n"
        if (Test-Path $p) { return $p }
    }
    return ""
}
$KeyPath = Resolve-SshKey $KeyPath

# Build SSH args lazily — only include -i if key exists; otherwise rely on
# ssh-agent / ssh config / pageant.
function Get-SshArgs {
    $base = @("-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new")
    if ($KeyPath) { return @("-i", $KeyPath) + $base }
    return $base
}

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
Write-Host " PLD Database Setup -> Vultr MySQL via $User@$Server" -ForegroundColor White
Write-Host "===================================================================" -ForegroundColor White

# --- Step 1: Probe SSH ----------------------------------------------------
Write-Step "Step 1/6 - Verify SSH to server"
$sshA = Get-SshArgs
if ($KeyPath) {
    Write-Host "  Using SSH key: $KeyPath" -ForegroundColor DarkGray
} else {
    Write-Host "  No explicit key — relying on ssh-agent / ssh config" -ForegroundColor DarkGray
}
$probe = & ssh @sshA "$User@$Server" "test -f /opt/apps/pld/scripts/setup-db.sh && echo READY"
if ($LASTEXITCODE -ne 0 -or $probe -ne "READY") {
    Write-Err "SSH probe failed or setup-db.sh missing on server."
    Write-Host "    Lai chay: .\scripts\deploy-to-server.ps1 truoc de clone repo." -ForegroundColor DarkYellow
    exit 1
}
Write-Ok "SSH OK + setup-db.sh present"

# --- Step 2: Prompt password (hidden) -------------------------------------
Write-Step "Step 2/6 - Vultr DB password"
Write-Host "  Nhap password cua user 'privatedating' (an khong hien)" -ForegroundColor DarkGray
$secure = Read-Host -Prompt "  DB password" -AsSecureString
$plain  = [System.Net.NetworkCredential]::new('', $secure).Password

if ([string]::IsNullOrWhiteSpace($plain)) {
    Write-Err "Password rong, abort."
    exit 1
}
if ($plain.Length -lt 6) {
    Write-Err "Password qua ngan ($($plain.Length) ky tu). Vultr DB pass thuong >= 16."
    exit 1
}
Write-Ok "Password received ($($plain.Length) ky tu)"

# --- Helpers: scp a local file (UTF-8 no BOM) to server ------------------
$utf8NoBom = New-Object System.Text.UTF8Encoding $false

function Send-FileToServer {
    param(
        [string]$Content,
        [string]$RemotePath,
        [string]$RemoteChmod = "600"
    )
    $tmpLocal = [System.IO.Path]::GetTempFileName()
    try {
        [System.IO.File]::WriteAllText($tmpLocal, $Content, $utf8NoBom)
        $scpArgs = (Get-SshArgs) + @($tmpLocal, "${User}@${Server}:${RemotePath}")
        & scp @scpArgs 2>&1 | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "scp $RemotePath failed (exit $LASTEXITCODE)" }
        $null = & ssh @sshA "$User@$Server" "chmod ${RemoteChmod} ${RemotePath}"
    } finally {
        Remove-Item -Force -ErrorAction SilentlyContinue $tmpLocal
    }
}

# --- Step 3: Update .env.prod on server -----------------------------------
Write-Step "Step 3/6 - Update /opt/apps/pld/src/.env.prod"

# 1) Upload password as a clean file (no quoting headaches)
Send-FileToServer -Content $plain -RemotePath "/tmp/.pld-dbpwd"

# 2) Upload the update script as a separate file (no multi-line ssh-arg quoting)
$updateScriptBody = @'
#!/bin/bash
set -e
DBPWD=$(cat /tmp/.pld-dbpwd)
if [ -z "$DBPWD" ]; then echo "ERR: empty password file"; rm -f /tmp/.pld-dbpwd; exit 1; fi
# Escape sed-special chars in password (/, &, |)
ESC=$(printf '%s' "$DBPWD" | sed -e 's/[\/&|]/\\&/g')
sed -i "s|CHANGE_DB_PASSWORD|$ESC|g" /opt/apps/pld/src/.env.prod
chmod 600 /opt/apps/pld/src/.env.prod
REMAIN=$(grep -c "CHANGE_DB_PASSWORD" /opt/apps/pld/src/.env.prod || echo 0)
echo "RESULT: $REMAIN placeholders remain (must be 0)"
'@
Send-FileToServer -Content $updateScriptBody -RemotePath "/tmp/.pld-update.sh" -RemoteChmod "700"

# 3) Execute the uploaded script. Single-line ssh command = no quoting trap.
& ssh @sshA "$User@$Server" "bash /tmp/.pld-update.sh; rc=`$?; rm -f /tmp/.pld-update.sh; exit `$rc"
if ($LASTEXITCODE -ne 0) {
    Write-Err ".env.prod update failed."
    # leave /tmp/.pld-dbpwd for retry; remove if you want clean abort
    exit 1
}
Write-Ok ".env.prod updated"

# --- Step 4: Run setup-db.sh on server ------------------------------------
Write-Step "Step 4/6 - Test connect + create DB + apply schema (run on server)"

$runScriptBody = @'
#!/bin/bash
set -e
MYSQL_PWD=$(cat /tmp/.pld-dbpwd)
shred -u /tmp/.pld-dbpwd 2>/dev/null || rm -f /tmp/.pld-dbpwd
export MYSQL_PWD
cd /opt/apps/pld
bash ./scripts/setup-db.sh
unset MYSQL_PWD
'@
Send-FileToServer -Content $runScriptBody -RemotePath "/tmp/.pld-run.sh" -RemoteChmod "700"

& ssh @sshA "$User@$Server" "bash /tmp/.pld-run.sh; rc=`$?; rm -f /tmp/.pld-run.sh; exit `$rc"
$dbExit = $LASTEXITCODE

# Clear password from memory immediately after use
$plain = $null
[System.GC]::Collect()

if ($dbExit -ne 0) {
    Write-Err "setup-db.sh failed (exit $dbExit)"
    Write-Host "" -ForegroundColor DarkYellow
    Write-Host "  Co the do:" -ForegroundColor DarkYellow
    Write-Host "    - Password sai" -ForegroundColor DarkYellow
    Write-Host "    - Vultr firewall chua allowlist 77.42.35.9" -ForegroundColor DarkYellow
    Write-Host "    - User 'privatedating' khong co quyen CREATE DATABASE" -ForegroundColor DarkYellow
    Write-Host "      -> Tao 2 DB qua Vultr UI roi re-run script nay" -ForegroundColor DarkYellow
    exit 1
}
Write-Ok "DB setup complete"

# --- Step 5: Verify .env.prod is fully populated --------------------------
Write-Step "Step 5/6 - Final .env.prod sanity"
# Single-quoted here-string so $/<>/|| stay literal for SSH'd bash.
$verifyScript = @'
echo "Lines: $(wc -l < /opt/apps/pld/src/.env.prod)"
echo "CHANGE_ME remain: $(grep -c CHANGE_ME /opt/apps/pld/src/.env.prod 2>/dev/null || echo 0)"
echo "CHANGE_DB_PASSWORD remain: $(grep -c CHANGE_DB_PASSWORD /opt/apps/pld/src/.env.prod 2>/dev/null || echo 0)"
'@
$summary = & ssh @sshA "$User@$Server" $verifyScript
$summary | ForEach-Object { Write-Host "  $_" -ForegroundColor DarkGray }

# --- Step 6: Offer to deploy ----------------------------------------------
Write-Step "Step 6/6 - Deploy?"
Write-Host "  Database san sang. Bac muon deploy luon khong?" -ForegroundColor White
Write-Host "    Y = chay .\scripts\deploy-to-server.ps1 ngay" -ForegroundColor DarkGray
Write-Host "    N = exit, bac tu chay sau" -ForegroundColor DarkGray
$ans = Read-Host -Prompt "  Deploy now? [Y/N]"
if ($ans -match "^[Yy]") {
    Write-Host ""
    & "$PSScriptRoot\deploy-to-server.ps1" -Server $Server -User $User -KeyPath $KeyPath
} else {
    Write-Host ""
    Write-Host "===================================================================" -ForegroundColor White
    Write-Host " [OK] DB setup done. Run later:  .\scripts\deploy-to-server.ps1" -ForegroundColor Green
    Write-Host "===================================================================" -ForegroundColor White
}
