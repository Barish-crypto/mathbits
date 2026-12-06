# AI Reel Factory — optional Docker backend (Hybrid companion to Native MO-DASHBOARD).
# CPU / libx264 only — GPU/NVENC passthrough is NOT claimed (unproven).
# Build context: ./server (see docker-compose.yml).

FROM node:22-slim AS build

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
# Fail closed on install errors (do not swallow npm failures).
RUN npm ci

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src

# Prefer a real compile (tests excluded). Fail the image build if dist/index.js is missing.
RUN npx tsc -p tsconfig.build.json \
  && test -f dist/index.js \
  && cp src/db/schema.sql dist/db/schema.sql

# ── runtime ──────────────────────────────────────────────────────────
FROM node:22-slim AS runtime

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV NODE_ENV=production \
    DATABASE_PATH=/data/reel_factory.db \
    COST_MODE=free_only \
    PORT=3000 \
    HOST=0.0.0.0

# Runtime needs package.json for buildStamp; no npm install (empty dependencies).
COPY package.json ./
COPY --from=build /app/dist ./dist

RUN mkdir -p /data /outputs /uploads \
  && ffmpeg -version >/dev/null \
  && ffprobe -version >/dev/null

EXPOSE 3000

# Real build artifact only — no tsx fallback in the published image.
CMD ["node", "dist/index.js"]
