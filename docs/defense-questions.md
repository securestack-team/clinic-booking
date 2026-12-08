# Trente questions techniques pour la soutenance

Mohammed EL OMRI — état du 8 décembre 2026. Les réponses décrivent la base `227a17c`, les observations de #46 et les propositions #59–#61. Les preuves expérimentales sont dans [#60](https://github.com/securestack-team/clinic-booking/pull/60), les DFD et le registre dans [#61](https://github.com/securestack-team/clinic-booking/pull/61). Le terme « testé » désigne précisément le test ou le run indiqué, pas une garantie générale.

## 1. Quel problème résout l'agent ?

Il rend lisibles des rapports hétérogènes, rapproche certains doublons et fournit une priorité et une recommandation. Il ne remplace pas les scanners. Nous n'avons pas mesuré de gain de temps utilisateur ni de réduction du nombre réel d'alertes sur #46 ; ces gains restent à évaluer.

## 2. Pourquoi SARIF 2.1.0 ?

Ce format représente des règles, résultats et localisations, et s'intègre à GitHub Code Scanning. Les outils ne le remplissent pas tous de la même façon : CodeQL utilise notamment des extensions pour ses règles, Trivy encode des informations de paquets dans ses messages. La normalisation traite ces différences, avec des limites documentées.

## 3. Quelle différence entre finding brut et finding dédupliqué ?

Un résultat brut appartient à un scanner. Un finding dédupliqué regroupe les résultats dont la clé déterministe est identique. Il conserve outils, règles, nombre d'occurrences et sévérité maximale. Le regroupement facilite la revue, mais ne prouve pas que les scanners ont identifié une seule cause sémantique.

## 4. Comment fusionnez-vous CodeQL et Semgrep ?

Pour le code, il faut la même catégorie, le même fichier, la même ligne et la même première CWE. Les tests montrent la fusion d'une paire SQL synthétique et conservent une autre ligne séparément. Sur #46, aucune paire SQL réelle n'a été détectée : la fusion expérimentale entre ces scanners reste à démontrer.

## 5. Quelles sont les limites de la déduplication ?

Des catégories, CWE ou lignes différentes empêchent une fusion même si la cause est commune ; les trois alertes root l'illustrent. Une ligne0 ou deux défauts sur une même ligne peuvent aussi entraîner un rapprochement trop large. Nous n'avons pas ajouté de similarité floue sans jeu de référence et validation humaine.

## 6. Comment l'ID d'un finding est-il construit ?

Il s'agit des douze premiers caractères hexadécimaux du SHA-256 de la clé de déduplication. L'ID reste stable lorsque cette clé reste identique, ce qui aide à nommer une branche de correction. Il change si la localisation change et n'est ni une signature d'authenticité ni une garantie mathématique d'absence de collision.

## 7. Gemini a-t-il réellement fonctionné ?

Oui, historiquement sur le run Security `46055745610` de #46, dont l'artefact indique `used=true`, six findings triés et aucune erreur. Le commentaire du bot et les logs concordent. Les tests locaux utilisent un fournisseur simulé. Cette preuve ne garantit pas que le modèle ou le quota seront disponibles le jour de la soutenance.

## 8. Que reçoit Gemini exactement ?

Les identifiants, règles, catégorie, sévérité, CWE, fichier/ligne et message masqué des candidats non secrets ; pour du code, un petit extrait borné sous la racine autorisée. Le prompt et le JSON sont des données non fiables. Aucun finding Gitleaks/secret ne doit être envoyé. Le correctif #59 masque aussi les métadonnées, auparavant insuffisamment couvertes.

## 9. Comment évitez-vous la fuite d'un secret ?

Les catégories de secrets sont exclues du LLM et leurs messages remplacés. Les autres textes passent par des expressions de masquage et une heuristique d'entropie. Les tests utilisent des marqueurs synthétiques assemblés à l'exécution et inspectent les corps HTTP et les rapports. Il reste possible qu'un secret atypique échappe à l'heuristique : la minimisation et l'absence de vraies données patient restent nécessaires.

## 10. Comment limitez-vous la prompt injection ?

Le prompt distingue les instructions de confiance des champs issus de la PR. Les IDs et réponses sont contrôlés, les scores bornés et rien n'est exécuté. Même si le modèle obéit à une injection, le finding et sa sévérité brute restent présents. Le risque sur la qualité des recommandations subsiste, d'où la revue humaine.

## 11. Un schéma JSON supprime-t-il les hallucinations ?

Non. Il vérifie la structure, les champs autorisés, les types et les bornes, et refuse les IDs non transmis. Une recommandation fausse peut parfaitement être conforme. Sa pertinence exige une lecture technique, des tests et un nouveau scan ; nous n'avons pas publié de taux de justesse non mesuré.

## 12. Quelle est la formule du Risk Score ?

Sévérité × Exposition × Confiance. La sévérité est un CVSS disponible ou une valeur par niveau. L'exposition dépend du chemin, puis de l'exploitabilité Gemini. La confiance dépend de la probabilité de faux positif avec plancher 0,5, ou 0,8 pour deux outils. Le calcul utilise les valeurs non arrondies avant l'arrondi final à une décimale.

## 13. Pourquoi les secrets valent-ils toujours 9,5 ?

C'est un choix conservateur du projet public : une fuite de credential peut donner un accès immédiat. Le score est fixe et le LLM n'intervient pas. La sévérité normalisée devient critical. Pour un vrai secret, retirer le fichier ne suffit pas : il faut révoquer/renouveler le credential et traiter son exposition historique.

## 14. L'IA peut-elle rendre une faille High acceptable au merge ?

Le Risk Score ne débloque jamais la gate. Sur #46, root obtient 6,8 mais Trivy conserve HIGH et échoue ; le ruleset impose ce check. La couverture doit néanmoins être complétée avec Hajar : Semgrep, Checkov soft-fail et Hadolint no-fail ne garantissent pas un blocage pour chaque finding exclusif de ces outils.

## 15. Que se passe-t-il sans clé, avec un timeout ou un quota dépassé ?

Sans clé, l'agent ne contacte pas Gemini. En cas d'erreur d'appel ou de réponse, il essaie une seconde fois puis conserve le triage sans LLM pour les éléments non analysés. Le timeout est 60 s par appel ; le repli protège la disponibilité du résumé, mais ne supprime pas les limites globales de temps, mémoire ou quota.

## 16. Combien d'appels et de données autorisez-vous ?

Au maximum 45 candidats non secrets, par lots de 15, avec deux essais par lot : au plus six requêtes en l'absence d'arrêt anticipé. Chaque réponse HTTP est lue avec une borne de 2 Mo, chaque fichier source avec une borne de 1 Mo. Les SARIF sont limités à 50 Mo par fichier, mais le nombre total de rapports/findings n'est pas encore plafonné.

## 17. Comment testez-vous sans payer Gemini ni exposer une clé ?

Les tests `unittest` interceptent le transport HTTP ou utilisent une fonction de réponse simulée. Ils peuvent produire JSON invalide, ID inconnu, probabilité hors bornes, timeout et prompt hostile. #59 ajoute neuf cas aux 81 existants  ; 90 passent après correction. Les nouveaux cas échouent réellement sur la base initiale : quatre échecs et une erreur.

## 18. Pourquoi le job agent utilise-t-il le code de la base ?

Un contributeur peut modifier le module de sa PR. L'exécuter avec la clé Gemini ou un token d'écriture lui donnerait un moyen de les voler. Le workflow exécute donc la base approuvée et traite le checkout PR comme données. Conséquence : ce job ne teste pas le nouveau code du head ; une CI agent distincte sans secrets reste à intégrer avec Hajar.

## 19. Comment sécurisez-vous le commentaire GitHub ?

Le rendu échappe Markdown et HTML, retire les liens non fiables et neutralise les mentions. Il met à jour un commentaire identifié du bot au lieu de modifier celui d'un humain. Cela réduit l'injection visuelle ou les notifications abusives ; il faut également masquer les données sensibles avant publication. Le correctif #59 couvre les métadonnées et avertissements.

## 20. Les cinq scénarios de la démo sont-ils validés ?

Non. Root est détecté par trois outils et bloque Trivy. Le secret fictif est détecté par Semgrep mais pas Gitleaks. Aucun SQL n'apparaît dans les SARIF. NuGet signale la dépendance vulnérable puis le restore échoue. Le BOLA de main passe, mais celui de la branche de démo ne s'exécute pas. Le rapport garde ces écarts explicitement.

## 21. Pourquoi Newtonsoft.Json bloque-t-il la démo avant les tests ?

Le log contient NU1903 pour la vulnérabilité, puis NU1605 : la référence directe 12.0.1 est inférieure à la contrainte transitive ≥13.0.4. L'avis CVE-2024-21907 corrige à partir de 13.0.1, mais cette borne de sécurité ne suffit pas à satisfaire ce graphe. Il faut corriger le scénario isolé sans désactiver l'erreur de downgrade, puis rescanner.

## 22. Qu'est-ce que BOLA et quelle preuve possédez-vous ?

L'authentification n'empêche pas un patient d'utiliser l'ID d'un rendez-vous appartenant à un autre. Le serveur doit vérifier userId, propriétaire et rôle. Sur main, `Patient_CannotReadOrCancelAnotherPatientsAppointment` passe et les endpoints renvoient 403. C'est une preuve ciblée avec base de tests, pas une validation de tous les endpoints en production.

## 23. Une CI verte prouve-t-elle la concurrence PostgreSQL ?

Non. Le run main compte 34 tests : 33 réussis et un ignoré. Le test de double réservation PostgreSQL nécessite une base jetable et la variable `CLINICBOOKING_TEST_POSTGRES`. L'index unique est présent dans les migrations, mais le comportement transactionnel réel doit encore être exécuté ; le provider InMemory ne le remplace pas.

## 24. Pourquoi ne pas fusionner ou déployer vulnerable-demo ?

Elle contient volontairement du code et des configurations dangereux. #46 reste draft. L'exigence de fixtures structurellement non déployables n'est pas encore totalement réalisée car les modifications touchent des fichiers applicatifs. L'équipe doit isoler ces scénarios et verrouiller les futures conditions CD ; la soutenance n'exige pas de les exposer sur Azure.

## 25. La remédiation automatique fonctionne-t-elle réellement ?

Le module sait proposer des mises à jour NuGet/npm et des patchs C# limités, avec garde-fous et sans auto-merge. Ses 66 tests locaux passent avec API simulée. Le job n'est pas sur main et #39 attend des corrections : aucune vraie PR autofix aboutie n'est prouvée. #18 est une PR vulnérable de test, pas la preuve d'une correction.

## 26. Quel est le risque principal de la remédiation ?

Un restore/build MSBuild ou npm peut exécuter du code de PR. Retirer les secrets de l'environnement ne l'empêche pas de lire des fichiers ou processus du runner. La revue demande un job de proposition sans secrets/droits d'écriture et un job de publication séparé, avec contrôle du patch non fiable et sans build du code de PR.

## 27. Quels garde-fous protègent une PR du bot ?

Les chemins, versions et noms de paquets sont validés, `.github/` et `infra/` interdits, et le nombre de PR plafonné. La publication doit revérifier les changements réels, base/head, taille et absence de liens. Chaque PR repasse par scans et revue humaine. Avec le seul `GITHUB_TOKEN`, la relance automatique des workflows de PR est limitée ; Hajar doit valider un token d'App adapté et ses permissions minimales.

## 28. Quelle différence entre STRIDE, OWASP, CWE et CVE ?

STRIDE pose des questions de menace sur les flux et composants. OWASP regroupe des familles de risques applicatifs, API, mobile ou IA. CWE décrit une classe de faiblesse, par exemple CWE-89 pour SQLi ; CVE identifie une vulnérabilité publiée précise, par exemple CVE-2024-21907. Un risque STRIDE ne devient pas automatiquement un finding scanner ou une CVE.

## 29. Comment justifiez-vous le risque résiduel et les deux scores ?

La matrice STRIDE utilise probabilité×impact, chacun 1–5, soit 1–25. Le risque résiduel est un jugement d'architecture tenant compte des contrôles observés ; pour Azure non déployé, il est prospectif et n'accorde pas de réduction à un simple code proposé. Le score agent 0–10 priorise les findings. Il n'existe pas de conversion automatique entre les deux ni d'acceptation humaine implicite.

## 30. Que reste-t-il à prouver sur Azure et les pratiques Tier 1 ?

Container Apps, PostgreSQL privé et monitoring sont proposés dans #49 ; le CD OIDC dans #50. OIDC doit échanger un jeton GitHub contre un jeton Azure via Entra, puis appliquer un RBAC minimal. Réseau/TLS, state, déploiement après gates, ZAP et alertes restent à prouver. Les onze pratiques Tier 1 de Prates & Pereira structurent notre cartographie ; elles ne sont pas toutes opérationnelles.

## Références à garder ouvertes pendant la préparation

- [Gemini generateContent](https://ai.google.dev/api/generate-content) et code `security/agent/triage/llm.py`.
- [Avis Newtonsoft.Json](https://github.com/advisories/GHSA-5crp-9r3c-p9vr), logs de la démo et contraintes réelles du graphe.
- [Prates & Pereira (2025)](https://doi.org/10.1007/s10207-024-00914-z), [OWASP Top 10:2025](https://top10.owasp.org/2025/), [API 2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/), [LLM 2025](https://genai.owasp.org/llm-top-10/).
- [Script oral et secours](presentation-script.md), [PR démo #46](https://github.com/securestack-team/clinic-booking/pull/46), [revue sécurité #39](https://github.com/securestack-team/clinic-booking/pull/39#pullrequestreview-6130169614).
