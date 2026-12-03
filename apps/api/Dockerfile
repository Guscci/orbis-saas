FROM node:24-alpine AS build

RUN npm install -g pnpm@12.26.0

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/config/package.json packages/config/package.json

RUN pnpm install --frozen-lockfile --filter @orbis/api...

COPY . .

RUN pnpm --filter @orbis/api build

FROM node:24-alpine AS runtime

RUN npm install -g pnpm@12.26.0

WORKDIR /app

ENV NODE_ENV=production

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/config/package.json packages/config/package.json

RUN pnpm install --prod --frozen-lockfile --filter @orbis/api...

COPY --from=build /app/apps/api/dist ./apps/api/dist

USER node

EXPOSE 3000

CMD ["node", "apps/api/dist/index.js"]
