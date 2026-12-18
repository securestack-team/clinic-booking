# Tests de sécurité de l'API

Responsables : **Abdedaym CHAKRA**, avec Freddy pour les endpoints et leurs contrôles.
Pratique Tier 1 : **Automated Security Testing**. Les tests xUnit utilisent
`WebApplicationFactory` et sont exécutés sur les PR par `Build & Test (.NET)`.

## Contrat de la semaine du 30 novembre

Tous les rendez-vous sous `/api/appointments` exigent un vrai JWT. Le patient est
identifié depuis le token ; un `patientId` envoyé dans le JSON ne peut pas changer
le propriétaire. Le BOLA renvoie désormais **404**, y compris en annulation : on
ne teste plus indifféremment « 403 ou 404 ».

`POST /api/appointments` est réservé à Patient, reçoit `doctorId` et `scheduledAt`
et renvoie **201** avec `id`, `patientId`, `doctorId`, `scheduledAt`, `status`.
`DELETE /{id}` renvoie **204** et conserve la ligne avec `status = Cancelled`.

## Scénarios d'attaque

Fichier : `api/tests/ClinicBooking.Api.Tests/Security/AppointmentSecurityTests.cs`.
Les 14 cas exécutables couvrent le tableau de la semaine, plus deux champs manquants.

| Test / scénario | Menace et contrôle | Résultat attendu |
|---|---|---|
| `List_WithoutToken_Returns401` | T3, API2 : authentification obligatoire | 401 |
| `List_WithWrongSigningKeyOrExpiredToken_Returns401(false)` | T11 : vérification de signature, autre clé | 401 |
| Même test `(true)` | T11 : expiration au-delà des 30 s de tolérance | 401 |
| `Read_AnotherPatientsAppointment_Returns404` | T1, API1/BOLA : propriété en lecture | 404 ; le propriétaire peut lire |
| `Cancel_AnotherPatientsAppointment_Returns404AndLeavesItUnchanged` | T1 : propriété en écriture | 404 ; statut, patient, médecin et date inchangés |
| `List_ContainsOwnAppointmentAndNoOtherPatientsData` | T1 : filtrage par patient | RDV de A présent, aucun RDV de B |
| `Create_WithForgedPatientId_UsesTheAuthenticatedPatient` | T13, API3 : mass assignment | 201 ; réponse et ligne persistée appartiennent à A |
| `Create_AsDoctor_Returns403WhilePatientCanCreate` | T5, API5 : autorisation par rôle | Patient peut créer ; Doctor reçoit 403 |
| `Create_WithInvalidInput_Returns400("past-date")` | Validation : date future obligatoire | 400 |
| Même test `("unknown-doctor")` | Validation de l'identité du médecin | 400 |
| Même test `("missing-date")` | Champ obligatoire | 400 |
| Même test `("missing-doctor")` | Champ obligatoire | 400 |
| `Create_SameDoctorAndSlotTwice_Returns409AndDoesNotDuplicate` | API6 : protection du créneau métier | 201 puis 409 ; une seule ligne active |
| `Login_SixthAttemptFromSameIp_Returns429` | T3/T6, API4 : limitation contre la force brute | Cinq 401 puis 429 à la sixième tentative |

### État de livraison

**État actuel, 18 décembre 2026 :** #47 et #89 sont approuvées et fusionnées.
La [CI sur main b87f1a3](https://github.com/securestack-team/clinic-booking/actions/runs/50309088037)
exécute **58 tests : 58 réussis, aucun ignoré**. Le service PostgreSQL 17 est
jetable, limité au loopback du runner, sans donnée réelle. La variable
`CLINICBOOKING_TEST_POSTGRES` active le test concurrent de Freddy en CI.

`AppointmentBoundsSecurityTests.cs` ajoute dix cas exécutables à la suite :

| Scénario | Menace / contrôle | Résultat |
|---|---|---|
| Taille par défaut et taille maximale | API4, volume borné | 50 par défaut, 100 au maximum |
| Deux pages avec données étrangères et dates identiques | API1/BOLA, propriété avant pagination et ordre stable | Seulement les RDV du patient, tri date puis ID |
| Six bornes invalides | API4, taille/numéro/offset et débordement | 400 ; offset autorisé maximal accepté avant le refus |
| Même client HTTP, deux utilisateurs | API4, quota par identité | A atteint 429, B conserve son quota |
| Appels anonymes puis utilisateur connecté | Authentification et quota | 401 anonymes ; quota du compte intact, puis 429 à la limite |

Les rendez-vous de pagination avec même médecin/date sont annulés : les fixtures
respectent ainsi l'index unique des créneaux actifs. Les résultats suivants du
8 décembre sont conservés comme historique.

**Mise à jour du 8 décembre 2026 :** les endpoints et le rate limiting de Freddy
sont intégrés (#51/#52). Les 14 cas de cette PR passent sur la base actualisée.
La [CI verte](https://github.com/securestack-team/clinic-booking/actions/runs/48173761189)
confirme **48 cas découverts : 47 réussis, 0 échec, 1 ignoré**. Le seul cas ignoré
est le test PostgreSQL optionnel de Freddy, faute de connexion fournie au runner ;
aucun des 14 nouveaux cas n'est ignoré. Compilation : zéro erreur et avertissement.

Le run rouge initial reste une preuve datée, puis le vert prouve la satisfaction
du contrat sur la version intégrée. Aucun faux endpoint, réponse simulée, Skip ou
filtre de CI n'a été ajouté pour faire passer ces cas. L'index unique de la base
et la concurrence réelle relèvent du test PostgreSQL distinct.

## Fabrique, données et contrôles positifs

- Réutilisation de **`AuthTestApplicationFactory`** et EF Core InMemory. La référence
  déjà transitive à EF Core Relational est alignée en 10.0.16 avec
  l'API : cela évite `MSB3277` après la mise à jour de Design, dont les dépendances
  sont privées dans l'API. Une nouvelle fabrique et une nouvelle base par cas isolent les
  données et les compteurs de débit.
- Utilisateurs et rôles créés par `UserManager` / `RoleManager` de l'application.
  Mots de passe générés à l'exécution, aucune valeur réelle enregistrée.
- Tokens valides émis par `JwtTokenService`. Les tokens de refus conservent le bon
  utilisateur, l'émetteur et l'audience ; seule la clé ou l'expiration change.
  Aucun gestionnaire d'authentification factice n'est ajouté.
- Le token expiré utilise la clé de test de la fabrique et expire une heure avant
  la requête : il dépasse la tolérance de 30 secondes. La clé n'est jamais affichée.
- BOLA lecture : le propriétaire reçoit d'abord 200. BOLA annulation : un DELETE
  autorisé renvoie aussi 204 et passe la ligne à Cancelled avant l'attaque. Une
  route absente ne peut donc pas suffire à faire passer ces tests. La réponse 404
  ne doit pas non plus exposer les identifiants du patient ou du médecin du RDV étranger.
- La liste doit contenir un vrai RDV de A : une liste toujours vide est un échec.
- Les scénarios de rôle et de validation commencent par une création autorisée 201.
- Le TestServer reçoit un pair réseau fixe `192.0.2.42` (adresse de documentation).
  Ce réglage ne remplace pas le middleware réel. Configuration :
  `RateLimiting:Auth:PermitLimit=5`, `RateLimiting:Auth:WindowSeconds=60`.
  Six requêtes séquentielles, sans sommeil ni attente d'une nouvelle fenêtre.
- Seed et migrations au démarrage désactivés dans les fabriques de ces tests.

**Limite :** InMemory ne reproduit pas les contraintes et transactions PostgreSQL.
Le test de conflit prouve le refus métier séquentiel, pas la résistance de la base
à deux créations concurrentes. Cette propriété est vérifiée séparément sur
PostgreSQL par le test de Freddy, exécuté en CI depuis #89.

## Tests existants à conserver

- `EndpointsTests` : health, ping, Swagger exposé seulement en développement.
- `BaselineSecurityTests` : hosts, erreurs sans détails internes, HSTS et refus
  CORS d'un site inconnu. Ce refus ne prouve pas que React est correctement autorisé.
- `AuthTests` : inscription/connexion, politique des mots de passe, e-mail unique,
  réponses identiques pour e-mail inconnu / mauvais mot de passe. Lire un JWT émis
  ne remplace pas le refus de tokens invalides par un endpoint protégé.

Le refresh token est **retiré du périmètre** par le planning condensé ; ses anciens
scénarios de rotation ne sont plus un prérequis de cette livraison.

## Exécuter avec le SDK .NET 10

Depuis la racine :

```bash
dotnet test api/ClinicBooking.slnx --configuration Release

# Seulement les nouveaux scénarios :
dotnet test api/ClinicBooking.slnx --configuration Release \
  --filter FullyQualifiedName~AppointmentSecurityTests

# Diagnostic des anciens tests pendant la préparation des endpoints :
dotnet test api/ClinicBooking.slnx --configuration Release \
  --filter 'FullyQualifiedName!~AppointmentSecurityTests'
```

Le dernier filtre sert au diagnostic local. La CI doit continuer à exécuter tous
les tests, sans filtre d'exclusion ni `Skip` ajouté aux tests d'attaque.

## Preuves et sortie du draft

1. Garder le run rouge initial, les statuts observés et leur cause exacte.
2. Quand `feature/appointments` existe, relire son code puis récupérer les
   changements convenus sans force-push. Pas de commit sur sa branche sans accord.
3. Vérifier les filtres de propriété : un `[Authorize]` seul n'empêche pas le BOLA.
4. Obtenir tous les tests et scanners verts, puis l'approbation d'une autre personne.
5. Garder les captures rouge/verte, le tableau menace → contrôle → test → résultat,
   le diff de correction et la revue. Ne jamais exposer de vrai token ou secret.
