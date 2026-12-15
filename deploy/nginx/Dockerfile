# Nginx reverse proxy with TLS.
# React SPA is served by the separate frontend container.
# Сертификаты: положите cert.pem + key.pem в deploy/nginx/ssl/ (см. infra/README.md)
# или при первом запуске с пустой папкой ssl сгенерируется самоподписанный.

FROM nginx:1.27-alpine

RUN apk add --no-cache openssl

COPY deploy/nginx/docker-entrypoint.d/40-init-tls.sh /docker-entrypoint.d/40-init-tls.sh
# Windows CRLF в репозитории ломает shebang в Linux → «not found» при старте nginx.
RUN sed -i 's/\r$//' /docker-entrypoint.d/40-init-tls.sh && chmod +x /docker-entrypoint.d/40-init-tls.sh

COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf

EXPOSE 80 443
