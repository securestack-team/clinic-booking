# Rapport final d'exécution — Mohammed, semaines 2 et 3

Date : **8 décembre 2026**, heure de référence Africa/Casablanca. Dépôt : `securestack-team/clinic-booking`. Base auditée et préservée : `227a17c6865243d74661ed24051afab40a63031d`.

## Résumé exécutif

Les travaux réalisables dans le périmètre de Mohammed sont livrés dans quatre PR draft indépendantes : sécurisation et tests complémentaires de l'agent, validation expérimentale et contribution au rapport, Threat Model v2 avec diagrammes, préparation de soutenance. Aucun workflow, fichier API, module de remédiation ou fichier d'infrastructure n'a été modifié. Aucun secret réel n'a été lu ou envoyé à un LLM, aucune version vulnérable exécutée ou déployée, aucune PR fusionnée et aucun push direct sur main.

L'audit s'appuie sur les sources de main, la lecture de vulnerable-demo sans exécution, les PR #18/#39/#46–#52, les artefacts SARIF/triage et les logs Actions réels. La démo #46 reste ouverte en draft au head `7b6cb8a363125afed220a63255d694d9b4767b38`. Son run Security confirme Gemini sur six findings non secrets, deux secrets exclus, huit findings bruts et huit après déduplication. Le conteneur root déclenche le blocage Trivy. La démo complète n'est pas validée : Gitleaks ne détecte pas la fixture, SQL absent des rapports, Trivy dépendance non démontré, restore NuGet bloquant les tests de la démo, remédiation réelle et Azure encore non intégrés.

Le correctif agent masque les métadonnées non fiables et avertissements, conserve le repli face au JSON trop imbriqué et signale une analyse incomplète sans message vert. Neuf tests reproduisent quatre échecs et une erreur sur la base ; après correction, les 90 tests passent. Les 66 tests de remédiation passent en lecture seule. Les logs .NET main confirment 33 réussites et un test PostgreSQL ignoré. Le Threat Model conserve T1–T19, ajoute T20–T42, et fournit huit DFD Mermaid/SVG ainsi que les matrices 5×5. Le script oral comprend sept contenus de slides et trente questions ; répétition/vidéo restent à réaliser.

## Résultats GitHub et gestion du travail

| Branche indépendante | Commit de livraison | PR draft | Résultat vérifié |
|---|---|---|---|
| `test/ai-agent-validation` | `8a15583` | [#59](https://github.com/securestack-team/clinic-booking/pull/59) | CI et Security verts sur ce commit ; les nouveaux tests 90 ont été exécutés localement, le job privilégié CI exécute la base |
| `docs/devsecops-demo` | `e8c7bda`, puis commit de ce rapport/suivi | [#60](https://github.com/securestack-team/clinic-booking/pull/60) | CI et Security verts sur e8c7bda ; le commit final de rapport déclenche une nouvelle exécution à consulter |
| `docs/threat-model-v2` | `bb888f6` | [#61](https://github.com/securestack-team/clinic-booking/pull/61) | CI et Security verts lors de la lecture des checks ; Mermaid et cohérence risques validés localement |
| `docs/defense-preparation` | `e746d15` | [#62](https://github.com/securestack-team/clinic-booking/pull/62) | CI et Security verts lors de la dernière lecture ; 18 checks terminés sans échec |

Les PR n'ont pas été marquées prêtes, ni fusionnées. Une autre personne doit relire le code et les documents. La branche locale de revue `docs/mohammed-review` rassemble les commits à l'écran sans fusionner les PR ni modifier main ; elle sert uniquement à consulter tous les livrables ensemble. Le fichier utilisateur `.gitleaks.toml`, non suivi avant la mission, est préservé et n'est inclus dans aucun commit.

Références historiques : [Security démo](https://github.com/securestack-team/clinic-booking/actions/runs/46055745610), [CI démo](https://github.com/securestack-team/clinic-booking/actions/runs/46055745633), [commentaire Gemini](https://github.com/securestack-team/clinic-booking/pull/46#issuecomment-7226428311), [CI main](https://github.com/securestack-team/clinic-booking/actions/runs/46781748705), [Security main](https://github.com/securestack-team/clinic-booking/actions/runs/46781748565), [CI #59](https://github.com/securestack-team/clinic-booking/actions/runs/48071780746), [Security #59](https://github.com/securestack-team/clinic-booking/actions/runs/48071780922).

## Fichiers créés et modifiés

Inventaire de l'ensemble des quatre branches plus ce rapport : **41 fichiers**, dont 5 fichiers existants modifiés dans l'agent et 36 nouveaux fichiers. Les SVG sont des dessins d'architecture générés, sans faux PNG de preuve. Aucun fichier local préexistant hors périmètre n'a été ajouté.

| Fichier exact | Justification |
|---|---|
| `docs/ai-agent-validation.md` | Pipeline du triage, scores réels, déduplication, sécurité, tests et limites. |
| `docs/defense-questions.md` | Trente questions et réponses techniques pour une explication personnelle du travail. |
| `docs/demo-evidence.md` | Treize noms de captures avec liens exacts, SHA, interprétations et instructions manuelles. |
| `docs/demo-validation.md` | Matrice d’audit, cinq scénarios, remédiation et seize étapes du cycle complet. |
| `docs/diagrams/README.md` | Légende, versions des outils et procédure de reproduction des validations Mermaid. |
| `docs/diagrams/check.mjs` | Validateur reproductible des huit sources Mermaid, avec outils installés hors projet. |
| `docs/diagrams/dfd-ai-agent.mmd` | DFD source : flux, frontières, protocoles, authentification et état proposé/observé. |
| `docs/diagrams/dfd-ai-agent.svg` | Export vectoriel du DFD associé, généré avec Mermaid et inspecté ; aucune capture de déploiement. |
| `docs/diagrams/dfd-application.mmd` | DFD source : flux, frontières, protocoles, authentification et état proposé/observé. |
| `docs/diagrams/dfd-application.svg` | Export vectoriel du DFD associé, généré avec Mermaid et inspecté ; aucune capture de déploiement. |
| `docs/diagrams/dfd-appointments.mmd` | DFD source : flux, frontières, protocoles, authentification et état proposé/observé. |
| `docs/diagrams/dfd-appointments.svg` | Export vectoriel du DFD associé, généré avec Mermaid et inspecté ; aucune capture de déploiement. |
| `docs/diagrams/dfd-authentication.mmd` | DFD source : flux, frontières, protocoles, authentification et état proposé/observé. |
| `docs/diagrams/dfd-authentication.svg` | Export vectoriel du DFD associé, généré avec Mermaid et inspecté ; aucune capture de déploiement. |
| `docs/diagrams/dfd-azure.mmd` | DFD source : flux, frontières, protocoles, authentification et état proposé/observé. |
| `docs/diagrams/dfd-azure.svg` | Export vectoriel du DFD associé, généré avec Mermaid et inspecté ; aucune capture de déploiement. |
| `docs/diagrams/dfd-context.mmd` | DFD source : flux, frontières, protocoles, authentification et état proposé/observé. |
| `docs/diagrams/dfd-context.svg` | Export vectoriel du DFD associé, généré avec Mermaid et inspecté ; aucune capture de déploiement. |
| `docs/diagrams/dfd-devsecops.mmd` | DFD source : flux, frontières, protocoles, authentification et état proposé/observé. |
| `docs/diagrams/dfd-devsecops.svg` | Export vectoriel du DFD associé, généré avec Mermaid et inspecté ; aucune capture de déploiement. |
| `docs/diagrams/dfd-remediation.mmd` | DFD source : flux, frontières, protocoles, authentification et état proposé/observé. |
| `docs/diagrams/dfd-remediation.svg` | Export vectoriel du DFD associé, généré avec Mermaid et inspecté ; aucune capture de déploiement. |
| `docs/mission-execution-report.md` | Rapport final d’exécution, inventaire exact, tests, PR et dépendances. |
| `docs/mission-mohammed-suivi.md` | TODO tenue à jour et distinction livraison documentaire / acceptation opérationnelle. |
| `docs/mohammed-contribution.md` | Contribution académique IA DevSecOps et validation expérimentale. |
| `docs/presentation-script.md` | Sept contenus de slides, notes orales 6 min 20, transitions, secours et plan vidéo. |
| `docs/preuves/demo-final-agent-before.txt` | Nouveaux tests contre code initial : quatre échecs et une erreur ; marqueurs masqués. |
| `docs/preuves/demo-final-agent-tests.txt` | Journal local des 90 tests agent après correction. |
| `docs/preuves/demo-final-main-tests.txt` | Extrait des résultats CI .NET main ; BOLA et test PostgreSQL ignoré explicités. |
| `docs/preuves/demo-final-observations.json` | Sélection vérifiable de résultats réels, scores, jobs, PR, ruleset et empreintes des artefacts. |
| `docs/preuves/demo-final-remediation-tests.txt` | Journal des 66 tests existants de remédiation, sans mutation du module. |
| `docs/preuves/threat-model-v2-risks.json` | Registre machine des 42 scénarios et facteurs de risque qualitatifs. |
| `docs/preuves/threat-model-v2-validation.txt` | Parsing/rendu des huit DFD, vérification du registre et relecture indépendante. |
| `docs/risk-assessment.md` | Registre T1–T42, matrices 5×5 initiale/résiduelle et décisions de risque à obtenir. |
| `docs/threat-model-v2.md` | Actifs, frontières, STRIDE par composant, risques IA/Azure et cartographie Tier 1/2. |
| `security/agent/README.md` | Actualiser la preuve Gemini et les 90 tests du correctif proposé. |
| `security/agent/tests/test_validation_security.py` | Neuf tests manquants : métadonnées, fallback, transport et multiscanner. |
| `security/agent/triage/llm.py` | Masquer métadonnées avant Gemini et traiter le JSON trop imbriqué comme une réponse invalide. |
| `security/agent/triage/net.py` | Convertir l’erreur de profondeur JSON en erreur réseau sûre. |
| `security/agent/triage/report.py` | Afficher analyse incomplète plutôt qu’un résultat vert sans donnée exploitable. |
| `security/agent/triage/sarif.py` | Masquer outil/règle/chemin/paquet et avertissements, y compris règle recopiée dans un message secret. |

## Tests et vérifications exécutés

| Commande ou contrôle | Contexte | Résultat |
|---|---|---|
| `python3 -m unittest discover -s tests -t . -v` | `security/agent`, base initiale | 81 tests réussis |
| `python3 -m unittest tests.test_validation_security` | Copie temporaire du module main avec neuf nouveaux tests | Échec attendu : 4 échecs, 1 erreur ; défauts reproduits sans réseau |
| `python3 -m unittest discover -s tests -t . -v` | Agent corrigé, commit 8a15583 | 90 tests réussis ; HTTP Gemini simulé |
| `python3 -m unittest discover -s tests -t .` | `security/remediation`, base inchangée | 66 tests réussis, API simulée ; aucune publication réelle |
| `PYTHONPATH=security/agent python3 -m triage --input security/agent/tests/fixtures --output /tmp/clinic-fixture-final --llm none` | Racine du dépôt | 4 rapports, 9→6, score max 9,5 ; pas de LLM |
| Parsing des sept SARIF réels téléchargés | Démo #46 | 8 findings normalisés, 8 dédupliqués ; concordance avec artefact triage |
| Lecture `gh run view 46781748705 --log` | CI main, pas exécution locale .NET | 34 tests : 33 réussis, 1 ignoré ; BOLA/401/429 présents |
| Lecture logs CI démo | Run 46055745633 | NU1903 puis NU1605 : restore échoue avant les tests |
| `node docs/diagrams/check.mjs /tmp/clinic-mermaid-validation` | Mermaid 11.12.0, jsdom 26.1.0, Node 22 | 8 sources acceptées |
| Rendu Chrome + parsing XML SVG | Puppeteer Core 24.15.0, outil temporaire | 8 exports rendus et XML valides ; aperçus visuels inspectés |
| Vérification JSON des risques | Registre machine | T1–T42 uniques, T1–T19 conservés, facteurs 1–5 et produits corrects |
| Relecture indépendante documentaire | Guide doc-coauthoring ; huit questions de compréhension | Réponses trouvées ; DFD OIDC, sorties clients et retours DB corrigés puis rerendus |
| `git diff --check` et vérification des liens locaux | Fichiers nouveaux/modifiés et branche de revue | Réussis ; 41 fichiers dans le périmètre, JSON/SVG, empreintes des artefacts, égalité aux branches publiées et préservation de main/démo vérifiés |

La seconde relecture indépendante a confirmé la cohérence des chiffres, des DFD corrigés, du script oral et des limites déclarées, sans erreur significative restante. Les checks du commit final de rapport #60 sont à consulter séparément ; les succès des autres PR ne préjugent pas de son nouveau run.

Le premier outil de rendu a rencontré une erreur d'API Puppeteer (`locator.screenshot` indisponible) ; le script temporaire a été corrigé et les huit exports régénérés. Un premier contrôle de liens a aussi signalé le journal de validation pas encore écrit : le fichier a été créé avant une validation complète réussie. Ces erreurs de préparation ne sont pas des échecs des contrôles de sécurité.

Les restrictions d'environnement ont empêché l'écriture Git dans le shell standard et les accès réseau directs ; les opérations autorisées ont été exécutées avec les permissions nécessaires. `dotnet`, `az` et `mmdc` ne sont pas dans le PATH ; le socket Docker est inaccessible dans le contexte courant. Aucun résultat API/Azure local ou sonde Docker réelle n'est inventé. Les dépendances de validation Mermaid sont installées dans /tmp, sans modifier les package manifests du projet.

## Matrice finale de validation

| Tâche | Statut | Résultat | Preuve | Action restante |
|---|---|---|---|---|
| Audit local/distant | COMPLETED | Main, démo, PR, workflows, rapports et v1.1 examinés | `demo-validation.md`, observations JSON | Réactualiser après nouvelles intégrations |
| Cinq scénarios de sécurité | PARTIALLY_COMPLETED | Root oui ; secret Semgrep seulement ; SQL/Trivy dépendance/BOLA démo incomplets | SARIF et logs #46 | Hajar/Freddy/Abdedaym : scénarios isolés et preuves attendues |
| Gemini réel | COMPLETED | Six analyses réelles historiques ; pas d'appel réel local | Artefact triage, logs, commentaire #46 | Revalider disponibilité avant soutenance |
| Déduplication | PARTIALLY_COMPLETED | 9→6 fixtures, 8→8 réels | Tests et artefacts | Paire SQL réelle comparable et limites ligne 0/CWE |
| Scoring documenté | COMPLETED | Formule conservée, scores réels justifiés, sévérité brute préservée | `ai-agent-validation.md` | Calibration métier/justesse future |
| Masquage et fallback | COMPLETED | Neuf tests supplémentaires et correctif proposé | PR #59, 90 tests | Revue humaine puis intégration ; heuristiques toujours limitées |
| Remédiation réelle | BLOCKED | 66 tests simulés, aucun job main ni PR autofix prouvée | #39 demandes de corrections | Hajar/Abdedaym : deux jobs et validation patch consommateur |
| Démo de bout en bout | PARTIALLY_COMPLETED | Détection partielle→Gemini→commentaire→gate prouvés | Matrice des 16 étapes | Autofix, revue, rescans et CD restent à confirmer |
| Preuves techniques | PARTIALLY_COMPLETED | Résultats textuels et index 13 liens exacts livrés | `demo-evidence.md`, `docs/preuves/` | Captures manuelles ; aucune fausse capture |
| Contribution académique | COMPLETED | Section IA et validation expérimentale rédigées | `mohammed-contribution.md` | Relecture finale Mohammed/équipe |
| Threat Model v2 | COMPLETED | 16 actifs, frontières et STRIDE par composant, 42 scénarios | PR #61 | Validation humaine du modèle et format Threat Dragon si exigé |
| Huit DFD | COMPLETED | Sources Mermaid et SVG rendus/validés | `docs/diagrams/`, journal de validation | Mettre à jour à chaque changement d'architecture |
| Matrices et risques résiduels | COMPLETED | Deux matrices 5×5 et registre machine ; aucune acceptation inventée | `risk-assessment.md` | Faire approuver probabilités et exceptions par responsables |
| Cartographie Tier 1/2 | COMPLETED | Couvertures partielles/non opérationnelles visibles | `threat-model-v2.md` | Exécuter les pratiques encore non validées |
| Déploiement sain / DAST / monitoring | BLOCKED | #49/#50 non intégrées, aucune URL staging confirmée | PR existantes et inventaire main | Ali/Hajar : infra, OIDC, gates, ZAP, alertes |
| Quatre PR indépendantes | COMPLETED | #59/#60/#61/#62 en draft | Liens ci-dessus | Revue par une autre personne ; pas de merge automatique |
| Soutenance | COMPLETED | 7 contenus de slides, script 772 mots, 30 Q/R, secours et plan vidéo | PR #62 | Répétition 5–7 min et enregistrement ; pas de vidéo enregistrée |

## Dépendances externes

- **Hajar** : gate brute couvrant tous les outils, règles/fixtures SQL et Gitleaks, rapports SCA, tests agent du head sans secret, scan Python/npm/MobSF selon modules, orchestration sécurisée de la remédiation et du CD.
- **Abdedaym avec Hajar** : séparation #39, validation des artefacts de patch, preuve d'une vraie PR NuGet et relance de scans avec identité minimale adaptée ; revue humaine finale par une personne distincte.
- **Freddy avec Abdedaym** : BOLA rouge/vert isolé, démo non déployable, résolution NU1605 sans désactiver le contrôle, test réel de concurrence PostgreSQL ; décisions sur refresh/révocation et limitations métier.
- **Ali avec Hajar** : finaliser #49/#50, fédération OIDC et RBAC, état Terraform protégé, connexion TLS privée, déploiement après gates sur même SHA, staging pour ZAP et alertes de monitoring.
- **Mohammed** : relire et comprendre le code, prendre les captures finales aux liens fournis, faire valider le modèle avec l'équipe, répéter l'oral et enregistrer le secours. Aucun message n'a été envoyé aux membres au nom de l'utilisateur.

## Risques et limites

L'agent reste heuristique et consultatif : masquage incomplet possible, prompt injection/hallucinations, rapprochements imparfaits et budgets agrégés non implémentés. Une réponse JSON conforme ou un build réussi ne prouve pas qu'un correctif est sûr. La gate globale ne couvre pas encore tous les findings exclusifs des outils non bloquants. Les preuves historiques sont liées à leurs SHA/runs et peuvent expirer ; main vert n'est pas la preuve d'un autofix de #46. Les deux findings Dependabot de niveau moyen signalés par GitHub lors des push ne sont pas corrigés hors périmètre.

Le Threat Model est une analyse de scénarios, ses scores ne sont pas des mesures de vulnérabilité et les protections proposées ne sont pas déclarées opérationnelles. La révision humaine, les preuves manquantes de démo, l'autofix et le cloud restent nécessaires avant de déclarer la mission opérationnelle entièrement achevée.
