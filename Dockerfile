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
ENV NODE_ENV=production
USER node
CMD ["node", "apps/backend/dist/main.js"]

FROM workspace AS user
ENV NEXT_PUBLIC_API_URL=""
RUN pnpm nx build user && chown -R node:node apps/user/.next
ENV NODE_ENV=production \
    PORT=4200
WORKDIR /workspace/apps/user
USER node
CMD ["node", "node_modules/next/dist/bin/next", "start"]
