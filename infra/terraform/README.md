# Infrastructure Azure (Terraform)

Resource group, registre d'images (ACR), réseau privé, PostgreSQL, Container Apps (API + web),
Log Analytics et alerte de budget.

| Fichier | Rôle |
|---|---|
| `versions.tf` | Version de Terraform, provider `azurerm` 5.10.x, backend distant |
| `variables.tf` | Variables ; les secrets (`postgres_admin_password`, `jwt_key`) sont `sensitive` |
| `main.tf` | Resource group + registre d'images (sans compte admin) |
| `network.tf` | VNet, subnets délégués, NSG, zone DNS privée |
| `postgres.tf` | PostgreSQL Flexible Server B1ms, privé, TLS obligatoire |
| `container_apps.tf` | Log Analytics, environnement, identités managées (AcrPull), apps `api` et `web` |
| `budget.tf` | Alerte de budget mensuel (50 / 80 / 100 %) |
| `monitoring.tf` | Alertes Azure Monitor : pics de 401 / 403, rate limiting (429), erreurs 5xx, redémarrages de l'API |
| `outputs.tf` | URL de l'API et du web, noms des apps, adresse du registre |
| `.terraform.lock.hcl` | Versions exactes des providers (commité, comme un lockfile) |

## Vérifier sans rien créer sur Azure

```bash
terraform fmt -check
terraform init -backend=false
terraform validate
```

## Déploiement initial (une seule fois)

Les Container Apps ont besoin d'images qui existent déjà dans l'ACR. Ordre :

1. `terraform apply -target=azurerm_container_registry.main` (crée le registre).
2. Pousser une première image de chaque app avec le tag `bootstrap`
   (`az acr build -r <acr> -t clinic-api:bootstrap ./api`, idem `clinic-web:bootstrap ./web`
   avec `--build-arg VITE_API_URL=https://<url-api>`).
3. `terraform apply` complet. Les secrets viennent de l'environnement :
   `TF_VAR_postgres_admin_password`, `TF_VAR_jwt_key`, et `budget_alert_emails` dans un
   `terraform.tfvars` non commité (voir `terraform.tfvars.example`).

Ensuite la pipeline (`deploy.yml`) met à jour l'image avec `az containerapp update` (tag = SHA du
commit). Terraform ignore ce changement d'image (`ignore_changes`) pour ne pas l'écraser.

## Sécurité

- **Aucun secret** dans ces fichiers.
  - Le state est stocké dans un storage account Azure (`backend.hcl`, non commité, voir
    `backend.hcl.example`). Il contient les secrets : l'accès au storage account doit rester limité.
  - La pipeline se connecte à Azure par OIDC.
- **Registre sans compte admin** : les apps tirent leurs images par identité managée (`AcrPull`).
- **PostgreSQL non public** : `public_network_access_enabled = false`, subnet délégué, zone DNS
  privée, NSG qui n'autorise que le subnet des apps sur le port 5432. TLS 1.2 obligatoire.
- **Secrets des apps** : chaîne de connexion et clé JWT sont des secrets Container Apps
  (références `secret_name`), fournis par variables Terraform `sensitive`.
- **HTTPS uniquement** : `allow_insecure_connections = false`, NSG qui n'ouvre que le port 443.
- **CORS** : l'API n'accepte que l'origine du site web (`Cors__AllowedOrigins__0`).
- **Checkov** : 0 échec. Chaque contrôle ignoré a sa justification écrite à côté de la
  ressource (`#checkov:skip`) : fonctions réservées au SKU Premium de l'ACR, géo-redondance
  et haute disponibilité de PostgreSQL (coût), accès privé par injection VNet plutôt que
  private endpoint.
