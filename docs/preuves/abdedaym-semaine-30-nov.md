# Livraison Abdedaym — semaine du 30 novembre au 6 décembre

> **État actualisé le 8 décembre 2026.** Le corps ci-dessous conserve le rouge
> initial du 1er décembre. Les endpoints de Freddy sont maintenant intégrés, les
> 14 tests sont verts et #39 a reçu une nouvelle approbation après correction.
> Voir l'addendum de reprise en fin de document pour les résultats actuels.

## Tests d'attaque : état initial du 1er décembre

Branche : `test/appointments-security`. Contrat : fichier de tâches fourni par
l'équipe le 30 novembre. Le détail test → menace → résultat attendu est dans
[tests-securite.md](../tests-securite.md).

Les 14 nouveaux cas sont implémentés et compilent avec .NET 10.0.403. Le premier
run local complet donne **33 tests : 19 réussis, 14 échoués, aucun ignoré**.
Les 19 tests existants restent donc verts. Les 14 nouveaux tests ne sont pas
présentés comme une sécurité déjà démontrée : ils constituent la spécification
exécutable des contrôles attendus de Freddy.

| Observation réelle | Attendu par le contrat | Cause à traiter |
|---|---|---|
| `GET /api/appointments` sans token renvoie 404 | 401 | La route n'existe pas encore dans le `main` de départ |
| Lecture/liste/création de rendez-vous avec un token valide renvoie 404 | 200 / 201 | Endpoints rendez-vous absents ; les contrôles positifs échouent avant de conclure sur le BOLA |
| Sixième tentative de login renvoie 401 | 429 | Limiteur `auth` encore absent |

La fabrique fournit une base EF InMemory par test, de vrais utilisateurs Identity
et une IP de test fixe. Les tokens normaux viennent du service de l'API. Les
tokens forgés/expirés et les mots de passe sont générés à l'exécution. Aucun
gestionnaire d'authentification, endpoint factice ou filtre de CI n'a été ajouté.

Commande utilisée, depuis la racine de la branche, avec le SDK temporaire :

```bash
/tmp/clinic-dec-sdk/dotnet/dotnet test api/ClinicBooking.slnx \
  --configuration Release \
  --logger 'trx;LogFileName=appointments-security.trx' \
  --results-directory /tmp/clinic-dec-review/tests
```

Le fichier TRX local est temporaire et n'est pas commité. Le run GitHub de la PR
draft fournit une preuve durable du rouge initial :
[CI #47, 33 tests dont 14 échecs attendus](https://github.com/securestack-team/clinic-booking/actions/runs/46636193937).
[Capture du run rouge](../captures/appointments-security-2026-12-01-rouge.png).
Les logs GitHub confirment eux aussi 19 réussites et 14 échecs. Après intégration
des endpoints, conserver également le run vert et une capture du tableau des checks.

## Dépendances et revues

Les six PR Dependabot ciblées sont traitées, avec les statuts suivants :

| PR | Mise à jour proposée | Décision réelle au 1er décembre |
|---|---|---|
| [#40](https://github.com/securestack-team/clinic-booking/pull/40) | Actions GitHub groupées | Relue et mergée après relance verte des workflows ; commit `49a8435` |
| [#41](https://github.com/securestack-team/clinic-booking/pull/41) | JwtBearer 10.0.14 | Remise sur main, checks verts, approuvée et mergée en `1befa31` |
| [#42](https://github.com/securestack-team/clinic-booking/pull/42) | Identity.EntityFrameworkCore 10.0.14 | Fermée par Dependabot, sans merge : « updatable in another way » |
| [#43](https://github.com/securestack-team/clinic-booking/pull/43) | EF Core Design 10.0.14 | Mergée en `2eef927` après la #44 et une nouvelle validation verte |
| [#44](https://github.com/securestack-team/clinic-booking/pull/44) | EF Core InMemory 10.0.14 | Remise sur main, checks verts, approuvée et mergée en `ef50aa0` |
| [#45](https://github.com/securestack-team/clinic-booking/pull/45) | Provider Npgsql | Fermée par Dependabot, sans merge : « updatable in another way » |

Le rebase de #42 a d'abord été demandé au bot. Son conflit a ensuite été résolu par
une fusion normale de main, sans force-push et en conservant les versions déjà
validées ; le bot a fermé sa PR avant toute fusion dans main. La fermeture de
#42/#45 ne signifie **pas** que leurs versions proposées ont été installées.

Le premier run actualisé de #43 a révélé `CS1705` : l'API référençait EF Core
10.0.14 et les tests EF Core 10.0.12. L'ordre a été corrigé : **#44 avant #43**,
puis nouveau checkout de main et nouvelle pipeline. Aucun build rouge n'a été
forcé au merge et aucune dépendance n'a été désactivée pour masquer cette erreur.

Le contrôle local suivant a montré un avertissement `MSB3277` restant sur
Relational 10.0.12/10.0.14. La PR de tests déclare explicitement la version 10.0.14
de ce composant déjà transitif, afin que le projet de tests référence la même
version que l'API. Il ne s'agit pas d'ajouter une fonctionnalité ou de contourner
un scanner : le run local suivant compile sans cet avertissement et conserve le
résultat attendu **19 réussis / 14 échoués**. Tous les échecs concernent uniquement
`AppointmentSecurityTests`, aucune régression des tests existants n'a été masquée.

- #39 : revue de reprise publiée le 1er décembre. Le head est encore celui du
  correctif Docker de novembre. La séparation `remediation-propose` sans secrets /
  `remediation-open-pr` sans build, désormais demandée à Hajar, n'est pas livrée.
  [Revue demandant cette modification](https://github.com/securestack-team/clinic-booking/pull/39#pullrequestreview-6130169614).
- Freddy : aucune PR `feature/appointments` n'était publiée au démarrage de ce
  travail. La PR de tests reste draft et ne doit pas être mergée tant que les
  fonctionnalités réelles ne satisfont pas le contrat.

## Comment présenter ce travail

« Je traduis les menaces en requêtes d'attaque vérifiables. Deux patients et un
médecin sont créés dans une base de test isolée. Je prouve qu'un utilisateur
autorisé peut agir, puis que l'utilisateur qui attaque ne peut pas lire ou annuler
les données de l'autre. Je vérifie aussi les JWT, les rôles, les données invalides,
les doublons de créneau et la force brute sur le login. »

« Un 404 n'est pas automatiquement une preuve de BOLA : si la route n'existe pas,
elle répond aussi 404. Mes cas positifs et la vérification des données persistées
évitent cette fausse preuve. À ce stade, le rouge signale les fonctionnalités à
livrer ; il ne faut pas désactiver les tests pour le cacher. »

« Les mises à jour Dependabot passent par une revue et des checks avant fusion.
Le bot de remédiation reste une proposition de correction, jamais un merge
automatique. Sa validation finale attend la séparation des permissions demandée
dans le nouveau planning. »

## Conditions pour déclarer la livraison terminée

- [x] PR des endpoints de Freddy relue, correction de concurrence demandée puis validée ; #51/#52 mergées.
- [x] Les 14 cas d'attaque passent ; CI : 47 réussis, aucun échec, seul le test PostgreSQL optionnel est ignoré.
- [x] Toutes les PR Dependabot #40–45 sont mergées ou fermées avec justification.
- [x] Nouvelle version de #39 relue et approuvée avec les deux jobs ; fusion encore à effectuer avec le droit workflow.
- [x] Rouge initial et lien de CI verte conservés ; capture verte jointe à la reprise.
- [ ] PR de tests approuvée par une autre personne et mergée. Échéance du 6 décembre dépassée, ne pas antidater la livraison.

## Addendum du 8 décembre : passage au vert et revues

- Branche remise sur main puis sur les paquets groupés de #63, sans force-push.
  Résolution du doublon de référence Relational, version finale 10.0.15.
- [CI 48173761189](https://github.com/securestack-team/clinic-booking/actions/runs/48173761189)
  au commit `8edc91b` : 48 tests découverts, 47 réussis, 0 échec, 1 ignoré ;
  les 14 AppointmentSecurityTests passent. Zéro avertissement et zéro erreur.
- Le test ignoré est AppointmentConcurrencyPostgresTests de Freddy, optionnel sans
  CLINICBOOKING_TEST_POSTGRES ; aucune exclusion ajoutée aux tests de cette PR.
- [Capture du vert](../captures/appointments-security-2026-12-08-vert.png).
- #39 : 92 tests recensés ; suite sans opt-in = 91 exécutés + 1 ignoré, puis
  cette sonde Docker a été lancée seule avec RUN_SANDBOX_DOCKER_TESTS=1 et passe.
  Cela valide les 92 cas, y compris la vraie isolation Docker, sans prétendre
  qu'une publication GitHub réelle a eu lieu.
- [Approbation #39](https://github.com/securestack-team/clinic-booking/pull/39#pullrequestreview-6250425591).
  Tentative de fusion refusée HTTP 403 : la connexion OAuth CLI ne possède pas
  le scope workflow. Pas de push direct, pas de contournement et pas de secret ajouté.
- #49 : l'ancien refus du trafic interne PostgreSQL est corrigé, mais revue
  complémentaire bloquante sur AllowedHosts et les probes HTTP.
- #50 : gate CI/Security sur le SHA exact et restriction main relues et approuvées.
- #59 : 90 tests agent réussis localement et correctif de masquage approuvé.
- #60/#64/#65 relues et approuvées ; #65 mergée. #61/#62 étaient déjà mergées
  au moment de publier notre revue. #63 approuvée puis mergée.

Ne pas déclarer la démo automatique terminée : #39 n'est pas encore intégrée,
AUTOFIX_TOKEN n'apparaît pas dans les noms des secrets consultables et la preuve
« vraie PR corrective + checks » reste distincte des tests simulés. La clé Gemini
figure dans les noms des secrets ; sa valeur n'a pas été lue.
