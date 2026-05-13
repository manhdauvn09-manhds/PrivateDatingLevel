#!/bin/bash
# Script deploy FE (Next.js) lên server qua SSH + Docker
# ---
# HƯỚNG DẪN:
# 1. Sửa các biến bên dưới cho đúng thông tin server của bạn
# 2. Copy file này lên máy bạn, chạy: bash deploy-fe.sh
# 3. Script sẽ build FE, upload image, chạy container FE

# =============================
# THÔNG TIN SERVER (bạn cần sửa)
# =============================
REMOTE_USER=root
REMOTE_HOST=62.238.28.106
REMOTE_PORT=22
REMOTE_PATH=/home/root/fe-app
DOCKER_IMAGE=privatedatinglevelup-fe:latest
CONTAINER_NAME=privatedatinglevelup-fe

# =============================
# BƯỚC 1: Build Docker image FE (Next.js)
# =============================
echo "[1] Build Docker image FE..."
docker build -t $DOCKER_IMAGE ./src/web || exit 1

# =============================
# BƯỚC 2: Save image ra file
# =============================
echo "[2] Save Docker image ra file..."
docker save $DOCKER_IMAGE | gzip > fe-image.tar.gz

# =============================
# BƯỚC 3: Copy image và .env lên server
# =============================
echo "[3] Copy image và .env lên server..."
scp -P $REMOTE_PORT fe-image.tar.gz $REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/
scp -P $REMOTE_PORT src/web/.env.local $REMOTE_USER@$REMOTE_HOST:$REMOTE_PATH/

# =============================
# BƯỚC 4: SSH vào server, load image, chạy container
# =============================
echo "[4] SSH vào server, load image, chạy container..."
ssh -p $REMOTE_PORT $REMOTE_USER@$REMOTE_HOST "\
  cd $REMOTE_PATH && \
  docker load < fe-image.tar.gz && \
  docker stop $CONTAINER_NAME || true && \
  docker rm $CONTAINER_NAME || true && \
  docker run -d --name $CONTAINER_NAME \
    --env-file .env.local \
    -p 3000:3000 \
    --restart unless-stopped \
    $DOCKER_IMAGE \
    && echo 'FE đã chạy tại http://<server-ip>:3000'"

echo "[DONE] Deploy FE thành công!"
