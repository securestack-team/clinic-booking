#!/bin/bash
# Exécuté sur le serveur par le workflow deploy-aws.yml (via SSM), dans /opt/clinic déjà positionné
# sur le commit à déployer. Les images sont construites, scannées par Trivy, et ne remplacent
# les conteneurs en service que si le scan ne trouve aucune vulnérabilité High ou Critical corrigeable.
set -euo pipefail
cd /opt/clinic

COMPOSE=(docker compose -f docker-compose.yml -f infra/aws/docker-compose.aws.yml)
SITE_HOST=$(grep '^SITE_HOST=' .env | cut -d= -f2)
TRIVY_IMAGE=aquasec/trivy:0.74.0

echo "== Construction des images ($(git rev-parse --short HEAD))"
"${COMPOSE[@]}" build api web

echo "== Scan Trivy des images construites (échec sur High/Critical corrigeables)"
for image in clinic-api:latest clinic-web:latest; do
  docker run --rm \
    -v /var/run/docker.sock:/var/run/docker.sock:ro \
    -v trivy-cache:/root/.cache \
    "$TRIVY_IMAGE" image --quiet --scanners vuln \
    --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 "$image"
  echo "$image : aucune vulnérabilité High/Critical corrigeable"
done

echo "== Mise en service"
"${COMPOSE[@]}" up -d --remove-orphans

echo "== Vérification de santé"
for _ in $(seq 1 30); do
  if curl -fsS -m 5 "https://${SITE_HOST}/health" >/dev/null; then
    echo "Déployé : https://${SITE_HOST} ($(git rev-parse --short HEAD))"
    exit 0
  fi
  sleep 5
done
echo "La sonde /health ne répond pas après le déploiement." >&2
"${COMPOSE[@]}" ps >&2
exit 1
