FROM node:22-slim AS web
WORKDIR /app/apps/web
COPY apps/web/package*.json ./
RUN npm ci
COPY apps/web ./
RUN npx vite build

FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
COPY packages ./packages
COPY apps/api ./apps/api
COPY --from=web /app/apps/web/dist ./apps/web/dist
ENV NODE_ENV=production PORT=8787 KARYA_DB=/data/karya.db KARYA_FILES=/data/files
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 8787
USER node
CMD ["node", "--no-warnings", "apps/api/src/server.ts"]
