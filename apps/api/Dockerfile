FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@11.2.2 --activate

FROM base AS build
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/
RUN pnpm install --frozen-lockfile

COPY packages/contracts/ packages/contracts/
RUN pnpm --filter @ielts-writing-ai-grader/contracts build

COPY apps/api/ apps/api/
RUN pnpm --filter @ielts-writing-ai-grader/api build

RUN pnpm deploy --filter @ielts-writing-ai-grader/api --prod /app/pruned

FROM node:22-alpine AS production
WORKDIR /app
COPY --from=build /app/pruned ./
EXPOSE 9001
CMD ["node", "dist/main.js"]
