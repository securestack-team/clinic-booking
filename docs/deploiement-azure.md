# Déploiement sur Azure : procédure pas à pas

Procédure du **premier déploiement** de l'environnement `staging`. Ensuite, chaque merge sur
`main` déploie tout seul (`.github/workflows/deploy.yml`).

**Durée :** environ 30 minutes.

**Prérequis :**
- `az` et `terraform` installés ;
- `gh` connecté avec un compte admin du repo ;
- #49 (Terraform) et #50 (deploy) mergées.

Aucune image n'est construite sur la machine locale : `az acr build` construit les images dans
Azure. Il n'y a donc **pas besoin de Docker en local**.

> Toutes les commandes partent de la racine du repo, dans **le même terminal** : les variables
> définies au début servent jusqu'à la fin.

## 1. Connexion et variables

```bash
az login
az account show --query "{abonnement:name, id:id}" -o table   # vérifier : Azure for Students

export SUB_ID=$(az account show --query id -o tsv)
export TENANT_ID=$(az account show --query tenantId -o tsv)
export LOCATION=francecentral
export REPO=securestack-team/clinic-booking
```

## 2. Stockage du state Terraform (une seule fois)

Le state contient les secrets (mot de passe PostgreSQL, clé JWT) : il ne doit **jamais** être
dans le repo ni sur un disque local partagé.

```bash
export TFSTATE_RG=rg-clinicbooking-tfstate
export TFSTATE_SA=sttfclinic$RANDOM        # nom unique dans tout Azure
az group create -n $TFSTATE_RG -l $LOCATION
az storage account create -n $TFSTATE_SA -g $TFSTATE_RG -l $LOCATION \
  --sku Standard_LRS --min-tls-version TLS1_2 --allow-blob-public-access false
az storage container create -n tfstate --account-name $TFSTATE_SA --auth-mode login

cat > infra/terraform/backend.hcl <<EOF
resource_group_name  = "$TFSTATE_RG"
storage_account_name = "$TFSTATE_SA"
container_name       = "tfstate"
key                  = "staging.tfstate"
use_azuread_auth     = true
EOF
```

`backend.hcl` est ignoré par git.

Si `terraform init` refuse l'accès au container, donne-toi le rôle **Storage Blob Data
Contributor** sur le storage account :

```bash
az role assignment create --assignee $(az ad signed-in-user show --query id -o tsv) \
  --role "Storage Blob Data Contributor" \
  --scope $(az storage account show -n $TFSTATE_SA -g $TFSTATE_RG --query id -o tsv)
```

## 3. Secrets de l'infrastructure (jamais écrits dans un fichier commité)

```bash
export TF_VAR_postgres_admin_password="$(openssl rand -hex 24)"
export TF_VAR_jwt_key="$(openssl rand -base64 48 | tr -d '\n')"
cp infra/terraform/terraform.tfvars.example infra/terraform/terraform.tfvars
# Éditer terraform.tfvars : mettre ton e-mail dans budget_alert_emails
# (il reçoit les alertes de budget et de sécurité).
```

## 4. Registre, puis images de départ

```bash
cd infra/terraform
terraform init -backend-config=backend.hcl
terraform apply -target=azurerm_container_registry.main
export ACR=$(terraform output -raw acr_login_server | cut -d. -f1)
cd ../..

az acr build -r $ACR -t clinic-api:bootstrap ./api
# L'URL de l'API n'est pas encore connue : la pipeline reconstruira le site avec la bonne URL.
az acr build -r $ACR -t clinic-web:bootstrap --build-arg VITE_API_URL=https://placeholder.invalid ./web
```

## 5. Infrastructure complète

```bash
cd infra/terraform
terraform apply        # relire le plan : environ 25 ressources, aucune suppression
terraform output
export RG=$(terraform output -raw resource_group_name)
export API_APP=$(terraform output -raw api_container_app_name)
export WEB_APP=$(terraform output -raw web_container_app_name)
export API_URL=$(terraform output -raw api_url)
cd ../..
curl -fsS $API_URL/health && echo " ← API OK"
```

Si `/health` renvoie une erreur, consulte les journaux :

```bash
az containerapp logs show -n $API_APP -g $RG --tail 50
```

## 6. Identité de la pipeline (OIDC, sans mot de passe)

On utilise une **identité managée** avec un credential fédéré : pas de secret client, et ça
fonctionne même si le tenant de l'école interdit de créer des « app registrations ».

```bash
az identity create -n id-github-deploy -g $RG -l $LOCATION
export DEPLOY_CLIENT_ID=$(az identity show -n id-github-deploy -g $RG --query clientId -o tsv)
export DEPLOY_PRINCIPAL=$(az identity show -n id-github-deploy -g $RG --query principalId -o tsv)

# Seul un job GitHub de l'environnement "staging" de CE repo peut obtenir un jeton Azure.
az identity federated-credential create -n github-staging \
  --identity-name id-github-deploy -g $RG \
  --issuer https://token.actions.githubusercontent.com \
  --subject "repo:$REPO:environment:staging" \
  --audiences api://AzureADTokenExchange

# Moindre privilège : pousser des images dans CE registre, et mettre à jour CES deux apps.
az role assignment create --assignee-object-id $DEPLOY_PRINCIPAL --assignee-principal-type ServicePrincipal \
  --role AcrPush --scope $(az acr show -n $ACR --query id -o tsv)
for app in $API_APP $WEB_APP; do
  az role assignment create --assignee-object-id $DEPLOY_PRINCIPAL --assignee-principal-type ServicePrincipal \
    --role Contributor --scope $(az containerapp show -n $app -g $RG --query id -o tsv)
done
```

## 7. Configuration GitHub

```bash
# Environnement "staging", limité à la branche main.
gh api -X PUT repos/$REPO/environments/staging --input - <<'EOF'
{ "deployment_branch_policy": { "protected_branches": false, "custom_branch_policies": true } }
EOF
gh api -X POST repos/$REPO/environments/staging/deployment-branch-policies -f name=main -f type=branch

# Identifiants OIDC : ce ne sont pas des mots de passe, mais on les garde en secrets d'environnement.
gh secret set AZURE_CLIENT_ID       --env staging --body "$DEPLOY_CLIENT_ID"
gh secret set AZURE_TENANT_ID       --env staging --body "$TENANT_ID"
gh secret set AZURE_SUBSCRIPTION_ID --env staging --body "$SUB_ID"

gh variable set ACR_NAME             --body "$ACR"   # au niveau du DÉPÔT : deploy.yml s'en sert pour s'activer
gh variable set AZURE_RESOURCE_GROUP --body "$RG"
gh variable set API_CONTAINER_APP    --body "$API_APP"
gh variable set WEB_CONTAINER_APP    --body "$WEB_APP"
gh variable set STAGING_URL          --body "$API_URL"   # utilisé aussi par le scan ZAP
```

## 8. Premier déploiement par la pipeline

```bash
gh workflow run "Deploy Staging" --ref main
gh run watch $(gh run list --workflow "Deploy Staging" -L 1 --json databaseId -q '.[0].databaseId')
```

Quand le déploiement réussit, le workflow **DAST** lance automatiquement ZAP contre
`STAGING_URL`.

## 9. Vérifications et captures pour le rapport

| Capture (`docs/captures/`) | Comment |
|---|---|
| `deploy-01-run-vert.png` | Le run *Deploy Staging* : verify-gates → build → Trivy → OIDC → update |
| `deploy-02-site-login.png` | Le site web Azure (`terraform output web_url`), connecté, avec la liste des RDV |
| `deploy-03-oidc.png` | Le credential fédéré dans le portail : aucun secret client |
| `dast-01-zap-staging.png` | Le résumé du job *OWASP ZAP (staging Azure)* |
| `monitoring-01-alerte.png` | L'e-mail ou le portail : alerte « rate-limit-429 » déclenchée |

Pour déclencher les alertes 401 et 429 (l'e-mail arrive en 5 à 10 minutes) :

```bash
for i in $(seq 1 12); do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST $API_URL/api/auth/login \
    -H 'Content-Type: application/json' -d '{"email":"x@example.test","password":"wrong"}'
done
# Attendu : quelques 401, puis des 429 (rate limiting).
```

## 10. Coûts

- Budget : alerte e-mail à 50, 80 et 100 % (`budget.tf`).
- Pause entre deux sessions de travail :

  ```bash
  az postgres flexible-server stop -g $RG -n $(az postgres flexible-server list -g $RG --query '[0].name' -o tsv)
  ```

- **Après la soutenance :**

  ```bash
  cd infra/terraform && terraform destroy
  az group delete -n $TFSTATE_RG
  ```

  Supprime aussi les secrets et variables GitHub ci-dessus.
