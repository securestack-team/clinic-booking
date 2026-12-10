# Fixtures de sécurité isolées — ne jamais fusionner la branche de démonstration

Ces sources ne sont pas incluses dans les images API/web. Le contrôleur vulnérable, la
configuration secrète et le paquet ancien ont été retirés du projet applicatif.

- `sql/` : bibliothèque de scan sans point d'entrée ; construit une commande SQL sans jamais l'exécuter. Exemple paramétré de comparaison dans la même classe.
- `dependency/` : projet NuGet indépendant, sans EF Design ; Newtonsoft.Json 12.0.1 sert exclusivement à la détection de CVE-2024-21907. Le graphe ne crée plus NU1605 dans l'application.
- `root/` : Dockerfile statique `scratch`, sans fichier copié, application ou port ; scanner uniquement, ne pas construire/déployer.
- `generate_secret.py` : fabrique à l'exécution un marqueur synthétique qui n'a jamais été émis par GitHub. Ne jamais commiter la valeur générée ni la transmettre au LLM.
- `semgrep.yml` : règle de flux HTTP→CommandText ajoutée aux règles habituelles, sans désactiver les autres scans.

Les projets de fixtures refusent `Publish` et `Pack` avec une erreur explicite. La PR
`vulnerable-demo` doit rester draft. Aucun déploiement Azure n'est autorisé depuis cette branche.
Les échecs attendus des scanners restent des échecs ; ils ne sont jamais utilisés pour
autoriser un merge ou une mise en production.
