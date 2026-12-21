#!/bin/bash
# Exécuté sur le serveur par le workflow deploy-aws.yml (via SSM), dans /opt/clinic déjà positionné
# sur le commit à déployer. Toutes les images sont construites, scannées par Trivy, et ne remplacent
# les conteneurs en service que si le scan ne trouve aucune vulnérabilité High ou Critical.
set -euo pipefail
cd /opt/clinic

COMPOSE=(docker compose -f docker-compose.yml -f infra/aws/docker-compose.aws.yml)
SITE_HOST=$(grep '^SITE_HOST=' .env | cut -d= -f2)
TRIVY_IMAGE=aquasec/trivy:0.74.0

echo "== Construction des images ($(git rev-parse --short HEAD))"
"${COMPOSE[@]}" build --pull

# Toutes les images que compose va démarrer sont scannées, y compris Caddy et PostgreSQL.
# Aucun filtre --ignore-unfixed : tout High/Critical bloque, sauf une CVE listée dans
# infra/aws/.trivyignore (uniquement sans correctif publié, justifiée, avec date d'expiration).
REPORTS="/opt/clinic-reports/$(date -u +%Y%m%dT%H%M%SZ)-$(git rev-parse --short HEAD)"
mkdir -p "$REPORTS"
mapfile -t IMAGES < <("${COMPOSE[@]}" config --images | sort -u)
echo "== Scan Trivy de ${#IMAGES[@]} images (échec sur tout High/Critical) ; rapports : $REPORTS"
failed=0
for image in "${IMAGES[@]}"; do
  name=${image//[:\/]/_}
  set +e
  docker run --rm \
    -v /var/run/docker.sock:/var/run/docker.sock:ro \
    -v trivy-cache:/root/.cache \
    -v "$PWD/infra/aws/.trivyignore:/trivyignore:ro" \
    -v "$REPORTS:/reports" \
    "$TRIVY_IMAGE" image --quiet --scanners vuln \
    --severity HIGH,CRITICAL --ignorefile /trivyignore --show-suppressed --exit-code 1 \
    --format json --output "/reports/$name.json" "$image"
  code=$?
  set -e
  # Rapport lisible dans le journal du déploiement (archivé comme artefact par le workflow).
  docker run --rm -v "$REPORTS:/reports" "$TRIVY_IMAGE" convert --quiet --format table "/reports/$name.json"
  if [ "$code" -eq 0 ]; then
    echo "$image : aucune vulnérabilité High/Critical"
  else
    echo "$image : vulnérabilités High/Critical, déploiement refusé" >&2
    failed=1
  fi
done
if [ "$failed" -ne 0 ]; then
  echo "Scan Trivy en échec : les conteneurs en service ne sont pas remplacés." >&2
  exit 1
fi

echo "== Mise en service"
# Caddy tourne sans root : ses volumes créés par les versions précédentes
# (fichiers appartenant à root) sont remis à leurs propriétaires. Sans effet s'ils le sont déjà.
docker run --rm --user 0 --entrypoint chown -v clinic_caddy-data:/data -v clinic_caddy-config:/config \
  clinic-caddy:latest -R 10001:10001 /data /config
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
