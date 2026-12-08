# Captures d'écran pour le rapport

Preuves à garder au fil de l'eau. Une capture = un fichier PNG dans ce dossier.

## Démo de détection (secret en dur)

| Fichier | Ce qu'on doit voir | État |
|---|---|---|
| `demo-01-push-bloque.png` | Le terminal avec `GITHUB PUSH PROTECTION` | **À faire** pendant `faille.sh bloque` |
| `demo-02-pipeline-rouge.png` | La PR avec Gitleaks et Trivy en rouge, merge bloqué | **À faire** après `faille.sh rouge` |
| [`demo-03-run-rouge.png`](demo-03-run-rouge.png) | Le run en échec : Gitleaks et Trivy rouges, 52 s | Fait ([run 38322342740](https://github.com/securestack-team/clinic-booking/actions/runs/38322342740)) |
| `demo-04-alerte-security.png` | L'alerte sur `api/appsettings.json`, ligne 4 | **À faire** : Security → Code scanning (il faut être connecté ; filtre `is:closed` après la correction) |
| [`demo-05-gitleaks-historique.png`](demo-05-gitleaks-historique.png) | Trivy vert mais Gitleaks rouge après une simple suppression | Fait ([run 38322821765](https://github.com/securestack-team/clinic-booking/actions/runs/38322821765)) |
| `demo-06-correction.png` | Le diff de la correction : plus de clé dans le fichier | **À faire** : onglet « Files changed » de la PR |
| [`demo-07-pipeline-verte.png`](demo-07-pipeline-verte.png) | Tous les jobs verts, 59 s | Fait ([run 38322924524](https://github.com/securestack-team/clinic-booking/actions/runs/38322924524)) |

Les captures 03, 05 et 07 viennent de la répétition du 12 octobre (PR #5), prises sur les pages
publiques des runs. Les quatre autres demandent d'être connecté à GitHub ou de rejouer la
démo : l'état rouge de la PR disparaît après la correction.

## Remédiation automatique (plus tard)

| Fichier | Ce qu'on doit voir |
|---|---|
| `autofix-01-pr-du-bot.png` | Une PR `autofix/...` avec le label `ai-autofix` |
| `autofix-02-diff.png` | Le diff : seulement la version du paquet et le lockfile |
| `autofix-03-pipeline.png` | La pipeline verte sur la PR du bot, en attente d'approbation |
| `autofix-04-synthese.png` | Le commentaire de synthèse sur la PR d'origine |

## Tests de sécurité des rendez-vous — 1er décembre 2026

| Capture | Preuve et portée |
|---|---|
| [appointments-security-2026-12-01-rouge.png](appointments-security-2026-12-01-rouge.png) | [Run CI initial de la PR draft #47](https://github.com/securestack-team/clinic-booking/actions/runs/46636193937) : build/tests rouges, avec 19 tests existants réussis et 14 nouveaux échecs dans les logs. Les endpoints RDV et le rate limiter manquent encore ; cette capture n'est pas une preuve de contrôles d'accès déjà fonctionnels. |

Après intégration du travail de Freddy, garder le run vert correspondant. Le
tableau des menaces et des attentes se trouve dans [tests-securite.md](../tests-securite.md).

## Validation des tests RDV — 8 décembre 2026

[Capture CI verte](appointments-security-2026-12-08-vert.png),
[run 48173761189](https://github.com/securestack-team/clinic-booking/actions/runs/48173761189).
Les logs confirment 47 réussites et le seul test PostgreSQL optionnel ignoré ;
les 14 nouveaux tests sont tous exécutés. Le rouge du 1er décembre est conservé.

## Agent IA et pipeline

| Fichier | Ce qu'on voit |
|---|---|
| [`pr48-ai-triage.png`](pr48-ai-triage.png) | Le commentaire de l'agent IA sur la PR #48 : triage Gemini, Risk Score par finding |
| [`pr50-checks-green.png`](pr50-checks-green.png) | Les 18 checks verts de la PR #50 (CI, scanners, CodeQL, agent IA) |

## Déploiement, DAST et monitoring (à faire au premier déploiement)

Voir la section 9 de [`../deploiement-azure.md`](../deploiement-azure.md).
