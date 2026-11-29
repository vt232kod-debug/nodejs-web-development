# ---------- Стадія 1: збірка ----------
FROM node:24 AS builder

WORKDIR /app

# «Якірний» шар: поки package*.json не змінились, npm ci береться з кешу,
# і зміна коду не призводить до перевстановлення залежностей
COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---------- Стадія 2: production ----------
FROM node:24 AS production

LABEL org.opencontainers.image.title="Komora Board Games API" \
      org.opencontainers.image.description="REST API каталогу настільних ігор (лаб. 5)" \
      org.opencontainers.image.version="1.0.0"

ENV NODE_ENV=production

WORKDIR /app

# Лише production-залежності: без TypeScript, Jest і типів
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Скомпільований код зі стадії builder
COPY --from=builder /app/dist ./dist

# Порт, який слухає застосунок
EXPOSE 3000

# Непривілейований користувач, який уже є в офіційному образі node
USER node

CMD ["node", "dist/server.js"]
