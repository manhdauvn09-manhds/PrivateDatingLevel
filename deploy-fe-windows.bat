@echo off
REM =============================
REM Script batch cho Windows: Deploy FE (Next.js) lên server qua SSH + Docker
REM =============================
REM HƯỚNG DẪN:
REM 1. Sửa các biến bên dưới cho đúng thông tin server của bạn
REM 2. Chạy file này bằng cách double click hoặc trong cmd: deploy-fe-windows.bat
REM 3. Script sẽ build FE, upload image, chạy container FE

REM =============================
REM THÔNG TIN SERVER (bạn cần sửa)
REM =============================
set REMOTE_USER=your_ssh_user
set REMOTE_HOST=62.238.28.106
set REMOTE_PORT=22
set REMOTE_PATH=/home/your_ssh_user/fe-app
set DOCKER_IMAGE=privatedatinglevelup-fe:latest
set CONTAINER_NAME=privatedatinglevelup-fe

REM =============================
REM BƯỚC 1: Build Docker image FE (Next.js)
REM =============================
echo [1] Build Docker image FE...
docker build -t %DOCKER_IMAGE% ./src/web
if errorlevel 1 goto :error

REM =============================
REM BƯỚC 2: Save image ra file
REM =============================
echo [2] Save Docker image ra file...
docker save %DOCKER_IMAGE% | gzip > fe-image.tar.gz

REM =============================
REM BƯỚC 3: Copy image và .env lên server
REM =============================
echo [3] Copy image và .env lên server...
pscp -P %REMOTE_PORT% fe-image.tar.gz %REMOTE_USER%@%REMOTE_HOST%:%REMOTE_PATH%/
pscp -P %REMOTE_PORT% src/web/.env.local %REMOTE_USER%@%REMOTE_HOST%:%REMOTE_PATH%/

REM =============================
REM BƯỚC 4: SSH vào server, load image, chạy container
REM =============================
echo [4] SSH vào server, load image, chạy container...
plink -P %REMOTE_PORT% %REMOTE_USER%@%REMOTE_HOST% "cd %REMOTE_PATH% && docker load < fe-image.tar.gz && docker stop %CONTAINER_NAME% || true && docker rm %CONTAINER_NAME% || true && docker run -d --name %CONTAINER_NAME% --env-file .env.local -p 3000:3000 --restart unless-stopped %DOCKER_IMAGE% && echo 'FE đã chạy tại http://<server-ip>:3000'"

echo [DONE] Deploy FE thành công!
goto :eof

:error
echo [ERROR] Có lỗi khi build hoặc deploy FE. Kiểm tra lại các bước trên!
pause
