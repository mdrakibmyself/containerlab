FROM node:20-alpine
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY apps/api/package.json ./apps/api/
RUN pnpm install --filter @containerlab/api...
COPY apps/api ./apps/api
RUN pnpm --filter @containerlab/api exec prisma generate
RUN pnpm --filter @containerlab/api build
EXPOSE 4000
CMD ["pnpm", "--filter", "@containerlab/api", "start"]
