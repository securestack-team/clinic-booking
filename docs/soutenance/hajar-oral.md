# Soutenance : Hajar ELASRI, slides 6 à 9

Texte pour la présentation commune de l'équipe (Canva, 24 slides). Durée : environ **4 minutes**.
Reformule avec tes mots : le jury doit sentir que tu expliques, pas que tu lis.
Le gras indique les mots à appuyer. Ali parle avant toi (slide 5), Freddy après (slide 10).

## Slide 6 : le parcours d'une Pull Request (1 min 10)

« Merci Ali. Je suis responsable de la CI/CD et des contrôles de sécurité. Mon objectif tient en une
phrase : **une faille grave ne doit pas pouvoir entrer dans main**.

Suivons une modification, de gauche à droite. Sur le poste du développeur, Gitleaks cherche les secrets
avant le commit, puis GitHub vérifie encore au moment du push.

Quand la Pull Request est ouverte, les contrôles démarrent **en parallèle** : le build et les tests, puis
l'analyse des secrets, du code, des dépendances et de l'infrastructure. ZAP s'ajoute quand l'API change.

Les scanners de la partie Security produisent des rapports au même format, **SARIF**. L'agent IA de
Mohammed peut donc tous les lire, et le bot d'Abdedaym peut proposer un correctif.

Regardez les deux flèches vers la quality gate. Les scanners donnent un **statut**, qui bloque. L'IA donne
un **conseil**. Elle ne peut donc jamais débloquer une fusion. »

**À montrer :** le schéma, du poste jusqu'au merge.

## Slide 7 : les contrôles et ce qu'ils bloquent (1 min)

« Aucun outil ne voit tout : chaque ligne couvre un risque différent. CodeQL suit les données dans le
code, Semgrep cherche des motifs dangereux, et ZAP attaque l'API pendant qu'elle fonctionne.

Ali avait posé la première base. J'ai ajouté **Semgrep, Checkov et Hadolint**, et l'analyse du code Python.

Le point important est en bas. En relisant notre pipeline, j'ai trouvé une faiblesse : ces trois outils
**signalaient un problème, mais ne bloquaient pas**. Une faille pouvait donc passer.

J'ai écrit une quality gate commune qui lit leurs rapports et arrête la pipeline. Si un rapport est absent
ou illisible, elle échoue aussi. **Pas de rapport ne veut pas dire pas de faille.** »

**À montrer :** la colonne « Effet », puis l'encadré orange.

## Slide 8 : les preuves (1 min 05)

« Voici deux cas réels, trouvés dans nos propres Pull Requests.

Le premier concerne l'infrastructure Azure. Une règle réseau était ouverte à **toutes les adresses IP**.
Trivy l'a classée Critical et la pipeline est passée au rouge. Ali a limité l'accès au load balancer, et
les contrôles sont repassés au vert.

Le deuxième concerne le site web : le Dockerfile ne déclarait aucun utilisateur non-root. C'était classé
High, donc bloqué aussi, puis corrigé.

À droite, la pipeline elle-même est une cible, car elle possède des droits et des secrets. Si l'agent IA
venait du code de la Pull Request, un attaquant pourrait le modifier pour **voler la clé Gemini**. J'ai
donc fait exécuter la version déjà approuvée. Le code de la Pull Request est seulement lu. »

**À montrer :** la carte PR #49. Si le temps le permet, son run rouge.

## Slide 9 : le coût (50 s)

« Est-ce que la sécurité ralentit l'équipe ? J'ai mesuré 78 exécutions réussies.

Le workflow Security représente **six minutes trente** de calcul, mais on attend seulement **trois minutes**,
car les jobs tournent en parallèle. Le plus long est CodeQL pour C#, avec 108 secondes. L'agent IA
prend une quinzaine de secondes.

J'ai ensuite fait une mesure contrôlée : six fois CI et Security sur le même commit. La sécurité ajoute
**53 secondes** d'attente par rapport à la CI seule.

Une pipeline verte ne prouve pas qu'il n'y a aucune faille. C'est pourquoi la revue humaine reste
obligatoire. Freddy va maintenant vous présenter l'application que cette pipeline protège. »

**À montrer :** la première barre, puis l'encadré des médianes.

## Si tu manques de temps

Garde ces quatre phrases, une par slide :

1. Les scanners bloquent, l'IA conseille.
2. Trois outils signalaient sans bloquer : je l'ai corrigé.
3. Une règle réseau ouverte à tout Internet a été arrêtée avant la fusion.
4. La sécurité ajoute 53 secondes d'attente.

## Questions pièges sur ces slides

- **« ZAP fait-il partie des 14 contrôles obligatoires ? »** Non. Son job échoue sur une alerte High, mais
  il n'est pas obligatoire pour merger, car il ne tourne pas sur toutes les Pull Requests.
- **« Pourquoi 3 minutes ici et 53 secondes là ? »** Trois minutes, c'est l'attente totale habituelle.
  53 secondes, c'est seulement ce que la sécurité ajoute à la CI. La seconde mesure ne comprend pas l'agent
  IA, qui tourne seulement sur les Pull Requests.
- **« Le site tournait-il en root ? »** Non. L'image de base était déjà non-root. Le correctif l'écrit
  clairement dans le Dockerfile.
- **« Qui a fait ZAP et le déploiement ? »** Ali. J'ai fourni les contrôles CI et Security que le
  déploiement attend.

Autres questions : [`hajar-questions.md`](hajar-questions.md).

## Onglets à préparer

1. [Run rouge de la PR #49](https://github.com/securestack-team/clinic-booking/actions/runs/46728067311)
2. [Checks de la PR #93](https://github.com/securestack-team/clinic-booking/pull/93/checks)
3. [security.yml](https://github.com/securestack-team/clinic-booking/blob/main/.github/workflows/security.yml)
4. L'onglet Security du dépôt (connexion nécessaire)

Sans réseau : utilise des captures de ces pages, faites la veille. Ne relance aucun workflow et ne merge
rien pendant la présentation.
