# PostgreSQL pour le serveur AWS : image officielle avec les paquets Alpine à jour. Le binaire
# gosu fourni par l'image est compilé avec un ancien Go (nombreuses CVE High/Critical dans la
# bibliothèque standard) : il est recompilé à l'identique avec un Go à jour.
FROM golang:1.27-alpine AS gosu
RUN CGO_ENABLED=0 GOBIN=/out go install -trimpath -ldflags "-s -w" github.com/tianon/gosu@latest

FROM postgres:17-alpine
# hadolint ignore=DL3018
RUN apk upgrade --no-cache
COPY --from=gosu /out/gosu /usr/local/bin/gosu
# Le script d'entrée officiel fonctionne sans root quand le volume appartient déjà à postgres.
USER postgres
