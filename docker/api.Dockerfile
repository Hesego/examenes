# API (NestJS) e init (migraciones y semillas) · se construyen desde la raíz del repositorio
FROM node:22-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace apps/api --include-workspace-root=false --no-audit --no-fund
COPY apps/api apps/api
RUN npm run build -w apps/api

FROM node:22-alpine AS runtime
RUN apk add --no-cache openssl tzdata
ENV NODE_ENV=production TZ=America/Bogota
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace apps/api --include-workspace-root=false --omit=dev --no-audit --no-fund && npm cache clean --force
COPY apps/api/prisma apps/api/prisma
RUN node "$(node -p "require.resolve('prisma/build/index.js', { paths: ['apps/api'] })")" generate --schema apps/api/prisma/schema.prisma
COPY --from=build /app/apps/api/dist apps/api/dist
WORKDIR /app/apps/api
USER node

FROM runtime AS api
EXPOSE 4000
CMD ["node", "dist/main.js"]

FROM runtime AS init
CMD ["node", "dist/init/init.js"]
