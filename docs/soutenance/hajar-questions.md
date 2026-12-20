# Questions probables du jury : Hajar ELASRI

## 1. Quelle différence entre SAST et DAST ?
Le SAST lit le code sans l'exécuter (CodeQL, Semgrep). Le DAST attaque l'application en marche (ZAP).
Le premier montre la ligne fautive ; le second voit les erreurs de configuration à l'exécution.

## 2. Pourquoi CodeQL et Semgrep ensemble ?
CodeQL suit le trajet d'une donnée dans le programme. Semgrep compare le code à des motifs, plus vite
et sur plus de types de fichiers, comme `nginx.conf`. Ils ne trouvent pas les mêmes choses.

## 3. Qu'est-ce que SARIF ?
Un format JSON standard pour les résultats d'analyse. GitHub l'affiche dans l'onglet Security, et
l'agent IA peut lire tous les outils de la même façon.

## 4. Comment fonctionne la quality gate ?
Un scanner qui trouve un problème grave rend un code d'erreur, donc le job échoue. Le ruleset de `main`
refuse le merge si un check obligatoire échoue. Il faut les deux : le job rouge **et** le check obligatoire.

## 5. Quels checks sont obligatoires aujourd'hui ?
Gitleaks, Trivy, CodeQL (actions, C#, JS/TS) et le build .NET avec ses tests. Après la PR #93, il faudra
ajouter les nouveaux checks au ruleset.

## 6. L'IA peut-elle débloquer un merge ?
Non. Elle aide à prioriser. Sur la démo #74, la CVE valait 3,4/10 pour l'agent mais restait High pour
Trivy, et la pipeline est restée rouge.

## 7. Pourquoi épingler les actions par SHA ?
Un tag comme `v4` peut être déplacé vers un autre code si le dépôt est compromis. Un SHA désigne un
contenu fixe. Dependabot propose ensuite les mises à jour, relues dans une PR.

## 8. Pourquoi éviter `pull_request_target` ?
Cet événement donne accès aux secrets du dépôt. Si on y exécute le code d'une PR, un inconnu peut les
voler. Nous utilisons `pull_request`.

## 9. Pourquoi l'agent IA utilise-t-il deux checkouts ?
Le premier récupère l'agent depuis la base approuvée : c'est lui qui s'exécute. Le second récupère le
code de la PR comme simple donnée à lire.

## 10. Que fait `sarif_gate.py` ? (PR #93)
Il lit un rapport SARIF, ignore les exceptions justifiées dans le code et échoue s'il reste un finding
au niveau choisi. Un rapport absent ou illisible échoue aussi, pour éviter un faux vert.

## 11. Pourquoi accepter des exceptions Checkov ?
Elles sont écrites dans Terraform avec leur raison. Par exemple, le Private Link du registre exige une
offre Premium, hors du budget étudiant. C'est un risque accepté et visible, pas une alerte cachée.

## 12. Comment gérez-vous les faux positifs ?
On les analyse, puis on les justifie dans le code, au plus près de la ligne. On ne désactive pas le scanner.

## 13. La sécurité ralentit-elle l'équipe ?
On attend environ trois minutes par PR. Les jobs tournent en parallèle : 6 min 30 de travail pour
3 min 06 d'attente. Pour accélérer, il faudrait d'abord réduire CodeQL C#.

## 14. Que se passe-t-il si un secret est poussé ?
Le hook local, la push protection et Gitleaks forment trois barrières. Si le secret passe, il faut le
**révoquer** : l'effacer du code ne suffit pas, car il reste dans l'historique Git.

## 15. Avez-vous déployé sur Azure ?
Le workflow est écrit, avec une connexion OIDC sans mot de passe stocké. Il est ignoré tant que les
variables Azure ne sont pas configurées. Je ne présente donc aucune preuve de staging.

## 16. Avez-vous utilisé l'IA pour écrire la pipeline ?
Réponds honnêtement. Les PR récentes indiquent l'aide de Claude. L'important est de montrer que tu as
relu, testé et compris : explique un job ligne par ligne.

## 17. Le site web tournait-il en root ?
Non. L'image `nginx-unprivileged` utilise déjà un compte non-root, mais le Dockerfile ne le déclarait
pas. Trivy lit le Dockerfile, pas l'image : il a donc demandé de l'écrire. Le choix est maintenant explicite.

## 18. Que feriez-vous avec plus de temps ?
Scanner les images Docker sur chaque PR, lancer ZAP sur le staging, intégrer MobSF, puis produire un
SBOM et signer les images.
