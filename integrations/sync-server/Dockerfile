# Boards Sync Server in Docker.
#   docker build -t boards-sync .
#   docker run -d --name boards-sync -p 8787:8787 -v boards-sync-data:/data --restart unless-stopped boards-sync
#   docker logs boards-sync        ← shows the secret key on first run
FROM node:22-alpine
WORKDIR /app
COPY package.json worker.js node-server.mjs ./
ENV BOARDS_DATA=/data PORT=8787
VOLUME /data
EXPOSE 8787
CMD ["node", "--disable-warning=ExperimentalWarning", "node-server.mjs"]
