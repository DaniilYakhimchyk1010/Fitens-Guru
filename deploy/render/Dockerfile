# Один контейнер для Render: сервер отдаёт API и собранный сайт.
# Контекст сборки — корень проекта. Локальный запуск через docker-compose этот файл не использует.

FROM node:20-alpine AS site
WORKDIR /site
COPY frontend/package*.json frontend/.npmrc ./
RUN npm ci
COPY frontend/ ./
ENV VITE_API_BASE_URL=/api
RUN npm run build

FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache openssl
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/ ./
RUN npx prisma generate
COPY --from=site /site/dist ./public

ENV NODE_ENV=production STATIC_DIR=/app/public
CMD ["node", "src/server.js"]
