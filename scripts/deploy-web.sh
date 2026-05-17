#!/usr/bin/env bash
# =============================================================================
# deploy-web.sh — Rebuild and deploy Next.js web service (run on VPS)
# =============================================================================
set -eo pipefail

echo "=== Private LevelUp Web Deployment ==="
cd /opt/apps/pld
echo "Working directory: $(pwd)"

# Pull latest code
echo "[1/5] Pulling latest code from master..."
git pull origin master

# Show the commit
echo "Deployed commit: $(git log -1 --oneline)"

# Rebuild web image with new code
echo "[2/5] Building Next.js production image..."
docker build \
  -t pld/web:prod \
  --target production \
  -f src/web/Dockerfile \
  src/web || { echo "Build failed!"; exit 1; }

# Show image size
echo "Image built:"
docker images pld/web:prod --format "table {{.Repository}}:{{.Tag}}\t{{.Size}}"

# Stop old container gracefully
echo "[3/5] Stopping old container..."
docker stop pld_web || true
docker rm pld_web || true

# Start new container with correct env
echo "[4/5] Starting new container..."
docker run -d \
  --name pld_web \
  --network pld-internal \
  --restart unless-stopped \
  --env-file .env \
  -e NODE_ENV=production \
  -e PORT=3000 \
  -e NEXT_TELEMETRY_DISABLED=1 \
  pld/web:prod

# Wait for startup
sleep 3

# Health check
echo "[5/5] Health check..."
docker logs pld_web | tail -20
echo ""
echo "✅ Deployment complete!"
echo ""
echo "Next steps:"
echo "1. Visit https://privatedatinglevelup.allin1site.com"
echo "2. Test Google login flow"
echo "3. Check logs if issues: docker logs pld_web"
