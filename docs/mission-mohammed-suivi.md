# Suivi de mission — Mohammed, semaines 2 et 3

Date de référence : 8 décembre 2026. Base auditée : `227a17c6865243d74661ed24051afab40a63031d`.
Les résultats locaux, les observations GitHub et les validations encore nécessaires sont distingués.

## Liste de travail

- [x] Lire la mission et les consignes ; préserver `.gitleaks.toml` non suivi.
- [x] Examiner `main`, les branches et les PR existantes (#18, #39, #46–#52).
- [x] Archiver les métadonnées publiques et analyser les artefacts réels de démonstration.
- [x] Auditer les protections de l'agent et exécuter sa suite existante (81 tests).
- [x] Ajouter neuf tests et corriger les défauts vérifiés dans le seul module agent (90 tests, PR draft #59).
- [x] Vérifier l'état réel des cinq scénarios, les scores et la déduplication sans déployer la démo ; validation globale partielle.
- [x] Vérifier la remédiation en lecture seule (66 tests) et documenter les dépendances Abdedaym/Hajar.
- [x] Produire la matrice d'audit et l'index des treize preuves avec liens exacts ; captures graphiques à réaliser manuellement.
- [x] Rédiger la contribution académique et la validation expérimentale.
- [ ] Produire le Threat Model v2, les actifs, les frontières et les huit DFD Mermaid.
- [ ] Produire le registre STRIDE, les matrices initiale/résiduelle et la cartographie Tier 1/2.
- [ ] Préparer sept contenus de slides, le script oral, le secours et trente questions/réponses.
- [ ] Relire les livrables, valider les diagrammes et les liens, préparer des PR indépendantes.
- [ ] Rédiger le rapport final avec les critères encore non satisfaits.

## Dépendances constatées

- #46 : démo existante en draft ; ne jamais fusionner ni déployer.
- #39 : ouverte, demandes de corrections sur la séparation calcul/publication ; propriétaire Hajar avec Abdedaym.
- #49/#50 : infrastructure Container Apps et déploiement OIDC proposés, non intégrés dans `main` ; propriétaire Ali avec Hajar.
- Aucun contrôle externe n'est déclaré opérationnel sur la seule présence de code ou d'une capture historique.
