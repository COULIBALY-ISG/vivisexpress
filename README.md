# VIVIS Express

Livraison et mobilité urbaine

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Open your project in the [Lovable editor](https://lovable.dev) and keep building.

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: connect the project to GitHub and every change made in Lovable is committed straight to your repository.
- **Full ownership**: this code is yours. Push to your repository and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Supabase environment

Set these server variables in Lovable Cloud or in `.env`:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY`
- `LOVABLE_API_KEY` est utilisé par le serveur pour envoyer les notifications Firebase des comptes et des livreurs ; l’import du menu n’utilise aucun fournisseur IA.

## Notifications push persistantes

Le client actuel est une application web React/TanStack Start installable en PWA ; ce n’est pas un projet natif Flutter, React Native, Android ou iOS. L’envoi push passe par Firebase Cloud Messaging pour le Web. Les jetons d’appareil sont enregistrés dans `push_tokens`, les alertes de compte sont mises en file de façon transactionnelle dans `account_push_queue` et le curseur de lecture dans `notification_read_state`. Appliquez `supabase/migrations/20261206130000_persistent_account_push.sql` avant de déployer le code serveur.

Configurez ces secrets uniquement côté serveur dans l’environnement de déploiement :

- `LOVABLE_API_KEY`
- `FIREBASE_MESSAGING_API_KEY`
- `LOVABLE_CRON_SECRET`
- l’URL Supabase et la clé secrète/service role existante

Configurez ces valeurs publiques Firebase Web Push comme variables d’environnement au moment du build (le préfixe `VITE_` est volontaire) :

- `VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_APP_ID`
- `VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_WEB_API_KEY`
- `VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_PROJECT_ID`
- `VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_VAPID_KEY`

L’utilisateur doit activer les notifications depuis sa session et accepter la demande du navigateur/OS. Faites appeler chaque minute ces endpoints POST par une tâche planifiée avec l’en-tête `Authorization: Bearer <LOVABLE_CRON_SECRET>` :

- `/api/public/jobs/account-notifications` — relance les notifications persistantes des comptes
- `/api/public/jobs/driver-notifications` — relance la file de notifications des livreurs
- `/api/public/jobs/unaccepted-orders` — détecte les commandes sans livreur depuis plus de trois minutes, met leurs alertes en file et envoie les notifications dues

Pour le push Web sur iPhone/iPad, servez l’application en HTTPS et demandez à l’utilisateur de l’ajouter à l’écran d’accueil ; iOS/iPadOS prend en charge le Web Push des applications installées depuis la version 16.4. Les réglages du navigateur et du système contrôlent toujours le son, les bannières, l’écran verrouillé et le niveau d’interruption. Une PWA Web ne peut pas créer un canal natif Android, demander directement `POST_NOTIFICATIONS` ou activer des capacités Xcode ; le Web Push ne garantit pas un comportement identique lorsque l’application est arrêtée sur chaque appareil.

Si une application Android/iOS native est ajoutée, complétez ces réglages de plateforme :

- **Android :** ajoutez le `google-services.json` de l’application Firebase ; demandez `POST_NOTIFICATIONS` à l’exécution sous Android 13+ ; créez `urgent_alerts_channel` avant le premier envoi avec `IMPORTANCE_HIGH`/importance maximale, le son par défaut, la vibration et l’affichage public sur l’écran verrouillé ; définissez `com.google.firebase.messaging.default_notification_channel_id` à exactement `urgent_alerts_channel` dans `AndroidManifest.xml`.
- **iOS :** ajoutez le `GoogleService-Info.plist` de l’application Firebase à la cible iOS et téléversez une clé d’authentification APNs dans Firebase Console ; activez dans Xcode **Push Notifications**, **Background Modes → Remote notifications** et **Time Sensitive Notifications** ; demandez à l’application native les autorisations alerte, badge, son et interruption « time-sensitive ».

Les payloads serveur incluent déjà l’identifiant de canal Android correspondant, la haute priorité Android, la priorité APNs 10, une alerte explicite, le son par défaut et le niveau d’interruption « time-sensitive ». Aucun paquet npm supplémentaire n’est nécessaire ; le paquet `firebase` déjà installé fournit le Web Push.

Menu import can prefill categories and dishes from a local CSV file, or use a PDF/photo
as a reference while the restaurateur enters the menu manually. CSV and document
contents are not sent to an AI service. Apply the Supabase menu-import migrations
before using the feature. Imported dishes are saved without photos; restaurateurs can
add photos later from the catalog. Never expose server secrets through `VITE_*` variables.

Never expose `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY` to browser
code. The publishable key is safe for `VITE_SUPABASE_PUBLISHABLE_KEY`, while
service and secret keys must remain server-only.

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS
