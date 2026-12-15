#!/bin/sh
set -e
if [ -s /etc/nginx/ssl/cert.pem ] && [ -s /etc/nginx/ssl/key.pem ]; then
  echo "TLS: using existing cert.pem / key.pem in deploy/nginx/ssl"
else
  echo "TLS: no cert.pem+key.pem — generating self-signed (replace for trusted certs, см. infra/README.md)"
  mkdir -p /etc/nginx/ssl
  openssl req -x509 -nodes -days 825 -newkey rsa:2048 \
    -keyout /etc/nginx/ssl/key.pem \
    -out /etc/nginx/ssl/cert.pem \
    -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
fi