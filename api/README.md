# API Clinic Booking — API de Freddy

Solution ASP.NET Core .NET 10, EF Core avec PostgreSQL et tests d'intégration xUnit.

## Compiler et tester

Depuis `clinic-booking/api`, avec le SDK .NET 10 installé :

```bash
dotnet restore
dotnet build --no-restore --configuration Release
dotnet test --no-build --configuration Release --verbosity normal
```

La base de données est configurée avec `ConnectionStrings:Default`. En local, elle
doit être enregistrée avec les user-secrets :

```bash
dotnet user-secrets init --project src/ClinicBooking.Api
dotnet user-secrets set "ConnectionStrings:Default" "Host=localhost;Database=clinic_booking;Username=...;Password=..." --project src/ClinicBooking.Api
```

En conteneur, utilisez la variable d'environnement
`ConnectionStrings__Default`. La chaîne de connexion n'est jamais stockée dans
`appsettings.json`.

La clé JWT et ses paramètres sont également fournis par configuration, jamais
dans le dépôt :

```bash
dotnet user-secrets set "Jwt:Key" "<clé aléatoire d'au moins 32 octets>" --project src/ClinicBooking.Api
dotnet user-secrets set "Jwt:Issuer" "ClinicBooking.Api" --project src/ClinicBooking.Api
dotnet user-secrets set "Jwt:Audience" "ClinicBooking.Clients" --project src/ClinicBooking.Api
```

En conteneur, utilisez `Jwt__Key`, `Jwt__Issuer` et `Jwt__Audience`.

## Authentification, rendez-vous et configuration

Les comptes créés par `/api/auth/register` reçoivent toujours le rôle `Patient`.
Les routes `/api/appointments` exigent un JWT Bearer. Les patients ne voient que
leurs rendez-vous, les médecins ceux qui leur sont attribués et les administrateurs
peuvent les consulter tous. Une ressource qui appartient à quelqu'un d'autre renvoie
404 afin de ne pas révéler son existence. Les réponses utilisent des DTOs.

| Méthode | Route | Accès |
|---|---|---|
| `POST` | `/api/auth/register` | public, limité par IP |
| `POST` | `/api/auth/login` | public, limité par IP |
| `GET` | `/api/doctors` | utilisateur connecté |
| `GET` | `/api/appointments` | patient, médecin ou administrateur |
| `GET` | `/api/appointments/{id}` | propriétaire ou administrateur |
| `POST` | `/api/appointments` | patient; créneau occupé → 409 |
| `DELETE` | `/api/appointments/{id}` | patient propriétaire, médecin concerné ou administrateur |

`GET /api/appointments` accepte `page` (défaut `1`) et `pageSize` (défaut `50`).
La taille maximale est `100` éléments et le décalage maximal est `10 000` ; une
valeur hors limites renvoie `400`. Le résultat reste un tableau pour préserver les
clients existants, trié de façon stable par date puis identifiant. Les routes
`/api/appointments` sont limitées à 60 requêtes par minute et par compte connecté.
Le compteur est en mémoire et s'applique par instance ; un quota global entre
plusieurs réplicas devra être fourni par la plateforme ou un stockage partagé.

Les limites se règlent avec `RateLimiting__Auth__PermitLimit` (5 par défaut) et
`RateLimiting__Auth__WindowSeconds` (60 secondes), ainsi que
`RateLimiting__Appointments__PermitLimit` (60 par défaut) et
`RateLimiting__Appointments__WindowSeconds` (60 secondes). CORS autorise
uniquement les origines dans `Cors__AllowedOrigins__0`, réglée par défaut à
`http://localhost:5173` dans Docker Compose.

Pour créer les deux comptes médecins de démonstration, définissez
`SEED_ENABLED=true` et un mot de passe conforme à la politique Identity dans
`SEED_DOCTOR_PASSWORD` dans le fichier `.env` local. Les comptes sont
`doctor1@clinic.local` et `doctor2@clinic.local`. Aucun mot de passe n'est codé
dans l'application. Si une adresse réservée existe déjà sans le rôle `Doctor`, le
démarrage échoue plutôt que d'élever silencieusement ce compte.

Les tests d'intégration remplacent PostgreSQL par EF Core InMemory et utilisent une
clé JWT propre aux tests. Ne réutilisez jamais de secrets de production dans les tests.

Pour créer ou appliquer les migrations :

```bash
dotnet ef database update --project src/ClinicBooking.Api
```

Ces commandes sont celles du workflow CI existant. La solution `ClinicBooking.slnx`
inclut l'API dans `src/ClinicBooking.Api` et les tests dans `tests/ClinicBooking.Api.Tests`.

Vérification locale du 13 octobre 2026 : build Release sans erreur ni avertissement,
5 tests réussis. Le rapport de cette exécution se trouve dans
`tests/ClinicBooking.Api.Tests/TestResults/api-skeleton.trx` (ignoré par Git).

## Lancer la démonstration

Depuis `clinic-booking/api` :

```bash
dotnet run --project src/ClinicBooking.Api --launch-profile http
```

| URL | Résultat attendu |
|---|---|
| http://localhost:5080/health | HTTP 200, texte `Healthy` |
| http://localhost:5080/api/ping | HTTP 200, JSON `{"message":"pong"}` |
| http://localhost:5080/swagger | Interface interactive en développement |

Le profil local utilise HTTP sur localhost pour cette démonstration sans données
sensibles. Le déploiement Azure devra servir HTTPS avec Ali. `AllowedHosts` limite
les noms d'hôte à localhost et 127.0.0.1 ; Ali devra configurer cette valeur par
variable d'environnement pour le nom d'hôte du déploiement.

## Sécurité et preuves

- Swagger est enregistré et exposé uniquement en développement : les tests
  vérifient le document et l'interface en développement, puis leur absence en production.
- `/health` indique la disponibilité du processus, sans détails internes.
- `/api/ping` retourne une réponse fixe, sans entrée utilisateur ni donnée patient.
- Le modèle `Appointment` stocke le patient, le médecin, la date et le statut ;
  ses migrations sont versionnées dans `src/ClinicBooking.Api/Migrations`.
- `POST /api/auth/register` crée un compte Patient et retourne un access token
  court ; `POST /api/auth/login` authentifie un compte existant.
- Les erreurs utilisent ProblemDetails ; HSTS est activé hors développement.
- `appsettings.json` contient uniquement les niveaux de logs et les hôtes autorisés.
- Les analyseurs Roslyn sont activés avec `latest-recommended`.

Garder une capture du résultat des tests, des deux endpoints et de Swagger,
puis de la PR et de ses checks CI/Security. Les tests prouvent le contrat HTTP et
le contrôle d'exposition de Swagger ; CodeQL et Gitleaks sont exécutés par le
workflow de sécurité existant. La démonstration d'une faille rouge → verte reste
à coordonner avec Abdedaym et Ali.

## Soumettre la PR

Depuis la racine du dépôt, après avoir relu et compris le code :

```bash
git add api
git commit -m "feat: add PostgreSQL and JWT authentication"
git push -u origin feature/postgresql-jwt-auth
```

Ouvrir une PR vers `main`, faire valider par un membre de l'équipe et vérifier
que les workflows CI et Security sont verts avant le merge.

## Vérifier PostgreSQL, les migrations et le login (docker-compose)

Depuis la racine du repo :

```bash
cp .env.example .env    # puis remplacer POSTGRES_PASSWORD et JWT_KEY (openssl rand -base64 48)
docker compose up -d --build
curl -s -H 'Content-Type: application/json' \
  -d '{"email":"patient1@example.com","password":"Str0ng!Passw0rd"}' \
  http://localhost:8080/api/auth/register
curl -s -H 'Content-Type: application/json' \
  -d '{"email":"patient1@example.com","password":"Str0ng!Passw0rd"}' \
  http://localhost:8080/api/auth/login
docker compose down
```

Les migrations sont appliquées au démarrage (`Database__MigrateOnStartup=true`, seulement dans
compose). Résultats attendus (vérifiés le 3 novembre 2026) :

| Requête | Statut |
|---|---|
| Inscription | 200 + token |
| Mot de passe faible | 400 |
| Mauvais mot de passe | 401 |
| Login | 200, token avec le rôle `Patient` |

Les mêmes cas sont couverts automatiquement par `tests/ClinicBooking.Api.Tests/Security/AuthTests.cs`
(base EF Core en mémoire).

## Concurrence des réservations PostgreSQL

La base protège le créneau avec un index unique partiel sur médecin/date pour les statuts
actifs. Le test concurrent réel utilise un schéma temporaire dédié dans une base PostgreSQL
jetable et le supprime à la fin. L'utilisateur PostgreSQL doit pouvoir créer et supprimer
des schémas :

```bash
export CLINICBOOKING_TEST_POSTGRES='Host=localhost;Port=5432;Database=clinic_booking_test;Username=postgres;Password=...'
dotnet test tests/ClinicBooking.Api.Tests/ClinicBooking.Api.Tests.csproj \
  --filter FullyQualifiedName~AppointmentConcurrencyPostgresTests
```

Sans cette variable, xUnit marque uniquement ce test d'intégration comme ignoré. Il vérifie
deux réservations simultanées (une réponse 201 et une 409), l'unicité persistée et la
possibilité de réserver le créneau après annulation.
