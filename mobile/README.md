# Application mobile

Application Expo pour les patients : création de compte, connexion à l'API puis affichage des
rendez-vous. L'inscription publique crée toujours un compte patient. Les médecins ne créent pas
leur compte depuis l'application mobile : ils se connectent au site web avec un compte médecin
précréé par le seed local. L'access token est conservé dans `expo-secure-store`; il n'est jamais
écrit dans AsyncStorage.

## Configuration et lancement

Définir l'URL HTTPS publique de l'API avant le démarrage :

```sh
cd mobile
export EXPO_PUBLIC_API_URL=https://api.example.test
npm install
npm run typecheck
npm run test:session
npm start
```

Les tests de cycle de session vérifient qu'une réponse 401 tardive ne supprime pas un nouveau
jeton et que les écritures de déconnexion/connexion sont sérialisées.

La valeur `EXPO_PUBLIC_API_URL` est intégrée au client et doit donc rester publique. Ne placez
aucune clé ou mot de passe dans une variable `EXPO_PUBLIC_*`. Le client refuse les URL HTTP en
clair.

Pour un build EAS, configurez aussi `EXPO_PUBLIC_API_URL` comme variable en texte clair dans
l'environnement EAS `preview` ou `production` correspondant au profil. L'URL est une adresse
publique, pas un secret. Les profils `preview` et `production` sélectionnent explicitement ces
environnements dans `eas.json`.

Le tunnel Metro d'Expo sert le code de l'application; il ne fournit pas l'API. Il faut donc
configurer `EXPO_PUBLIC_API_URL` avec une URL HTTPS distincte de l'API. En local, un fichier
ignoré `mobile/.env.local` peut contenir cette variable pour que Expo l'intègre au bundle.

Pour se connecter au site web en tant que médecin en développement, ouvrir `/login` et utiliser
`doctor1@clinic.local` ou `doctor2@clinic.local`. Le mot de passe de ces comptes est la valeur
locale `SEED_DOCTOR_PASSWORD` du fichier `.env` à la racine du dépôt.

Pour produire un APK de test avec EAS Build, configurer le projet EAS puis lancer :

```sh
npx eas-cli build --platform android --profile preview
```

Le profil `preview` produit un APK interne, utilisable comme artefact pour un scan MobSF.
