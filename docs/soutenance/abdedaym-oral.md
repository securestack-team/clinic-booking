# Soutenance — Abdedaym CHAKRA

Support individuel final. Durée cible : **5 minutes**, à répéter personnellement.
Les autres modules restent attribués à leurs responsables : Mohammed (triage),
Hajar (CI), Freddy (API/mobile), Ali (Azure/web).

## Slide 1 — Mon problème et mon périmètre (35 s)

**À afficher :** « Détecter une faille ne suffit pas : proposer une correction
contrôlée et vérifier les refus d'accès. »

« Je suis responsable de la remédiation automatique et des tests de sécurité.
Mon objectif est de transformer certaines alertes en propositions de correction,
sans laisser le programme décider tout seul de la fusion. Je vérifie aussi que
les protections métier de l'API fonctionnent avec des requêtes d'attaque. »

## Slide 2 — Le parcours de mon correctif (45 s)

**À afficher :** SARIF → agent de Mohammed → triage.json → remédiation → PR.

« Le scanner détecte, l'agent normalise et classe, puis mon programme sélectionne
les cas qu'il sait traiter. Il valide le paquet, le chemin et les versions. Il
prépare un changement limité et propose une PR. Les scanners et les tests doivent
vérifier cette proposition, puis une personne autre que l'auteur la relit. La
publication cible la branche analysée ; la démo vulnérable ne va jamais dans main. »

**Code à montrer :** triage_input.select, fixers.plan/apply, exchange.propose/publish.

## Slide 3 — Pourquoi deux jobs ? (50 s)

**À afficher :** producteur sans secrets | artefact non fiable | publication sans build.

« Un fichier csproj peut exécuter du code pendant restore ou build. Retirer une
variable d'environnement ne suffit pas à protéger tout le runner. J'ai demandé
une séparation : les outils tournent dans un job sans secrets, dans Docker ; le
second job a les droits de publication mais n'exécute jamais le projet. Il
revalide le SHA, les empreintes, les chemins, la taille et le contenu exact du
patch avant les appels API. Un ajout de Target MSBuild ou de workflow est refusé. »

**Code :** exchange.validate_bundle, sandbox.docker_command.

## Slide 4 — Mes 14 tests d'attaque (55 s)

**À afficher :** 401 JWT · 404 BOLA · 403 rôle · 400 entrée · 409 conflit · 429 débit.

« Je crée deux patients et un médecin dans des bases isolées, avec de vrais JWT.
Je vérifie les refus et les données persistées. Un test BOLA commence par un
accès autorisé : une route inexistante répond aussi 404 et ne prouve aucune
sécurité. La liste doit contenir le rendez-vous autorisé, pas seulement être vide.
Le test de débit fait six requêtes depuis la même IP sans attendre une minute. »

**Preuve :** PR #47 mergée, capture rouge initiale puis verte ; synthèse PostgreSQL.

## Slide 5 — Une erreur trouvée en revue (40 s)

**À afficher :** deux requêtes simultanées → index unique partiel → un 201, un 409.

« Le premier code vérifiait que le créneau était libre puis insérait. Deux
requêtes pouvaient toutes les deux passer ce contrôle. J'ai demandé une garantie
atomique en base. Freddy a ajouté l'index unique pour les rendez-vous non annulés
et la conversion ciblée de cette violation en 409. Un test réel sur PostgreSQL
vérifie la concurrence et la possibilité de réserver après annulation. »

**Preuve :** correction #51 et 48 tests locaux exécutés, aucun ignoré.

## Slide 6 — Démonstration réelle de remédiation (50 s)

**À afficher :** PR source #74, alerte réelle, triage, proposition, PR corrective.

Utiliser uniquement les URL et les conclusions du compte rendu final de la démo.
Montrer les vrais SHA et le mode de publication réellement observé : PR #76 créée
par github-actions, CI/Security verts après autorisation des runs, aucune fusion. Si une étape
échoue, expliquer l'erreur et le correctif au lieu de présenter le résultat prévu.
Ne jamais dire qu'un appel manuel est une publication Actions entièrement autonome.

« La fixture est un projet séparé, absent des images et de la solution de l'API.
Son lockfile vient d'un vrai restore. Je vérifie le finding réel, le diff du
correctif, la branche cible, les nouveaux checks et l'attente d'une revue humaine. »

## Slide 7 — Bilan et limites (45 s)

**À afficher :** tests réels + garde-fous + preuves ; humain avant fusion.

« Les 48 tests API passent localement avec PostgreSQL. Les tests de remédiation
couvrent les cas invalides et une vraie sonde Docker. Le contrat CI publié est
conservateur : mises à jour NuGet dont le graphe ne change pas. Les patchs C# v2
existent dans le module historique, mais ne sont pas automatiquement autorisés
par cette nouvelle frontière. Une compilation ou un schéma valide ne prouve pas
la sûreté d'un correctif. Les limites de configuration et les preuves encore
manquantes restent explicites dans notre rapport. »

## Navigation préparée

1. Ouvrir #47, sa capture rouge puis verte, et le fichier AppointmentSecurityTests.cs.
2. Ouvrir #51, l'index et le catch PostgresException ciblé.
3. Ouvrir #39 et les deux jobs, puis validate_bundle.
4. Ouvrir #74 et la vraie PR corrective si elle a été créée ; suivre le compte rendu.
5. Garder cette page, les captures et la vidéo locale en secours si le réseau tombe.

## Répétition et vidéo

Lire le script à voix haute et reformuler avec ses mots. Ne pas accélérer pour
compenser un dépassement. La vidéo de secours livrée est un support visuel muet
avec légendes ; elle ne prétend pas remplacer une répétition personnelle ni une
voix enregistrée par Abdedaym. Contrôler la lisibilité et l'absence de secrets avant
projection. L'archive des preuves décrit les captures historiques comme historiques.
