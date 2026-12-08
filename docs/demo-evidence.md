# Index des preuves finales

Audit du 8 décembre 2026. Aucun `demo-final-*.png` n'a été fabriqué : la collecte actuelle est constituée de métadonnées, journaux et artefacts réels, puis de liens permettant une capture manuelle. Les trois PNG d'octobre restent historiques. Ouvrir les liens ci-dessous, afficher le nom du job/run et son résultat, puis enregistrer une capture dans `docs/captures/` avec le nom indiqué. Éviter les en-têtes de connexion, secrets, identités patient et consoles affichant des credentials.

**Provenance D** : head démo `7b6cb8a363125afed220a63255d694d9b4767b38`, run Security `46055745610`, triage du merge temporaire `a73e56d543eedd112007ad9137a156e1310799ca`.
**Provenance M** : main `227a17c6865243d74661ed24051afab40a63031d`, CI `46781748705`, Security `46781748565`.
La colonne SHA référence D/M ci-dessus ; #39 dispose de son head propre. Chaque capture doit conserver cette provenance dans sa légende du rapport.

| Nom PNG à réaliser | Scénario / outil | Attendu | Observé et interprétation | Lien et geste de capture | SHA |
|---|---|---|---|---|---|
| `demo-final-01-gitleaks.png` | Secret / Gitleaks | Détection et échec | Zéro finding, job vert : scénario non validé | [Gitleaks](https://github.com/securestack-team/clinic-booking/actions/runs/46055745610/job/140741161603), ouvrir la sortie du scan ; capturer honnêtement le résultat vide | D |
| `demo-final-02-codeql.png` | SQL / CodeQL C# | `cs/sql-injection` | SARIF C# vide : absence de détection, pas preuve d'absence de faille | [CodeQL C#](https://github.com/securestack-team/clinic-booking/actions/runs/46055745610/job/140741193082), analyse puis artefact `sarif-codeql-csharp` | D |
| `demo-final-03-semgrep.png` | Secret, root / Semgrep | Findings ciblés | Cinq findings dont deux secrets/root ; pas de SQL | [Semgrep](https://github.com/securestack-team/clinic-booking/actions/runs/46055745610/job/140741161651), afficher synthèse puis règles du SARIF | D |
| `demo-final-04-trivy.png` | Root / Trivy | DS-0002 HIGH | Détecté ; dépendance vulnérable absente du SARIF | [Trivy](https://github.com/securestack-team/clinic-booking/actions/runs/46055745610/job/140741161621), ouvrir « Quality gate » et DS-0002 | D |
| `demo-final-05-bola-test.png` | Autorisation / xUnit | Autre patient interdit | BOLA main passe ; la démo ne lance pas ses tests | [tests main](https://github.com/securestack-team/clinic-booking/actions/runs/46781748705/job/143121509522), chercher `Patient_CannotReadOrCancelAnotherPatientsAppointment` et le total | M |
| `demo-final-06-hadolint.png` | Root / Hadolint | DL3002 | Finding medium présent, job vert à cause de `--no-fail` | [Hadolint](https://github.com/securestack-team/clinic-booking/actions/runs/46055745610/job/140741161659), ouvrir analyse ou SARIF correspondant | D |
| `demo-final-07-pipeline-failed.png` | Gate / Actions | Run rouge | Security échoue sur Trivy ; CI échoue séparément au restore | [Security](https://github.com/securestack-team/clinic-booking/actions/runs/46055745610), capturer graphe et conclusion | D |
| `demo-final-08-gemini-comment.png` | Triage / Gemini | Utilisation effective | Six analyses, deux secrets exclus | [commentaire exact](https://github.com/securestack-team/clinic-booking/pull/46#issuecomment-7226428311), cadrer en-tête LLM et findings | D |
| `demo-final-09-risk-scoring.png` | Priorisation / agent | Scores justifiés | Secrets 9,5 ; root 6,8/4,7 ; la gate reste rouge | [commentaire](https://github.com/securestack-team/clinic-booking/pull/46#issuecomment-7226428311), développer « Comment est calculé » ; afficher les lignes root | D |
| `demo-final-10-deduplication.png` | Fusion / agent | Réduction mesurée | 8→8 sur run réel ; 9→6 uniquement dans fixtures | [job agent](https://github.com/securestack-team/clinic-booking/actions/runs/46055745610/job/140742007487), chercher « 8 finding(s) bruts, 8 après déduplication » ; ne pas annoter comme une réduction | D |
| `demo-final-11-quality-gate.png` | Blocage / Trivy | HIGH bloque | DS-0002 bloque même si score IA 6,8 | [job Trivy](https://github.com/securestack-team/clinic-booking/actions/runs/46055745610/job/140741161621), capturer sortie non nulle et finding HIGH ; [ruleset](https://github.com/securestack-team/clinic-booking/rules/24950284) en complément | D |
| `demo-final-12-remediation-pr.png` | Autofix / bot | Vraie PR de correction et scans | **BLOCKED**, aucune PR autofix prouvée. #39 est une PR d'intégration | [#39 et revue](https://github.com/securestack-team/clinic-booking/pull/39#pullrequestreview-6130169614), capturer comme blocage provisoire ; remplacer par vraie URL autofix après intégration | `ae9c86d12f129015bad74be2ff1e2512f249ce69` |
| `demo-final-13-pipeline-success.png` | Version saine / Actions | Main vert | CI et Security verts sur même SHA ; aucune preuve que ce soit un autofix | [CI main](https://github.com/securestack-team/clinic-booking/actions/runs/46781748705) et [Security main](https://github.com/securestack-team/clinic-booking/actions/runs/46781748565), capturer conclusion et SHA | M |

## Preuves textuelles déjà collectées

- [Observations et empreintes](preuves/demo-final-observations.json) : résultats sélectionnés des SARIF, scores, métadonnées des jobs, PR et ruleset ; les SHA-256 vérifient les fichiers source téléchargés, pas l'identité de leur producteur.
- [Tests agent après correction](preuves/demo-final-agent-tests.txt) : 90 tests, commit agent `8a15583` ; la PR documentaire ne contient pas ces changements de code.
- [Régressions sur code initial](preuves/demo-final-agent-before.txt) : neuf tests supplémentaires contre le module de main, quatre échecs et une erreur ; marqueurs synthétiques masqués.
- [Tests remédiation](preuves/demo-final-remediation-tests.txt) : 66 tests, base main, pas d'API réelle.
- [Extrait CI main](preuves/demo-final-main-tests.txt) : BOLA, JWT, 429 et résumé ; ce n'est pas un journal complet.

## Recette de collecte reproductible

```bash
gh pr view 46 --repo securestack-team/clinic-booking --json isDraft,headRefOid,statusCheckRollup
gh run download 46055745610 --repo securestack-team/clinic-booking --dir /tmp/clinic-demo-evidence
gh run view 46055745610 --repo securestack-team/clinic-booking --log
gh run view 46781748705 --repo securestack-team/clinic-booking --log
```

Conserver les téléchargements bruts hors du dépôt, dans un espace de travail contrôlé. Ne publier que des extraits relus et masqués. Si les artefacts ont expiré, conserver la mention « expiré » et la provenance historique ; ne pas reconstruire un SARIF fictif pour remplacer la preuve manquante. Une nouvelle exécution implique un nouveau run/commit et une nouvelle légende.
