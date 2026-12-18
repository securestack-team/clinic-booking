# Application mobile

Application Expo minimale : connexion à l'API puis affichage des rendez-vous du patient.
L'access token est conservé dans `expo-secure-store`; il n'est jamais écrit dans AsyncStorage.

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

Pour produire un APK de test avec EAS Build, configurer le projet EAS puis lancer :

```sh
npx eas-cli build --platform android --profile preview
```

Le profil `preview` produit un APK interne, utilisable comme artefact pour un scan MobSF.
