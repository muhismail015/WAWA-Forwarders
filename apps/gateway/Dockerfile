# syntax=docker/dockerfile:1
# WAWA gateway (Baileys). Build context = ROOT repo:
#   docker build -f apps/gateway/Dockerfile -t wawa-gateway .
#
# Catatan Dokploy:
# - Volume persisten: mount ke /data (prod: wa-gateway-prod-data, staging: wa-gateway-staging-data).
#   Isinya session.db = sesi WA + whitelist + riwayat pesan. Hilang = scan QR ulang.
# - Replicas HARUS 1, Swarm Update Config order "stop-first" (jangan ada 2 instance dengan sesi sama).
# - Env dari Dokploy (lihat apps/gateway/.env.example). Tidak ada file .env di image.

# Basis bersama: Node 22 (runtime gateway) + Bun (install/build) + toolchain native.
FROM node:22-bookworm-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY --from=oven/bun:1.3.3 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
COPY apps/gateway/package.json apps/gateway/
COPY apps/api/package.json apps/api/
COPY apps/dashboard/package.json apps/dashboard/

# Dependency produksi saja (yang ikut ke image akhir).
FROM base AS deps
RUN bun install --frozen-lockfile --production --filter @wawa/gateway
# better-sqlite3 dipakai oleh Node (bukan Bun): pastikan binary cocok dengan ABI Node 22.
WORKDIR /app/apps/gateway
RUN node -e "new (require('better-sqlite3'))(':memory:')" 2>/dev/null \
  || (cd "$(dirname "$(node -p "require.resolve('better-sqlite3/package.json')")")" && npm run install); \
  node -e "new (require('better-sqlite3'))(':memory:'); console.log('better-sqlite3 ok')"

# Build bundle dist/ (butuh devDependencies).
FROM base AS build
RUN bun install --frozen-lockfile --filter @wawa/gateway
COPY apps/gateway/ apps/gateway/
WORKDIR /app/apps/gateway
RUN bun run build

FROM node:22-bookworm-slim
ENV NODE_ENV=production \
    DATA_DIR=/data \
    PORT=3000
WORKDIR /app
# ffmpeg: mengubah MP3/M4A/AAC jadi voice note Ogg Opus (src/whatsapp/voiceNote.ts)
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*
COPY --from=deps /app /app
COPY --from=build /app/apps/gateway/dist /app/apps/gateway/dist
RUN mkdir -p /data && chown node:node /data
USER node
WORKDIR /app/apps/gateway
VOLUME ["/data"]
EXPOSE 3000
CMD ["node", "dist/main.js"]
