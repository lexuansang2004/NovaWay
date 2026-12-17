FROM node:22-bookworm-slim AS build
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@11.14.0 --activate
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @novaway/shared-types build && pnpm --filter @novaway/backend build
RUN node scripts/local-owner/setup-road-scan.mjs
ARG RAILWAY_GIT_COMMIT_SHA
RUN VITE_API_BASE_URL=/api VITE_WS_BASE_URL=/ VITE_HERE_BASE_URL=/here \
    VITE_HERE_API_KEY=local-budget-proxy VITE_LOCAL_NAVIGATION_ENABLED=true \
    VITE_VEHICLE_ACCESS_ENABLED=true VITE_ROAD_SCAN_ENABLED=true \
    pnpm --filter @novaway/web build

FROM node:22-bookworm-slim
WORKDIR /repo
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates python3-venv tesseract-ocr-eng tesseract-ocr poppler-utils \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/novaway-python \
    && /opt/novaway-python/bin/pip install --no-cache-dir numpy==2.2.6 opencv-python-headless==4.12.0.88
COPY --from=build /repo /repo
RUN sha256sum -c scripts/railway-private/models.sha256 \
    && /opt/novaway-python/bin/python -c "import cv2, numpy"
CMD ["node", "scripts/railway-private/server.cjs"]
