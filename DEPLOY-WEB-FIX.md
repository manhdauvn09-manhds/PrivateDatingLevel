# Deploy Web Auth Fix

## What was fixed
- Added missing `useSession()` hook call in AppShell component
- This hydrates the auth store after Google OIDC login
- Fixes "no session" errors when accessing authenticated endpoints

## Deployment steps (run on VPS)

```bash
cd /opt/apps/pld

# Pull latest code
git pull origin master

# Rebuild web image with new auth fix
docker build -t pld/web:prod \
  -f src/web/Dockerfile \
  --target production \
  src/web

# Stop and remove old container
docker stop pld_web
docker rm pld_web

# Start new container
docker run -d \
  --name pld_web \
  --network pld-internal \
  --restart unless-stopped \
  -e NODE_ENV=production \
  -e PORT=3000 \
  -e NEXT_TELEMETRY_DISABLED=1 \
  --env-file .env \
  pld/web:prod

# Verify health
docker logs pld_web
curl http://localhost:3000/
```

## Testing
1. Access https://privatedatinglevelup.allin1site.com
2. Click "Login with Google"
3. Complete Google authentication
4. Should reach profile wizard step 1
5. Check browser console for errors
6. Navigate to step 2 - should load interests
7. Complete wizard - should reach home page

## Rollback (if needed)
```bash
docker stop pld_web
docker rm pld_web
docker run -d --name pld_web ... [use old image:prod or previous commit]
```
