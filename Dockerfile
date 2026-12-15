FROM node:24-bookworm AS workspace

WORKDIR /workspace
ENV CI=true \
    COREPACK_HOME=/opt/corepack \
    NX_DAEMON=false \
    NEXT_TELEMETRY_DISABLED=1

COPY . .
RUN corepack enable \
    && git init --quiet \
    && pnpm install --frozen-lockfile \
    && chown -R node:node "$COREPACK_HOME"

FROM workspace AS backend
RUN pnpm nx build backend --configuration=production
ARG BUILD_REVISION=local
ENV NODE_ENV=production BUILD_REVISION=$BUILD_REVISION
USER node
CMD ["node", "apps/backend/dist/main.js"]
