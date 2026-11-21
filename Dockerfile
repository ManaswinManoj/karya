# Builds for amd64 and arm64 (Oracle Ampere A1). Same image runs as web or worker (KARYA_ROLE).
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
COPY apps/site ./apps/site
# Static marketing site: 64 server-rendered pages, sitemap, robots.txt, llms.txt
RUN node --no-warnings apps/site/build.ts
COPY --from=web /app/apps/web/dist ./apps/web/dist
ENV NODE_ENV=production PORT=8787 KARYA_DB=/data/karya.db KARYA_FILES=/data/files
RUN mkdir -p /data && chown node:node /data && chown -R node:node apps/site/dist
VOLUME /data
EXPOSE 8787
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Rebuild the site at start (0.2s) so SITE_CONTACT_EMAIL / SITE_BLOCK_AI_TRAINING from the runtime env apply.
CMD ["sh", "-c", "node --no-warnings apps/site/build.ts && exec node --no-warnings apps/api/src/server.ts"]
