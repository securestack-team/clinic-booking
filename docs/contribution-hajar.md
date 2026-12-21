# Contribution de Hajar ELASRI : Security Engine et CI/CD

État au 21 décembre 2026. Version complète : [rapport individuel](rapport-hajar/rapport-hajar.pdf).

## 1. Mission

Faire en sorte que chaque Pull Request déclenche le build, les tests et les scans, que les résultats
arrivent dans l'onglet Security au format SARIF, et qu'une faille grave bloque le merge.

## 2. Ce que j'ai réalisé

| PR | Apport | État |
|---|---|---|
| [#12](https://github.com/securestack-team/clinic-booking/pull/12) | Schéma d'architecture et frontières de confiance | Mergée |
| [#24](https://github.com/securestack-team/clinic-booking/pull/24) | Semgrep (SAST), rapport SARIF | Mergée |
| [#25](https://github.com/securestack-team/clinic-booking/pull/25) | Dependabot groupé, suivi de NuGet | Mergée |
| [#26](https://github.com/securestack-team/clinic-booking/pull/26) | Connexion des rapports SARIF à l'agent IA de Mohammed | Mergée |
| [#35](https://github.com/securestack-team/clinic-booking/pull/35) | Checkov (Terraform, Kubernetes) et Hadolint | Mergée |
| [#36](https://github.com/securestack-team/clinic-booking/pull/36) | Agent IA exécuté depuis la base approuvée | Mergée |
| [#93](https://github.com/securestack-team/clinic-booking/pull/93) | CI web et mobile, CodeQL Python, gates Semgrep, Checkov et Hadolint | Mergée |
| [#94](https://github.com/securestack-team/clinic-booking/pull/94) | CODEOWNERS | Mergée |
| [#95](https://github.com/securestack-team/clinic-booking/pull/95) | Mesure de la durée de chaque job | Mergée |

**Travail des autres membres sur la pipeline.** Ali a créé la structure initiale du repo et des
workflows (Gitleaks, Trivy, CodeQL, build .NET), puis le scan ZAP (#64) et le déploiement (#50).
Abdedaym a ajouté PostgreSQL à la CI (#89) et corrigé la publication des correctifs (#75).

## 3. Les contrôles de la pipeline

| Pratique | Outil | Ce qu'il cherche | Bloque le merge ? |
|---|---|---|---|
| Shift-left | Gitleaks (pre-commit et CI) | Secrets, dans tout l'historique | Oui |
| SAST | CodeQL (C#, JS/TS, Actions, Python) | Failles dans le code | Oui |
| SAST | Semgrep | Motifs dangereux | Oui, depuis #93 |
| Dépendances | Trivy, audit NuGet | CVE High et Critical | Oui |
| Dépendances | `npm audit` | CVE High et Critical | Oui, depuis #93 |
| IaC | Trivy | Mauvaises configurations | Oui |
| IaC | Checkov, Hadolint | Terraform, Dockerfile | Oui, depuis #93 |
| DAST | OWASP ZAP | Failles de l'API en fonctionnement | Le job échoue sur High, mais n'est pas un check obligatoire |
| Tests de sécurité | xUnit | 401, 403, 404, 409, 429 | Oui |

**Vérification du ruleset.** Un job rouge ne suffit pas : le check doit aussi être obligatoire. Ali a
ajouté au ruleset de `main` les jobs de #93. L'API GitHub en liste 14, contrôle fait le 20 décembre.

## 4. Preuves : des failles réellement bloquées

| Pratique → Outil | Détection | Résultat | Action corrective |
|---|---|---|---|
| IaC → Trivy, PR [#49](https://github.com/securestack-team/clinic-booking/pull/49) | `AZU-0047` **CRITICAL** : accès réseau ouvert à toutes les adresses IP | [Run rouge du 1er décembre](https://github.com/securestack-team/clinic-booking/actions/runs/46728067311) | Règle limitée à `AzureLoadBalancer`, checks verts, puis merge |
| Conteneur → Trivy, PR [#48](https://github.com/securestack-team/clinic-booking/pull/48) | `DS-0002` **HIGH** : aucun utilisateur non-root déclaré dans le Dockerfile web | [Run rouge du 1er décembre](https://github.com/securestack-team/clinic-booking/actions/runs/46725380462) | `USER 101` dans `web/Dockerfile`, puis merge |
| Dépendances → Trivy, PR [#74](https://github.com/securestack-team/clinic-booking/pull/74) (démo volontaire) | `CVE-2024-21907` **HIGH** : Newtonsoft.Json 12.0.1 | [Run rouge du 8 décembre](https://github.com/securestack-team/clinic-booking/actions/runs/48178111438) | PR corrective [#76](https://github.com/securestack-team/clinic-booking/pull/76) créée par le bot, vers 13.0.1 |

Les deux premières lignes ne sont pas des démonstrations : ces erreurs étaient dans de vraies PR.
Pour #48, l'image de base `nginx-unprivileged` est déjà prévue pour un utilisateur non-root : le
correctif rend ce choix explicite et vérifiable. Il ne faut pas dire que le site tournait en root.

**DAST.** Sur `main`, le [scan ZAP du 18 décembre](https://github.com/securestack-team/clinic-booking/actions/runs/50326858196)
donne 112 contrôles réussis, 4 avertissements et aucune alerte High, sur les 6 chemins du contrat
OpenAPI de l'API locale.

## 5. Sécurité de la pipeline elle-même

- **Permissions minimales :** `contents: read` par défaut, droits ajoutés job par job.
- **Actions épinglées par SHA :** un tag peut être déplacé vers du code malveillant, pas un SHA.
- **Pas de `pull_request_target` :** le code d'une PR n'est jamais exécuté avec des secrets.
- **Agent IA lancé depuis la base approuvée (#36) :** le code de la PR est lu comme une donnée.
  Sinon, une PR pourrait modifier l'agent pour voler la clé Gemini.
- **Secret scanning et push protection :** activés sur le dépôt (vérifié le 19 décembre).

## 6. Impact sur les performances

Médianes sur 78 runs réussis, du 8 au 18 décembre : CI 1 min 06, Security 3 min 06, DAST 1 min 42.
Security cumule 6 min 30 de travail, ramenées à 3 min 06 d'attente par le parallélisme. Le job le
plus long est CodeQL C# (108 s). Méthode et détail : [`performance-pipeline.md`](performance-pipeline.md). Ces mesures précèdent la PR #93.

## 7. Limites

- Les **images** Docker sont scannées par Trivy au déploiement AWS d'Ali
  ([run du 21 décembre](https://github.com/securestack-team/clinic-booking/actions/runs/50850210318) :
  4 images, 0 High/Critical bloquant), pas à chaque PR.
- ZAP teste l'API locale et le site AWS
  ([run du 21 décembre](https://github.com/securestack-team/clinic-booking/actions/runs/50850825596) :
  0 High, 0 Medium), mais ce contrôle n'est pas obligatoire pour merger.
- MobSF n'est pas intégré, faute d'APK.
- Sur la démo [#46](https://github.com/securestack-team/clinic-booking/pull/46), le faux secret et
  l'injection SQL n'ont pas été détectés. Une pipeline verte ne prouve pas l'absence de faille.
