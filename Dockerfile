# Alternative to the macOS service: run the engine in a container.
# The Playwright image tag must match "playwright" in package.json exactly.
FROM mcr.microsoft.com/playwright:v1.64.1-noble

# Arabic and Chinese fonts for the slides, ffmpeg for reels.
RUN apt-get update \
  && apt-get install -y --no-install-recommends fonts-noto-core fonts-noto-cjk ffmpeg \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 FFMPEG_PATH=/usr/bin/ffmpeg DATA_DIR=/data HOST=0.0.0.0

COPY package.json package-lock.json ./
# Install scripts are skipped so ffmpeg-static doesn't download a second ffmpeg.
RUN npm ci --include=dev --ignore-scripts
COPY . .

EXPOSE 3100
CMD ["node", "--import", "tsx", "src/server.ts"]
