# =============================================================================
# run-it.ps1 — Windows operator wrapper for the VPS-side IT integration test.
# =============================================================================
# Why a wrapper instead of "just SSH and run bash":
#   1. Uploads the latest it-test.sh on every run so the operator never tests
#      a stale copy by accident (this exact thing happened on 2026-05-17:
#      the test was edited locally but old version still ran on VPS).
#   2. Surfaces the bash test's exit code as PowerShell exit code so CI/CD
#      and pre-deploy gates can branch on it.
#   3. Centralises the VPS host so a future move (new IP, bastion, etc.)
#      changes one constant rather than every operator's muscle memory.
#
# Companion to:
#   - scripts/smoke-test.ps1   — public, unauthenticated, runs from anywhere
#   - scripts/it-test.sh       — internal, authenticated, runs on the VPS
#
# Usage:
#   .\scripts\run-it.ps1                            # full suite + auto-clean
#   .\scripts\run-it.ps1 -Only catalog              # just catalog tests
#   .\scripts\run-it.ps1 -Keep                      # don't clean test user
#   .\scripts\run-it.ps1 -VpsHost root@1.2.3.4      # override target
# =============================================================================
#Requires -Version 5.1
[CmdletBinding()]
param(
    [string]$VpsHost = "root@77.42.35.9",
    [ValidateSet("", "catalog", "profile", "block", "neg")]
    [string]$Only = "",
    [switch]$Keep
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$local     = Join-Path $scriptDir "it-test.sh"
$remote    = "/tmp/pld-it-test.sh"

if (-not (Test-Path $local)) {
    Write-Host "[FAIL] $local not found" -ForegroundColor Red
    exit 2
}

Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host " PLD Integration Test  →  $VpsHost" -ForegroundColor Cyan
Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host ""

# Upload the latest version. CRLF-bash mismatch is a classic gotcha — run
# dos2unix-equivalent before invoking. PowerShell reads as UTF-16 by default,
# so we force ASCII bytes.
Write-Host "[1/2] Uploading it-test.sh to $remote ..." -ForegroundColor DarkGray
$content = Get-Content $local -Raw
$content = $content -replace "`r`n", "`n"
$tmp = [System.IO.Path]::GetTempFileName()
[System.IO.File]::WriteAllText($tmp, $content, [System.Text.UTF8Encoding]::new($false))
& scp -o ConnectTimeout=20 $tmp "${VpsHost}:$remote"
Remove-Item $tmp -Force
if ($LASTEXITCODE -ne 0) {
    Write-Host "[FAIL] scp upload failed (exit $LASTEXITCODE)" -ForegroundColor Red
    exit 2
}

# Build remote invocation
$remoteArgs = @()
if ($Only)  { $remoteArgs += "--only"; $remoteArgs += $Only }
if ($Keep)  { $remoteArgs += "--keep" }
$argStr = ($remoteArgs -join " ")

Write-Host "[2/2] Running on $VpsHost (bash $remote $argStr) ..." -ForegroundColor DarkGray
Write-Host ""

# -t allocates a TTY so the colored output renders in the operator's
# console. We rely on $LASTEXITCODE to know whether the suite passed —
# bash propagates the sub-test failure count via its own exit code.
& ssh -o ConnectTimeout=20 -t $VpsHost "chmod +x $remote && bash $remote $argStr"
$rc = $LASTEXITCODE

Write-Host ""
if ($rc -eq 0) {
    Write-Host "[OK] Integration test PASSED" -ForegroundColor Green
} else {
    Write-Host "[FAIL] Integration test FAILED (exit $rc)" -ForegroundColor Red
    Write-Host "Review failing assertions above. Production state may be broken." -ForegroundColor Yellow
}
exit $rc
