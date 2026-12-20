# Soutenance : Hajar ELASRI

Durée cible : **5 minutes** avec les démonstrations (le texte seul prend environ 3 min 30). Slides : `hajar-slides.pdf`.
Reformule avec tes mots : le jury doit sentir que tu expliques, pas que tu lis.

> **Avant de passer :** vérifie si les PR #93, #94 et #95 sont mergées, puis adapte les slides 6 et 7.

## Slide 1 : mon rôle (30 s)

« Je suis responsable du moteur de sécurité et de la CI/CD. Mon objectif tient en une phrase : une
faille grave ne doit pas pouvoir entrer dans main. Chaque Pull Request est donc construite, testée et
scannée automatiquement avant qu'une personne la relise. »

## Slide 2 : le parcours d'une Pull Request (50 s)

« Tout commence sur le poste du développeur : Gitleaks bloque un secret avant même le commit. Quand la
PR est ouverte, les contrôles démarrent en parallèle : le build et les tests, l'analyse du code, les
dépendances, l'infrastructure. ZAP s'ajoute quand l'API change. Les scanners de code, de secrets, de
dépendances et d'infrastructure produisent des rapports au même format, SARIF. C'est ce format
commun qui permet à l'agent de Mohammed de tout lire, puis à la remédiation d'Abdedaym de proposer un
correctif. La quality gate, elle, reste basée sur la sévérité des scanners, pas sur l'avis de l'IA. »

## Slide 3 : un outil par type de risque (45 s)

« Aucun scanner ne voit tout. CodeQL suit les données dans le code. Semgrep cherche des motifs
dangereux. Trivy regarde les dépendances et la configuration. Checkov se concentre sur Terraform.
Et ZAP, intégré par Ali, attaque l'API pendant qu'elle fonctionne. J'ai ajouté Semgrep, Checkov et
Hadolint, et j'ai relié tous les rapports à l'agent. Ali avait posé la première base de la pipeline. »

## Slide 4 : la preuve (60 s)

« Voici deux cas réels, pas des démonstrations. Le 1er décembre, la PR sur l'infrastructure Azure
contenait une règle réseau ouverte à toutes les adresses IP. Trivy l'a classée Critical et la pipeline
est passée au rouge. Le même jour, le Dockerfile du site web ne déclarait aucun utilisateur non-root :
High, bloqué aussi. Dans les deux cas, Ali a corrigé, les contrôles sont repassés au vert, puis la PR
a été mergée. Les deux erreurs ont été arrêtées avant d'arriver dans main. »

**À montrer :** le run rouge de la PR #49, étape « Quality gate ».

## Slide 5 : protéger la pipeline (45 s)

« Une pipeline possède des droits et des secrets : c'est aussi une cible. Si l'agent IA était exécuté
depuis le code de la PR, un attaquant pourrait le modifier pour voler la clé Gemini. J'ai donc fait
exécuter la version déjà approuvée, et le code de la PR est seulement lu. Les permissions sont minimales
et les actions externes sont épinglées par SHA. »

**À montrer :** `security.yml`, job `ai-triage`, les deux étapes `checkout`.

## Slide 6 : le coût en temps (35 s)

« J'ai mesuré 78 exécutions réussies. Le workflow de sécurité représente six minutes trente de travail,
mais on n'attend que trois minutes, grâce au parallélisme. Le plus lent est CodeQL pour C#, à 108
secondes. L'agent IA n'ajoute qu'une quinzaine de secondes. »

## Slide 7 : bilan et limites (35 s)

« La pipeline bloque de vraies failles, mais elle a des limites. Semgrep, Checkov et Hadolint signalaient
sans bloquer : ma PR 93 corrige ce point. Le scan sur Azure et MobSF restent à faire. Et une pipeline
verte ne prouve pas qu'il n'y a aucune faille : c'est pour cela que la revue humaine reste obligatoire. »

## Onglets à préparer

1. [Run rouge de la PR #49](https://github.com/securestack-team/clinic-booking/actions/runs/46728067311)
2. [Checks de la PR #93](https://github.com/securestack-team/clinic-booking/pull/93/checks)
3. [security.yml](https://github.com/securestack-team/clinic-booking/blob/main/.github/workflows/security.yml)
4. L'onglet Security du dépôt (connexion nécessaire)

Sans réseau : utilise le PDF et des captures de ces pages, faites la veille. Ne relance aucun workflow
pendant la présentation.
