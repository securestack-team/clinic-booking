# Captures réelles — livraison finale Abdedaym

Captures navigateur du 8 décembre 2026, sans session de secrets ni valeur sensible.
Le mot capture désigne un écran réellement affiché, pas une illustration du résultat prévu.

| Fichier | Source et interprétation |
|---|---|
| 01-tests-api-verts.png | CI 48175146435, tests RDV de #47 verts ; la validation PostgreSQL complète est dans le fichier texte distinct |
| 02-detection-et-proposition.png | Security 48178111438 : Trivy rouge, proposition verte, publication ignorée avant correction de la condition |
| 03-correctif-integration.png | Diff de #75 : fonction de statut ajoutée, autres barrières conservées |
| 04-pr-corrective-reelle.png | #76 créée par github-actions, draft et demande de revue humaine |
| 05-checks-correctif-verts.png | Security 48179423282, après montée à 13.0.1 ; Trivy et scanners verts |
| 06-triage-gemini-reel.png | Commentaire du bot sur #74, vrai appel Gemini ; score faible ne contourne pas la gate High |
| 07-publication-actions-reussie.png | Security 48178914098 : gate source rouge mais proposition et publication réussies |

Les ID de runs, SHA et décisions sont aussi dans
[le registre de provenance](../../preuves/remediation-finale-2026-12-08.json).
Les captions vidéo donnent l'interprétation ; elles ne modifient pas les captures.
Ne pas présenter les images comme une session de déploiement Azure.
