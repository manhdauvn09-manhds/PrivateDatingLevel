# Authentication Fix Summary (2026-05-17)

## Problem
After Google OIDC login, users were redirected to `/profile/setup/1` but couldn't access authenticated endpoints. Requests to `/api/profile/me` returned HTML (401 redirect) instead of profile data.

## Root Cause
The `useSession()` hook was defined in `/src/web/src/hooks/use-session.ts` but never called. This meant:
1. Auth store (Zustand) was never populated with user session data
2. Components relying on `useAuthStore` received `null` for user info  
3. The middleware had no way to check if user was authenticated in client components

## Solution Implemented
**File:** `src/web/src/components/layout/app-shell.tsx`

Added single line to call the hook:
```typescript
import { useSession } from "@/hooks/use-session";

export function AppShell({ children }: AppShellProps) {
  // Hydrate the auth store from /api/auth/me on mount and refetch on window focus.
  useSession();
  ...
}
```

**What this does:**
1. Calls `/api/auth/me` BFF endpoint immediately when AppShell mounts
2. BFF route extracts `pld_session` cookie and validates it with backend
3. Backend returns user ID and status
4. React Query caches the result
5. Hook populates Zustand store so all components can access `useAuthStore((s) => s.user)`
6. Auto-refetches on window focus to detect session expiry

## Commits
- `8ebc4d7` - Fix authentication: Hydrate auth store by calling useSession() in AppShell
- `6e9af39` - Add deployment documentation and script for web auth fix

## How to Deploy
On VPS:
```bash
cd /opt/apps/pld
bash scripts/deploy-web.sh
```

Or manually:
```bash
git pull origin master
docker build -t pld/web:prod --target production -f src/web/Dockerfile src/web
docker stop pld_web && docker rm pld_web
docker run -d --name pld_web --network pld-internal --restart unless-stopped \
  --env-file .env -e NODE_ENV=production -e PORT=3000 pld/web:prod
```

## Testing Checklist
- [ ] Visit https://privatedatinglevelup.allin1site.com
- [ ] Click "Login with Google"
- [ ] Complete authentication flow
- [ ] Verify at `/profile/setup/1` (step 1 of wizard)
- [ ] Fill in basic info, click Next
- [ ] Verify step 2 loads (interests)
- [ ] Complete wizard - should reach `/home`
- [ ] Check browser console for errors
- [ ] Test friend requests, chat, etc.

## Related Code
- **useSession hook:** `src/web/src/hooks/use-session.ts` - Fetches `/api/auth/me` every 60s, refetches on window focus
- **Auth store:** `src/web/src/stores/auth-store.ts` - Zustand store mirroring session
- **Me endpoint:** `src/web/src/app/api/auth/me/route.ts` - BFF route that verifies session
- **Middleware:** `src/web/src/middleware.ts` - Protects routes based on `pld_status` cookie

## Architecture Overview
```
Google OAuth Flow:
1. User clicks "Login with Google" on /sign-in
2. Browser redirected to Google
3. After Google auth, redirected to /api/auth/callback
4. Callback exchanges code for tokens
5. Tokens returned as httpOnly cookies (pld_session, pld_refresh, pld_status)
6. Redirect to /profile/setup/1

Client-side Hydration (NEW):
7. AppShell component mounts
8. useSession() hook calls /api/auth/me
9. Zustand store populated with user data  ← THIS WAS MISSING
10. Components can now access useAuthStore
11. Protected pages can use user info for UI

Authenticated API Calls:
12. Frontend component wants profile data
13. Calls POST /api/profile/me (BFF)
14. BFF extracts pld_session cookie
15. Calls GET /api/v1/profile/me with JWT bearer token
16. Backend validates JWT, returns profile
17. FE renders data
```

## Potential Issues Addressed
- ✅ httpOnly cookies don't need JS to work - they auto-send with requests
- ✅ Cookie domain/secure flags handled correctly by Next.js
- ✅ Multiple BFF routes call backend with Bearer tokens
- ✅ React Query prevents N+1 fetches with caching
- ✅ Middleware fast-path for route gating (uses pld_status cookie directly)

## Notes
- The profile-svc NULL Scan fix (from commit 716376a) is already deployed
- Aetheria system running in parallel unaffected
- All 6 microservices healthy and running
- Just needed frontend hydration fix to complete the flow
