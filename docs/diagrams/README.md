# Diagrammes de sécurité

Les huit `.mmd` sont les sources ; les huit `.svg` sont des illustrations d'architecture générées depuis ces sources, pas des captures de preuve de déploiement. Les frontières/états sont expliqués dans [le Threat Model v2](../threat-model-v2.md).

Validation du 8 décembre 2026 : parseur Mermaid **11.12.0**, huit fichiers acceptés ; rendu de chaque source avec Mermaid 11.12.0 dans le Chrome local, piloté par Puppeteer Core 24.15.0. Thème neutral, `securityLevel: strict`, `htmlLabels: false`, Arial 16. Les outils temporaires sont installés dans `/tmp/clinic-mermaid-validation`, sans changement des dépendances du projet.

La première revue a conduit à passer cinq diagrammes détaillés en orientation verticale. La relecture indépendante a ensuite fait corriger l'échange OIDC/Entra et compléter les réponses API→clients et DB→requêtes. Les sources modifiées ont de nouveau passé parsing et rendu.

Pour reproduire une validation syntaxique avec Node 22, installer les dépendances dans un dossier temporaire puis lancer le script fourni :

```bash
npm install --prefix /tmp/clinic-mermaid-validation --ignore-scripts --no-audit --no-fund mermaid@11.12.0 jsdom@26.1.0
node docs/diagrams/check.mjs /tmp/clinic-mermaid-validation
```

Les SVG s'ouvrent dans un navigateur ou un éditeur vectoriel. Pour la soutenance, privilégier le DFD de contexte et un extrait lisible du DFD agent ; ne pas réduire un grand diagramme complet à une police illisible. Le [journal de validation](../preuves/threat-model-v2-validation.txt) identifie les huit sources et les contrôles de cohérence du registre.
