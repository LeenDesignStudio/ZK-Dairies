FROM node:22-bookworm
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@12.9.1 --activate
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @zk/shared build && pnpm --filter @zk/i18n build && pnpm --filter @zk/db build && pnpm --filter @zk/api build
ENV NODE_ENV=production
EXPOSE 3001
CMD ["node", "apps/api/dist/main.js"]
