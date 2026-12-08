# Contribution d'Abdedaym — rapport et préparation de soutenance

> Reprise finale : voir [la clôture et la preuve réelle #74 → #76](cloture-abdedaym.md).
> Les blocages #39/#47/#73 décrits ci-dessous sont historiques et ont été levés.

État vérifié le **8 décembre 2026**. Ce document distingue le code livré, les tests
observés et les démonstrations qui attendent une configuration extérieure.
Abdedaym CHAKRA : remédiation automatique et tests de sécurité API.

## 1. Problème et résultat

Les scanners peuvent trouver une vulnérabilité, mais une alerte ne suffit pas à
corriger le code. Mon module lit le triage de Mohammed et prépare une proposition
limitée. Un humain relit la PR ; aucun correctif n'est fusionné automatiquement.
En parallèle, mes tests vérifient que l'API de Freddy refuse les attaques tout en
permettant les actions légitimes.

Les versions historiques v1/v2 du module sont intégrées. Les 14 nouveaux cas API
sont poussés dans [#47](https://github.com/securestack-team/clinic-booking/pull/47),
remise sur main et prête à revue. L'intégration CI durcie de remédiation
[#39](https://github.com/securestack-team/clinic-booking/pull/39) a été relue et
approuvée ; sa fusion reste à effectuer avec un compte autorisé à modifier les
workflows. La publication réelle d'une PR corrective avec relance de ses checks
n'est pas encore démontrée par cette reprise.

## 2. Travail déjà livré

| Livrable | Ce que j'ai fait | Trace |
|---|---|---|
| Cadrage initial | Contribution au threat model et à l'agent SARIF ; Mohammed pilote ce module | #6, #7 |
| Démo de détection | Faux secret, refus du push et alertes rouge/verte, guide et captures | #8, docs/demo/README.md |
| Remédiation v1 | Sélection des dépendances corrigeables, versions, lockfiles, garde-fous, branches et PR | #9, security/remediation/ |
| Remédiation v2 | Petits correctifs C# proposés par LLM, JSON validé, masquage, taille limitée, vérification | #10 |
| Explication du module | Documentation pédagogique et technique | #11 |
| Sécurité API de base | Hosts, erreurs sans détails sensibles, HSTS, refus CORS inconnu | #17 |
| Robustesse du bot | Test de retrait des variables sensibles sur les runners et explication des refus de PR | #19, #20 |
| Tests d'attaque RDV | 14 cas, vrais JWT, contrôles positifs, vérification des données | #47 |
| Revue de Freddy | Propriété/rôles/rate limit ; détection de la double réservation, validation du correctif ; bugs de session mobile | #51, #52 |
| Dépendances | #40/#41/#43/#44 mergées ; #42/#45 fermées par le bot ; alignement #63 relu et mergé | PR correspondantes |
| Frontière de confiance CI | Revue bloquante de #39, puis validation des deux jobs et du contrat d'artefact | Revue #39 du 8 décembre |

Les anciennes démos vulnérables #18 et #46 ne doivent jamais être mergées dans main.
Le script de démo historique contenant force-push/contournement de hook ne doit
pas être repris tel quel avec les règles actuelles.

## 3. Pratique → outil → intégration → résultat → correction

| Pratique / menace | Outil et intégration | Observation et action |
|---|---|---|
| Tests de sécurité / BOLA | xUnit + WebApplicationFactory dans CI .NET | Lecture/annulation étrangères 404, ligne inchangée, liste filtrée ; contrôles positifs évitant les faux 404 |
| Authentification / usurpation | Vrai middleware JWT, tokens valides/forgés/expirés | 401 pour absence, autre clé et expiration ; pas de faux gestionnaire d'auth |
| Autorisation / identité forgée | Tests rôle Doctor et patientId injecté | Doctor POST 403 ; PatientId imposé depuis le token |
| Validation métier | Cas date passée/champs absents/médecin inconnu | 400 ; doublon séquentiel 409 |
| Concurrence | Index unique partiel PostgreSQL et test distinct de Freddy | Défaut repéré en revue #51, correction en base et conversion ciblée en 409 |
| Force brute | Politique auth 5/60 s, IP identique, test sans attente longue | Cinq 401 puis 429 ; base et compteurs isolés |
| Shift-left / secrets | Gitleaks et protection du push, démo historique | Détection avant intégration ; un vrai secret exposé exige révocation/rotation |
| Remédiation contrôlée | Python, triage.json → proposition → PR | Outil développé et testé ; preuve finale de PR réelle encore attendue |
| Risque de vol du token au build | #39 : producteur sans secret et publication sans build | Nouvelle architecture approuvée ; ne pas activer une version non relue pour obtenir une capture |

## 4. Résultats vérifiés pendant la reprise

- [CI #47, commit 8edc91b](https://github.com/securestack-team/clinic-booking/actions/runs/48173761189) :
  48 cas découverts, **47 réussis, 0 échec, 1 ignoré**. Le seul ignoré est le test
  PostgreSQL optionnel de Freddy sans connexion dans ce runner. Les 14 nouveaux
  cas sont tous exécutés. Compilation : zéro erreur et zéro avertissement.
- Rouge initial : [run 46636193937](https://github.com/securestack-team/clinic-booking/actions/runs/46636193937).
  Les routes manquaient encore à cette date ; ne pas présenter ce run comme une
  attaque BOLA réussie contre une fonctionnalité existante.
- Validation locale complète au commit `2f5c71c`, avec .NET 10.0.405 et une vraie
  base PostgreSQL 16 jetable : **48 réussis, 0 échec, 0 ignoré**, dont les 14 cas
  d'attaque et le test concurrent de Freddy. [Synthèse du TRX](preuves/appointments-postgres-2026-12-08.txt).
  Cette exécution ne prouve pas un déploiement Azure PostgreSQL 17.
- Module remédiation proposé dans #39 : 92 tests découverts, 91 exécutés avec
  succès dans la suite standard et 1 opt-in ; puis ce dernier test Docker réel
  a été lancé séparément et réussit. Les 92 cas sont ainsi vérifiés. La sonde
  vérifie faux credentials, absence de .git/socket runner et rootfs readonly.
- Agent #59 : **90 tests réussis**, aucun appel LLM réel. Le vrai appel Gemini
  historique reste une preuve séparée gérée par Mohammed.
- Terraform #49 : fmt/init sans backend/validate réussis localement. Aucun plan
  ni apply Azure. Une configuration valide syntaxiquement peut rester incorrecte
  à l'exécution : voir le conflit entre AllowedHosts et les sondes HTTP signalé.

Les captures rouge/verte et le détail des tests se trouvent dans la branche #47,
`docs/captures/` et `docs/preuves/abdedaym-semaine-30-nov.md`. Les journaux temporaires
locaux ne remplacent pas les liens de runs durables.

## 5. Comprendre les protections de la remédiation

La v1 traite les dépendances NuGet/npm prises en charge. La v2 historique propose
certains petits patchs C# avec LLM. Le nouveau **contrat CI de #39 est plus strict** :
il publie seulement les changements NuGet manifest/lockfile ciblés dont le graphe
transitif reste inchangé. Les corrections npm, C# ou de graphes complexes ne sont
pas implicitement autorisées par ce nouveau contrat.

Le producteur exécute ses outils dans Docker sans credential, .git ni socket hôte.
Le consommateur traite son artefact comme non fiable : contexte dépôt/PR/SHA,
empreintes des sources, fichiers ordinaires, chemins, tailles et patch exact.
Il reconstruit le changement de version autorisé et publie via l'API GitHub,
sans compiler ni exécuter le projet. Les ajouts de Target MSBuild, workflows ou
infrastructure sont refusés. Nombre de PR limité, pas de boucle autofix et revue
humaine obligatoire.

Un build réussi n'est pas une preuve générale de sûreté. Un token retiré de
l'environnement d'un sous-processus ne suffit pas non plus à protéger tout le
runner contre un build malveillant : d'où la séparation des jobs.

## 6. Travaux extérieurs et blocages précis

1. **Revue indépendante #47** : demandée à Ali. Je ne peux pas approuver ma propre PR.
2. **Fusion #39** : approuvée, mais la tentative CLI est refusée HTTP 403 car la
   connexion OAuth n'a pas le scope workflow. Faire la fusion depuis GitHub avec
   une identité autorisée ; aucun push direct sur main ni contournement.
3. **Identité de publication** : seuls les noms des secrets ont été consultés ;
   GEMINI_API_KEY est présent, AUTOFIX_TOKEN absent au moment vérifié. Hajar/Ali
   doivent configurer une identité adaptée et minimale, sans copier un token dans
   le dépôt. Un GITHUB_TOKEN peut ne pas créer la PR selon les réglages, et les PR
   qu'il crée ne déclenchent pas automatiquement toute la CI : vérifier réellement.
4. **Démo finale avec Mohammed** : voir le protocole de reprise ci-dessous ;
   aucune publication, score ou capture de succès ne doit être inventée.
5. **Azure** : #49 attend une correction des sondes ; #50 approuvée mais déploiement
   non démontré ; DAST #64 approuvée avec un nettoyage pyc demandé. Ces modules
   restent sous la responsabilité d'Ali/Hajar.

## 7. Protocole de démonstration finale

Voir [demo/remediation-finale.md](demo/remediation-finale.md). Il fixe les prérequis,
les preuves et les contrôles de fin avant toute déclaration « terminé ». Ne pas
confondre les cinq scénarios de la démo globale avec les catégories que la v1
sait corriger : tout finding ne reçoit pas automatiquement un patch.

## 8. Présentation orale en deux minutes

« Les scanners détectent, l'agent de Mohammed trie, mon module propose une
correction. Je vérifie que le correctif reste dans un périmètre limité et qu'il
attend un humain. J'ai aussi écrit les tests d'attaque des rendez-vous : je crée
un patient autorisé et un attaquant, puis je contrôle les réponses et les données
persistées. Je teste le cas autorisé avant le refus, car une route absente répond
aussi 404. En revue, j'ai demandé une contrainte de base pour éviter deux
réservations simultanées et une séparation des jobs pour éviter de voler le token
pendant un build. Les tests API passent et les preuves rouge/verte sont gardées.
La preuve finale de publication automatique attend encore l'intégration et la
configuration du workflow ; je ne la remplace pas par un mock. »

Questions à préparer : différence 401/403/404 ; pourquoi une liste vide ne prouve
pas le filtrage ; pourquoi InMemory ne valide pas les contraintes PostgreSQL ;
pourquoi ne pas auto-merger ; que faire d'un vrai secret exposé ; pourquoi le
Risk Score ne remplace pas la sévérité brute ; pourquoi la couleur d'un job ne
suffit pas si son rapport contient failed.
