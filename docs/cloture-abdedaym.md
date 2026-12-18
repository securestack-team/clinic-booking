# Livraison finale — Abdedaym CHAKRA

**Point d'entrée de ma contribution finale, actualisé le 18 décembre 2026.**
Périmètre : remédiation automatique, tests de sécurité, revues, preuves, contribution
au rapport et préparation individuelle de soutenance. Les modules de Mohammed,
Hajar, Freddy et Ali ne sont pas présentés comme mon travail individuel.

## État actuel au 18 décembre

- Ali a approuvé et fusionné mes PR **#75**, **#77** et **#89**. La correction
  de publication, les supports de soutenance et les derniers tests sont dans main.
- Sur main `b87f1a349b11e2a7adb741a0cc04ddb33f7d230e`, la
  [CI 50309088037](https://github.com/securestack-team/clinic-booking/actions/runs/50309088037)
  confirme **58 tests API réussis, zéro ignoré**. Le test de concurrence de Freddy
  s'exécute réellement sur PostgreSQL 17 jetable, grâce au service ajouté dans #89.
  [Security](https://github.com/securestack-team/clinic-booking/actions/runs/50309088253)
  et [DAST](https://github.com/securestack-team/clinic-booking/actions/runs/50309087982)
  réussissent sur le même SHA ; cela ne prouve pas un déploiement Azure.
- #89 ajoute dix cas : pagination par défaut/maximale, propriété avant pagination,
  ordre stable, bornes invalides, séparation des quotas et appels anonymes.
- Les **92 tests de remédiation** ont été relancés après #79, avec la sonde Docker
  réelle activée (`RUN_SANDBOX_DOCKER_TESTS=1`) : tous réussissent.
- J'ai terminé les relectures demandées par Ali sur #49, #50 et #90 : #49 approuvée ;
  #50 attend la clarification du niveau de configuration de `ACR_NAME` ; #90 attend
  l'alignement du port de développement et la distinction des PR non intégrées.
  Ces corrections restent dans le périmètre d'Ali.
- #59 de Mohammed est approuvée après exécution locale de ses 90 tests. #60 attend
  la séparation entre observations historiques et état actuel de la remédiation.
- #74 reste une démonstration vulnérable en draft, à ne jamais fusionner dans main.
  #76 a reçu ma revue humaine du correctif ; elle reste en draft sur la branche
  de démonstration. Aucun merge automatique n'est autorisé.

Les observations et captures du 8 décembre ci-dessous restent datées. Les nombres
48 et les anciens états de revue décrivent cette exécution historique, pas main
au 18 décembre. Il reste à répéter personnellement l'oral et vérifier les supports
sur la machine de présentation ; un assistant ne peut pas attester cette répétition.

## 1. Bilan de livraison

| Attendu de mon rôle | Livraison et état réel |
|---|---|
| Remédiation v1 dépendances | Code intégré ; vraie démonstration NuGet #74 → #76 ; PR créée par le bot, checks verts |
| Remédiation v2 petits patchs C# | Module historique intégré et couvert par tests simulés ; pas de preuve de vraie génération LLM C# dans cette livraison ; le contrat CI courant est volontairement NuGet uniquement |
| Garde-fous | Simulation et limites, chemins interdits, artefact validé, proposition isolée et publication sans exécution du projet |
| Tests de sécurité RDV | 14 cas intégrés via #47 ; validation locale complète PostgreSQL : 48 réussis, aucun échec/ignoré |
| Dépendances demandées | #40–45 traitées (quatre mergées, deux fermées par le bot), puis #63 alignement Microsoft 10.0.15 relu et mergé |
| Revues Freddy | #51/#52 relues, défauts concurrence et session demandés puis validés, PR mergées |
| Revue #39 | Deux jobs et contrat d'artefact intégrés ; défaut trouvé en vraie démo, correction #75 approuvée et mergée le 18 décembre |
| Démonstration finale de mon module | Alerte réelle → Gemini → proposition → vraie PR #76 → CI/Security verts ; aucune fusion automatique |
| Preuves / rapport | Compte rendu ci-dessous, JSON de provenance, vraies captures et synthèse de tests |
| Soutenance | Sept slides HTML/PDF, script de cinq minutes, vingt questions et support vidéo muet |
| Ancienne démo #18 | Fermée sans merge et sans suppression de branche après obtention de la nouvelle preuve |

Les développements et supports de mon périmètre sont livrés en PR, avec validation
indépendante d'Ali sur #75, #77 et #89. La correction automatique #76 reste volontairement en draft pour un
humain ; elle ne doit pas être auto-mergée.

## 2. Preuve réelle, pas une simulation

### Démonstration source #74

[PR #74](https://github.com/securestack-team/clinic-booking/pull/74), branche
`demo/remediation-final-dec08`, créée depuis main après intégration de #39/#47/#73.
Projet isolé : `security/demo/dependency/RemediationFixture.csproj`, non référencé
par la solution API ni par les images. Pack et Publish sont explicitement refusés.
Un vrai restore .NET produit son lockfile ; aucun code applicatif du paquet n'est
exécuté et aucune fixture n'est déployée sur Azure.

- Paquet : Newtonsoft.Json **12.0.1**, advisory **CVE-2024-21907**.
- Trivy : sévérité **High**, CVSS **7,5**. La gate reste rouge avant correction.
- Gemini réellement utilisé : `gemini-3.5-flash-lite`, dix findings analysés sur
  le run de reprise. Pour cette dépendance : score **3,4**, finding `674d9e7c47c6`.
- La priorité IA faible ne rend pas le High acceptable : le run source échoue
  toujours sur Trivy. Aucun seuil n'a été assoupli.

### Défaut trouvé et corrigé

[Premier run 48178111438](https://github.com/securestack-team/clinic-booking/actions/runs/48178111438) :
le scanner échoue, le triage et la proposition réussissent, mais la publication
est ignorée. La condition du job hérite du `success()` implicite de la chaîne de
jobs, malgré la réussite explicite du producteur.

[PR #75](https://github.com/securestack-team/clinic-booking/pull/75) ajoute
`!cancelled()` à la condition, en conservant **toutes** les autres barrières :
producteur réussi, `ready=true`, même dépôt et refus d'une branche autofix.
Aucun droit ajouté, aucun build dans le job privilégié, aucun bypass de scanner.
La correction a été appliquée dans la branche de démo pour une vraie validation,
sans attendre ni simuler sa fusion dans main.

Référence de comportement : [GitHub, chaîne de jobs et conditions](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-jobs).

### Publication automatique observée

[Run source corrigé 48178914098](https://github.com/securestack-team/clinic-booking/actions/runs/48178914098),
head `479a52e0e890f5bb3a91075b745daf2d5b7a2186` :

1. Trivy rouge sur le paquet vulnérable.
2. Agent Gemini et tests de remédiation réussis.
3. `Remediation propose (no secrets)` réussi : un correctif dans l'artefact.
4. `Remediation publish (no project execution)` réussi : vraie PR créée par
   **github-actions**, pas par une commande manuelle de création de PR.

[PR corrective #76](https://github.com/securestack-team/clinic-booking/pull/76) :

- branche `autofix/674d9e7c47c6`, label `ai-autofix`, draft ;
- base **demo/remediation-final-dec08**, jamais main par substitution ;
- head `c4f8c20fb705c622216efdc2d9455ff0c23c76f3` ;
- exactement deux fichiers changent : projet et lockfile, **12.0.1 → 13.0.1** ;
- aucun workflow, fichier d'infrastructure ou autre paquet modifié par le bot.

### Les nouveaux checks

GitHub a créé les exécutions `pull_request` de #76 automatiquement, mais leur
exécution attendait une autorisation Actions. Cette autorisation a été donnée
avec l'endpoint d'approbation des runs. **Aucun workflow_dispatch manuel n'a été
utilisé.** Il s'agit donc d'un déclenchement événementiel observé avec une barrière
d'autorisation humaine, pas d'une chaîne entièrement sans intervention.

- [CI 48179423404](https://github.com/securestack-team/clinic-booking/actions/runs/48179423404) : **success**.
- [Security 48179423282](https://github.com/securestack-team/clinic-booking/actions/runs/48179423282) : **success**, Trivy vert.
- Les jobs de remédiation sont ignorés sur la branche autofix : pas de boucle.
- La PR reste à relire par Ali/Hajar, auxquels une revue a été demandée.

La preuve d'une PR réelle aboutie existe désormais. Elle ne prouve pas une
publication illimitée de patchs C#, npm ou de tous les cas de la démo globale #46.

## 3. Preuves archivées et reproduction

- [Observations JSON vérifiées](preuves/remediation-finale-2026-12-08.json) : runs,
  SHA, identifiant du finding, score, mode LLM, empreinte de proposition, auteur
  bot, diff borné et statuts. Aucun SARIF brut ou token n'est publié.
- [Captures réelles](captures/abdedaym-final/README.md), dont le défaut initial,
  le correctif, la publication réelle et le vert après correction.
- [Tests PostgreSQL](preuves/appointments-postgres-2026-12-08.txt) : 48 réussis,
  incluant les quatorze attaques et la concurrence. Base PostgreSQL 16 jetable,
  supprimée après le test ; ne constitue pas une preuve Azure PostgreSQL 17.
- [Détail des tests API](tests-securite.md) : menace → contrôle → test → attendu.
- [Contribution historique et technique](contribution-abdedaym-final.md) : à lire
  avec cet addendum qui remplace ses anciens blocages #39/#47/#73.

Pour rejouer la démo, utiliser [le protocole](demo/remediation-finale.md), les
versions et les SHA archivés. Une nouvelle exécution peut donner d'autres scores
LLM ou rencontrer un changement de fournisseur ; ne pas réécrire les observations
historiques pour les faire correspondre à un résultat attendu.

## 4. Supports pour comprendre et présenter

- [Sept slides en PDF](soutenance/abdedaym-slides.pdf).
- [Source HTML hors ligne](soutenance/abdedaym-slides.html).
- [Script oral de cinq minutes](soutenance/abdedaym-oral.md).
- [Vingt questions avec réponses](soutenance/abdedaym-questions.md).
- [Vidéo de secours muette](soutenance/abdedaym-preuves-secours.mp4) : montage
  légendé de vraies captures, pas un enregistrement de toute l'exécution ni une
  voix attribuée à Abdedaym. Voir [sa notice](soutenance/README.md).

Lire le code et répéter personnellement reste nécessaire : aucun assistant ne
peut remplacer cette compréhension pour la soutenance.

## 5. Limites et décisions qui restent à l'équipe

- Revue indépendante et fusion #75 ; l'expérimentation sur #74 ne suffit pas
  à déclarer main corrigé tant que cette fusion n'a pas eu lieu.
- Revue de cette livraison et de #76 ; jamais d'auto-approbation/auto-merge.
- Démo globale à cinq scénarios : responsabilité partagée avec Mohammed/Freddy.
  Cette preuve complète le scénario dépendance ; elle n'invente pas des détections
  SQL, BOLA volontaire ou secret qui n'auraient pas été obtenues dans leurs runs.
- Le contrat CI conservateur ne publie pas les patchs C# v2/npm/graphes complexes.
  Le code historique existe ; sa qualité avec un vrai modèle n'est pas validée ici.
- Azure, ZAP staging et monitoring restent les modules d'Ali/Hajar, pas une preuve
  fournie par cette démo locale/CI. Aucun coût Azure n'a été engagé par ce travail.
