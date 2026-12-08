# Soutenance — contribution de Mohammed EL OMRI

IRISI 3 — FST Marrakech. État des preuves au 8 décembre 2026. Durée cible : **6 min 20 s**, à ajuster après répétition chronométrée. Les sept fiches ci-dessous constituent le contenu des slides et leurs notes orales. Aucun résultat futur n'est présenté comme acquis.

## Support et préparation

Utiliser un fond clair, des titres courts, trois idées maximum par slide et des légendes indiquant run/SHA. Les schémas détaillés restent dans le dossier de rapport ; ne projeter que le contexte et les étapes utiles de l'agent. Les sources et SVG sont livrés en [PR #61](https://github.com/securestack-team/clinic-booking/pull/61), les résultats et preuves en [PR #60](https://github.com/securestack-team/clinic-booking/pull/60), les corrections agent en [PR #59](https://github.com/securestack-team/clinic-booking/pull/59). Ces trois PR sont indépendantes et aucune n'est fusionnée par cette mission.

## Slide 1 — Le triage des alertes de sécurité

**Temps cible : 0:00–0:40.**

À afficher : application clinique, scanners hétérogènes, synthèse priorisée pour une revue humaine. Visuel : une chaîne simple « scanners → triage → développeur », sans métrique de gain non mesurée.

**Script oral :**

« Ma contribution porte sur l'agent de triage et le Threat Modeling. Notre application clinique manipule des comptes et des rendez-vous : nous devons protéger ces données tout en permettant des changements fréquents. Les scanners produisent des rapports différents, parfois redondants. L'objectif est d'en faciliter la lecture et de proposer une priorité de correction. Nous avons conçu l'agent comme une aide au développeur : la décision de fusionner reste humaine et les contrôles de sécurité conservent leur pouvoir de blocage. »

**Transition :** « Voici comment nous transformons les rapports en une synthèse exploitable. »

## Slide 2 — Architecture de l'agent Gemini

**Temps cible : 0:40–1:25.**

À afficher : SARIF → normalisation → déduplication → contexte masqué → Gemini → score local → JSON/commentaire. Visuel : extrait central de `dfd-ai-agent.svg`, avec la frontière du fournisseur externe visible.

**Script oral :**

« GitHub Actions collecte les rapports des scanners dans des artefacts SARIF. L'agent Python extrait une représentation commune : outil, règle, sévérité, CWE et localisation. Après déduplication, il transmet à Gemini un contexte limité pour estimer l'exploitabilité et la probabilité de faux positif. Les secrets sont exclus de cet envoi. Le code de l'agent exécuté avec les credentials vient de la base approuvée, tandis que les sources de la PR sont lues comme des données. Enfin, le score est calculé localement et le résultat apparaît dans un fichier JSON et un commentaire GitHub. »

**Transition :** « La déduplication exige toutefois une définition précise du même problème. »

## Slide 3 — Normalisation et déduplication

**Temps cible : 1:25–2:15.**

À afficher : même fichier + ligne + CWE pour code, advisory + paquet + fichier pour dépendances ; outils sources conservés. Visuel : deux groupes explicitement étiquetés « fixtures : 9→6 » et « démo réelle : 8→8 ».

**Script oral :**

« Pour le code, nous rapprochons les findings de même catégorie, fichier, ligne et première CWE. Pour une dépendance, nous utilisons l'advisory, le paquet et le fichier. Nous conservons tous les outils sources et la sévérité maximale. Les tests synthétiques réduisent neuf signalements à six findings. En revanche, la démo réelle reste à huit sur huit. Les trois alertes root n'ont pas toutes la même catégorie ou CWE et ne sont pas regroupées. Nous n'annonçons donc pas de réduction réelle dans cette expérience. Une fusion sémantique plus large nécessiterait des exemples supplémentaires et des tests contre les rapprochements erronés. »

**Transition :** « Une fois les findings organisés, nous calculons une priorité de traitement. »

## Slide 4 — Risk Score et contrôles de l'IA

**Temps cible : 2:15–3:05.**

À afficher : `Sévérité × Exposition × Confiance`, secret fixé à 9,5 ; JSON validé ; repli en cas de panne. Visuel : calcul root `8 × 0,85 × 1 = 6,8`, accompagné du badge scanner « HIGH » conservé.

**Script oral :**

« Le Risk Score combine la sévérité du scanner, l'exposition estimée par l'emplacement du code et la confiance, pondérées par les estimations Gemini. Un secret vaut toujours neuf virgule cinq. La réponse du modèle doit respecter un schéma et ne peut utiliser que les identifiants transmis ; elle ne devient jamais une commande à exécuter. Le score ne remplace pas la sévérité initiale. En cas de timeout, d'erreur réseau ou de réponse invalide, l'agent garde les findings et produit une priorité sans LLM. Le schéma vérifie le format, mais ne garantit pas qu'une recommandation est techniquement correcte. »

**Transition :** « Les résultats GitHub permettent de vérifier cette séparation. »

## Slide 5 — Résultats de la démonstration

**Temps cible : 3:05–4:10, dont environ 20 s de navigation préparée.**

À afficher : run Security `46055745610`, Gemini 6 analyses, 2 secrets exclus, root HIGH et gate rouge. Captures prévues : `demo-final-07`, `08`, `09`, `11` ; tant qu'elles ne sont pas prises, utiliser les liens réels ci-dessous ou les preuves textuelles relues.

**Script oral :**

« Sur la PR draft numéro quarante-six, les logs et l'artefact confirment six analyses Gemini, avec deux secrets exclus. Le maximum est neuf virgule cinq. Le conteneur root reçoit une priorité IA de six virgule huit, mais sa sévérité Trivy reste élevée et bloque le run. Cette démonstration révèle aussi des limites : le faux secret n'est pas reconnu par Gitleaks, l'injection SQL n'apparaît pas dans les SARIF, et le restore NuGet échoue avant les tests BOLA de la branche. Sur main, le test BOLA passe. Il serait incorrect de présenter ces observations comme cinq scénarios entièrement validés. »

**Navigation :** ouvrir le [commentaire exact](https://github.com/securestack-team/clinic-booking/pull/46#issuecomment-7226428311), montrer « 6 findings analysés », puis le [job Trivy rouge](https://github.com/securestack-team/clinic-booking/actions/runs/46055745610/job/140741161621). Ne pas relancer le workflow pendant l'oral. La PR vulnérable reste draft.

**Transition :** « La détection doit ensuite déboucher sur une correction vérifiée. »

## Slide 6 — Remédiation et revue humaine

**Temps cible : 4:10–5:05.**

À afficher : `triage.json → proposition isolée → validation du patch → PR → scans → approbation`. Visuel : version simplifiée de `dfd-remediation.svg`, avec mention « cible ; intégration #39 en attente ».

**Script oral :**

« Avec Abdedaym et Hajar, le contrat prévu part du triage JSON et vise d'abord les mises à jour de dépendances. Chaque correction doit créer une PR limitée, relancer les scans et attendre une approbation. Il n'y a pas de merge automatique. L'intégration numéro trente-neuf reste bloquée : le calcul d'un correctif peut exécuter un build non fiable et doit être séparé du job possédant le token de publication. Soixante-six tests locaux de remédiation passent avec des APIs simulées, mais nous n'avons pas encore la preuve d'une vraie PR autofix aboutie. Cette limite est explicitement conservée dans le rapport. »

**Transition :** « Le Threat Model permet de suivre ces risques jusqu'aux frontières du cloud. »

## Slide 7 — Threat Model v2 et perspectives

**Temps cible : 5:05–6:20.**

À afficher : 16 actifs, 8 DFD, 42 scénarios de menace ; matrice STRIDE 1–25 distincte du score agent 0–10 ; priorités : #39, preuves manquantes, Azure/OIDC, ZAP/monitoring. Visuel : `dfd-context.svg` et extrait lisible de la matrice résiduelle. Le nombre 42 décrit des scénarios analysés, pas 42 vulnérabilités confirmées.

**Script oral :**

« La v2 conserve les dix-neuf menaces précédentes et en ajoute vingt-trois. Huit DFD rendent visibles les flux applicatifs, l'authentification, les rendez-vous, l'agent, la remédiation et Azure. Nous distinguons les composants présents sur main des propositions Container Apps et Azure Monitor qui restent à déployer. Pour chaque menace, nous associons un contrôle, un outil, une preuve et un risque résiduel. La matrice probabilité fois impact sur vingt-cinq sert aux décisions d'architecture ; elle est indépendante du score de triage sur dix. Les priorités sont la séparation de la remédiation, la validation des scénarios manquants, puis les preuves OIDC, réseau privé, DAST et monitoring. Mon travail fournit un agent testé, une validation traçable et un modèle de risque qui expose les limites au lieu de les masquer. »

## Scénario de secours sans réseau — cible 90 secondes

Avant la séance, préparer une copie locale vérifiée des SVG, de l'index de preuves et du triage téléchargé. Les artefacts bruts restent dans un dossier contrôlé ; n'afficher que les extraits relus et masqués.

1. Afficher le DFD agent et expliquer la frontière vers Gemini (15 s).
2. Montrer les observations archivées : run, head, merge temporaire, `used=true`, `triaged=6` et `8→8` (20 s).
3. Montrer root score 6,8 et conclusion Trivy failure, puis le test BOLA main et son SHA distinct (25 s).
4. Montrer l'exécution locale des fixtures avec `--llm none`, seulement si elle a été répétée avant la séance (20 s).
5. Conclure sur #39/#49/#50 non intégrées, sans simuler de PR ou déploiement (10 s).

Commande de démonstration locale sûre, depuis la racine du dépôt :

```bash
PYTHONPATH=security/agent python3 -m triage --input security/agent/tests/fixtures --output /tmp/clinic-defense-triage --llm none
```

Attendu sur ces fixtures : 4 rapports, 9 findings bruts, 6 après déduplication, maximum 9,5, mode LLM désactivé. Dire oralement « fixtures synthétiques, fonctionnement sans Gemini » ; ne pas le présenter comme un nouvel appel au fournisseur.

## Plan d'enregistrement de secours

Prévoir une vidéo de 3 à 4 minutes : 20 s contexte, 40 s agent, 60 s résultats GitHub, 40 s fixtures hors réseau, 40 s Threat Model et limites. Enregistrer à résolution lisible, zoom navigateur environ 125 %, curseur stable et voix séparée du bruit système. Afficher au début la date, le SHA et le run ; ne jamais afficher un gestionnaire de secrets ni un terminal avec des credentials.

Préparer les fenêtres et les onglets avant l'enregistrement. Pour chaque changement de vue, expliquer s'il s'agit d'un résultat historique, d'un test local ou d'une architecture proposée. Relire l'enregistrement intégralement, vérifier audio/lecture et absence de donnée sensible, puis garder deux copies locales. Aucune vidéo n'a été enregistrée pendant cette mission ; ce plan décrit sa réalisation.

## Répétition personnelle

Mohammed doit pouvoir ouvrir `sarif.py`, `dedupe.py`, `llm.py`, `scoring.py` et `report.py` et expliquer une donnée du début à la fin. Répéter les réponses de [defense-questions.md](defense-questions.md). Chronométrer une première lecture, raccourcir les phrases avant d'accélérer, et prévoir un point d'arrêt à six minutes si le jury interrompt la démo.
