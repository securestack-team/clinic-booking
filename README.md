# Clinic Booking : pipeline DevSecOps augmentée par IA

[![CI](https://github.com/securestack-team/clinic-booking/actions/workflows/ci.yml/badge.svg)](https://github.com/securestack-team/clinic-booking/actions/workflows/ci.yml)
[![Security](https://github.com/securestack-team/clinic-booking/actions/workflows/security.yml/badge.svg)](https://github.com/securestack-team/clinic-booking/actions/workflows/security.yml)
[![DAST](https://github.com/securestack-team/clinic-booking/actions/workflows/dast.yml/badge.svg)](https://github.com/securestack-team/clinic-booking/actions/workflows/dast.yml)

Projet du module *Sécurité des applications et des services* (IRISI 3, FST Marrakech, Pr. Yassine
Sadqi).

**L'application :** prise de rendez-vous en clinique. Elle comprend :
- une API ASP.NET Core ;
- un site web React ;
- une application mobile React Native ;
- une base PostgreSQL.

**Le sujet du projet :** la **pipeline DevSecOps** qui protège cette application. Chaque Pull
Request est automatiquement :
1. compilée et testée ;
2. analysée par six scanners de sécurité ; ZAP analyse aussi les PR touchant le périmètre API ;
3. triée par un agent IA qui calcule un score de risque ;
4. susceptible de recevoir une PR corrective du bot, dans son périmètre contrôlé ;
5. bloquée tant qu'une faille grave ou un secret subsiste ;
6. relue par un humain avant d'être fusionnée.

Les pratiques et le cycle de vie suivent Prates & Pereira (2025), *DevSecOps practices and
tools*, International Journal of Information Security 24:11.

## Sommaire

1. [Équipe](#équipe)
2. [Architecture](#architecture)
3. [Structure du dépôt](#structure-du-dépôt)
4. [Prérequis](#prérequis)
5. [Installation et exécution locale](#installation-et-exécution-locale)
6. [Configuration](#configuration)
7. [Tests](#tests)
8. [La pipeline DevSecOps](#la-pipeline-devsecops)
9. [Déploiement et monitoring](#déploiement-et-monitoring)
10. [Mesures de sécurité de l'application](#mesures-de-sécurité-de-lapplication)
11. [Documentation](#documentation)
12. [Contribuer](#contribuer)

## Équipe

| Membre | Module |
|---|---|
| Ali DRISSI | Cloud (Terraform, déploiement, monitoring) + site web React |
| Hajar ELASRI | Moteur de sécurité et CI/CD (workflows, scanners, quality gate) |
| Mohammed EL OMRI | Agent IA de triage + threat model |
| Abdedaym CHAKRA | Remédiation automatique + tests de sécurité |
| Freddy OUEDRAOGO | API ASP.NET Core + application mobile |

## Architecture

**AWS est l'environnement opérationnel de démonstration.** Azure constitue une architecture
Terraform préparée et validée, **non déployée** (crédit Azure for Students épuisé).

```mermaid
flowchart LR
  WebClient[Navigateur] -->|HTTPS| Caddy
  Mobile["Mobile Expo / SecureStore"] -->|HTTPS + JWT| Caddy
  subgraph AWS["AWS — démonstration opérationnelle, EC2 unique"]
    subgraph Compose["Docker Compose — réseau interne"]
      Caddy["Caddy — terminaison TLS"] -->|"/"| Web["React / nginx non-root"]
      Caddy -->|"/api/* et /health"| API["ASP.NET Core 10 / Identity / JWT"]
      API --> DB[(PostgreSQL 17)]
    end
    Logs[CloudWatch Logs et alarmes] --> SNS["SNS — notifications e-mail"]
    Probe["Route 53 — sonde HTTPS /health"] --> Logs
    Caddy -->|journaux| Logs
    API -->|journaux| Logs
  end
  GH["GitHub Actions — CI et Security, même SHA"] -->|OIDC / SSM| Compose
  GH --> ZAP["DAST ZAP — API locale puis démonstration AWS"]
  Azure["Azure préparé, non déployé : ACR / Container Apps / PostgreSQL privé / Monitor"]
```

Le navigateur et l'API partagent la même origine sur AWS ; la base n'est pas exposée.
Le déploiement reste une démonstration sur un serveur unique, sans haute disponibilité ni
sauvegarde de base automatisée. Les DFD de sécurité sont dans
[`docs/diagrams/`](docs/diagrams/) ; la configuration AWS dans [`infra/aws/`](infra/aws/README.md).

## Structure du dépôt

```
api/                     API ASP.NET Core (.NET 10)
  src/ClinicBooking.Api/   endpoints, authentification JWT, EF Core, migrations
  tests/                   tests xUnit d'intégration et de sécurité
  Dockerfile               image durcie (chiseled, non-root)
web/                     site web React + Vite + TypeScript (servi par nginx non-root)
mobile/                  application Expo (React Native)
security/agent/          agent IA de triage des rapports SARIF (Python)
security/remediation/    bot de remédiation automatique (Python)
infra/aws/               démonstration EC2, Caddy, CloudWatch, SNS, OIDC/SSM et scans d’images
infra/terraform/         architecture Azure validée, non déployée
.github/workflows/       ci.yml, security.yml, dast.yml, deploy-aws.yml, deploy.yml
.github/dependabot.yml   mises à jour automatiques des dépendances
docs/                    threat model, analyse de risques, tests, preuves, captures
docker-compose.yml       environnement local complet (API + PostgreSQL + web)
.env.example             modèle de configuration locale (sans secret réel)
```

## Prérequis

| Outil | Version | Pour |
|---|---|---|
| Git | version récente | cloner le dépôt |
| Docker + Docker Compose | Engine avec Compose v2 récent, ou Docker Desktop | lancer les services locaux |
| OpenSSL, curl et jq | versions récentes | générer les secrets et essayer l’API |
| .NET SDK | 10.0 | développer et tester l'API sans Docker |
| Node.js | 22 LTS | développer le site web et l'application mobile |
| Python | 3.12 | tester l'agent IA et la remédiation |
| Terraform | ≥ 1.9 | valider les infrastructures AWS et Azure |
| AWS CLI | v2 avec prise en charge de la session choisie | administration AWS, facultative en local |
| Azure CLI | 2.x | cible Azure, facultative en local |

## Installation et exécution locale

### 1. Cloner et configurer

```bash
git clone https://github.com/securestack-team/clinic-booking.git
cd clinic-booking
cp .env.example .env
```

Dans `.env`, remplacer au minimum `POSTGRES_PASSWORD` et `JWT_KEY` par des valeurs aléatoires :

```bash
openssl rand -hex 24          # pour POSTGRES_PASSWORD
openssl rand -base64 48       # pour JWT_KEY (32 octets minimum)
```

Le fichier `.env` est ignoré par Git : il ne doit jamais être commité.

Pour créer les deux comptes médecins de démonstration (`doctor1@clinic.local`,
`doctor2@clinic.local`), mettre aussi `SEED_ENABLED=true` et un mot de passe robuste dans
`SEED_DOCTOR_PASSWORD`.

### 2. Lancer l'application

```bash
docker compose up -d --build
```

| Service | Adresse | Remarque |
|---|---|---|
| Site web | http://localhost:5173 | inscription, connexion, rendez-vous |
| API | http://localhost:8080/health | renvoie `Healthy` |
| Swagger | http://localhost:8080/swagger | **uniquement** quand `ASPNETCORE_ENVIRONMENT=Development` |
| PostgreSQL | non exposé | accessible seulement par l'API, sur le réseau interne Docker |

Les ports ne sont ouverts que sur `127.0.0.1`. Les migrations de la base sont appliquées au
démarrage en local (`Database__MigrateOnStartup=true`).

### 3. Essayer l'API

```bash
# Inscription (le compte reçoit toujours le rôle Patient)
curl -s -X POST http://localhost:8080/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"patient1@example.com","password":"Str0ng!Passw0rd"}'

# Connexion : renvoie un access token valable 15 minutes
TOKEN=$(curl -s -X POST http://localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"patient1@example.com","password":"Str0ng!Passw0rd"}' | jq -r .accessToken)

# Mes rendez-vous (uniquement les miens)
curl -s http://localhost:8080/api/appointments -H "Authorization: Bearer $TOKEN"
```

| Méthode | Route | Accès |
|---|---|---|
| `POST` | `/api/auth/register` | public, limité à 5 requêtes par minute et par IP |
| `POST` | `/api/auth/login` | public, limité à 5 requêtes par minute et par IP |
| `GET` | `/api/doctors` | utilisateur connecté |
| `GET` | `/api/appointments?page=&pageSize=` | patient (les siens), médecin (les siens), admin (tous) |
| `GET` | `/api/appointments/{id}` | propriétaire ou admin, sinon `404` |
| `POST` | `/api/appointments` | patient uniquement ; créneau déjà pris → `409` |
| `DELETE` | `/api/appointments/{id}` | patient propriétaire, médecin concerné ou admin |

### 4. Arrêter

```bash
docker compose down        # garde les données
docker compose down -v     # supprime aussi la base
```

### Sans Docker (développement)

```bash
# API : configurer la base et la clé JWT avec les user-secrets (voir api/README.md)
(cd api && dotnet run --project src/ClinicBooking.Api --launch-profile http --urls http://localhost:8080)

# Dans un autre terminal, depuis la racine : http://localhost:5173
(cd web && npm ci && VITE_API_URL=http://localhost:8080 npm run dev)
```

PostgreSQL doit être disponible et configuré avant le lancement sans Docker ; voir
[`api/README.md`](api/README.md) pour la connexion, les migrations et les user-secrets.
Les variables du fichier `.env` Docker ne sont pas automatiquement chargées par `dotnet run`.

### Application mobile

```bash
cd mobile
npm ci
export EXPO_PUBLIC_API_URL=https://<url-https-de-l-api>   # le client refuse HTTP en clair
npm start                                                  # puis scanner le QR code avec Expo Go
```

L’URL doit être accessible depuis le téléphone : `localhost` désigne le téléphone, et
l’API HTTP locale nécessite une exposition HTTPS adaptée. Expo Go sert le développement ;
les captures fournies par Freddy sont dans [`mobile-preview-captures/`](mobile-preview-captures/).

Le token est stocké dans `expo-secure-store`, jamais dans AsyncStorage. Détails et build APK :
[`mobile/README.md`](mobile/README.md).

## Configuration

Toute la configuration passe par des variables d'environnement. Aucun secret n'est dans le
dépôt.

| Variable | Rôle | Défaut local |
|---|---|---|
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | base PostgreSQL | à définir dans `.env` |
| `JWT_KEY` | clé de signature des tokens (≥ 32 octets) | à définir dans `.env` |
| `JWT_ISSUER`, `JWT_AUDIENCE` | émetteur et audience du token | `ClinicBooking` |
| `ASPNETCORE_ENVIRONMENT` | `Development` active Swagger ; `Production` active HSTS | `Development` |
| `CORS_ALLOWED_ORIGIN` | seule origine autorisée à appeler l'API | `http://localhost:5173` |
| `AUTH_RATE_LIMIT_PERMIT_LIMIT`, `AUTH_RATE_LIMIT_WINDOW_SECONDS` | limite des routes d'authentification | `5` par `60` s |
| `SEED_ENABLED`, `SEED_DOCTOR_PASSWORD` | comptes médecins de démonstration | désactivé |
| `VITE_API_URL` (web) | URL de l’API injectée au build | `http://localhost:8080` en local ; même origine sur AWS |
| `EXPO_PUBLIC_API_URL` (mobile) | URL HTTPS de l’API, accessible depuis le téléphone | à définir, HTTP refusé |

Secrets de la pipeline (paramètres GitHub, jamais dans le code) :

| Secret / variable | Utilisé par |
|---|---|
| `GEMINI_API_KEY` | agent IA de triage et patchs proposés par la remédiation |
| `AUTOFIX_TOKEN` (optionnel) | bot de remédiation, pour relancer la pipeline sur ses PR |
| `AWS_DEPLOY_ROLE_ARN`, `AWS_INSTANCE_ID`, `AWS_REGION` | variables de dépôt pour le CD AWS par OIDC/SSM ; environnement `aws-demo` |
| `STAGING_URL` | URL HTTPS de démonstration utilisée par le CD et le DAST (AWS actuellement) |
| `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` | connexion OIDC du déploiement (environnement `staging`) |
| `ACR_NAME`, `AZURE_RESOURCE_GROUP`, `API_CONTAINER_APP`, `WEB_CONTAINER_APP` | déploiement et scan ZAP du staging |

## Tests

| Partie | Commande (depuis le dossier indiqué) | Ce qui est vérifié |
|---|---|---|
| API | `api/` : `dotnet test` | endpoints, et tests de sécurité : 401 (sans token, token expiré ou mal signé), accès au rendez-vous d'un autre patient → 404 (BOLA), `patientId` forgé ignoré, 403 par rôle, 400, 409, 429, HSTS, CORS, erreurs sans détails internes, Swagger absent en production |
| Web | `web/` : `npm ci && npm run lint && npm test && npm run build` | tests de pagination, typage, règles `eslint-plugin-security` |
| Mobile | `mobile/` : `npm ci && npm run typecheck && npm run test:session` | cycle de session du token |
| Agent IA | `security/agent/` : `python3 -m unittest` | parsing SARIF, déduplication, score, masquage des secrets, sortie du LLM validée |
| Remédiation | `security/remediation/` : `python3 -m unittest` | correctifs, garde-fous (chemins interdits, taille, pas de merge) |
| Infra | `infra/aws/` ou `infra/terraform/` : `terraform init -backend=false && terraform validate` | configuration Terraform |

Les tests de l'API utilisent EF Core InMemory et une clé JWT générée pour les tests. Le test
de concurrence sur PostgreSQL réel s'active avec la variable `CLINICBOOKING_TEST_POSTGRES`.
En CI, cette variable active le test PostgreSQL sur une base jetable. Pour inclure le test
d’isolation Docker de la remédiation : `RUN_SANDBOX_DOCKER_TESTS=1 python3 -m unittest`
dans `security/remediation/` (Docker requis).
Le détail des tests de sécurité est dans [`docs/tests-securite.md`](docs/tests-securite.md).

## La pipeline DevSecOps

### Workflows

| Workflow | Déclencheur | Jobs |
|---|---|---|
| [`ci.yml`](.github/workflows/ci.yml) | `pull_request`, `push` sur `main`, `workflow_dispatch` | builds et tests .NET/web/mobile ; audits NuGet/npm, blocage High/Critical |
| [`security.yml`](.github/workflows/security.yml) | `pull_request`, `push` sur `main`, `workflow_dispatch` | Gitleaks, Trivy, Semgrep, Checkov, Hadolint, CodeQL **Actions, C#, JS/TS et Python** ; tests agent/remédiation ; triage et propositions sur PR |
| [`dast.yml`](.github/workflows/dast.yml) | PR modifiant `api/**`, `docker-compose.yml`, ce workflow ou `.github/scripts/zap_summary.py` ; push `main` ; fin de `Deploy Staging` ou `Deploy AWS demo` ; lancement manuel | ZAP authentifié contre l’API locale en Production ; staging après succès du déploiement ou lancement manuel si `STAGING_URL` est défini ; blocage sur High |
| [`deploy-aws.yml`](.github/workflows/deploy-aws.yml) | push `main`, `workflow_dispatch` | branche `main` et CI/Security réussis au SHA exact → OIDC → SSM → build et scan des **quatre images** → remplacement des conteneurs → `/health` ; ignoré sans `AWS_DEPLOY_ROLE_ARN` |
| [`deploy.yml`](.github/workflows/deploy.yml) | push `main`, `workflow_dispatch` | cible Azure préparée : mêmes barrières → build/scan → ACR → Container Apps ; ignoré sans `ACR_NAME` |

Les scanners publient des rapports SARIF et des artefacts ; les tests produisent leurs
résumés, ZAP des rapports HTML/JSON/Markdown, le CD AWS un journal de déploiement.
Les jobs de scans s’exécutent en parallèle ; le triage dépend de leurs résultats.
Le Risk Score IA ne remplace jamais les sévérités brutes des gates.

### Protection de `main` (ruleset)

- Aucun push direct, aucun force-push, aucune exception, même pour les administrateurs.
- Pull Request obligatoire avec **1 approbation** d'un autre membre.
- **14 checks obligatoires** : Gitleaks, Trivy, Semgrep, Checkov, Hadolint ; les quatre
  analyses CodeQL (Actions, C#, JS/TS, Python) ; Build & Test (.NET, web, mobile) ;
  Agent tests (read-only) et Remediation tests (read-only).
- Le DAST est automatisé, mais ne figure pas dans les checks obligatoires du ruleset.
- Une alerte CodeQL de sévérité **High ou plus** bloque la fusion.

### Résultats finaux vérifiés

État GitHub consulté le **21 décembre 2026**, `main` :
[`6c36ac2`](https://github.com/securestack-team/clinic-booking/commit/6c36ac2af8ad8bf067b2a29d93ec572e971b5c52).
Ces résultats proviennent des exécutions existantes, sans relancer les workflows.

| Résultat | Preuve et portée |
|---|---|
| **61 tests API, 4 Web, 2 mobiles réussis** | [CI du commit final](https://github.com/securestack-team/clinic-booking/actions/runs/50876791065), dont PostgreSQL jetable ; les 2 tests mobiles couvrent le cycle de session, pas une campagne complète sur appareil |
| **92 tests de remédiation réussis** | [Security du commit final](https://github.com/securestack-team/clinic-booking/actions/runs/50876790817), isolation Docker activée ; également 90 tests agent et 5 tests de gate |
| **42 menaces modélisées** | Registre T1–T42 : [`docs/risk-assessment.md`](docs/risk-assessment.md) ; ce sont des scénarios STRIDE, pas 42 vulnérabilités découvertes |
| **3 déploiements automatiques AWS réussis** | [Premier](https://github.com/securestack-team/clinic-booking/actions/runs/50838413911), [deuxième](https://github.com/securestack-team/clinic-booking/actions/runs/50850210318), [dernier](https://github.com/securestack-team/clinic-booking/actions/runs/50876791119) : OIDC/SSM et contrôle public `/health` ; le dernier déploie le SHA ci-dessus |
| **DAST AWS : 0 High, 0 Medium, 2 Low, 4 Info** | [Exécution finale](https://github.com/securestack-team/clinic-booking/actions/runs/50877450195), artefact `zap-staging`, fichier `zap-staging.json` ; nombres d’alertes, pas d’instances ; les alertes résiduelles restent présentes |
| **PR corrective #76 créée par le bot et approuvée par un humain** | [PR #76](https://github.com/securestack-team/clinic-booking/pull/76), issue de [#74](https://github.com/securestack-team/clinic-booking/pull/74) : Newtonsoft.Json 12.0.1 → 13.0.1 ; toujours ouverte en draft vers `demo/remediation-final-dec08`, **non fusionnée**, sans fusion automatique |
| **11 pratiques Tier 1 prises en compte** | Synthèse ci-dessous : preuves d’exécution et limites distinguées, notamment pour le monitoring |

**Traçabilité :** le total de deux déploiements appartient à un état antérieur ; trois sont
maintenant réussis. Les anciens nombres de tests et les statuts « planifié » des documents
datés ne décrivent pas nécessairement ce commit. Le chiffre annoncé de **17 exigences de
sécurité** n’a pas pu être rapproché d’un registre de 17 exigences identifiées dans le dépôt :
il reste **à confirmer**, sans le présenter comme un résultat vérifié.

### Synthèse des 11 pratiques Tier 1

Les pratiques suivent [Prates et Pereira, *DevSecOps practices and tools*](https://doi.org/10.1007/s10207-024-00914-z).
Une pratique implémentée ne constitue ni une certification ni une couverture exhaustive.

| Pratique | Outils et intégration | Preuve / limite |
|---|---|---|
| SAST | CodeQL (4 langages), Semgrep ; jobs Security et gates de fusion | [Security final](https://github.com/securestack-team/clinic-booking/actions/runs/50876790817) |
| DAST | ZAP authentifié, API locale puis URL AWS après CD | [Rapport final](https://github.com/securestack-team/clinic-booking/actions/runs/50877450195), 2 Low et 4 Info restants |
| Automated Security Testing | xUnit, tests agent/gates/remédiation ; CI et Security | [Tests API](docs/tests-securite.md), CI et Security finaux ci-dessus |
| Vulnerability Scanning | Trivy, audits NuGet/npm, Dependabot ; PR et scans d’images avant CD | [Security](.github/workflows/security.yml), [CD AWS](.github/workflows/deploy-aws.yml) ; exceptions CVE datées dans l’allowlist AWS |
| Continuous Monitoring | CloudWatch Logs/alarmes, Route 53, SNS/KMS | [Configuration](infra/aws/monitoring.tf) et [attestation d’actions SNS réussies](https://github.com/securestack-team/clinic-booking/pull/101#issuecomment-7910301478) ; réception e-mail non vérifiée indépendamment |
| Continuous Integration | GitHub Actions : builds, tests et audits sur PR et `main` | [CI finale](https://github.com/securestack-team/clinic-booking/actions/runs/50876791065) |
| Threat Modeling | STRIDE, DFD, matrice probabilité × impact, 42 scénarios | [Threat model v2](docs/threat-model-v2.md), [registre](docs/risk-assessment.md) ; évaluations datées à réconcilier avec AWS |
| Shift-Left Security | Hook Gitleaks, scans de PR, tests et gates avant fusion | [.pre-commit-config.yaml](.pre-commit-config.yaml), [Security](.github/workflows/security.yml) ; hook à installer par chaque développeur |
| Collaboration | Répartition des modules, PR et revues croisées | [Contributions et revues](https://github.com/securestack-team/clinic-booking/pulls?q=is%3Apr+is%3Amerged) ; équipe ci-dessus |
| Continuous Deployment | Main → CI/Security sur SHA exact → OIDC/SSM → scans → `/health` | [CD AWS réussi](https://github.com/securestack-team/clinic-booking/actions/runs/50876791119) ; Azure non déployé |
| Code Review | PR obligatoire, approbation humaine, 14 checks requis ; pas d’auto-merge du bot | [Revue humaine #76](https://github.com/securestack-team/clinic-booking/pull/76), [rulesets](https://github.com/securestack-team/clinic-booking/settings/rules) |

Les mesures de performance distinguent les campagnes historiques de la comparaison sur un
même commit : six paires CI/Security, attente additionnelle médiane **53 s**, hors DAST,
triage et remédiation propres aux PR. Méthode et runs :
[`docs/performance-pipeline.md`](docs/performance-pipeline.md).

### Agent IA de triage ([`security/agent`](security/agent/README.md))

1. Lit tous les SARIF et supprime les doublons entre outils.
2. Calcule un **Risk Score** de 0 à 10 : sévérité × exposition × confiance.
3. Demande à Gemini une probabilité de faux positif et une recommandation.
4. Publie un commentaire sur la PR.

Garde-fous :
- les findings de secrets ne sont jamais envoyés au LLM, et les autres textes sont masqués ;
- la réponse du LLM est validée par un schéma JSON et n'est jamais exécutée ;
- le job s'exécute depuis le code de la branche de base, pas depuis celui de la PR ;
- l'agent ne peut pas débloquer la quality gate.

### Remédiation automatique ([`security/remediation`](security/remediation/README.md))

- **Corrections proposées :** une mise à jour de paquet vulnérable, ou un patch C# limité
  proposé par le LLM.
- **Job de proposition :** calcule le correctif sans secret ni droit d'écriture.
- **Job de publication :** n'exécute jamais le code de la PR ; il vérifie le patch avant de
  l'appliquer (chemins autorisés, `.github/` et `infra/` interdits, taille maximale) puis ouvre
  une PR `autofix/...`.
- **Jamais de fusion automatique :** la PR repasse par toute la pipeline et une revue humaine.

### Autres contrôles

- **Pre-commit Gitleaks** : bloque un secret avant même le commit (`pre-commit install`).
- **Push protection** GitHub et secret scanning.
- **Dependabot** : nuget, npm (web, mobile), Docker, Terraform et GitHub Actions, groupés et avec
  un délai de 7 jours avant toute nouvelle version.
- Actions GitHub **épinglées par SHA**, permissions minimales par job.

## Déploiement et monitoring

### AWS : environnement opérationnel

[`infra/aws/README.md`](infra/aws/README.md) décrit EC2, Docker Compose, HTTPS Caddy,
OIDC/SSM et les variables du déploiement continu. Aucun port SSH n’est ouvert ; l’accès
administratif utilise SSM. Les secrets applicatifs sont générés sur le serveur.

Chaque push sur `main` déclenche [`deploy-aws.yml`](.github/workflows/deploy-aws.yml), qui
attend CI et Security pour le **même SHA**. Trivy contrôle API, web, Caddy et PostgreSQL
avant leur mise en service ; les exceptions sans correctif sont justifiées et datées dans
[`infra/aws/.trivyignore`](infra/aws/.trivyignore). Un déploiement vert ne signifie donc pas
une absence absolue de CVE. Le workflow archive ses journaux et vérifie le site et `/health`.

[`monitoring.tf`](infra/aws/monitoring.tf) configure CloudWatch Logs, les alarmes
401/403/429/5xx, CPU et disponibilité, une sonde Route 53 HTTPS et les notifications SNS
avec chiffrement KMS. La réception des e-mails dépend de la confirmation de l’abonnement.
Les transitions d’alarmes et actions SNS réussies du 21 décembre sont rapportées par Ali
dans la [PR #101](https://github.com/securestack-team/clinic-booking/pull/101) ; cette
attestation est distincte d’une consultation indépendante de la console AWS.

### Azure : architecture validée, non déployée

[`infra/terraform/`](infra/terraform/README.md) prépare ACR sans compte administrateur,
Container Apps avec identité managée, PostgreSQL Flexible Server privé (VNet/DNS/TLS),
Log Analytics, budget et alertes Azure Monitor. La configuration est validée, mais le crédit
Azure for Students épuisé empêche son déploiement ; les fichiers ne prouvent pas une
exécution Azure. La procédure reste dans [`docs/deploiement-azure.md`](docs/deploiement-azure.md).

## Mesures de sécurité de l'application

| Menace | Mesure |
|---|---|
| Accès aux données d'un autre patient (BOLA, OWASP API1) | identifiant lu dans le token, filtre en base par propriétaire, `404` pour une ressource d'autrui |
| Élévation de privilèges | rôle imposé par le serveur à l'inscription, autorisation par rôle |
| Vol ou réutilisation de session | JWT signé de 15 min, clé hors du code ; token en mémoire (web) ou dans SecureStore (mobile) |
| Force brute | rate limiting par IP sur l'authentification (`429`), politique de mot de passe forte, réponses `401` identiques |
| Abus de ressources (OWASP API4) | pagination bornée, limite de 60 requêtes par minute et par compte |
| Fuite d'informations | erreurs ProblemDetails sans pile d'appels, Swagger désactivé en production, DTOs |
| Requêtes inter-sites | CORS limité à l'origine du site web, en-têtes CSP / X-Frame-Options sur le site |
| Attaque réseau | HSTS, HTTPS sur AWS ; ingress HTTPS préparé sur Azure, filtrage des hôtes (`AllowedHosts`), base non exposée |
| Conteneur compromis | images non-root, système de fichiers en lecture seule, capabilities supprimées |

Le threat model complet (STRIDE, 42 menaces, matrice de risques) est dans
[`docs/threat-model-v2.md`](docs/threat-model-v2.md) et
[`docs/risk-assessment.md`](docs/risk-assessment.md).

## Documentation

| Document | Contenu |
|---|---|
| [`docs/threat-model-v2.md`](docs/threat-model-v2.md) | threat model STRIDE, actifs, frontières de confiance |
| [`docs/risk-assessment.md`](docs/risk-assessment.md) | registre et matrice des risques |
| [`docs/diagrams/`](docs/diagrams/) | DFD de sécurité (Mermaid + SVG) |
| [`docs/tests-securite.md`](docs/tests-securite.md) | tests de sécurité et menaces couvertes |
| [`infra/aws/README.md`](infra/aws/README.md) | environnement AWS opérationnel, CD et monitoring |
| [`docs/performance-pipeline.md`](docs/performance-pipeline.md) | mesures datées et comparaison CI/Security sur un même commit |
| [`mobile-preview-captures/`](mobile-preview-captures/) | captures mobiles fournies par Freddy |
| [`security/agent/README.md`](security/agent/README.md), [`security/remediation/README.md`](security/remediation/README.md) | architecture et garde-fous du triage et des correctifs |
| [`docs/deploiement-azure.md`](docs/deploiement-azure.md) | procédure de déploiement Azure |
| [`docs/demo/`](docs/demo/) | scénarios de démonstration (détection d'un secret, remédiation) |
| [`docs/captures/`](docs/captures/), [`docs/preuves/`](docs/preuves/) | captures et traces d'exécution |

## Contribuer

1. Installer le hook anti-secrets (une fois) : `pip install pre-commit && pre-commit install`.
2. Créer une branche : `feature/...`, `fix/...`, `ci/...`, `infra/...`, `docs/...`, `test/...`.
3. Écrire des commits au format Conventional Commits (`feat:`, `fix:`, `ci:`…).
4. Ouvrir une Pull Request vers `main`. La pipeline doit être verte et un autre membre doit
   l'approuver.
5. Ne jamais commiter de secret : utiliser `.env` ou `dotnet user-secrets` en local, et les
   secrets GitHub ou Container Apps ailleurs.
