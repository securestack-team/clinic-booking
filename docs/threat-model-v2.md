# Threat Model v2 — application clinique et pipeline augmentée par IA

**Pilote :** Mohammed EL OMRI, avec validation métier et technique de l'équipe. **Date :** 8 décembre 2026. **Référence :** `main` au commit `227a17c6865243d74661ed24051afab40a63031d`. **Méthode :** STRIDE par composant et flux, inventaire des actifs, frontières de confiance, registre et matrice 5 × 5. Les scénarios ci-dessous ne signifient pas que toutes ces vulnérabilités existent dans le code.

## Historique et décisions d'architecture

La [v1.1](threat-model-v1.md) est conservée sans suppression : composants C1–C15, flux F1–F18, menaces T1–T19. La v2 conserve ces identifiants de menace et ajoute T20–T42, y compris les thèmes auparavant différés (workflows malveillants, root, exceptions, correctif IA, preuves). Le registre détaillé se trouve dans [risk-assessment.md](risk-assessment.md).

L'architecture cible de la mission remplace AKS par **Azure Container Apps**, et Prometheus/Grafana par **Azure Monitor / Log Analytics**. Ce sont des cibles proposées, pas des déploiements prouvés. Les anciens noms restent dans la v1.1 comme trace de conception ; C4 désigne désormais l'API avec cette cible d'hébergement et C7 la cible de monitoring. Key Vault (ancien C6) reste une recommandation future ; #49 propose des secrets Container Apps. Le refresh token, supposé dans v1.1, est absent de l'implémentation actuelle : T12 est conservée comme menace d'évolution, sans inventer de token en base.

Les diagrammes sont des DFD Mermaid, pas un fichier natif OWASP Threat Dragon. L'import/reconstruction dans Threat Dragon et son export nécessitent encore une validation de l'équipe si ce format demeure une exigence académique. Les sources Mermaid sont livrées et vérifiées séparément.

## État des composants et niveau de preuve

| Composant | Implémenté sur main | État d'exécution/déploiement démontré |
|---|---|---|
| React/Vite web, Expo mobile | Oui, PR #48/#52 | Sources et CI .NET disponibles ; pas de preuve d'hébergement web/mobile ni APK MobSF |
| API .NET, JWT, Identity, rendez-vous | Oui, PR #34/#51 | Tests WebApplicationFactory en CI : 33 réussis, 1 ignoré au [run main](https://github.com/securestack-team/clinic-booking/actions/runs/46781748705) |
| PostgreSQL | EF/Npgsql, migrations, compose | Test de concurrence PostgreSQL ignoré sans `CLINICBOOKING_TEST_POSTGRES` ; Azure non confirmé |
| CI et scanners | Oui | Gitleaks, Trivy, Semgrep, Checkov, Hadolint et CodeQL exécutés sur PR/main |
| Agent Gemini | Oui | [Run démo](https://github.com/securestack-team/clinic-booking/actions/runs/46055745610/job/140742007487) : six analyses réelles ; secrets exclus |
| Remédiation Python | Oui, tests locaux | Job absent de main ; [#39](https://github.com/securestack-team/clinic-booking/pull/39) en demande de corrections ; pas de PR autofix prouvée |
| RG et ACR | Définis Terraform | Pas de preuve d'apply dans cette mission ; ACR admin désactivé dans le code |
| Container Apps, DB privée, identités, budget | Proposés [#49](https://github.com/securestack-team/clinic-booking/pull/49) | PR non fusionnée ; description signale aucun apply Azure |
| CD Azure OIDC / scan image | Proposé [#50](https://github.com/securestack-team/clinic-booking/pull/50) | PR non fusionnée ; pas de staging/health check réellement observé |
| ZAP, Azure Monitor, Key Vault | Aucun flux opérationnel prouvé | ZAP absent des workflows ; Log Analytics proposé #49 ; Key Vault non intégré |

La démo #46 est draft et ne doit être ni fusionnée ni déployée. Ses failles sont actuellement placées dans des sources applicatives : l'exigence de fixtures structurellement non déployables reste à concrétiser avec Freddy/Hajar. La sûreté de la démonstration ne doit pas dépendre d'un simple commentaire « do not merge ».

## Actifs sensibles

Les niveaux C/I/D sont des besoins de confidentialité, intégrité et disponibilité (F faible, M moyen, É élevé). Ils expriment une exigence, pas une certification de contrôle. Le responsable désigné est un pilote technique ; l'équipe doit confirmer les responsabilités d'exploitation.

| Actif | C | I | D | Sensibilité | Responsable | Contrôles réellement présents et limites |
|---|---|---|---|---|---|---|
| Comptes utilisateurs et rôles | É | É | É | Restreint | Freddy | Identity, rôle Patient imposé ; administration opérationnelle à définir |
| Identités patient/médecin | É | É | É | Données personnelles | Freddy | DTO et autorisation ; minimisation des emails de médecins à revoir selon besoin métier |
| Rendez-vous médicaux | É | É | É | Très sensible | Freddy | Filtre userId/rôle, tests BOLA ; aucune vraie donnée patient dans les preuves |
| JWT access | É | É | M | Credential | Freddy / clients Ali | Signature/claims, mémoire web, SecureStore ; pas de révocation/refresh implémenté |
| Mots de passe / hashs | É | É | É | Credential | Freddy | PasswordHasher Identity, politique forte ; ne pas logger les requêtes login |
| Données PostgreSQL | É | É | É | Très sensible | Freddy + Ali | EF Core/migrations ; réseau privé, TLS, sauvegarde/restauration Azure non prouvés |
| Clé Gemini | É | É | M | Secret | Mohammed + Hajar | Secret GitHub, en-tête HTTPS ; aucun accès à la valeur requis pour audit |
| Secrets DB/JWT Azure | É | É | É | Secret | Ali | Variables hors repo ; Container Apps secrets proposés ; state sensible à protéger |
| Identité OIDC et jetons temporaires | É | É | M | Credential éphémère | Ali + Hajar | Aucun secret Azure stocké prévu ; subject/audience/RBAC effectifs non vérifiés |
| Code source public | F | É | É | Public, intégrité critique | Équipe | Git, PR, ruleset actif ; un dépôt public peut contenir des métadonnées sensibles |
| Rapports SARIF | É | É | M | Restreint avant masquage | Hajar + Mohammed | Artefacts CI ; textes non fiables ; pas de garantie native de confidentialité des extraits |
| Artefacts CI / patchs | M | É | M | Exécutable ou entrée privilégiée | Hajar + Abdedaym | GitHub artifacts ; vérification du consommateur requise ; digest seul insuffisant |
| Images Docker | M | É | É | Artefact exécutable | Ali + Hajar | Dockerfiles non-root ; scan image proposé ; signature non opérationnelle |
| Terraform State | É | É | É | Secrets possibles | Ali | `.gitignore`, exemple backend ; chiffrement/RBAC/verrouillage effectifs à vérifier |
| Commentaires GitHub | F | É | M | Public après masquage | Mohammed + Abdedaym | Échappement du rendu, aucun secret attendu ; conseils soumis à revue |
| Journaux applicatifs | É | É | É | Personnel/sécurité | Ali + Freddy | Logs ASP.NET ; absence de preuve d'audit métier/rétention/alertes |

## DFD : lecture et fichiers livrés

Les sous-graphes marquent les zones de confiance. Les entités externes sont arrondies, les processus rectangulaires et les stockages cylindriques. Les flèches pleines décrivent des flux du code ou de la CI observés, sans présumer d'un hébergement Azure ; les flèches pointillées indiquent des propositions ou flux futurs. Les étiquettes distinguent HTTP de développement et HTTPS cible. Un protocole cible écrit dans une flèche ne constitue pas une preuve d'activation.

| Diagramme | Source Mermaid | Aperçu vectoriel | Points d'entrée et données sensibles |
|---|---|---|---|
| Niveau 0, contexte | [dfd-context.mmd](diagrams/dfd-context.mmd) | [SVG](diagrams/dfd-context.svg) | Utilisateurs, dépôt public, API, Gemini et Azure cible |
| Niveau 1, application | [dfd-application.mmd](diagrams/dfd-application.mmd) | [SVG](diagrams/dfd-application.svg) | Web/mobile → `/api`, JWT, DB, journaux |
| Niveau 1, authentification | [dfd-authentication.mmd](diagrams/dfd-authentication.mmd) | [SVG](diagrams/dfd-authentication.svg) | `/register`, `/login`, Bearer JWT, hash Identity ; pas de refresh |
| Niveau 1, rendez-vous | [dfd-appointments.mmd](diagrams/dfd-appointments.mmd) | [SVG](diagrams/dfd-appointments.svg) | Identifiant non fiable, rôles, propriété, DTO et conflit 409 |
| Niveau 1, DevSecOps | [dfd-devsecops.mmd](diagrams/dfd-devsecops.mmd) | [SVG](diagrams/dfd-devsecops.svg) | Code PR, scanners, artefacts, gate brute, revue |
| Niveau 1, agent Gemini | [dfd-ai-agent.mmd](diagrams/dfd-ai-agent.mmd) | [SVG](diagrams/dfd-ai-agent.svg) | SARIF/snippets non fiables, clé d'API, réponses JSON |
| Niveau 1, remédiation | [dfd-remediation.mmd](diagrams/dfd-remediation.mmd) | [SVG](diagrams/dfd-remediation.svg) | Proposition de séparation des jobs demandée en revue #39 ; aucun flux opérationnel revendiqué |
| Niveau 1, Azure | [dfd-azure.mmd](diagrams/dfd-azure.mmd) | [SVG](diagrams/dfd-azure.svg) | OIDC, ACR, Container Apps, PostgreSQL, state et logs proposés |

Les exports SVG associés portent le même nom et permettent une lecture sans outil Mermaid. Les `.mmd` constituent la source de référence ; toute modification exige une nouvelle validation et un nouvel export.

## Frontières de confiance et analyse des franchissements

| Frontière | Flux et authentification | Risques | Contrôles présents / vérification restante |
|---|---|---|---|
| Utilisateur → web | Saisie locale ; web vers API via JSON et Bearer | XSS, vol JWT, saisie malveillante, URL API HTTP | Token mémoire, DTO ; vérifier CSP effective du déploiement, transport et navigation |
| Mobile → API | HTTPS obligatoire dans Expo, JWT | Appareil compromis, token volé, API contournée | SecureStore et validation serveur ; MobSF/APK et TLS réel à valider |
| API → PostgreSQL | Npgsql, SQL paramétré, credential DB | SQLi, compte trop puissant, données en clair, DB publique | LINQ/index ; réseau privé/TLS/RBAC proposés, tests cloud et restauration manquants |
| GitHub → Actions | Événement PR et checkout authentifié | Code de PR non fiable, dépendance/build hostile | Permissions explicites, SHA actions ; jamais considérer un membre d'équipe comme une frontière suffisante |
| Code PR → workflow privilégié | `pr-source` lu comme données, agent depuis base | Exfiltration via exécution/import/build | Triage n'exécute pas le code ; #39 doit séparer proposition/publication |
| Scanners → agent | SARIF et artefacts | Injection, suppression d'alertes, JSON malformé/volumineux | Parsing et avertissements ; limite par fichier ; agrégat/provenance à renforcer |
| Agent → Gemini | HTTPS, clé en en-tête, JSON masqué | Fuite, prompt injection, quota, dépendance fournisseur | Secrets exclus, schéma et repli ; aucun vrai dossier médical dans le contexte |
| Réponse Gemini → commentaire / score | JSON vérifié puis calcul local | Hallucination, priorité trompeuse, contenu Markdown hostile | Bornes, IDs autorisés, échappement ; gate indépendante et relecture humaine |
| Bot → repository GitHub | Git/API et credential de publication | Patch substitué, chemins interdits, écriture abusive | Garde-fous module ; intégration réelle bloquée jusqu'à validation de frontière #39 |
| GitHub Actions → Azure | OIDC proposé, token court | Mauvais subject/audience, rôle trop large, déploiement sans gates | Vérifier fédération, RBAC, environnement staging et checks du même SHA avant activation |
| Container Apps → PostgreSQL | Réseau privé et TLS proposés | Interception, DNS, fuite credentials/state, compte admin | #49 : subnets/NSG/DNS et secrets ; preuve de connexion et moindre privilège manquante |
| Application → monitoring | Logs et métriques | Fuite patient/JWT, déni de trace, accès logs excessif | Masquage, RBAC, rétention et alertes à valider ; Serilog non intégré |
| Opérateur Terraform → backend | Identité Azure et state sensible | Altération infra, récupération de secrets, concurrence d'apply | Exemple de backend présent ; verrouillage, chiffrement et moindre privilège non attestés |

## STRIDE par composant

Chaque cellule renvoie au registre, ou indique pourquoi une catégorie est indirecte. Les 42 lignes détaillées avec impact/probabilité/contrôle/preuve/résiduel figurent dans [le registre complet](risk-assessment.md#registre-complet).

| Composant | S | T | R | I | D | E |
|---|---|---|---|---|---|---|
| Utilisateur et clients web/mobile | T3/T11 | T5/T13 | T8 | T9/T39 | T6 | T5 |
| API et Identity | T3/T11/T12 | T4/T13/T36 | T8 | T1/T14/T15/T16/T29 | T6 | T1/T5/T13 |
| PostgreSQL et migrations | T18 via credential | T4/T36 | T8 via audit DB | T17/T19/T25 | T6/T36 | T18 |
| GitHub et dépôt | T20/T40 | T7/T20/T35 | T8, historique Git | T2 | T31/T32 via CI | T20 |
| Jobs scanners et artefacts | T21 via producteur | T7/T21 | Provenance T21 | T2/T16 | T32 | T20/T42 |
| Agent Python | T40 via commentaire | T10/T21/T30/T41 | Logs de run T8 | T2/T10 | T31/T32 | T20 si code hostile exécuté |
| Gemini externe | Réponse fournisseur T30 | T10/T30 | Run/IDs T21, non attestation du modèle | T10/T37 | T31 | T10, pouvoir limité |
| Bot et patchs | Credential T23 | T22/T30 | PR/commit T8 | T23 | T31 | T22/T23 |
| ACR et images | OIDC T26 | T24/T34 | Provenance T24 | T34 | T6 via indisponibilité registry | T27/T28 |
| Container Apps | Identité T26 | T24/T35 | T8/T33 | T16/T37 | T6 | T27/T28 |
| Terraform / state | Identité T26 | T25 | Historique apply T8 | T25/T37 | Verrouillage T25 | T27 |
| Managed Identities / OIDC | T26 | Fédération T26 | Audit IAM T8 | Jetons T26/T37 | Expiration T35 | T27 |
| Azure Monitor | Accès RBAC T33 | Suppression traces T33 | T8/T33 | T16/T33 | T6, collecte interrompue | Permissions T27 |
| OWASP ZAP futur | Compte staging T3 | T38 | Journal scan T8 | Credentials T16 | T38 | Compte trop puissant T5 |

## Threat Modeling spécifique à l'IA

| Menace / scénario | Impact | Contrôle existant | Contrôle recommandé | Risque résiduel / test |
|---|---|---|---|---|
| T10 instruction malveillante dans message/code | Recommandation orientée, faux positif artificiel | Instructions/données séparées, score borné, sévérité brute conservée | Corpus adversarial et audit de chaque recommandation | Prompt injection possible ; test existant pire cas, aucun finding supprimé |
| T21 rapport falsifié ou suppression SARIF hostile | Finding masqué au triage | Gate indépendante, logs producteur | Vérifier intégrité/complétude et ne pas accepter les suppressions arbitraires comme validation | Tests rapports cassés ; échec producteur doit rester visible |
| T30 réponse plausible mais fausse | Correction inefficace ou régression | IDs attendus, schéma, aucune commande exécutée | Revue humaine, tests métier et rescans du correctif | Schéma valide ne prouve pas vérité ; test ID inconnu et réponse invalide |
| T2/T37 secret dans données ou métadonnées | Exfiltration chez fournisseur ou commentaire public | Findings secret exclus, messages/code masqués | Masquage métadonnées PR #59, minimisation et interdiction de vrais dossiers patient | Heuristiques contournables ; tests synthétiques HTTP et rapports |
| T10/T41 manipulation de score/fusion | Priorité humaine trompeuse | Formule locale, secret 9,5, baisse max facteur4 | Signaler désaccord scanner/IA, tester faux rapprochements ligne 0/CWE | LLM peut baisser une priorité ; test borne et sévérité inchangée |
| T30 JSON malformé ou trop profond | Triage interrompu ou repli | JSON/type/borne et retry | PR #59 : capter RecursionError transport et réponse | Test deux tentatives et conservation du finding |
| T30 recommandation dangereuse | Patch compilable mais vulnérable | Agent ne patche pas et ne merge pas | Scans/tests de correctif, validation sémantique avec Abdedaym | Tests unitaires ne prouvent pas correction fonctionnelle |
| T31 fournisseur indisponible | Résumé IA absent | Repli sans clé/réseau/JSON invalide | Budget global et indication explicite d'analyse partielle | Tests absence clé et timeouts simulés ; aucun appel payant nécessaire |
| T31 quota épuisé | Coût, latence CI | 45 candidats, trois lots, deux essais | Quota projet, plafond quotidien, métriques de latence | Pas de budget global implémenté ; test plafond existant |
| T30 confiance excessive dans l'IA | Fusion de code dangereux | Gate brute/ruleset + approbation | Former relecteurs, afficher preuve et sévérité initiale | Test démo réel : root score6,8 mais gate rouge |

Le système ne délègue ni l'autorisation de merge ni l'acceptation du risque à Gemini. Le LLM fournit des hypothèses et du texte. Le calcul final est local, les scanners gardent leur résultat, les correctifs doivent être revus par une personne et rescannés. Une panne de l'IA n'est pas une raison pour contourner un contrôle de sécurité.

## Azure et CI/CD : contrôles réellement vérifiés

| Contrôle | Présent / preuve | Limite ou action |
|---|---|---|
| Moindre privilège GitHub | Permissions par job et code de base pour triage | Les jobs scanners exécutent du non fiable ; revoir leur surface et la remédiation #39 |
| Actions épinglées | Références `uses` avec SHA dans les deux workflows main | Images des scanners taggées, pas toutes verrouillées par digest ; chaîne fournisseur résiduelle |
| Branche protégée / revue | [Ruleset actif](https://github.com/securestack-team/clinic-booking/rules/24950284), ≥1 approbation et checks | CODEOWNERS ne vaut pas preuve de revue de chaque ligne ; Code Owner review non exigée par ce ruleset |
| Gate | Gitleaks, Trivy HIGH/CRITICAL, seuil CodeQL | Semgrep non bloquant, Checkov soft-fail, Hadolint no-fail ; couverture globale incomplète |
| HTTPS clients/API | Mobile refuse HTTP ; HSTS production testé | Pas de redirection HTTPS dans API ; ingress HTTPS cloud encore proposé |
| Isolation DB | Proposition VNet/NSG/DNS privé #49 | Aucun apply ni accès PostgreSQL Azure observé |
| OIDC Azure | Workflow proposé #50 | Fédération et rôle Azure configurés hors dépôt : non vérifiés |
| Gestion secrets | `.env` ignoré ; configuration hors repo | Container Apps secrets/state proposés ; Key Vault non intégré |
| Scan image | Proposé avant push #50 | Main scanne filesystem/config, pas l'image construite |
| Monitoring/alertes | Log Analytics proposé #49 | Aucune alerte ni métrique runtime observée ; pas de Serilog intégré |
| DAST | Prévu sur staging | ZAP absent de main ; ne jamais scanner une production ou de vraies données pour la soutenance |

## Cartographie DevSecOps et référentiels

Le classement Tier 1 réutilise les onze pratiques du projet et de Prates & Pereira (2025), [tableau 7](https://link.springer.com/article/10.1007/s10207-024-00914-z/tables/7). Le classement représente la fréquence dans leur revue, pas un score de conformité. Les bonus du projet sont indiqués séparément ; SBOM/signature sont des contrôles de supply chain, sans inventer de pratique autonome dans la taxonomie.

| Pratique | Menace couverte / OWASP / CWE | Outil | Intégration | Preuve | Statut |
|---|---|---|---|---|---|
| Tier1 SAST | T4/T7/T20 ; A05/A03 ; CWE-89/829 | CodeQL, Semgrep | PR/main SARIF | Jobs réels, SQL démo absent | PARTIALLY_COMPLETED |
| Tier1 DAST | T1/T3/T29 ; API1/API2/API8 ; CWE-639/287/209 | ZAP | Staging OpenAPI cible | Aucun job sur main | NOT_STARTED |
| Tier1 Automated Security Testing | T1/T3/T5/T6 ; API1/2/4/5 ; CWE-639/287/400 | xUnit | CI .NET | BOLA/401/429 main réussis, test PostgreSQL ignoré | PARTIALLY_COMPLETED |
| Tier1 Vulnerability Scanning | T7 ; A03 ; CWE-829 | Dependabot, Trivy, NuGet | PR/main | SARIF et checks réels ; npm audit/MobSF absents | PARTIALLY_COMPLETED |
| Tier1 Continuous Monitoring | T8/T16/T33 ; A09 ; CWE-778/532 | Azure Monitor cible | Cloud futur | Log Analytics proposé ; pas d'alerte observée | NOT_STARTED |
| Tier1 Continuous Integration | T7/T42 ; A03/A06 ; CWE-693 | GitHub Actions | Build/test/scans à chaque PR | Deux workflows main ; jobs npm/tests agent head manquants | PARTIALLY_COMPLETED |
| Tier1 Threat Modeling | T1–T42 ; quatre familles OWASP | STRIDE, Mermaid | Documents versionnés en PR | v1.1 puis v2 et registre ; revue d'équipe/Threat Dragon à compléter | PARTIALLY_COMPLETED |
| Tier1 Shift-Left Security | T2/T7 ; A02/A03 ; CWE-798/829 | Gitleaks pre-commit et CI | Hook local et scans PR | `.pre-commit-config.yaml`, logs ; activation hook de chaque poste non prouvée | PARTIALLY_COMPLETED |
| Tier1 Collaboration | T20/T35 ; A06 ; CWE-841 | GitHub PR/Issues | Revue et coordination | Discussions #39 ; activité Projects non auditée | PARTIALLY_COMPLETED |
| Tier1 Continuous Deployment | T24/T26/T35 ; A08/A07 ; CWE-494/287 | OIDC, ACR, Container Apps | Workflow #50 proposé | Aucun déploiement confirmé | BLOCKED |
| Tier1 Code Review | T20/T22/T30 ; A01/A08 ; CWE-269 | Ruleset et revue humaine | Approbation avant merge | #39 bloquée par revue et main protégé | COMPLETED pour mécanisme observé |
| Bonus / Tier2 Secrets Management | T2/T25/T37 ; A04 ; CWE-798/312 | Container Apps secrets / Key Vault cible | IaC/env | Hors repo local ; cloud non prouvé | PARTIALLY_COMPLETED |
| Tier2 IaC | T17/T26/T27 ; A02/A01 ; CWE-284 | Terraform, Checkov | Scan infra soft-fail | Terraform main RG/ACR, #49 proposée | PARTIALLY_COMPLETED |
| Bonus hardening / supply chain | T24/T28 ; A03/A02 ; CWE-494/269 | Non-root, SBOM, Cosign | Dockerfile ; SBOM/signature futurs | Non-root statique prouvé ; SBOM/signature non fournis | PARTIALLY_COMPLETED |

Les onze pratiques Tier 1 ne sont donc pas toutes validées. Aucun nombre global de « conformité 100 % » n'est dérivé de ce tableau.

## Validation et entretien du modèle

À chaque PR structurante, le responsable du module confirme les flux touchés et fournit un test ou une preuve de configuration/runtime. Les nouveaux constats doivent être liés au SHA et au run exacts. Après intégration #39/#49/#50, réviser le DFD remédiation/Azure et les risques concernés, puis tester les privilèges et la disponibilité. Une capture d'un workflow vert ne remplace ni une preuve de TLS/réseau ni une validation des alertes.

Les scénarios prioritaires, la matrice initiale/résiduelle et les décisions de risque encore à obtenir sont dans [risk-assessment.md](risk-assessment.md). Les résultats expérimentaux de la démo sont documentés séparément dans la PR [#60](https://github.com/securestack-team/clinic-booking/pull/60) et le durcissement de l'agent dans [#59](https://github.com/securestack-team/clinic-booking/pull/59). Aucune PR n'est fusionnée par ce travail.
