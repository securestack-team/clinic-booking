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

FROM nginxinc/nginx-unprivileged:stable-alpine
# L'image de base n'est pas reconstruite assez souvent : le scan Trivy de l'image déployée
# (20 décembre) y a trouvé nginx et des paquets Alpine vulnérables, déjà corrigés en amont.
USER root
RUN apk upgrade --no-cache
COPY --from=build /app/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
USER 101
EXPOSE 8080
