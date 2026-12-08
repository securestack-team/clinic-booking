# Questions pour expliquer mon module

## 1. Quelle différence entre scanner, agent et remédiation ?
Le scanner détecte. L'agent regroupe et priorise. Mon outil propose une correction.
La quality gate conserve son pouvoir de blocage, indépendamment du score IA.

## 2. Que contient triage.json ?
Des findings normalisés : identifiant, catégorie, fichier, paquet et versions si
applicable, sévérité, score et recommandation. Le programme valide les champs
qu'il consomme ; ce fichier reste une entrée non fiable.

## 3. Pourquoi ne pas auto-merger ?
Un patch peut compiler et changer incorrectement le comportement métier. Les
tests et scanners réduisent le risque mais ne remplacent pas une revue humaine.

## 4. Pourquoi une base InMemory et un test PostgreSQL séparé ?
InMemory isole rapidement les tests HTTP et Identity. Il ne reproduit pas les
contraintes, types et transactions PostgreSQL. La concurrence doit être testée
avec le vrai moteur, sur une base jetable.

## 5. Que signifient 401, 403 et 404 ?
401 : authentification absente ou invalide. 403 : rôle/action interdit. Pour un
rendez-vous étranger, le contrat exige 404 afin de ne pas révéler son existence.

## 6. Pourquoi un 404 ne suffit-il pas à prouver le BOLA ?
Une route absente répond 404 aussi. Mes contrôles positifs prouvent que la vraie
route fonctionne pour le propriétaire avant de tester l'autre patient.

## 7. Pourquoi vérifier la base après un DELETE refusé ?
Le bon statut HTTP ne suffit pas : un bug pourrait modifier la ligne puis répondre
404. Je contrôle statut, patient, médecin et date après la tentative.

## 8. Comment tester l'expiration du JWT ?
Avec la vraie clé de test et les bons issuer/audience, mais une expiration assez
ancienne pour dépasser la tolérance de 30 secondes. La mauvaise signature est
un scénario distinct ; aucun middleware factice ne valide les tokens.

## 9. Pourquoi tester le patientId forgé ?
Un attaquant peut ajouter des champs au JSON même si l'interface ne les propose
pas. Le serveur doit prendre le propriétaire depuis le token, jamais du corps.

## 10. Comment rendre le rate limit déterministe ?
Une fabrique par test, une IP fixe, une limite de 5/60 s en configuration et six
requêtes rapprochées. Les cinq premières échouent en 401, la sixième doit être 429.

## 11. Pourquoi AnyAsync ne garantit pas l'unicité d'un créneau ?
C'est une vérification suivie d'une écriture, pas une opération atomique. Une
contrainte unique partielle en base arbitre les deux insertions concurrentes.

## 12. Pourquoi ne pas transformer toutes les erreurs DB en 409 ?
Cela masquerait des pannes ou d'autres contraintes. Le catch doit viser le code
UniqueViolation et le nom exact de l'index de créneau actif.

## 13. Comment un build vole-t-il un token ?
MSBuild peut exécuter des tâches contenues dans le projet. Un processus peut lire
l'environnement, le disque ou le réseau accessible. La publication et le build
non fiable doivent donc être séparés, pas seulement un peu filtrés.

## 14. Que protège le Docker de proposition ?
Copie sans .git, pas de socket/credential du runner, utilisateur non-root,
capabilities retirées, rootfs readonly et ressources limitées. La sonde réelle
vérifie certains de ces contrôles ; ce n'est pas une preuve absolue d'isolation.

## 15. Pourquoi revalider un artefact produit par un job réussi ?
Le code analysé peut influencer la sortie. Le consommateur reconstruit le seul
changement autorisé à partir des fichiers de base et vérifie le contexte/SHA,
les empreintes, liens, chemins, tailles et contenu.

## 16. Que fait le contrat CI si un autre paquet ou un Target change ?
Il refuse. La v1 publiée accepte seulement la montée ciblée et le lockfile lié,
sans changement du graphe. Les cas complexes nécessitent un humain.

## 17. Quelle est la limite de la v2 LLM ?
Le module historique sait proposer un remplacement C# borné et masqué. Ses mocks
ne prouvent pas la qualité d'un vrai modèle. Le nouveau contrat de publication
NuGet ne rend pas implicitement ces patchs C# publiables automatiquement.

## 18. Pourquoi le token du bot peut empêcher la CI de repartir ?
GitHub évite les boucles pour certains événements produits par GITHUB_TOKEN. Une
identité adaptée et des permissions minimales sont nécessaires. Vérifier les
vrais runs ; un lancement manuel n'est pas un déclenchement automatique.

## 19. Que faire d'un vrai secret commité ?
Le révoquer/remplacer avec son responsable, puis nettoyer le code et traiter
l'historique selon la procédure autorisée. Ne pas envoyer sa valeur à un LLM.
Retirer une ligne ne rend pas le secret inutilisable.

## 20. Quel est mon critère de fin concret ?
Un finding réel produit une PR corrective limitée, les checks sont vérifiés et
la PR attend une validation humaine. Les preuves doivent préciser l'identité et
le mode de publication, les SHA, les résultats et les limites.
