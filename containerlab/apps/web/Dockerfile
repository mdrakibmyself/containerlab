FROM node:20-alpine AS builder
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY packages/sim-engine ./packages/sim-engine
COPY apps/web ./apps/web
RUN pnpm install --filter @containerlab/web...
RUN pnpm --filter @containerlab/sim-engine build
RUN pnpm --filter @containerlab/web build

FROM nginx:alpine
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
