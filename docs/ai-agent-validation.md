# Validation de l'agent de triage Gemini

Mohammed EL OMRI — 8 décembre 2026. Base : `227a17c6865243d74661ed24051afab40a63031d`.

## Conclusion vérifiable

L'agent fonctionne réellement avec Gemini dans le [run de démonstration](https://github.com/securestack-team/clinic-booking/actions/runs/46055745610/job/140742007487) : sept SARIF, huit findings normalisés, huit conservés, six analysés par `gemini-3.5-flash-lite` et deux secrets exclus. Le [commentaire #46](https://github.com/securestack-team/clinic-booking/pull/46#issuecomment-7226428311) correspond à l'artefact `triage`. Le mode dégradé est couvert localement ; il était aussi visible sur #39 lorsque la clé était absente. L'observation prouve un appel historique, pas la disponibilité actuelle du fournisseur ni la justesse de toutes ses recommandations.

Les [observations sélectionnées](preuves/demo-final-observations.json) conservent règles, scores, provenance, jobs et empreintes SHA-256 des artefacts téléchargés. Les corps SARIF bruts et les extraits de code ne sont pas recopiés dans ce dossier public. Le `commit` du triage est `a73e56d543eedd112007ad9137a156e1310799ca`, commit de fusion temporaire de PR ; le head audité est `7b6cb8a363125afed220a63255d694d9b4767b38`. Ces identifiants ont des rôles distincts.

## Chaîne de traitement

| Étape | Implémentation auditée | Résultat et limite |
|---|---|---|
| Collecte | `security.yml`, `download-artifact`, `sarif-*` | Sept rapports reçus dans la démo ; aucune preuve ZAP/MobSF |
| Parsing | `triage/sarif.py` | Extensions CodeQL, tags/CVSS, paquets Trivy ; rapports cassés ignorés avec avertissement |
| Normalisation | `Finding` | Outil, règle, sévérité, CWE, chemin, ligne, catégorie et paquet |
| Secrets | `redact.py`, catégorie `secret` | Gitleaks, tags secret et CWE-259/321/798 exclus de Gemini ; les messages sont remplacés |
| Déduplication | `dedupe.py` | Sévérité/CVSS maximaux et listes de sources conservés ; huit vers huit dans la démo |
| Contexte | `llm.build_item/read_snippet` | Code seulement pour catégorie code ; chemin résolu sous racine, liens sortants refusés, fichier ≤ 1 Mo, trois lignes de contexte |
| Gemini | `call_gemini` | HTTPS, clé dans `x-goog-api-key`, température 0, JSON, sortie ≤ 8192 tokens ; six analyses observées |
| Validation | `schema.py`, schéma LLM | Identifiants attendus, types, bornes 0–1, champs inconnus refusés, première réponse valide par ID |
| Score | `scoring.py` | Calcul local déterministe, sévérité brute conservée |
| Publication | `report.py`, `github.py` | JSON et Markdown, mise à jour d'un commentaire du bot ; texte non fiable échappé, pas de code exécuté |

Le job privilégié exécute le module de la base approuvée, et lit `pr-source` comme données. Il n'exécute pas les builds de cette PR. La PR #59 ne modifie pas ce workflow.

## Déduplication : critères et limites

La clé est `(secret, fichier, ligne)` pour un secret ; `(dependency, advisory, nom du paquet, fichier)` pour une dépendance ; `(catégorie, fichier, ligne, première CWE)` pour le code ou la configuration. Sans CWE, seuls les doublons du même outil et de la même règle fusionnent. Un hash SHA-256 tronqué à douze caractères de cette clé fournit l'ID stable. Les outils et règles sont réunis, la sévérité la plus haute est retenue et les occurrences comptées.

| Jeu de données | Avant | Après | Interprétation |
|---|---:|---:|---|
| Fixtures unitaires existantes | 9 | 6 | Fusion validée avec données synthétiques, y compris SQL CodeQL/Semgrep et secrets |
| Test ajouté : deux SQL ligne 42 et un ligne 44 | 3 | 2 | Les deux sources de ligne 42 sont conservées ; ligne 44 reste distincte |
| Artefacts réels #46 | 8 | 8 | Aucune réduction réelle démontrée |

Les trois signalements root ne fusionnent pas : Hadolint et Trivy sont `config`, Semgrep est `code`, et tous ne fournissent pas la même CWE. Une différence de ligne, de première CWE ou de chemin empêche aussi la fusion. À l'inverse, sans ligne exploitable (ligne 0), deux signalements de même CWE peuvent être rapprochés trop largement ; la présence de la même ligne n'identifie pas toujours une cause unique. Ces limites doivent être examinées avec des exemples réels avant toute évolution de l'algorithme. Aucun rapprochement flou n'a été ajouté.

## Risk Scoring observé

Formule conservée : `Sévérité × Exposition × Confiance`. L'impact est approximé par le CVSS ou le niveau du scanner, le contexte par le chemin et l'exploitabilité par Gemini. Il n'existe pas de facteur d'impact indépendant ni de calibration clinique démontrée. Le score n'est donc ni un CVSS recalculé ni une probabilité de compromission.

La sévérité utilise le CVSS disponible, sinon critical 9,5 ; high 8 ; medium 5,5 ; low 2 ; info 0,5. L'exposition vaut API 1 ; web/mobile/infra/workflows 0,9 ; security 0,6 ; tests 0,4 ; docs 0,2 ; autre 0,7. Gemini multiplie cette exposition par `0,5 + 0,5 × exploitabilité`. La confiance vaut `max(1 − faux positif, 0,5)`, avec plancher 0,8 lorsque deux outils corroborent. Sans Gemini, confiance 1. Un secret vaut toujours 9,5. La baisse maximale est un facteur quatre, hors cas secret.

| Finding réel #46 | Scanner | Sévérité initiale | Score | Justification numérique | Priorité du score |
|---|---|---|---:|---|---|
| Secret `appsettings.Demo.json:4` | Semgrep | critical | 9,5 | Valeur fixe ; exclu du LLM | Critique |
| Secret `docs/vulnerable-demo.md:30` | Semgrep | critical | 9,5 | Valeur fixe malgré le chemin docs | Critique |
| Root, règle `last-user-is-root` | Semgrep | high | 6,8 | 8 × 1 × 0,85 × 1 | Moyen |
| Root, `DS-0002` | Trivy | high | 6,8 | 8 × 1 × 0,85 × 1 | Moyen |
| Root, `DL3002` | Hadolint | medium | 4,7 | 5,5 × 1 × 0,85 × 1 | Moyen |
| Cooldown Dependabot, lignes 5 et 15 | Semgrep | medium | 2,9 chacun | 5,5 × 0,9 × 0,65 × 0,9 | Faible |
| HEALTHCHECK, `DS-0026` | Trivy | low | 1,1 | 2 × 1 × 0,6 × 0,9 | Faible |

Les facteurs affichés dans le JSON sont arrondis, tandis que le calcul utilise les valeurs intermédiaires non arrondies. Une injection SQL des fixtures (CVSS 8,8, API, faux positif 0,1, exploitabilité 0,8) vaut 7,1 ; ce résultat est un test, pas une détection SQL réelle sur #46. Le déclassement de root en priorité moyenne n'efface pas sa sévérité high et Trivy bloque toujours le run.

## Sécurité : contrôles testés et risques résiduels

| Risque | Contrôle et validation | Limite résiduelle |
|---|---|---|
| Fuite de secrets | Exclusion des findings secret ; masquage messages/code ; PR #59 étend le masquage aux métadonnées et avertissements | Détection heuristique, pas une preuve absolue d'absence de toute donnée sensible ; ne pas fournir de vraies données patient |
| Prompt injection | Prompt sépare instructions et données ; sortie structurée ; score borné ; tests adverses existants | Une recommandation ou priorité peut rester manipulée ; revue humaine indispensable |
| Réponse invalide/hallucinée | ID attendu, schéma, nombres finis dans bornes, aucune commande exécutée | Une phrase techniquement fausse peut respecter le schéma |
| Timeout/réseau/quota | Timeout 60 s par appel, deux essais, pause 2 s ; test du transport réel simulé | Trois lots maximum peuvent prendre environ 366 s cumulées ; pas de budget global configurable |
| JSON trop imbriqué | PR #59 transforme `RecursionError` en erreur sûre et repli | Pas de validation intégrale de SARIF 2.1.0 ; un résultat mal typé peut invalider tout un rapport |
| Rapports absents/cassés | Avertissements ; PR #59 affiche « analyse incomplète » sans message vert | L'agent reste consultatif et peut sortir 0 ; disponibilité des scans à contrôler par la CI |
| Publication GitHub | Échappement Markdown/HTML/liens/mentions, commentaire du bot identifié | Vérifier la rétention et la sensibilité de toutes les métadonnées publiées |
| Consommation | 45 candidats maximum, lots de 15 ; lecture source limitée | Taille SARIF max 50 Mo par rapport, pas de plafond agrégé de findings ; épuisement mémoire encore possible |

## Tests et reproduction

Le framework existant `unittest` est réutilisé ; aucun appel Gemini réel dans les tests.

```bash
cd security/agent
python3 -m unittest discover -s tests -t . -v
python3 -m triage --input tests/fixtures --output /tmp/clinic-triage-fixtures --llm none
```

81 tests passent sur la base. La branche `test/ai-agent-validation`, commit `8a15583`, ajoute neuf tests : métadonnées dans HTTP et rapports, règle de secret et paquet, nom d'un SARIF invalide, JSON LLM profond, timeout, erreur JSON du transport, nombres non finis, analyse incomplète et fusion multiscanner. Résultat : 90 réussites. Les mêmes nouveaux tests sur la base produisent quatre échecs et une erreur. Voir les [tests finaux](preuves/demo-final-agent-tests.txt) et la [reproduction avant correction](preuves/demo-final-agent-before.txt), dont les marqueurs synthétiques ont été masqués.

Pour rejouer les artefacts réels : `gh run download 46055745610 --repo securestack-team/clinic-booking --dir /tmp/clinic-demo-replay`, puis exécuter `python3 -m triage --input /tmp/clinic-demo-replay --output /tmp/clinic-demo-replay-output --llm none`. Ce rejeu recalcule les scores sans Gemini ; il ne reproduit pas les estimations historiques de Gemini. Pour un nouveau test fournisseur, utiliser `--check-llm` dans un environnement disposant déjà de la clé, sans jamais la copier dans une commande ou un document.

## Acceptation

- COMPLETED : parsing, mocks Gemini, masquage couvert, bornes, mode dégradé, génération de commentaire, provenance du run historique.
- PARTIALLY_COMPLETED : déduplication validée sur fixtures, pas sur une paire SQL réelle ; qualité des recommandations non évaluée statistiquement.
- BLOCKED : remédiation effective en CI et déploiement, dépendants d'autres modules. Voir [la validation de démonstration](demo-validation.md).

Le format d'appel est comparé à la [référence officielle Gemini generateContent](https://ai.google.dev/api/generate-content). Les risques IA suivent les catégories de l'[OWASP LLM Top 10 2025](https://genai.owasp.org/llm-top-10/), sans prétendre qu'un schéma valide la véracité d'une analyse.
