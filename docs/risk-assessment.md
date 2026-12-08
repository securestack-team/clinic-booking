# Évaluation des risques — Threat Model v2

Mohammed EL OMRI — 8 décembre 2026. Ce registre conserve T1–T19 de v1.1 et ajoute T20–T42. Il s'agit de scénarios de menace, pas d'une liste de vulnérabilités constatées sur main. Les scores sont des jugements argumentés de modélisation ; ils ne proviennent pas d'une statistique d'incidents.

## Méthode et périmètre

La v1.1 ne définissait pas de matrice numérique. Cette v2 utilise donc la méthode proposée : risque = probabilité × impact. Probabilité : 1 rare, 2 peu probable, 3 possible, 4 probable, 5 très probable. Impact : 1 négligeable, 2 mineur, 3 modéré, 4 majeur, 5 critique. Classes : 1–4 Low ; 5–9 Medium ; 10–16 High ; 17–25 Critical.

Le risque initial représente le scénario sans les contrôles ciblés. Le risque résiduel représente les contrôles observables sur main, avec prudence lorsque la preuve n'est que statique. Les protections des PR #39/#49/#50/#59 ne sont pas réputées fusionnées ou déployées : leur simple proposition ne justifie pas une réduction. Pour les composants Azure ou refresh non opérationnels, le score est une estimation prospective avant activation, pas l'affirmation d'une faille actuellement exploitable. Les impacts élevés sont justifiés par des données médicales ou des credentials de publication ; les contrôles réduisent surtout la probabilité.

Cette matrice STRIDE 1–25 est distincte du Risk Score Gemini 0–10. Aucune conversion automatique entre ces deux échelles n'est défendable. S=Spoofing, T=Tampering, R=Repudiation, I=Information Disclosure, D=Denial of Service, E=Elevation of Privilege.

## Matrice des risques initiaux

| Probabilité ↓ / Impact → | 1 Négligeable | 2 Mineur | 3 Modéré | 4 Majeur | 5 Critique |
|---|---|---|---|---|---|
| 5 | 5 Medium<br>— | 10 High<br>— | 15 High<br>— | 20 Critical<br>— | 25 Critical<br>— |
| 4 | 4 Low<br>— | 8 Medium<br>— | 12 High<br>T31 | 16 High<br>T6, T10, T21, T28, T30, T32, T36, T42 | 20 Critical<br>T1, T2, T3, T4, T5, T7, T9, T11, T13, T15, T17, T20, T22, T23, T25, T35, T37, T39 |
| 3 | 3 Low<br>— | 6 Medium<br>— | 9 Medium<br>T14, T40 | 12 High<br>T8, T29, T34, T38, T41 | 15 High<br>T12, T16, T18, T19, T24, T26, T27, T33 |
| 2 | 2 Low<br>— | 4 Low<br>— | 6 Medium<br>— | 8 Medium<br>— | 10 High<br>— |
| 1 | 1 Low<br>— | 2 Low<br>— | 3 Low<br>— | 4 Low<br>— | 5 Medium<br>— |

## Matrice des risques résiduels

| Probabilité ↓ / Impact → | 1 Négligeable | 2 Mineur | 3 Modéré | 4 Majeur | 5 Critique |
|---|---|---|---|---|---|
| 5 | 5 Medium<br>— | 10 High<br>— | 15 High<br>— | 20 Critical<br>— | 25 Critical<br>— |
| 4 | 4 Low<br>— | 8 Medium<br>— | 12 High<br>— | 16 High<br>T6, T32, T42 | 20 Critical<br>T17, T22, T23, T25, T35, T37 |
| 3 | 3 Low<br>— | 6 Medium<br>— | 9 Medium<br>T10, T14, T30 | 12 High<br>T8, T21, T34, T36, T38, T41 | 15 High<br>T2, T7, T12, T16, T18, T19, T20, T24, T26, T27, T33, T39 |
| 2 | 2 Low<br>— | 4 Low<br>— | 6 Medium<br>T31, T40 | 8 Medium<br>T28, T29 | 10 High<br>T1, T3, T4, T5, T9, T11, T13, T15 |
| 1 | 1 Low<br>— | 2 Low<br>— | 3 Low<br>— | 4 Low<br>— | 5 Medium<br>— |

## Registre complet

Les probabilités et impacts résiduels sont affichés dans la colonne de risque résiduel pour rendre la baisse vérifiable. La colonne contrôle associe l'existant et l'action encore requise ; le statut précise la frontière de preuve. Les chemins cités sont relatifs au dépôt et les runs/PR sont développés dans le Threat Model.

| ID | Composant | Menace | STRIDE | OWASP/CWE | Impact | Probabilité | Risque initial | Contre-mesure | Preuve | Risque résiduel | Statut |
|---|---|---|---|---|---:|---:|---|---|---|---|---|
| T1 | API rendez-vous | Lecture ou annulation de la ressource d’un autre patient | E/I | A01:2025; API1:2023; CWE-639 | 5 | 4 | 20 Critical | Contrôle propriétaire/rôle présent ; compléter la paire rouge/verte | AppointmentEndpoints.cs; test Patient_CannotReadOrCancelAnotherPatientsAppointment, run 46781748705 | 2×5=10 High | Couvert par test ciblé |
| T2 | Dépôt public | Secret commité dans code, historique ou configuration | I | A02/A04:2025; CWE-798 | 5 | 4 | 20 Critical | Gitleaks historique, Semgrep, .gitignore ; fixture Gitleaks à valider et rotation si vrai secret | security.yml; SARIF #46 : Semgrep oui, Gitleaks non | 3×5=15 High | Partiel |
| T3 | Identity / login | Usurpation par force brute ou token invalide | S | A07:2025; API2:2023; CWE-287 | 5 | 4 | 20 Critical | JWT validé et rate limit auth ; suivi distribué/lockout effectif à vérifier | Program.cs; AuthTests; tests 401/429 main | 2×5=10 High | Partiel |
| T4 | Accès SQL | Entrée utilisateur concaténée dans une requête | T | A05:2025; CWE-89 | 5 | 4 | 20 Critical | LINQ dans main ; démontrer une détection sur fixture isolée sans endpoint déployé | AppointmentEndpoints.cs; zéro SQL dans SARIF #46 | 2×5=10 High | Détection démo manquante |
| T5 | RBAC API | Patient exerçant une fonction médecin/admin | E | A01:2025; API5/API3:2023; CWE-862 | 5 | 4 | 20 Critical | RequireAuthorization, rôles et userId ; tests de périmètre à étendre | AppointmentEndpoints.cs; tests Doctor_CannotCreateAppointment et Admin_CanList | 2×5=10 High | Couvert partiellement |
| T6 | API / flux métier | Saturation, réservations abusives, épuisement de ressources | D | API4/API6:2023; CWE-400 | 4 | 4 | 16 High | Limite auth seulement ; pagination liste, quotas métier et limites cloud à compléter | Program.cs; ListAppointments sans pagination ni rate policy métier | 4×4=16 High | Ouvert |
| T7 | Supply chain | Dépendance vulnérable ou action compromise | T | A03:2025; CWE-829 | 5 | 4 | 20 Critical | Dependabot, SHA des actions, Trivy et NuGet ; npm audit/scan image non intégrés sur main | security.yml; ci.yml; artefacts main avec dépendance medium | 3×5=15 High | Partiel |
| T8 | Journalisation | Action médicale ou administrative non attribuable | R | A09:2025; CWE-778 | 4 | 3 | 12 High | Logs ASP.NET présents ; audit métier Serilog, rétention et alertes à ajouter | Program.cs sans intégration Serilog; pas de monitoring prouvé | 3×4=12 High | Ouvert |
| T9 | Clients | Vol du token stocké sur navigateur/téléphone compromis | I | A04:2025; M9:2024; CWE-922 | 5 | 4 | 20 Critical | Mémoire web et SecureStore mobile ; appareil compromis et XSS restent possibles | AuthContext.tsx; mobile/App.tsx | 2×5=10 High | Implémenté, runtime partiel |
| T10 | Agent / Gemini | Prompt injection indirecte dans SARIF ou code de PR | T | LLM01/LLM05:2025; CWE-20 | 4 | 4 | 16 High | Données non fiables, schéma, score borné, gate indépendante ; revue humaine des conseils | llm.py; scoring.py; test_prompt_injection; run #46 gate rouge | 3×3=9 Medium | Contrôle testé, risque résiduel |
| T11 | JWT | Signature falsifiée, expiration ou claims non vérifiés | S | API2:2023; A04/A07:2025; CWE-347 | 5 | 4 | 20 Critical | Issuer/audience/signature/lifetime et clé ≥32 octets ; vérifier restriction explicite algorithme et rotation | Program.cs; JwtTokenService.cs; tests wrong-key/expired main | 2×5=10 High | Partiel |
| T12 | Session / refresh | Persistance d’accès par refresh token volé ou réutilisé | S | API2:2023; CWE-613 | 5 | 3 | 15 High | Aucun refresh endpoint/token sur main ; menace conservée pour évolution ; révocation access token à définir | AuthModels.cs; login/register seulement | 3×5=15 High | Planifié, non applicable au refresh actuel |
| T13 | Inscription | Attribution Admin par mass assignment | E | API3:2023; A01:2025; CWE-915 | 5 | 4 | 20 Critical | DTO sans rôle et Patient imposé ; ajouter payload adversarial explicite si absent | AuthModels.cs; Program.cs; Register_CreatesPatientAndReturnsAccessToken | 2×5=10 High | Contrôle présent |
| T14 | Login / inscription | Énumération de comptes par réponse ou temps | I | API2:2023; CWE-204 | 3 | 3 | 9 Medium | Login renvoie 401 générique ; délais et erreurs inscription non uniformisés à mesurer | AuthTests.Login_WrongPasswordAndUnknownEmail_LookTheSame | 3×3=9 Medium | Partiel |
| T15 | Mots de passe | Mot de passe faible ou hachage inadéquat | I | A04/A07:2025; CWE-521 | 5 | 4 | 20 Critical | Identity PasswordHasher et politique ≥12 caractères ; tests de rejet | Program.cs; AuthTests.Register_WithWeakPassword_IsRejected | 2×5=10 High | Contrôle testé |
| T16 | Logs API | JWT, mot de passe ou donnée médicale dans les logs | I | A09:2025; CWE-532 | 5 | 3 | 15 High | Pas de journalisation explicite des corps dans main ; contrôler sinks et exceptions en déploiement | Program.cs; absence de preuve des journaux Azure | 3×5=15 High | À vérifier en runtime |
| T17 | PostgreSQL / réseau | Base exposée publiquement ou pare-feu trop large | I | A02:2025; API8:2023; CWE-284 | 5 | 4 | 20 Critical | Local compose ; réseau privé/NSG/DNS proposés #49, pas de preuve Azure | docker-compose.yml; PR #49 non appliquée | 4×5=20 Critical | Planifié Azure |
| T18 | Compte base | Compte applicatif propriétaire ou privilèges excessifs | E | A01/A02:2025; CWE-250 | 5 | 3 | 15 High | Séparer compte applicatif et migration ; moindre privilège à prouver | ConnectionStrings configurée; PR #50 propose migration au démarrage | 3×5=15 High | Non validé |
| T19 | Lien API / PostgreSQL | Interception de connexion non chiffrée ou certificat mal vérifié | I | A04:2025; CWE-319 | 5 | 3 | 15 High | TLS Azure proposé ; test Npgsql et validation certificat à confirmer | PR #49 déclare TLS requis, pas de connexion Azure observée | 3×5=15 High | Planifié Azure |
| T20 | GitHub Actions / PR | Workflow modifié ou code PR exécuté avec droits d’écriture | E/T | A03/A01:2025; CWE-269 | 5 | 4 | 20 Critical | Triage sur base approuvée, pas de build PR dans ce job ; autres jobs producteurs à revoir | security.yml ai-triage; SHA actions; revue #39 | 3×5=15 High | Partiel |
| T21 | Rapports de scanners | SARIF altéré pour omettre ou minimiser une alerte | T | A08:2025; CWE-345 | 4 | 4 | 16 High | Gate brute indépendante du triage ; authenticité/complétude des résultats à contrôler | security.yml; agent warnings; suppressions ignorées | 3×4=12 High | Partiel |
| T22 | Artefact de correctif | Patch substitué ou chemins détournés à la publication | T | A08:2025; CWE-22 | 5 | 4 | 20 Critical | Validation consommateur head/base, taille, allowlist, liens requise dans deux jobs | #39 revue 6130169614; intégration absente de main | 4×5=20 Critical | Bloqué avant activation |
| T23 | Build de remédiation | MSBuild/npm non fiable lit un credential du runner | E | A03:2025; CWE-269 | 5 | 4 | 20 Critical | Ne pas activer le job actuel ; isoler proposition sans secrets de publication | #39 demandes de corrections; aucun job bot sur main | 4×5=20 Critical | Bloqué avant activation |
| T24 | Image Docker / ACR | Image remplacée ou déployée sans scan de son digest | T | A03/A08:2025; CWE-494 | 5 | 3 | 15 High | Scan image avant push proposé #50 ; digest/signature/traçabilité à compléter | PR #50; main scanne fs uniquement | 3×5=15 High | Planifié |
| T25 | Terraform state | Exposition ou altération du state contenant des secrets | I/T | A02/A04:2025; CWE-312 | 5 | 4 | 20 Critical | Ignoré par Git ; backend Azure chiffré/RBAC/verrouillage/récupération à prouver | infra/terraform/backend.hcl.example; .gitignore | 4×5=20 Critical | Partiel, Azure non validé |
| T26 | OIDC GitHub / Azure | Fédération accepte mauvais dépôt, branche ou environnement | S/E | A07/A01:2025; CWE-287 | 5 | 3 | 15 High | Restreindre issuer/audience/subject à dépôt et environment staging ; aucun apply observé | PR #50 et configuration externe encore requise | 3×5=15 High | Planifié |
| T27 | Identités managées Azure | Identité Container Apps trop privilégiée sur ACR ou ARM | E | A01:2025; CWE-250 | 5 | 3 | 15 High | AcrPull proposé ; revoir RBAC effectif et identité de déploiement | PR #49; aucune lecture RBAC Azure disponible | 3×5=15 High | Planifié |
| T28 | Conteneur API/web | Exécution root amplifiant une compromission | E | A02:2025; CWE-269 | 4 | 4 | 16 High | USER non privilégié dans main ; root démo détecté ; vérifier configuration runtime | Dockerfiles main; DL3002/DS-0002 absents SARIF main | 2×4=8 Medium | Contrôle statique vérifié |
| T29 | Erreurs / Swagger | Stack trace ou schéma sensible exposé en production | I | A10/A02:2025; API8:2023; CWE-209 | 4 | 3 | 12 High | ProblemDetails sans détails et Swagger limité Development ; tests production | BaselineSecurityTests et EndpointsTests sur main | 2×4=8 Medium | Couvert par tests |
| T30 | Réponse Gemini | Réponse invalide ou recommandation hallucinée exploitée aveuglément | T | LLM05/LLM09:2025; CWE-20 | 4 | 4 | 16 High | Schéma/ID, texte échappé, aucun exécutable ; revue technique de chaque conseil | llm.py/report.py; tests invalides; #59 profondeur JSON | 3×3=9 Medium | Partiel ; correctif #59 proposé |
| T31 | Fournisseur Gemini | Quota, panne ou latence épuisant temps CI | D | LLM10:2025; CWE-400 | 3 | 4 | 12 High | 45 candidats, lots15, timeout60 et deux essais, fallback ; budget global recommandé | llm.py; net.py; tests LLM en panne et timeout #59 | 2×3=6 Medium | Contrôle partiel |
| T32 | Parsing SARIF | Trop de rapports/findings ou JSON profond épuisant le runner | D | A10:2025; CWE-400 | 4 | 4 | 16 High | 50 Mo par rapport et erreurs gérées ; limites agrégées nombre/profondeur à ajouter | sarif.py; test rapport cassé; absence de budget global | 4×4=16 High | Ouvert |
| T33 | Azure Monitor / logs | Lecture de données sensibles ou suppression de traces | I/R | A09/A01:2025; CWE-532 | 5 | 3 | 15 High | Log Analytics proposé ; RBAC, rétention, alertes 401/403/429 et masquage à vérifier | PR #49; aucun run ou alerte de monitoring observé | 3×5=15 High | Planifié |
| T34 | Registre ACR | Exposition du registre ou compromis d’un artefact public | I/T | A02/A03:2025; CWE-284 | 4 | 3 | 12 High | Admin désactivé ; SKU Basic et exceptions Checkov documentées ; réseau public à assumer explicitement | infra/terraform/main.tf et commentaires CKV_AZURE | 3×4=12 High | Exception documentée, acceptation à obtenir |
| T35 | Chaîne de déploiement | Déployer un SHA dont CI/Security n’a pas réussi | T/E | A08:2025; CWE-841 | 5 | 4 | 20 Critical | main protégé ; CD doit attendre checks sur même SHA et ne jamais viser démo ; vérifier #50 | ci.yml/security.yml; #50 séparée et non fusionnée | 4×5=20 Critical | À vérifier avant activation |
| T36 | Créneaux médicaux | Double réservation lors de requêtes concurrentes | T | A06:2025; API6:2023; CWE-362 | 4 | 4 | 16 High | Index unique PostgreSQL et gestion conflit ; test réel ignoré faute de base jetable | Migration EnforceUniqueActiveDoctorSlot; test PostgresFact ignoré | 3×4=12 High | Partiel |
| T37 | Secrets Container Apps | Secret dans state, logs, configuration publique ou frontend | I | A02/A04:2025; CWE-798 | 5 | 4 | 20 Critical | Variables Terraform sensibles proposées et env serveur ; état/logs à protéger, Key Vault non intégré | PR #49; uniquement variables publiques VITE dans web | 4×5=20 Critical | Planifié Azure |
| T38 | DAST ZAP | Scan cible la production ou perturbe des données réelles | D/T | API4:2023; CWE-400 | 4 | 3 | 12 High | Limiter à staging et comptes/données synthétiques ; autorisation et URL exacte nécessaires | Aucun job ZAP sur main; staging non prouvé | 3×4=12 High | Planifié |
| T39 | Transport clients | JWT ou identifiants envoyés sur HTTP hors développement | I | A04:2025; M5:2024; CWE-319 | 5 | 4 | 20 Critical | Expo refuse HTTP ; web utilise URL configurable ; ingress HTTPS proposé mais pas vérifié | mobile/App.tsx; web/src/api/client.ts; Program.cs sans redirection HTTPS | 3×5=15 High | Partiel |
| T40 | Commentaire GitHub | Lien, mention ou HTML hostile dans une recommandation | S/T | LLM05:2025; CWE-79 | 3 | 3 | 9 Medium | Échappement Markdown/HTML/liens/mentions ; masquage métadonnées proposé #59 | report.py: md()/render_markdown; test_contenu_non_fiable_neutralise | 2×3=6 Medium | Tests existants et extension proposée |
| T41 | Déduplication / score | Fusion abusive ou perte de contexte modifie la priorité humaine | T | A06:2025; LLM09:2025; CWE-20 | 4 | 3 | 12 High | Sources et sévérité max conservées ; examiner lignes 0, CWE multiples et catégories divergentes | dedupe.py; test 9→6 ; artefact réel 8→8 | 3×4=12 High | Limite reconnue |
| T42 | Couverture des contrôles | High exclusif Semgrep/Checkov/Hadolint ou code Python sans gate complète | T | A03/A06:2025; CWE-693 | 4 | 4 | 16 High | Étendre gate brute à tous scanners, CI npm/tests agent head et CodeQL Python avec Hajar | Semgrep sans --error; Checkov soft-fail; Hadolint no-fail; matrice sans Python | 4×4=16 High | Ouvert |

## Priorités et décisions d'acceptation

1. **Avant activation de la remédiation** : T22/T23. Hajar et Abdedaym doivent fermer la frontière entre calcul de patch non fiable et publication privilégiée. Ne pas exécuter l'ancien bot avec un token d'écriture pour produire une preuve.
2. **Avant Azure** : T17/T19/T25/T26/T27/T35/T37. Ali et Hajar doivent prouver accès privé, TLS/certificats, RBAC, fédération OIDC restreinte, protection du state et attente des gates sur le SHA exact.
3. **Couverture des contrôles** : T42, puis T6/T32. Hajar doit traiter les gates manquantes et la couverture Python/npm ; Freddy et Mohammed doivent proposer des limites de charge applicative et d'entrée agent dans des PR distinctes.
4. **Preuves expérimentales** : T4/T36/T41. Obtenir SQL détecté et BOLA rouge/vert sur fixtures isolées, concurrence PostgreSQL réelle, puis fusion CodeQL/Semgrep documentée.

Les exceptions ACR Basic (T34) ont une justification budgétaire dans Terraform, mais aucune acceptation formelle de risque par l'équipe n'a été fournie. Proposition : accepter temporairement l'absence de Private Link/géo-réplication/signature uniquement pour un staging académique sans donnée réelle, avec ACR admin désactivé, contrôle d'accès minimal et scans ; obtenir l'accord d'Ali et Hajar, une échéance et une preuve avant de la qualifier « acceptée ». Le scan d'image annoncé dans les commentaires Terraform n'est pas encore intégré à main.

La priorité moyenne de certains conseils Gemini ne vaut pas acceptation d'un risque élevé du scanner. Les risques High/Critical restent à traiter ou à soumettre à une décision humaine documentée ; aucune acceptation n'a été prise par l'assistant.

## Sources et mise à jour

Le registre machine [threat-model-v2-risks.json](preuves/threat-model-v2-risks.json) permet de vérifier les produits, les 42 identifiants et leur placement dans les deux matrices. À chaque livraison, rattacher une preuve au SHA et au run, ajuster la probabilité avec justification et faire relire par le responsable. Ne jamais supprimer T1–T19 : T12 demeure une menace de conception pour le futur refresh, actuellement absent.

La correspondance OWASP suit [Top 10:2025](https://top10.owasp.org/2025/), [API Security 2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/) et [LLM Top 10 2025](https://genai.owasp.org/llm-top-10/). Les associations CWE indiquent la famille de faiblesse envisagée, sans constituer un résultat de scanner.
