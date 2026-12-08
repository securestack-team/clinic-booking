# Démonstration finale de remédiation — protocole Abdedaym / Mohammed

> Le protocole a maintenant été exécuté pour la dépendance NuGet : voir
> [la preuve finale #74 → #76](../cloture-abdedaym.md). Les préconditions bloquantes
> décrites à sa rédaction sont conservées ici comme historique.

Préparé le 8 décembre 2026. **Protocole à exécuter, pas compte rendu de réussite.**
Aucune faille volontaire ne doit atteindre main, Azure ou des données réelles.

## Préconditions qui bloquent actuellement

- #39 doit être approuvée et fusionnée via une identité ayant le droit workflow.
  Le bootstrap refuse volontairement la publication tant que exchange.py manque
  de la base approuvée ; ne pas retirer cette protection.
- Hajar/Ali doivent fournir une identité de publication minimale adaptée aux PR et
  à la relance des checks. Vérifier les réglages GitHub ; ne pas stocker un token
  personnel large pour contourner un problème de permissions.
- #47 doit être relue par un autre membre. L'API réelle et ses tests sont la base
  saine ; ne pas mélanger un build .NET cassé et une preuve de refus BOLA.

## Choix de la dépendance avec Mohammed

La branche vulnerable-demo #46 existe déjà. La relire avant de la modifier et
coordonner l'exemple avec Mohammed ; ne pas réécrire sa branche sans son accord.
Si elle ne permet pas de finir la démo (restore cassé ou mauvais graphe), préparer
une petite branche demo séparée depuis main, avec une PR draft explicitement
« do not merge ».

Le contrat CI v1 attend un vrai packages.lock.json suivi et un .csproj voisin.
Choisir un paquet dont la vulnérabilité est réellement détectée par Trivy, dont la
version corrigée existe et dont la montée ne change pas le graphe transitif.
L'exemple historique Newtonsoft.Json 12.0.1 → 13.0.1 est une piste à vérifier avec
restore et scan actuels, pas une garantie de prise en charge. Limiter l'exemple à
un projet de démonstration isolé, jamais référencé par l'API de production.

Utiliser un SDK .NET 10, exécuter restore --use-lock-file pour produire un lockfile
réel, lire le diff et ne suivre que le manifeste et son lockfile. Ne pas fabriquer
un contentHash ou un triage pour faire croire à une détection réelle.

## Parcours à observer

1. Garder le SHA de départ sain et celui de la PR draft de démonstration.
2. Attendre le vrai scan : advisory, paquet, fichier, version installée/corrigée,
   sévérité et gate rouge. Un restore cassé avant le scanner ne remplace pas cela.
3. Télécharger l'artefact triage du même run, sans le commiter brut ; vérifier que
   le finding dépendance a un id, le bon fichier et la version corrigée.
4. Vérifier remediation-propose : module de base approuvée, aucune clé/token,
   tools Docker isolés, proposition et patch liés au head SHA.
5. Vérifier remediation-open-pr : nouveau runner, provenance et contenu validés,
   aucun restore/build du projet, publication d'une branche autofix et PR draft.
6. Vérifier la destination : la PR corrective cible la branche de démonstration,
   jamais main par substitution. Son diff ne contient que les fichiers autorisés.
7. Vérifier que les checks de la PR corrective sont réellement lancés et verts.
   Noter comment ils ont été déclenchés ; un lancement manuel n'est pas une preuve
   de déclenchement automatique. Aucune approbation ou fusion automatique.
8. Faire relire le correctif par une autre personne. Une fusion de correctif dans
   la branche de démonstration n'autorise jamais la fusion de cette démo dans main.
9. Conserver les preuves avant de fermer l'ancienne démo #18 si elle est remplacée.

## Preuves à conserver

| Preuve | Contenu minimal |
|---|---|
| Détection | Run/SHA, outil, advisory, paquet/version, gate rouge |
| Triage | Run/SHA, finding id, risque, recommandation, mode LLM ou dégradé |
| Proposition | Deux jobs et permissions, métadonnées du patch, logs sans secret |
| PR corrective | URL réelle, base/head, diff manifest/lockfile, label ai-autofix |
| Nouvelle CI | Liens CI/Security et SHA du correctif, résultat du scan après correction |
| Décision humaine | Revue explicite et absence de merge automatique |

Captures conseillées : docs/captures/autofix-01-pr.png, autofix-02-diff.png,
autofix-03-pipeline.png, autofix-04-synthese.png. Ne créer ces fichiers que depuis
les véritables écrans. Les rapports bruts peuvent contenir du contexte sensible :
conserver uniquement des extraits relus/masqués dans le dépôt public.

## Si cela échoue

Noter le run, le SHA, l'étape et l'erreur exacte. Exemples : bootstrap absent,
403 à la création de PR, lockfile sans paquet ciblé, graphe transitif modifié,
head devenu obsolète, checks non déclenchés. Lire aussi le rapport du programme :
un exit code 0 historique ne prouvait pas que toutes les corrections étaient opened.

Si le blocage dure deux heures, communiquer le message exact dans le groupe. Ne
pas augmenter les permissions globalement, contourner les protections ou envoyer
une vraie clé à l'IA pour obtenir une capture. Les patchs C#/npm non couverts par
le contrat de publication courant restent des corrections humaines.

## Critère d'acceptation

Une vraie alerte génère une vraie PR limitée, ses contrôles se relancent réellement
et un humain la valide. Les 92 tests du module, les mocks GitHub ou une proposition
locale seuls ne suffisent pas à cocher ce critère.
