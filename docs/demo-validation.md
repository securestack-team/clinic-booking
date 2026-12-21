# Audit et validation de la démonstration DevSecOps

Mohammed EL OMRI — 8 décembre 2026. Périmètre : observation des modules de l'équipe, corrections uniquement dans l'agent, documentation et preuves. Aucune nouvelle faille, aucun contrôle désactivé, aucune exécution ou mise en production de la version vulnérable.

## Référentiel de preuves

- `main` : `227a17c6865243d74661ed24051afab40a63031d`, PR #52 fusionnée ; [CI verte](https://github.com/securestack-team/clinic-booking/actions/runs/46781748705), [Security vert](https://github.com/securestack-team/clinic-booking/actions/runs/46781748565).
- Démo [#46](https://github.com/securestack-team/clinic-booking/pull/46), draft ouverte, head `7b6cb8a363125afed220a63255d694d9b4767b38` ; [Security rouge](https://github.com/securestack-team/clinic-booking/actions/runs/46055745610) et [CI rouge](https://github.com/securestack-team/clinic-booking/actions/runs/46055745633), datés du 27 novembre 2026.
- Remédiation [#39](https://github.com/securestack-team/clinic-booking/pull/39), head `ae9c86d12f129015bad74be2ff1e2512f249ce69`, ouverte avec demandes de corrections ; [revue du 1er décembre](https://github.com/securestack-team/clinic-booking/pull/39#pullrequestreview-6130169614).
- Infrastructure [#49](https://github.com/securestack-team/clinic-booking/pull/49), head `bd3102def78622f3c270b25abfa3c1ec6f54d62a`, et déploiement [#50](https://github.com/securestack-team/clinic-booking/pull/50), head `92e4136e45cb77a159bbc1607e47e5ee94a84c28`, ouverts. Leurs descriptions précisent l'absence d'apply/déploiement réel.
- Résultats sélectionnés et empreintes : [observations JSON](preuves/demo-final-observations.json). Ne pas confondre une conclusion de job, un finding et une protection de merge.

## Matrice d'audit initial

| Fonctionnalité | État actuel | Preuve | Action restante | Responsable |
|---|---|---|---|---|
| Fondations semaine 1 | Agent, démo initiale, threat model v1.1, CI et scans intégrés ; couverture complète non acquise | PR #6/#7/#8/#26/#35/#36/#37/#38 fusionnées, fichiers existants | Compléter les lacunes ; ne pas refaire les fondations | Équipe |
| Rendez-vous | CRUD principal et liste médecins présents, contrôle Patient/Doctor/Admin | `AppointmentEndpoints.cs`, PR #51 fusionnée | Revue et maintenance API | Freddy |
| Tests BOLA/401/429 | Tests intégrés dans main, dont BOLA réussi en CI | [job .NET main](https://github.com/securestack-team/clinic-booking/actions/runs/46781748705/job/143121509522), 33 réussis / 1 ignoré | #47 draft ancienne à réconcilier ; concurrence réelle PostgreSQL à exécuter | Freddy + Abdedaym |
| Authentification | Identity et access JWT ; refresh absent | `Program.cs`, `AuthModels.cs`, `JwtTokenService.cs` | Rotation/révocation ou acceptation explicite de l'absence | Freddy |
| Web/mobile | Web fusionné #48, mobile #52 ; mémoire / SecureStore dans les sources | `web/src/auth/AuthContext.tsx`, `mobile/App.tsx` | Tests UI, APK/MobSF et CI npm à valider | Ali + Freddy + Hajar |
| Agent Gemini | Fonctionnel historiquement sur #46 | Artefact `triage`, commentaire, six analyses | Suivre quota/modèle ; évaluer qualité sur jeu de référence | Mohammed |
| Déduplication | Algorithme testé ; 8→8 sur démo réelle | Artefacts et tests 9→6 synthétiques | Produire une paire SQL réelle comparable | Mohammed + Hajar |
| Remédiation | Module présent et testé ; pas de job sur main | `security.yml`, #39 non fusionnée | Séparer proposition non privilégiée et publication contrôlée | Hajar + Abdedaym |
| Azure | main ne définit que RG/ACR ; Container Apps et PostgreSQL proposés | `infra/terraform/main.tf`, #49/#50 | Provisionner, prouver OIDC/TLS/réseau et déploiement sain | Ali + Hajar |
| DAST/monitoring | Aucun job ZAP ni preuve de supervision opérationnelle dans main | Deux workflows sur main, inventaire infra | Fournir staging puis ZAP/alertes Azure Monitor | Hajar + Ali |
| Protections de branche | Ruleset actif, approbation ≥1, checks imposés et CodeQL high/error | [Protect main](https://github.com/securestack-team/clinic-booking/rules/24950284), API ruleset lue | Ajouter/revoir les futurs checks sans affaiblissement | Hajar |
| Threat Model | v1.1 conservée, T1–T19 ; anciennes hypothèses AKS/refresh à corriger | `docs/threat-model-v1.md` | v2 fondée sur code et état proposé Container Apps | Mohammed |
| Preuves | Trois PNG historiques d'octobre ; artefacts de novembre disponibles | `docs/captures/README.md`, fichiers et API artefacts | Captures finales selon l'index ; aucun PNG inventé | Mohammed |

Le ruleset exige Gitleaks, Trivy, les trois jobs CodeQL et Build & Test .NET. Les alertes CodeQL high/error ont aussi un seuil de blocage. Semgrep s'exécute sans option bloquante ; Checkov utilise `--soft-fail` ; Hadolint utilise `--no-fail`. L'exigence générale « tout High/Critical bloque » n'est donc pas démontrée pour les findings exclusifs de tous les outils. À traiter avec Hajar ; ce travail ne change pas ces contrôles.

## Cinq scénarios : résultat réel, pas résultat attendu présumé

| Scénario | Scanner/règle attendu | Résultat observé | Sévérité/CWE/CVE | Correction et validation disponible |
|---|---|---|---|---|
| Secret fictif | Gitleaks | Job réussi, zéro résultat dans `gitleaks.sarif`. Semgrep repère deux occurrences | Semgrep `generic.secrets.security.detected-generic-api-key.detected-generic-api-key`, CWE-798, normalisé critical, score 9,5 | Supprimer fixture active et utiliser configuration hors repo ; si secret réel : révoquer. main sans ces deux occurrences ; contrôle Gitleaks de ce scénario NON validé |
| SQL concaténé | CodeQL `cs/sql-injection`, Semgrep SQL | Contrôleur de démo présent mais zéro finding SQL dans les deux SARIF | CWE-89 attendu ; aucune sévérité réelle attribuable à ce scénario | Utiliser LINQ/requêtes paramétrées ; fixture non déployable et règle à vérifier avec Freddy/Hajar ; aucun avant/après SQL démontré |
| Newtonsoft.Json 12.0.1 | Trivy SCA | Zéro dépendance vulnérable dans SARIF démo ; restore NuGet signale NU1903 puis échoue sur NU1605 avant build/tests | Log NuGet : High, [GHSA-5crp-9r3c-p9vr / CVE-2024-21907](https://github.com/advisories/GHSA-5crp-9r3c-p9vr), CWE-755 selon avis | L'avis corrige en 13.0.1 ; le graphe .NET observé exige au moins 13.0.4. Retirer la référence de démonstration ou choisir une version compatible après analyse ; Trivy/remédiation réelle non validés |
| BOLA | xUnit, accès autre patient →403 | Les tests de #46 ne s'exécutent pas : restore bloqué. Sur main, `Patient_CannotReadOrCancelAnotherPatientsAppointment` passe | CWE-639, API1:2023 ; pas de score Gemini produit par xUnit | Contrôle propriétaire/rôle dans `GetAppointment` et `CancelAppointment` ; validation positive sur main, pas de paire rouge→verte du même scénario démo |
| Conteneur root | Hadolint + Trivy config | DL3002 medium ; DS-0002 high ; Semgrep root high. Gate Trivy échoue | Semgrep CWE-269 ; score 6,8/6,8/4,7 | `USER $APP_UID` sur image chiseled de main ; SARIF main sans DL3002/DS-0002 ; HEALTHCHECK low subsiste |

Le contrôleur volontairement vulnérable est dans `api/src`, et la dépendance/Dockerfile modifiés sont des fichiers applicatifs. Il ne s'agit donc pas encore de fixtures structurellement non déployables, comme le demande la mission. La PR reste draft, et les workflows de main n'ont aucun déploiement ; ce garde-fou doit être renforcé avant tout futur workflow capable de déployer une branche. Aucun checkout exécutable de la démo ni build/image vulnérable n'a été lancé pendant cette mission. Les sources ont été lues avec `git show` et les artefacts téléchargés comme données.

Le `Program.cs` de la démo ne contient pas les appels `AddControllers`/`MapControllers` : ne pas annoncer que `/api/demo` est un point d'entrée fonctionnel. Vérifier l'hypothèse de joignabilité et le type de fixture avec Freddy. Ne pas ouvrir cet endpoint sur Azure pour faciliter une détection.

## Remédiation : revue du contrat avec Abdedaym et Hajar

Le module v1 consomme `triage.json` : paquet, advisory, version corrigée et chemins sont contrôlés, les changements réels sont relus, branches `autofix/<id>`, trois PR maximum par défaut (plafond dix), aucun merge automatique. `.github/`, `infra/` et `.git/` sont interdits. Les patchs C# v2 utilisent Gemini avec validation et build ; cette validation n'est pas une preuve de correction fonctionnelle.

Sur main, il n'existe aucun job de remédiation. #39 propose une isolation Docker du build, mais la revue exige désormais deux jobs : proposition sans droit d'écriture ni secret, puis publication depuis code approuvé sans exécuter restore/build de la PR. Le patch et ses métadonnées restent non fiables : ref/head attendus, chemins, taille, fichiers autorisés et refus des liens doivent être vérifiés à la consommation. Aucun token, workflow ni code de ce module n'a été modifié ici. Les [66 tests locaux existants](preuves/demo-final-remediation-tests.txt) passent ; ils utilisent des API simulées et ne prouvent ni Docker isolé réel ni ouverture effective d'une PR.

| Vulnérabilité | Détection | Risk Score réel #46 | Correction | Automatique ou manuelle | Après correction |
|---|---|---:|---|---|---|
| Secret fictif | Semgrep, pas Gitleaks | 9,5 | Configuration hors code, révocation si réel | Revue humaine ; ne pas promettre un déplacement automatique vers Key Vault | Absent des SARIF main, historique conservé séparément |
| SQL concaténé | Non signalé | Non produit | LINQ/paramétrage et test | Manuel ; patch v2 possible sous garde-fous mais non démontré | Non validé expérimentalement |
| Newtonsoft vulnérable | NuGet NU1903 | Non produit | Version compatible avec le graphe, mise à jour lockfile | v1 prend en charge NuGet ; ouverture réelle bloquée par #39 | Aucune PR du bot confirmée |
| BOLA | Test main réussi ; test démo non lancé | Non produit | Propriété + rôle + tests 403 | Manuel ; hors automatisme de dépendance | Main protège le cas testé |
| Root | Trivy, Hadolint, Semgrep | 6,8 / 4,7 | USER non privilégié | Manuel dans ce Dockerfile ; ne pas confondre patch supporté et prouvé | Absence des règles root sur main |

L'ancienne PR [#18](https://github.com/securestack-team/clinic-booking/pull/18) reste ouverte, sans preuve d'autofix abouti ; ce n'est pas une PR corrective. Ne pas l'utiliser comme capture « remédiation réussie ».

## Cycle complet : acceptation étape par étape

| Étape | Statut | Preuve/action restante |
|---|---|---|
| 1 Déclenchement automatique PR | COMPLETED | Runs #46, événement pull_request |
| 2 Scanners exécutés | COMPLETED | Jobs Gitleaks/Trivy/Semgrep/Checkov/Hadolint/CodeQL ; JS non activé sur cette ancienne branche |
| 3 Cinq scénarios détectés | PARTIALLY_COMPLETED | Root et secret via Semgrep ; Gitleaks/SQL/Trivy dépendance et BOLA rouge manquent |
| 4 Rapports produits | COMPLETED | Sept SARIF et artefact triage téléchargés |
| 5 Normalisation | COMPLETED | Huit findings réels normalisés ; résultats supprimés Checkov ignorés |
| 6 Déduplication réelle SQL | PARTIALLY_COMPLETED | 8→8 réels ; 9→6 fixtures |
| 7 Analyse Gemini | COMPLETED | `used=true`, six analyses dans artefact et logs |
| 8 Risk Scores | COMPLETED | Valeurs et formule dans validation agent |
| 9 Commentaire publié | COMPLETED | Commentaire du bot sur #46 |
| 10 Gate bloque | COMPLETED | Trivy DS-0002 high → échec ; ruleset impose Trivy |
| 11 Proposition de remédiation en CI | BLOCKED | #39 à corriger/intégrer par Hajar/Abdedaym |
| 12 Création réelle d'une PR autofix | BLOCKED | Aucune preuve ; ne pas lancer un ancien job privilégié pour obtenir une capture |
| 13 Revue humaine de l'autofix | NOT_STARTED | Dépend de la PR réelle |
| 14 Nouveaux scans de cet autofix | NOT_STARTED | Dépend des étapes 12–13 |
| 15 Validation de cette correction | PARTIALLY_COMPLETED | Main sain pour BOLA/root, mais ce n'est pas le résultat d'une PR autofix démontrée |
| 16 Déploiement sain | BLOCKED | #49/#50 et configuration Azure ; aucune URL staging validée |

## Actions de coordination à transmettre

1. Hajar : vérifier le scénario fictif reconnu par Gitleaks, les règles SQL réellement chargées, les rapports SCA après résolution de dépendances et les gates Semgrep/Checkov/Hadolint ; vérifier l'exécution des nouveaux tests agent sur le head sans secret, car le job privilégié teste la base.
2. Freddy + Abdedaym : rendre la démo isolée et non déployable, résoudre le blocage de restore sans ignorer NU1605, obtenir un vrai test BOLA rouge puis vert sur des données synthétiques ; ne pas fusionner #46.
3. Hajar + Abdedaym : finaliser la séparation #39, puis démontrer une PR de correction NuGet avec scans et approbation d'une autre personne. Protéger aussi #18 contre une fusion accidentelle.
4. Ali + Hajar : finaliser #49/#50, confirmer les permissions OIDC et l'environnement staging, prouver que le déploiement attend les gates CI/Security et ne sélectionne que main sain ; ensuite ZAP et alertes Azure Monitor.

Ces actions sont documentées, sans message envoyé à l'équipe au nom de Mohammed et sans modification de leurs modules.

## Reproductibilité et limites

Les lectures GitHub ont été effectuées avec `gh pr view`, `gh run list/view/download` et `gh api`. L'accès réseau du shell standard est restreint ; les lectures réseau ont nécessité l'exécution autorisée hors de cette restriction. Aucun secret n'a été affiché. Le SDK `dotnet`, `az` et `mmdc` ne sont pas dans le PATH local ; Docker est installé mais son socket est inaccessible dans le contexte courant. Les tests API sont donc établis par les logs du run cité, pas annoncés comme une exécution locale. Ne pas interpréter un test PostgreSQL ignoré comme réussi.

Les trois captures historiques ne sont pas renommées en preuves finales. Voir [demo-evidence.md](demo-evidence.md) pour les treize vues manuelles exactes et [ai-agent-validation.md](ai-agent-validation.md) pour les tests de sécurité de l'agent.
