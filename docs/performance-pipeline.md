# Impact de la sécurité sur la durée de la pipeline

Mesures du 19 décembre 2026, faites à partir des horodatages de l'API GitHub Actions.

## Méthode

- Échantillon : les derniers runs **réussis** de chaque workflow, entre le 8 et le 18 décembre 2026,
  Pull Requests et pushes sur `main` confondus : 29 pour CI, 29 pour Security, 20 pour DAST.
- Durée d'un job : de son début à sa fin, sans l'attente d'un runner.
- Durée totale : du démarrage du run à la fin du dernier job réussi, attente comprise. C'est le temps
  réellement attendu.
- Temps cumulé : somme des durées des jobs, donc le temps de machine consommé.
- La médiane est utilisée, car elle résiste aux runs anormalement lents.

## Durée des workflows

| Workflow | Runs | Médiane | Min | Max | Temps cumulé (médiane) |
|---|---|---|---|---|---|
| CI | 29 | 1 min 06 | 49 s | 2 min 06 | 54 s |
| Security | 29 | 3 min 06 | 2 min 15 | 4 min 07 | 6 min 30 |
| DAST (ZAP, API locale) | 20 | 1 min 42 | 1 min 24 | 1 min 57 | 1 min 34 |

Les workflows démarrent en parallèle : on attend environ **3 minutes**, la durée du plus long
(Security), et non la somme des trois. DAST ne tourne sur une PR que si elle touche l'API,
`docker-compose.yml` ou les fichiers du scan.

## Durée des jobs

| Job | Pratique | Médiane | Min | Max |
|---|---|---|---|---|
| CodeQL (csharp) | SAST | 108 s | 85 s | 157 s |
| OWASP ZAP (API locale) | DAST | 94 s | 77 s | 105 s |
| CodeQL (javascript-typescript) | SAST | 54 s | 41 s | 63 s |
| Build & Test (.NET) | CI, tests de sécurité, audit NuGet | 48 s | 36 s | 80 s |
| Trivy | Dépendances, configuration | 43 s | 36 s | 74 s |
| CodeQL (actions) | SAST des workflows | 40 s | 34 s | 66 s |
| Semgrep | SAST | 36 s | 31 s | 78 s |
| Checkov | IaC | 28 s | 23 s | 33 s |
| Gitleaks | Secrets | 21 s | 15 s | 32 s |
| Hadolint | Dockerfile | 18 s | 13 s | 26 s |
| Agent IA | Triage | 15 s | 8 s | 23 s |
| Tests de la remédiation | Tests | 14 s | 10 s | 20 s |
| Remédiation : proposition | Correctif | 8 s | 6 s | 13 s |
| Remédiation : publication | Correctif | 8 s | 6 s | 15 s |

L'agent IA et les deux jobs de remédiation ne tournent que sur les PR (24 runs mesurés).

## Analyse

- **Le parallélisme divise l'attente par deux :** 6 min 30 de travail pour 3 min 06 d'attente.
- **CodeQL C# est le goulot d'étranglement.** L'agent IA attend tous les scanners, puis la
  remédiation attend l'agent. Accélérer un autre scanner ne réduirait donc pas la durée totale.
- **L'IA coûte peu :** environ 15 s pour le triage, appel à Gemini compris.
- **Surcoût de la sécurité :** Security dure environ 2 minutes de plus que CI.

## Limites

- Les runners sont partagés : la durée varie d'un run à l'autre, d'où les colonnes Min et Max.
- Seuls les runs réussis sont comptés. Un run bloqué par une quality gate n'est pas mesuré.
- Les mesures précèdent la [PR #93](https://github.com/securestack-team/clinic-booking/pull/93),
  qui ajoute des jobs. Son premier run Security a duré 2 min 43 et son premier run CI 1 min 14 :
  un seul run ne permet pas de conclure, la mesure est à refaire après son merge.

## Mesure contrôlée du 21 décembre 2026

Les mesures précédentes mélangent des commits différents. Celle-ci isole mieux le coût de la sécurité.

**Protocole :** commit `56d994f` (`main`), six paires lancées l'une après l'autre avec
`workflow_dispatch`. Dans chaque paire, CI et Security démarrent ensemble. CI seule est la référence.
Le délai va du début du premier job à la fin du dernier. Les 12 runs ont réussi, aucun n'est écarté.

| Paire | CI | Security | Délai CI | Délai Security | Délai des deux | Cumul CI | Cumul Security |
|---|---|---|---|---|---|---|---|
| 1 | [50864880103](https://github.com/securestack-team/clinic-booking/actions/runs/50864880103) | [50864886249](https://github.com/securestack-team/clinic-booking/actions/runs/50864886249) | 70 s | 113 s | 113 s | 99 s | 386 s |
| 2 | [50865295313](https://github.com/securestack-team/clinic-booking/actions/runs/50865295313) | [50865302004](https://github.com/securestack-team/clinic-booking/actions/runs/50865302004) | 131 s | 130 s | 132 s | 158 s | 406 s |
| 3 | [50865766561](https://github.com/securestack-team/clinic-booking/actions/runs/50865766561) | [50865771732](https://github.com/securestack-team/clinic-booking/actions/runs/50865771732) | 67 s | 131 s | 133 s | 89 s | 435 s |
| 4 | [50866234639](https://github.com/securestack-team/clinic-booking/actions/runs/50866234639) | [50866240651](https://github.com/securestack-team/clinic-booking/actions/runs/50866240651) | 85 s | 136 s | 139 s | 110 s | 440 s |
| 5 | [50866736853](https://github.com/securestack-team/clinic-booking/actions/runs/50866736853) | [50866742772](https://github.com/securestack-team/clinic-booking/actions/runs/50866742772) | 63 s | 127 s | 128 s | 86 s | 445 s |
| 6 | [50867229985](https://github.com/securestack-team/clinic-booking/actions/runs/50867229985) | [50867236086](https://github.com/securestack-team/clinic-booking/actions/runs/50867236086) | 68 s | 118 s | 120 s | 86 s | 415 s |
| **Médiane** | | | **69 s** | **128,5 s** | **130 s** | **94 s** | **425 s** |

- **Attente ajoutée par la sécurité : 53 s** en médiane des écarts par paire (de 1 à 66 s).
- **CodeQL C#** reste le job le plus long : 115,5 s en médiane.
- **Paire 2 :** le build .NET a duré 121 s au lieu d'environ 57 s, sur un runner lent. L'écart y est donc presque nul.
- **Portée :** un seul commit, six répétitions, le même jour. Le triage IA, la remédiation (PR seulement) et
  le DAST (workflow séparé) ne sont pas compris. La CI contient déjà les audits NuGet et npm.

## Reproduire

```bash
R=securestack-team/clinic-booking
gh api "repos/$R/actions/workflows/security.yml/runs?status=success&per_page=30" --jq '.workflow_runs[].id'
gh api "repos/$R/actions/runs/<id>/jobs?per_page=50" \
  --jq '.jobs[] | select(.conclusion == "success")
        | "\(.name)\t\((.completed_at | fromdate) - (.started_at | fromdate)) s"'
```
