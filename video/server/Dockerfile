FROM node:22-slim

# Install FFmpeg
RUN apt-get update && apt-get install -y ffmpeg && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package files
COPY package.json ./
RUN npm install 2>/dev/null || true

# Copy source
COPY . .

# Create data directory
RUN mkdir -p /data /outputs

ENV DATABASE_PATH=/data/reel_factory.db
ENV NODE_ENV=production

EXPOSE 3000

CMD ["npx", "tsx", "src/index.ts"]
