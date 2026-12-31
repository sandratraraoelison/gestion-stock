# syntax=docker/dockerfile:1
# Contexte de build : racine du monorepo.

FROM node:24-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund

COPY packages/shared packages/shared
COPY apps/api apps/api

RUN npm run build -w @gestion/shared \
  && npx prisma generate --schema apps/api/prisma/schema.prisma \
  && npm run build -w @gestion/api

FROM node:24-alpine AS runtime
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /app

COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/apps/api ./apps/api

WORKDIR /app/apps/api
ENV HOST=0.0.0.0 PORT=4000
EXPOSE 4000

# Applique les migrations puis démarre l'API.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
