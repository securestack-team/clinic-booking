# Environnement de démonstration sur AWS

Le crédit Azure for Students étant épuisé, l'infrastructure Azure (`infra/terraform/`) reste prête mais non déployée.
Ce dossier déploie une **démonstration** de l'application sur un compte AWS : un serveur EC2 unique qui exécute
le `docker-compose.yml` du dépôt (PostgreSQL, API, site web) derrière **Caddy**, qui obtient un certificat HTTPS.

| Choix | Pourquoi |
| --- | --- |
| Pas de port 22, accès par SSM Session Manager | aucune clé SSH à gérer, accès journalisé dans CloudTrail |
| Entrée : 443, et 80 seulement pour ACME et la redirection | surface minimale |
| Sortie : 80 et 443 uniquement | le serveur ne peut joindre que des services web |
| IMDSv2 obligatoire, limite de saut à 1 | les conteneurs ne peuvent pas lire les identifiants de l'instance |
| Disque chiffré, profil IAM limité à SSM | moindre privilège |
| Secrets générés sur le serveur au premier démarrage | ils ne sont ni dans Terraform, ni dans le state, ni dans Git |
| Site et API sur la même origine (`/api/*`) | CSP `connect-src` stricte, pas de CORS à ouvrir |

## Déployer

```bash
aws login --region eu-north-1          # identifiants temporaires de la console, aucune clé stockée
cd infra/aws
terraform init
terraform apply -var git_ref=main
```

La sortie `url` donne l'adresse (`https://<ip>.sslip.io`). Le premier démarrage (Docker, compilation de l'API
et du site) prend environ 10 minutes ; il est journalisé dans `/var/log/clinic-deploy.log`.

## Déploiement continu

Chaque fusion sur `main` lance `.github/workflows/deploy-aws.yml` :

1. même barrière que le déploiement Azure : branche `main` uniquement, CI et Security réussis sur le SHA exact ;
2. connexion par OIDC au rôle `clinic-demo-github-deploy` (`deploy_role.tf`), qui n'accepte que l'environnement
   GitHub `aws-demo`, lui-même restreint à `main` ; le rôle ne peut qu'envoyer une commande SSM à ce serveur ;
3. sur le serveur, `deploy.sh` construit toutes les images (API, site, et Caddy et PostgreSQL reconstruits
   dans `images/`), les scanne avec Trivy **avant** de remplacer les conteneurs, puis vérifie `/health`.
   Tout High/Critical bloque ; seule une CVE sans correctif publié peut figurer dans `.trivyignore`,
   justifiée et avec une date d'expiration. Les rapports JSON complets restent sur le serveur dans
   `/opt/clinic-reports/<date>-<sha>/` ; le journal du déploiement (tableaux Trivy) est archivé comme
   artefact du workflow pendant 90 jours. Caddy et PostgreSQL tournent sans root ;
4. le workflow DAST scanne ensuite l'URL publique (`STAGING_URL`).

Variables de dépôt : `AWS_DEPLOY_ROLE_ARN`, `AWS_INSTANCE_ID`, `AWS_REGION`, `STAGING_URL` (aucun secret).

## Surveillance

`monitoring.tf` : journaux d'accès Caddy vers CloudWatch Logs, alarmes 401 / 403 / 429 / 5xx (mêmes seuils
qu'Azure), sonde HTTPS Route 53 sur `/health`, alarme CPU, récupération automatique de l'instance, e-mails SNS
(`-var alert_email=...` à l'apply, l'abonnement doit être confirmé depuis la boîte mail).

## Administrer

```bash
aws ssm start-session --target "$(terraform output -raw instance_id)"
sudo tail -f /var/log/clinic-deploy.log
sudo grep SEED_DOCTOR_PASSWORD /opt/clinic/.env   # mot de passe des comptes médecins de démonstration
```

## Limites connues

- Un seul serveur, pas de haute disponibilité ni de sauvegarde de la base : c'est une démonstration.
- L'API voit toutes les requêtes venir de Caddy : la limite de 5 tentatives de connexion par minute est donc
  partagée entre tous les visiteurs (prendre en compte `X-Forwarded-For` serait l'étape suivante).
- Pas de flow logs VPC (exception Checkov documentée dans `main.tf`).

## Détruire

```bash
terraform destroy
```
