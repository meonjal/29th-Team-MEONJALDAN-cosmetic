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
RUN pnpm nx build user && chown -R node:node apps/web/user/.next
ENV NODE_ENV=production \
    PORT=4200
WORKDIR /workspace/apps/web/user
USER node
CMD ["node", "node_modules/next/dist/bin/next", "start"]

FROM workspace AS admin
ENV NEXT_PUBLIC_API_URL="" \
    COSMETIC_ADMIN_BACKEND_URL=http://backend:3000
RUN pnpm nx build admin && chown -R node:node apps/web/admin/.next
ENV NODE_ENV=production \
    PORT=4300
WORKDIR /workspace/apps/web/admin
USER node
CMD ["node", "node_modules/next/dist/bin/next", "start"]
