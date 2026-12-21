# Caddy reconstruit pour le serveur AWS : même version que l'image officielle, mais compilée avec
# un Go et des dépendances à jour, sur une base Alpine mise à jour. Le scan Trivy de deploy.sh
# s'applique à cette image comme aux autres ; seules les CVE sans correctif publié sont listées
# dans infra/aws/.trivyignore, avec justification et date d'expiration.
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY main.go go.mod.in ./
RUN mv go.mod.in go.mod \
 && go get github.com/caddyserver/caddy/v2@v2.11.9 \
           golang.org/x/net@latest \
           github.com/klauspost/compress@latest \
 && go mod tidy \
 && CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o /out/caddy .

FROM caddy:2.11.9-alpine
# hadolint ignore=DL3018
RUN apk upgrade --no-cache \
 && addgroup -S -g 10001 caddy && adduser -S -D -H -u 10001 -G caddy caddy \
 && chown -R caddy:caddy /data /config
COPY --from=build /out/caddy /usr/bin/caddy
# Non-root : les ports 80/443 sont ouverts grâce au sysctl net.ipv4.ip_unprivileged_port_start
# (docker-compose.aws.yml), sans aucune capability.
USER caddy
