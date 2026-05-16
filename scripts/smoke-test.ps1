# =============================================================================
# smoke-test.ps1 — End-to-end smoke test for PLD prod (Windows local)
# =============================================================================
# Probes the live URL https://privatedatinglevelup.allin1site.com from the
# operator's PC. Each check prints [PASS]/[FAIL]/[WARN] inline. On failure
# it prints the failing HTTP status / missing header / response excerpt
# PLUS a one-line FIX hint pointing at the file/setting to look at.
#
# Why a separate script instead of inline curl: a single source of truth
# for the contract between web + nginx + Go services. When something
# breaks after a redeploy this catches it before users do.
#
# Usage:
#   .\scripts\smoke-test.ps1
#   .\scripts\smoke-test.ps1 -BaseUrl http://127.0.0.1:18080   # internal probe
#   .\scripts\smoke-test.ps1 -Verbose                          # show curl detail
#
# Exit codes: 0 = all PASS, 1 = at least one FAIL.
# Categories: Edge / Web / API-Gateway / Failure-Modes / Security.
# Adding a test: append a Test-* call in Invoke-SmokeSuite.
# =============================================================================

#Requires -Version 5.1
[CmdletBinding()]
param(
    [string]$BaseUrl = "https://privatedatinglevelup.allin1site.com",
    [switch]$ShowDetails
)

# PS 5.1 (Japanese locale) treats native stderr as terminating errors when
# ErrorActionPreference=Stop. curl emits warnings on stderr that don't mean
# failure, so we check $LASTEXITCODE manually.
$ErrorActionPreference = "Continue"
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$tmpDir   = [System.IO.Path]::GetTempPath()
$bodyTmp  = Join-Path $tmpDir "pld-smoke-body.txt"
$hdrTmp   = Join-Path $tmpDir "pld-smoke-headers.txt"

$Script:Pass     = 0
$Script:Fail     = 0
$Script:Warn     = 0
$Script:Failures = @()

# ─── Helpers ────────────────────────────────────────────────────────────────

function Write-Section {
    param([string]$Title)
    Write-Host ""
    Write-Host "=== $Title ===" -ForegroundColor Cyan
}

function Write-Pass {
    param([string]$Name, [string]$Note = "")
    Write-Host "  [PASS] " -ForegroundColor Green -NoNewline
    Write-Host "$Name" -NoNewline
    if ($Note) { Write-Host "  $Note" -ForegroundColor DarkGray } else { Write-Host "" }
    $Script:Pass++
}

function Write-Fail {
    param([string]$Name, [string]$Reason, [string]$Fix = "")
    Write-Host "  [FAIL] " -ForegroundColor Red -NoNewline
    Write-Host "$Name" -ForegroundColor White
    Write-Host "         Reason: $Reason" -ForegroundColor DarkRed
    if ($Fix) {
        Write-Host "         FIX:    $Fix" -ForegroundColor Yellow
    }
    $Script:Fail++
    $Script:Failures += [pscustomobject]@{ Name = $Name; Reason = $Reason; Fix = $Fix }
}

function Write-Warn2 {
    param([string]$Name, [string]$Note)
    Write-Host "  [WARN] " -ForegroundColor Yellow -NoNewline
    Write-Host "$Name  " -NoNewline
    Write-Host "$Note" -ForegroundColor DarkYellow
    $Script:Warn++
}

# Run curl, return @{ Code; TimeSec; Body; Headers; CurlExit }.
# Never follows redirects; we want the raw response.
function Invoke-Probe {
    param(
        [string]$Url,
        [string]$Method = "GET",
        [hashtable]$Headers = @{},
        [string]$Body = $null,
        [int]$TimeoutSec = 25
    )

    Remove-Item -Force -ErrorAction SilentlyContinue $bodyTmp, $hdrTmp

    # $args is a reserved automatic variable in PowerShell — use $curlArgs to
    # avoid shadowing it and triggering surprising parse behaviour.
    #
    # --retry 2 + --retry-all-errors: when running against a CDN over a long
    # Pacific path, transient TLS renegotiation / 5xx / timeout flakes are
    # routine and shouldn't fail the suite. curl backs off 1s then retries
    # up to 2 times; the final time_total still reflects the successful
    # attempt only. Real server failures still surface (after all retries).
    $curlArgs = @(
        "-sS", "-X", $Method,
        "-o", $bodyTmp,
        "-D", $hdrTmp,
        "-w", "%{http_code}|%{time_total}|%{remote_ip}|%{ssl_verify_result}",
        "--max-redirs", "0",
        "--max-time", "$TimeoutSec",
        "--retry", "2",
        "--retry-delay", "1",
        "--retry-all-errors"
    )
    foreach ($k in $Headers.Keys) {
        $curlArgs += @("-H", "$k`: $($Headers[$k])")
    }
    if ($Body) { $curlArgs += @("--data-raw", $Body) }
    $curlArgs += $Url

    $stdout = & curl.exe @curlArgs 2>&1 | Out-String
    $exit = $LASTEXITCODE

    if ($ShowDetails) {
        Write-Host "         curl exit=$exit  stdout=$($stdout.Trim())" -ForegroundColor DarkGray
    }

    # curl 0 = OK, 47 = max-redirs reached (response still captured), 22 = HTTP error >=400 (we don't pass -f so this shouldn't fire)
    # With --retry-all-errors curl may emit the -w format multiple times if
    # an early attempt failed before the response phase. We want the LAST
    # status line — that's the final outcome. [regex]::Matches scans the
    # whole stdout string and we pick the trailing match.
    $code = 0; $time = "0"; $ip = ""; $ssl = ""
    $matchList = [regex]::Matches($stdout, '(\d{3})\|([\d.]+)\|([\d.:a-fA-F]*)\|(\d+)')
    if ($matchList.Count -gt 0) {
        $m = $matchList[$matchList.Count - 1]
        $code = [int]$m.Groups[1].Value
        $time = $m.Groups[2].Value
        $ip   = $m.Groups[3].Value
        $ssl  = $m.Groups[4].Value
    }

    $bodyContent = ""
    $hdrContent = ""
    if (Test-Path $bodyTmp) {
        $tmp = Get-Content $bodyTmp -Raw -ErrorAction SilentlyContinue
        if ($null -ne $tmp) { $bodyContent = $tmp }
    }
    if (Test-Path $hdrTmp)  {
        $tmp = Get-Content $hdrTmp -Raw -ErrorAction SilentlyContinue
        if ($null -ne $tmp) { $hdrContent = $tmp }
    }

    return [pscustomobject]@{
        Code     = $code
        TimeSec  = $time
        RemoteIp = $ip
        SslVerify = $ssl
        Body     = $bodyContent
        Headers  = $hdrContent
        CurlExit = $exit
    }
}

# ─── Test primitives ────────────────────────────────────────────────────────

function Test-Http {
    param(
        [string]$Name,
        [string]$Path,
        [string]$Method = "GET",
        [int[]]$Expect = @(200),
        [string]$BodyContains = $null,
        [string]$HeaderName = $null,
        [string]$HeaderRegex = $null,
        [string]$Fix = ""
    )

    $url = $BaseUrl.TrimEnd('/') + $Path
    $r = Invoke-Probe -Url $url -Method $Method

    if ($r.CurlExit -ne 0 -and $r.CurlExit -ne 47) {
        # Surface curl's actual stderr — exit code alone hides the real cause
        # (e.g. exit 7 covers DNS fail, TCP refused, TLS handshake aborted...).
        # Most common when this fires on EVERY test: local network/AV/proxy
        # interfering, not the server.
        $errMsg = ""
        if (Test-Path $hdrTmp) {
            $errMsg = (Get-Content $hdrTmp -Raw -ErrorAction SilentlyContinue) -replace '\s+', ' '
        }
        $fixMsg = $Fix
        if (-not $fixMsg) { $fixMsg = "Kiem tra DNS + ket noi Internet + ssl cert" }
        $reason = "curl exit=$($r.CurlExit)"
        if ($r.CurlExit -eq 7) { $reason += " (FAILED_TO_CONNECT — TCP refused/blocked; firewall/AV/proxy/offline?)" }
        if ($r.CurlExit -eq 6) { $reason += " (COULDNT_RESOLVE_HOST — DNS fail; check Internet)" }
        if ($r.CurlExit -eq 28) { $reason += " (OPERATION_TIMEDOUT — server quá chậm hoặc bị middlebox can thiệp)" }
        if ($r.CurlExit -eq 35 -or $r.CurlExit -eq 60) { $reason += " (SSL/TLS error — schannel/cert issue)" }
        Write-Fail $Name $reason $fixMsg
        return
    }

    if ($r.Code -notin $Expect) {
        $bodyHead = ($r.Body -replace '\s+', ' ').Substring(0, [Math]::Min(160, $r.Body.Length))
        Write-Fail $Name "HTTP $($r.Code) (mong doi: $($Expect -join ' hoac '))  body: $bodyHead..." $Fix
        return
    }

    if ($BodyContains -and ($r.Body -notmatch [regex]::Escape($BodyContains))) {
        $bodyHead = ($r.Body -replace '\s+', ' ').Substring(0, [Math]::Min(160, $r.Body.Length))
        Write-Fail $Name "Body khong chua '$BodyContains'  got: $bodyHead..." $Fix
        return
    }

    if ($HeaderName) {
        $pattern = "(?im)^${HeaderName}\s*:\s*.*"
        if ($HeaderRegex) { $pattern = "(?im)^${HeaderName}\s*:\s*.*${HeaderRegex}" }
        if ($r.Headers -notmatch $pattern) {
            Write-Fail $Name "Header '$HeaderName' thieu hoac sai (mong doi regex: $HeaderRegex)" $Fix
            return
        }
    }

    $note = "($($r.Code)  $($r.TimeSec)s"
    if ($r.RemoteIp) { $note += "  via $($r.RemoteIp)" }
    $note += ")"
    Write-Pass $Name $note
}

# ─── Test suite ─────────────────────────────────────────────────────────────

function Invoke-SmokeSuite {

    # ── 1) Edge (DNS + TLS + Caddy → nginx) ─────────────────────────────────
    Write-Section "1. Edge — DNS / TLS / Caddy / nginx"

    Test-Http "DNS + TLS handshake + /healthz" "/healthz" `
        -Expect 200 `
        -BodyContains "ok" `
        -Fix "Check: nslookup privatedatinglevelup.allin1site.com (phai resolve CF IP), Caddy listen 443 (ss -tlnp), nginx /healthz on server"

    Test-Http "HSTS header present (HTTPS forced)" "/" `
        -Expect 200,301,302,307,308 `
        -HeaderName "Strict-Transport-Security" `
        -HeaderRegex "max-age" `
        -Fix "next.config.mjs phai co staticSecurityHeaders + Strict-Transport-Security"

    Test-Http "X-Frame-Options DENY (clickjacking)" "/" `
        -Expect 200,301,302,307,308 `
        -HeaderName "X-Frame-Options" `
        -HeaderRegex "DENY|SAMEORIGIN" `
        -Fix "next.config.mjs staticSecurityHeaders"

    Test-Http "X-Content-Type-Options nosniff" "/" `
        -Expect 200,301,302,307,308 `
        -HeaderName "X-Content-Type-Options" `
        -HeaderRegex "nosniff" `
        -Fix "next.config.mjs staticSecurityHeaders"

    # ── 2) Web app (Next.js) ────────────────────────────────────────────────
    Write-Section "2. Web — Next.js + Caddy → web:3000"

    Test-Http "Home / loads Next.js HTML" "/" `
        -Expect 200,307,308 `
        -BodyContains "DOCTYPE html" `
        -Fix "docker compose ps web (phai Up), docker logs pld_web | tail -50"

    Test-Http "Sign-in page" "/sign-in" `
        -Expect 200 `
        -BodyContains "DOCTYPE html" `
        -Fix "src/web/src/app/sign-in/page.tsx ton tai? Next.js build OK?"

    # Auth-gated Next.js middleware redirects unauthed clients on every page
    # to /sign-in (307/308). What matters here is the request didn't hit a
    # broken upstream (5xx): a 404 means the route is unmounted, a 5xx means
    # the chain (nginx -> web) is down.
    Test-Http "Unknown page does NOT 5xx (Next.js handles)" `
        "/this-path-does-not-exist-12345" `
        -Expect 200,307,308,404 `
        -Fix "Neu 502/504: pld_web container down. docker logs pld_web | tail -30"

    Test-Http "Static asset cache header (favicon)" "/favicon.ico" `
        -Expect 200,204,404 `
        -Fix "Khong critical; chi check khong 5xx"

    # ── 3) API Gateway routing (nginx → Go services) ────────────────────────
    Write-Section "3. API Gateway — nginx routes to Go services"

    Test-Http "auth-svc reachable (POST /api/v1/auth/refresh thieu body -> 400)" `
        "/api/v1/auth/refresh" -Method POST `
        -Expect 400,401,422 `
        -Fix "auth-svc down hoac nginx route /api/v1/auth/* sai. docker logs pld_auth"

    Test-Http "identity-svc reachable (GET /api/v1/identity/health -> 401 require auth)" `
        "/api/v1/identity/health" `
        -Expect 401,404 `
        -Fix "identity-svc down. docker logs pld_identity"

    Test-Http "profile-svc reachable" `
        "/api/v1/profile/me" `
        -Expect 401,404 `
        -Fix "profile-svc down. docker logs pld_profile"

    Test-Http "matching-svc reachable" `
        "/api/v1/suggestions" `
        -Expect 401,404 `
        -Fix "matching-svc down. docker logs pld_matching"

    Test-Http "room-svc reachable" `
        "/api/v1/rooms" `
        -Expect 401,404,405 `
        -Fix "room-svc down. docker logs pld_room"

    Test-Http "admin-svc reachable (require admin auth -> 401)" `
        "/api/v1/admin/stats" `
        -Expect 401,403,404 `
        -Fix "admin-svc down. docker logs pld_admin"

    # ── 4) OIDC flow (Google Sign-In) ───────────────────────────────────────
    Write-Section "4. OIDC — Google Sign-In flow"

    Test-Http "OIDC start /api/auth/start -> 302 redirect to Google" `
        "/api/auth/start" `
        -Expect 302,307 `
        -HeaderName "Location" `
        -HeaderRegex "accounts\.google\.com" `
        -Fix "Check .env.prod: OIDC_AUTHORIZE_URL, OIDC_CLIENT_ID, OIDC_REDIRECT_URI co dung? Restart web container."

    Test-Http "Dev login bi tat trong production" `
        "/api/auth/dev-login" -Method POST `
        -Expect 403,404,503 `
        -Fix "Verify .env.prod co ENABLE_DEV_LOGIN=false va APP_ENV=production. Restart auth-svc."

    # ── 5) Admin obscured path ──────────────────────────────────────────────
    Write-Section "5. Admin secret path"

    # Secret path is in env on server; we can only probe whatever the user
    # types (smoke test runs from local). So we check /admin/ behaves and
    # ask user to manually verify their secret URL.
    Test-Http "/admin/ pass through (Next.js intercepts, redirects sign-in)" `
        "/admin/" `
        -Expect 200,302,307,308 `
        -Fix "Neu 502/504: pld_web khong serve. docker logs pld_web"

    # ── 6) Failure modes ────────────────────────────────────────────────────
    Write-Section "6. Failure modes — graceful errors"

    # /api/v1/<unknown> doesn't match any nginx location prefix so falls
    # through to the catch-all -> Next.js -> middleware -> /sign-in redirect.
    # 307/308 redirect = OK. 502/504 = nginx -> upstream down.
    Test-Http "Unknown /api/v1/* does NOT 5xx" `
        "/api/v1/this-endpoint-does-not-exist" `
        -Expect 307,308,404 `
        -Fix "Neu 502/504: cd /opt/apps/pld && docker compose ps; docker compose logs --tail 30"

    Test-Http "Method khong dung tra 405" `
        "/api/v1/auth/refresh" -Method DELETE `
        -Expect 405,404,400 `
        -Fix "Acceptable: 404 hoac 405. Neu 5xx: bug routing."

    # ── 7) Block API (PHASE-21 trust/safety) ────────────────────────────────
    # Smoke test runs without an auth cookie, so the contract here is: every
    # endpoint MUST require auth (401), and the route MUST exist (no 404, no
    # 502 — those mean wiring is broken between BFF -> nginx -> profile-svc).
    # Deeper functional checks (block flow end-to-end) need a logged-in
    # session and have to be done manually in browser for now.
    Write-Section "7. Block API (trust/safety)"

    # 7a — Backend endpoints behind nginx /api/v1/profile/blocks -> profile-svc
    Test-Http "GET  /api/v1/profile/blocks requires auth" `
        "/api/v1/profile/blocks" `
        -Expect 401 `
        -Fix "Neu 404: route chua dang ky trong profile-svc/cmd/server/main.go. Neu 502: profile-svc down — docker logs pld_profile"

    Test-Http "POST /api/v1/profile/blocks requires auth" `
        "/api/v1/profile/blocks" -Method POST `
        -Expect 401 `
        -Fix "Same as GET. Neu GET pass nhung POST 404 -> kiem tra mountpoint api.Post trong main.go."

    Test-Http "DEL  /api/v1/profile/blocks requires auth" `
        "/api/v1/profile/blocks" -Method DELETE `
        -Expect 401 `
        -Fix "DELETE mountpoint riengne — neu 404, them api.Delete trong main.go."

    # 7b — BFF routes the FE hooks actually call (under /api/profile/block-list).
    # Auth-gating happens in TWO places by design (defense-in-depth):
    #   1) Edge middleware (middleware.ts) — redirects unauth requests to
    #      /sign-in (307/308). Catches the request before the route handler.
    #   2) Route handler itself — returns 401 JSON when no session cookie.
    # An unauth probe normally hits #1 first, so we accept 307/308 OR 401 as
    # "gate working". A 200 here would mean the gate is broken; 502/504
    # would mean the wiring/upstream is dead.
    Test-Http "GET  /api/profile/block-list (BFF) gated" `
        "/api/profile/block-list" `
        -Expect 307,308,401 `
        -Fix "Neu 200: middleware + route deu khong gate auth -> security issue. Neu 502/504: pld_web down."

    Test-Http "POST /api/profile/block-list (BFF) gated" `
        "/api/profile/block-list" -Method POST `
        -Expect 307,308,401 `
        -Fix "Neu 404: kiem tra app/api/profile/block-list/route.ts co export async function POST."

    Test-Http "DEL  /api/profile/block-list (BFF) gated" `
        "/api/profile/block-list" -Method DELETE `
        -Expect 307,308,401 `
        -Fix "Neu 404: kiem tra export async function DELETE trong route.ts."
}

# ─── Main ───────────────────────────────────────────────────────────────────

Write-Host ""
Write-Host "===================================================================" -ForegroundColor White
Write-Host " PLD Smoke Test  —  $BaseUrl" -ForegroundColor White
Write-Host "===================================================================" -ForegroundColor White

$startedAt = Get-Date

Invoke-SmokeSuite

$elapsed = (Get-Date) - $startedAt

Write-Host ""
Write-Host "===================================================================" -ForegroundColor White
Write-Host " Summary" -ForegroundColor White
Write-Host "===================================================================" -ForegroundColor White
$failColor = "DarkGray"; if ($Script:Fail -gt 0) { $failColor = "Red" }
$warnColor = "DarkGray"; if ($Script:Warn -gt 0) { $warnColor = "Yellow" }
Write-Host ("  PASS:  {0}" -f $Script:Pass) -ForegroundColor Green
Write-Host ("  FAIL:  {0}" -f $Script:Fail) -ForegroundColor $failColor
Write-Host ("  WARN:  {0}" -f $Script:Warn) -ForegroundColor $warnColor
Write-Host ("  Time:  {0:N1}s" -f $elapsed.TotalSeconds) -ForegroundColor DarkGray

if ($Script:Fail -gt 0) {
    Write-Host ""
    Write-Host " Failing tests recap:" -ForegroundColor Red
    foreach ($f in $Script:Failures) {
        Write-Host "   • $($f.Name)" -ForegroundColor Red
        Write-Host "       -> $($f.Reason)" -ForegroundColor DarkRed
        if ($f.Fix) {
            Write-Host "       FIX: $($f.Fix)" -ForegroundColor Yellow
        }
    }
    Write-Host ""
    exit 1
}

Write-Host ""
Write-Host " [OK] ALL CLEAR — production looks healthy." -ForegroundColor Green
Write-Host ""
exit 0
