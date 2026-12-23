# syntax=docker/dockerfile:1
# WAWA api (Elysia, Bun). Build context = ROOT repo:
#   docker build -f apps/api/Dockerfile -t wawa-api .
# Env dari Dokploy (lihat apps/api/.env.example). Tidak ada file .env di image.

FROM oven/bun:1.3.3-slim
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app

COPY package.json bun.lock bunfig.toml ./
COPY apps/gateway/package.json apps/gateway/
COPY apps/api/package.json apps/api/
COPY apps/dashboard/package.json apps/dashboard/
RUN bun install --frozen-lockfile --production --filter @wawa/api

COPY apps/api/ apps/api/
# Tag rilis dari CI (build_args), ditampilkan di /api/info. Kosong = versi package.json.
ARG APP_VERSION=""
ENV APP_VERSION=${APP_VERSION}
USER bun
WORKDIR /app/apps/api
EXPOSE 3000
CMD ["bun", "src/index.ts"]
