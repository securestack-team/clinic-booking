# Contribution au rapport — Agent IA et validation expérimentale

Mohammed EL OMRI — IRISI 3, FST Marrakech — version du 8 décembre 2026.

## Intelligence artificielle appliquée à DevSecOps

L'accumulation de rapports hétérogènes accroît le coût de lecture des alertes de sécurité. Une même cause peut être signalée par plusieurs outils, tandis qu'une sévérité technique ne rend pas compte du contexte d'exposition de l'application. L'objectif du module est de fournir une synthèse reproductible aux développeurs : normaliser les rapports, rapprocher les doublons identifiables, conserver leur provenance et proposer un ordre de traitement accompagné de recommandations. La décision de fusionner et le blocage des vulnérabilités graves restent distincts de cette aide à la décision.

L'agent Python s'intègre après les scanners dans GitHub Actions. Il lit les artefacts SARIF, produit une représentation commune et génère `triage.json`, consommable par la remédiation, ainsi qu'un commentaire Markdown sur la PR. Le code exécuté avec les credentials provient de la base approuvée ; les sources de la PR servent uniquement de données de contexte. L'agent dépend de la bibliothèque standard Python, ce qui réduit son propre périmètre de dépendances, sans supprimer les risques liés à Python, aux actions ou au runner.

Les résultats sont normalisés selon leur outil, règle, sévérité, CWE, chemin, ligne et catégorie. Les formats particuliers des extensions CodeQL et des messages Trivy sont pris en charge. Les résultats supprimés ou déclarés non applicables ne sont pas triés. Un rapport illisible est signalé ; il ne constitue jamais une preuve d'absence de vulnérabilité. Le fichier de sortie doit donc être lu avec ses avertissements et les conclusions des jobs producteurs.

La déduplication est déterministe. Elle utilise la localisation pour les secrets et le code, et l'advisory avec le paquet et le fichier pour les dépendances. Les ensembles de scanners et de règles sont conservés avec la sévérité maximale. Ce choix limite les rapprochements arbitraires, mais ne garantit pas l'identification sémantique d'une cause unique. Sur les fixtures unitaires, neuf signalements deviennent six findings. Sur les rapports réels de la démonstration #46, huit restent huit ; aucune réduction réelle ne doit être annoncée pour cette expérience.

Gemini estime la probabilité de faux positif et l'exploitabilité, puis formule une justification et une action corrective. La requête HTTPS contient un prompt qui qualifie les données des scanners comme non fiables. La clé est transmise dans un en-tête, les redirections sont refusées et les findings de secrets sont exclus. Les textes et métadonnées sont masqués par heuristique avant leurs usages externes dans le correctif proposé en PR #59. La confidentialité repose également sur la minimisation des informations : les rapports de tests ne contiennent pas de vrais comptes patients ou secrets.

Le Risk Score est calculé localement selon `Sévérité × Exposition × Confiance`, entre zéro et dix. La sévérité provient du scanner, l'exposition est approximée par le chemin et pondérée par l'exploitabilité, et la confiance utilise la probabilité de faux positif avec des planchers conservateurs. Les secrets reçoivent toujours 9,5. Le score sert à prioriser, sans écraser la sévérité initiale. Il ne doit pas être présenté comme une mesure clinique ou une calibration statistique validée.

Les réponses du fournisseur sont vérifiées par un schéma limité aux champs attendus. Les identifiants inventés, types erronés et estimations hors de zéro à un sont écartés. Aucun contenu renvoyé n'est exécuté. Le commentaire échappe Markdown, HTML, liens et mentions pour réduire les possibilités d'injection dans GitHub. En cas d'échec réseau, timeout, JSON invalide ou absence de clé, les findings restent disponibles avec leur score déterministe et une recommandation par défaut. Le correctif proposé couvre aussi les JSON trop imbriqués et distingue explicitement une analyse incomplète d'un rapport propre.

## Validation expérimentale

La méthode sépare trois niveaux de preuve : tests unitaires sur fixtures synthétiques, résultats de la CI sur la version saine et résultats historiques de la branche vulnérable. Ces niveaux ne sont pas interchangeables. Les expérimentations locales n'appellent aucun service Gemini réel ; l'utilisation réelle de Gemini est établie par l'artefact, les logs du job et le commentaire de la PR #46.

| Pratique | Outil | Intégration | Détection | Résultat réellement observé | Action corrective |
|---|---|---|---|---|---|
| SAST | Semgrep, CodeQL | `security.yml`, SARIF puis triage | Secret/root par Semgrep, SQL non détecté dans cette expérience | Cinq résultats Semgrep, zéro CodeQL C# ; deux secrets exclus de Gemini | Revoir fixture/règles SQL avec Hajar et Freddy ; ne pas conclure à l'absence de faille |
| Secret scanning | Gitleaks | Scan d'historique sur PR | Aucune détection du secret fictif de #46 | Job vert et SARIF vide | Valider une fixture reconnue sans vrai secret et sans désactiver push protection |
| Vulnerability scanning | NuGet, Trivy | Restore CI, scan filesystem | NU1903 signale Newtonsoft ; Trivy ne le signale pas ici | NU1605 bloque le restore avant les tests | Résoudre le graphe dans un test isolé, puis vérifier SARIF et remédiation |
| Automated Security Testing | xUnit | Job .NET sur main | Propriétaire différent, token invalide, limites auth | 33 tests réussis, un test PostgreSQL ignoré ; BOLA passe | Compléter une paire rouge/verte et exécuter concurrence PostgreSQL |
| Hardening / IaC | Trivy config, Hadolint | Dockerfile et SARIF | DS-0002 high et DL3002 medium sur root | Trivy bloque ; root absent des rapports main | Utilisateur non privilégié et revue du Dockerfile |
| AI triage | Agent + Gemini | Après scans, commentaire même si Trivy échoue | Six findings non secrets enrichis | Huit bruts, huit après traitement ; maximum 9,5 | Vérification humaine des conseils et maintien de la gate indépendante |
| Code Review | GitHub ruleset | Une approbation et checks imposés | Revue #39 identifie frontière privilégiée insuffisante | Correction demandée, PR non fusionnée | Séparer les jobs avant toute publication d'autofix |

Les deux findings de secrets valent 9,5. Les deux findings root classés high par Semgrep et Trivy reçoivent une priorité IA de 6,8 ; celui d'Hadolint vaut 4,7. Ce cas montre pourquoi le contrôle bloquant doit lire la sévérité initiale : une priorité moyenne attribuée par l'IA ne doit pas autoriser un merge. Le run Trivy reste effectivement en échec.

La suite de référence de l'agent comprend 81 tests réussis. Neuf cas ajoutés dans #59 produisent quatre échecs et une erreur lorsqu'ils sont exécutés contre le code initial. Après correction, les 90 tests passent. La suite de remédiation existante fournit 66 réussites locales, avec APIs simulées. Ces résultats prouvent les propriétés couvertes par les assertions, pas une ouverture réelle de PR, une exploitation en production ou une validation statistique des conseils Gemini.

## Limites et travaux restant à coordonner

La démonstration complète n'est pas acquise. Le scénario SQL manque dans les SARIF réels, Gitleaks ne reconnaît pas la fixture présentée, et le restore de la démo empêche l'exécution de ses tests BOLA. La correction root est visible sur main, mais il n'existe pas de chaîne prouvée reliant une PR autofix à cette version saine. L'intégration de la remédiation #39 est en attente de corrections de sécurité ; les PR Azure #49/#50 restent ouvertes. DAST, déploiement et monitoring ne doivent pas être revendiqués opérationnels sur cette base.

L'IA peut produire une recommandation plausible mais fausse, subir une prompt injection ou devenir indisponible. Les bornes et le schéma réduisent son pouvoir sans prouver la validité de son raisonnement. L'absence de contrôle global de mémoire ou de durée et les limites de la déduplication constituent des risques résiduels. Le Threat Model v2 examine ces risques ainsi que les flux JWT, rendez-vous, CI/CD et Azure, en conservant les menaces T1 à T19 de v1.1.

## Références et traçabilité

Les résultats expérimentaux sont détaillés dans [la validation de l'agent](ai-agent-validation.md), [la validation de démonstration](demo-validation.md) et [l'index de preuves](demo-evidence.md). Les valeurs sont liées aux commits et runs qui y sont cités.

Le classement des pratiques suit Prates, L. et Pereira, R. (2025), *DevSecOps practices and tools*, International Journal of Information Security, 24, article 11, [DOI](https://doi.org/10.1007/s10207-024-00914-z). Les familles de risques suivent l'[OWASP Top 10:2025](https://top10.owasp.org/2025/), l'[API Security Top 10 2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/) et l'[OWASP LLM Top 10 2025](https://genai.owasp.org/llm-top-10/). Ces référentiels structurent l'analyse ; ils ne constituent pas des preuves d'exécution des contrôles.
