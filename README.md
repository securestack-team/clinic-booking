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
2. analysée par six scanners de sécurité, puis attaquée par OWASP ZAP ;
3. triée par un agent IA qui calcule un score de risque ;
4. corrigée, si possible, par un bot qui ouvre une Pull Request de correctif ;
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
9. [Déploiement sur Azure](#déploiement-sur-azure)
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

```
 Navigateur ──► Site web React (nginx non-root) ─┐
                                                 ├─HTTPS + JWT─► API ASP.NET Core ──► PostgreSQL
 Mobile Expo (token dans SecureStore) ───────────┘               (.NET 10, Identity)   (réseau privé)

 Pull Request ─► GitHub Actions
                  ├─ CI : build + tests xUnit + paquets NuGet vulnérables
                  ├─ Security : Gitleaks, Trivy, Semgrep, CodeQL, Checkov, Hadolint ─► SARIF
                  │      └─► Agent IA (Gemini) : déduplication + Risk Score + commentaire
                  │      └─► Remédiation : PR de correctif (jamais fusionnée seule)
                  ├─ DAST : OWASP ZAP contre l'API en fonctionnement
                  └─ Ruleset main : 1 approbation + checks verts obligatoires
 Merge sur main ─► Deploy : image scannée ─► ACR ─► Azure Container Apps (connexion OIDC)
```

Cible Azure : Container Apps + PostgreSQL Flexible Server dans un réseau privé + Log Analytics
et alertes Azure Monitor. Les DFD de sécurité (application, authentification, rendez-vous,
pipeline, agent IA, remédiation, Azure) sont dans [`docs/diagrams/`](docs/diagrams/).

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
infra/terraform/         infrastructure Azure (Container Apps, PostgreSQL, ACR, alertes)
.github/workflows/       ci.yml, security.yml, dast.yml, deploy.yml
.github/dependabot.yml   mises à jour automatiques des dépendances
docs/                    threat model, analyse de risques, tests, preuves, captures
docker-compose.yml       environnement local complet (API + PostgreSQL + web)
.env.example             modèle de configuration locale (sans secret réel)
```

## Prérequis

| Outil | Version | Pour |
|---|---|---|
| Docker + Docker Compose | Docker Desktop 4.x | lancer tout le projet en local (**suffisant pour la démo**) |
| .NET SDK | 10.0 | développer et tester l'API sans Docker |
| Node.js | 22 LTS | développer le site web et l'application mobile |
| Python | 3.12 | tester l'agent IA et la remédiation |
| Terraform | ≥ 1.9 | infrastructure Azure |
| Azure CLI | 2.x | déploiement Azure |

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
openssl rand -base64 48       # pour JWT_KEY (32 caractères minimum)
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
cd api && dotnet run --project src/ClinicBooking.Api --launch-profile http --urls http://localhost:8080

# Site web : http://localhost:5173
cd web && npm ci && VITE_API_URL=http://localhost:8080 npm run dev
```

### Application mobile

```bash
cd mobile
npm ci
export EXPO_PUBLIC_API_URL=https://<url-https-de-l-api>   # le client refuse HTTP en clair
npm start                                                  # puis scanner le QR code avec Expo Go
```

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
| `VITE_API_URL` (web) / `EXPO_PUBLIC_API_URL` (mobile) | URL publique de l'API (pas un secret) | `http://localhost:8080` |

Secrets de la pipeline (paramètres GitHub, jamais dans le code) :

| Secret / variable | Utilisé par |
|---|---|
| `GEMINI_API_KEY` | agent IA de triage et patchs proposés par la remédiation |
| `AUTOFIX_TOKEN` (optionnel) | bot de remédiation, pour relancer la pipeline sur ses PR |
| `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` | connexion OIDC du déploiement (environnement `staging`) |
| `ACR_NAME`, `AZURE_RESOURCE_GROUP`, `API_CONTAINER_APP`, `WEB_CONTAINER_APP`, `STAGING_URL` | déploiement et scan ZAP du staging |

## Tests

| Partie | Commande (depuis le dossier indiqué) | Ce qui est vérifié |
|---|---|---|
| API | `api/` : `dotnet test` | endpoints, et tests de sécurité : 401 (sans token, token expiré ou mal signé), accès au rendez-vous d'un autre patient → 404 (BOLA), `patientId` forgé ignoré, 403 par rôle, 400, 409, 429, HSTS, CORS, erreurs sans détails internes, Swagger absent en production |
| Web | `web/` : `npm ci && npm run lint && npm run build` | typage, règles `eslint-plugin-security` |
| Mobile | `mobile/` : `npm ci && npm run typecheck && npm run test:session` | cycle de session du token |
| Agent IA | `security/agent/` : `python3 -m unittest` | parsing SARIF, déduplication, score, masquage des secrets, sortie du LLM validée |
| Remédiation | `security/remediation/` : `python3 -m unittest` | correctifs, garde-fous (chemins interdits, taille, pas de merge) |
| Infra | `infra/terraform/` : `terraform init -backend=false && terraform validate` | configuration Terraform |

Les tests de l'API utilisent EF Core InMemory et une clé JWT générée pour les tests. Le test
de concurrence sur PostgreSQL réel s'active avec la variable `CLINICBOOKING_TEST_POSTGRES`.
Le détail des tests de sécurité est dans [`docs/tests-securite.md`](docs/tests-securite.md).

## La pipeline DevSecOps

### Workflows

| Workflow | Déclencheur | Jobs |
|---|---|---|
| [`ci.yml`](.github/workflows/ci.yml) | chaque PR et push sur `main` | build + tests .NET, paquets NuGet vulnérables (échec sur High/Critical) |
| [`security.yml`](.github/workflows/security.yml) | chaque PR et push sur `main` | **Gitleaks** (secrets, tout l'historique), **Trivy** (dépendances et configuration), **Semgrep** (SAST), **CodeQL** (C#, JS/TS, workflows), **Checkov** (Terraform), **Hadolint** (Dockerfiles), **agent IA**, **remédiation** |
| [`dast.yml`](.github/workflows/dast.yml) | PR touchant l'API, push sur `main`, après déploiement | **OWASP ZAP** : scan authentifié de l'API en mode Production (locale dans le runner, puis staging) |
| [`deploy.yml`](.github/workflows/deploy.yml) | push sur `main` | vérification de la branche et des checks du commit exact → build → scan Trivy de l'image → push ACR → mise à jour Container Apps (OIDC) |

Chaque scanner produit un rapport **SARIF**, visible dans l'onglet *Security → Code scanning*
et conservé en artefact.

### Protection de `main` (ruleset)

- Aucun push direct, aucun force-push, aucune exception, même pour les administrateurs.
- Pull Request obligatoire avec **1 approbation** d'un autre membre.
- Checks obligatoires : Gitleaks, Trivy, CodeQL et Build & Test.
- Une alerte CodeQL de sévérité **High ou plus** bloque la fusion.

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

## Déploiement sur Azure

L'infrastructure est entièrement décrite en Terraform dans [`infra/terraform`](infra/terraform/README.md) :
- ACR sans compte admin ;
- Container Apps qui tirent leurs images par identité managée ;
- PostgreSQL Flexible Server sans accès public (VNet + DNS privé, TLS obligatoire) ;
- secrets Container Apps ;
- HTTPS uniquement ;
- alerte de budget ;
- alertes Azure Monitor (pics de 401/403, rate limiting 429, erreurs 5xx, redémarrages).

La procédure complète du premier déploiement (state distant, identité OIDC à droits minimaux,
environnement GitHub `staging` limité à `main`) est dans
[`docs/deploiement-azure.md`](docs/deploiement-azure.md). Ensuite, chaque merge sur `main`
déploie automatiquement. Tant que les variables Azure ne sont pas définies, le workflow de
déploiement est ignoré.

> **État au 18 décembre 2026 :** la configuration est validée (`terraform validate`, Checkov,
> revue du workflow), mais l'environnement n'a pas été appliqué : le crédit Azure for Students
> est épuisé. Après la soutenance : `terraform destroy`.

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
| Attaque réseau | HSTS, HTTPS uniquement sur Azure, filtrage des hôtes (`AllowedHosts`), base non exposée |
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
