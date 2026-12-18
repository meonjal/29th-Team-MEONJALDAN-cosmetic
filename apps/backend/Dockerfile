# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS manifests
WORKDIR /workspace/apps
ENV CI=true NX_DAEMON=false
COPY apps/package.json apps/pnpm-lock.yaml apps/pnpm-workspace.yaml ./
COPY apps/backend/package.json backend/
RUN corepack enable && corepack install --global "$(node -p "require('./package.json').packageManager")"

# Keep pnpm's symlink targets inside the node_modules copied to the runtime.
FROM manifests AS production-deps
# pnpm also installs the workspace root when its manifest is present.
RUN rm package.json
RUN --mount=type=cache,id=backend-pnpm,target=/pnpm/store \
    pnpm --filter @cosmetic/backend install --prod --frozen-lockfile \
      --store-dir=/pnpm/store --virtual-store-dir=backend/node_modules/.pnpm

# Local Compose builds compile from source. CI supplies the tested bundle instead.
FROM manifests AS builder
RUN --mount=type=cache,id=backend-pnpm,target=/pnpm/store \
    PNPM_MAX_WORKERS=2 pnpm install --frozen-lockfile --store-dir=/pnpm/store
COPY apps/nx.json apps/tsconfig*.json ./
COPY apps/backend/ backend/
ARG API_TARGET=user-api
RUN pnpm nx run "backend:build-${API_TARGET}"

FROM scratch AS backend-dist
ARG API_TARGET=user-api
COPY --from=builder /workspace/apps/backend/dist/${API_TARGET}/ /

FROM node:24-bookworm-slim AS backend
ARG API_TARGET=user-api
RUN if [ "$API_TARGET" = user-api ]; then apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*; fi
WORKDIR /workspace
COPY --from=production-deps /workspace/apps/backend/node_modules/ ./node_modules/
COPY apps/backend/db/migrations/ apps/backend/db/migrations/
COPY apps/backend/src/app/integrity.ts apps/backend/src/app/
# Keep the image path compatible with previously installed SSH receivers.
COPY tools/scripts/database/migrate-backend.mjs tools/scripts/
COPY --from=backend-dist / apps/backend/dist/
ARG BUILD_REVISION=local
ENV NODE_ENV=production BUILD_REVISION=$BUILD_REVISION
USER node
# 오류 위치를 번들이 아닌 원본 TypeScript 파일과 줄로 기록한다.
CMD ["node", "--enable-source-maps", "apps/backend/dist/main.js"]
