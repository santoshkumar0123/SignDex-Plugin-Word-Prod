1. Build dist/ folder
=====================
npm install
npm run build

2. Build Docker image from dist/ using Dockerfile
=================================================
docker build -f prod/Dockerfile -t docker.crestsolution.com:8443/signdex-word/signdex-word-addin:1.0.0 .

3. Run the image
================
docker compose -f docker-compose.yml up -d --force-recreate
