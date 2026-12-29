FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@11.2.2 --activate

FROM base AS build
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/
COPY packages/domain/package.json packages/domain/
RUN pnpm install --frozen-lockfile

COPY packages/contracts/ packages/contracts/
RUN pnpm --filter @writebuddy/contracts build

COPY packages/domain/ packages/domain/
RUN pnpm --filter @writebuddy/domain build

COPY apps/api/ apps/api/
RUN pnpm --filter @writebuddy/api build

RUN pnpm deploy --filter @writebuddy/api --prod --legacy /app/pruned
RUN rm -rf /app/pruned/src \
  /app/pruned/.turbo \
  /app/pruned/.env \
  /app/pruned/.env.* \
  /app/pruned/local-export*.json \
  /app/pruned/Dockerfile \
  /app/pruned/nest-cli.json \
  /app/pruned/tsconfig.json \
  /app/pruned/tsconfig.build.json \
  /app/pruned/node_modules/typescript \
  /app/pruned/node_modules/prettier \
  /app/pruned/node_modules/@types \
  /app/pruned/node_modules/.pnpm/@writebuddy+contracts@*/node_modules/@writebuddy/contracts/src \
  /app/pruned/node_modules/.pnpm/@writebuddy+contracts@*/node_modules/@writebuddy/contracts/.turbo \
  /app/pruned/node_modules/.pnpm/@writebuddy+contracts@*/node_modules/@writebuddy/contracts/tsconfig.json \
  /app/pruned/node_modules/.pnpm/@writebuddy+domain@*/node_modules/@writebuddy/domain/src \
  /app/pruned/node_modules/.pnpm/@writebuddy+domain@*/node_modules/@writebuddy/domain/test \
  /app/pruned/node_modules/.pnpm/@writebuddy+domain@*/node_modules/@writebuddy/domain/.turbo \
  /app/pruned/node_modules/.pnpm/@writebuddy+domain@*/node_modules/@writebuddy/domain/tsconfig.json \
  /app/pruned/node_modules/.pnpm/typescript@* \
  /app/pruned/node_modules/.pnpm/prettier@* \
  /app/pruned/node_modules/.pnpm/@types+* && \
  find /app/pruned/dist -type f \( -name '*.map' -o -name '*.d.ts' -o -name '*.d.ts.map' -o -name '*.tsbuildinfo' \) -delete

FROM alpine:3.22 AS production
# imagemagick on Alpine 3.22 is ImageMagick 7 (binary name `magick`), used by
# the YouPass crawl's watermark-removal step (image-watermark-pipeline.ts).
# The `imagemagick-jpeg` and `imagemagick-webp` subpackages are required
# because Alpine ships format delegates separately from the base build, and
# live YouPass asset traffic is mixed PNG/JPEG/WebP — without them the
# runtime would silently fail every JPEG/WebP asset. Verify with
# `docker run --rm <image> magick identify -list format` (look for
# `JPEG rw-`, `PNG rw-`, `WEBP rw-`).
RUN apk add --no-cache nodejs imagemagick imagemagick-jpeg imagemagick-webp
WORKDIR /app
COPY --from=build /app/pruned ./
ARG APP_VERSION=0.0.0
ARG GIT_SHA=unknown
ARG BUILD_AT=unknown
ENV APP_VERSION=${APP_VERSION}
ENV GIT_SHA=${GIT_SHA}
ENV BUILD_AT=${BUILD_AT}
ENV PORT=9001
EXPOSE 9001
CMD ["node", "dist/main.js"]
