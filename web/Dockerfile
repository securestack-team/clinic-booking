# Static site: build with Node, serve with nginx running as non-root (port 8080).
# VITE_API_URL is a PUBLIC value baked into the bundle and into the CSP connect-src.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG VITE_API_URL=http://localhost:8080
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build \
    && sed -i "s|__API_URL__|${VITE_API_URL}|g" nginx.conf

# Image officielle nginx (branche stable), rendue non privilégiée ici : l'image
# nginxinc/nginx-unprivileged n'était plus reconstruite depuis octobre et embarquait un nginx
# vulnérable (4 CVE critiques au scan Trivy de l'image déployée, le 20 décembre).
FROM nginx:1.31-alpine
RUN apk upgrade --no-cache \
    && sed -i '/^user /d' /etc/nginx/nginx.conf \
    && sed -i 's,^pid .*,pid /tmp/nginx.pid;,' /etc/nginx/nginx.conf \
    && sed -i '/^http {/a\    client_body_temp_path /tmp/client_temp;\n    proxy_temp_path /tmp/proxy_temp;\n    fastcgi_temp_path /tmp/fastcgi_temp;\n    uwsgi_temp_path /tmp/uwsgi_temp;\n    scgi_temp_path /tmp/scgi_temp;' /etc/nginx/nginx.conf \
    && chown -R 101:0 /var/cache/nginx
COPY --from=build /app/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
USER 101
EXPOSE 8080
