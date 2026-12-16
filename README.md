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
- Les notifications push sont envoyées directement par Firebase Cloud Messaging HTTP v1 ; l’import du menu n’utilise aucun fournisseur IA.

## Interconnexion API des restaurants

Appliquez `supabase/migrations/20261213100000_external_api_deliveries.sql`, puis déployez la fonction Supabase avec `supabase functions deploy external-order-webhook`. L’URL de réception est affichée dans l’espace Administrateur → Commerces → fiche du partenaire.

L’API est destinée aux échanges serveur-à-serveur : ne placez jamais la clé `vivis_live_kgo_…` dans le JavaScript ou l’application mobile du partenaire. Envoyez-la dans `x-api-key`. VIVIS ne conserve que son empreinte SHA-256 ; la clé n’est montrée qu’à sa création ou à sa régénération.

`POST /functions/v1/external-order-webhook` enregistre une commande entrante dans l’espace du restaurant. Celui-ci l’accepte et la prépare comme les commandes de l’application avant la remise aux livreurs :

```json
{
  "external_order_ref": "CELO-2026-089",
  "customer_name": "Kouassi Jean",
  "customer_phone": "+2250700000000",
  "delivery_neighborhood": "Koko",
  "delivery_address_details": "Près de la pharmacie",
  "items": [{ "name": "Menu Grillade + Boisson", "quantity": 2, "unit_price": 3500 }],
  "items_total_fcfa": 7000,
  "payment_status": "paid_mobile_money",
  "payment_method": "Wave"
}
```

La référence externe est idempotente par commerce. VIVIS recalcule le total des lignes et les frais à partir du tarif actif du quartier, de la majoration nocturne et de la majoration d’accès enregistrées. Comme cette API ne collecte pas la position GPS du client, les frais au kilomètre ne sont pas appliqués. Une commande dont le restaurant est inactif/fermé ou dont le quartier n’a pas de tarif actif est refusée. Le mode `auto` alerte les livreurs disponibles lorsque le restaurant marque la commande prête ; `manual` la laisse dans la file d’attribution admin sans notification aux livreurs.

Les changements de statut (`accepted`, `driver_assigned`, `picked_up`, `delivered`, `cancelled`) sont mis en file durablement. La facture client est générée à l’acceptation ; la facture de prestation VIVIS est générée à la livraison. Le job authentifié `/api/public/jobs/account-notifications` transmet les événements avec reprise automatique. Le webhook reçoit `x-vivis-event-id`, `x-vivis-event-type` et `x-vivis-signature`; la signature est `sha256=` suivi du HMAC-SHA256 du corps JSON brut, avec comme secret les octets du SHA-256 de la clé API du commerce. Les redirections et les destinations HTTPS résolvant vers des adresses réseau privées sont refusées.

## Notifications push persistantes

Le client actuel est une application web React/TanStack Start installable en PWA ; ce n’est pas un projet natif Flutter, React Native, Android ou iOS. L’envoi push passe par Firebase Cloud Messaging pour le Web. Les jetons d’appareil sont enregistrés dans `push_tokens`, les alertes de compte sont mises en file de façon transactionnelle dans `account_push_queue` et le curseur de lecture dans `notification_read_state`. Appliquez `supabase/migrations/20261206130000_persistent_account_push.sql` avant de déployer le code serveur.

Configurez ces secrets uniquement côté serveur dans l’environnement de déploiement :

- `FIREBASE_SERVICE_ACCOUNT_JSON` — JSON minifié d’un compte de service Firebase autorisé à envoyer des messages FCM. Attribuez-lui le rôle Firebase Cloud Messaging API Admin ; ne placez jamais cette clé dans une variable `VITE_*` ni dans Git.
- `PUSH_CRON_SECRET` — secret aléatoire identique dans Vercel Production et dans les secrets GitHub Actions du dépôt (`Settings → Secrets and variables → Actions`).
- `PUSH_CRON_SECRET_PREVIOUS` — facultatif, pour faire tourner le secret sans interrompre une tâche planifiée déjà configurée.
- l’URL Supabase et la clé secrète/service role existante

Configurez ces valeurs publiques Firebase Web Push comme variables d’environnement au moment du build (le préfixe `VITE_` est volontaire) :

- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_VAPID_KEY`

L’utilisateur doit activer les notifications depuis sa session et accepter la demande du navigateur/OS. Le workflow `.github/workflows/push-notification-retries.yml` appelle ces endpoints POST toutes les cinq minutes avec l’en-tête `Authorization: Bearer <PUSH_CRON_SECRET>`. Il traite les commandes sans livreur puis relance les files clients et livreurs. Le plan Vercel Hobby ne permet pas des Cron Vercel plus fréquents qu’une fois par jour, d’où l’usage de GitHub Actions pour ce rythme.

- `/api/public/jobs/account-notifications` — relance les notifications persistantes des comptes et les webhooks de statut des commandes externes
- `/api/public/jobs/driver-notifications` — relance la file de notifications des livreurs
- `/api/public/jobs/unaccepted-orders` — détecte les commandes sans livreur depuis plus de trois minutes, met leurs alertes en file et envoie les notifications dues

Pour le push Web sur iPhone/iPad, servez l’application en HTTPS et demandez à l’utilisateur de l’ajouter à l’écran d’accueil ; iOS/iPadOS prend en charge le Web Push des applications installées depuis la version 16.4. Les réglages du navigateur et du système contrôlent toujours le son, les bannières, l’écran verrouillé et le niveau d’interruption. Une PWA Web ne peut pas créer un canal natif Android, demander directement `POST_NOTIFICATIONS` ou activer des capacités Xcode ; le Web Push ne garantit pas un comportement identique lorsque l’application est arrêtée sur chaque appareil.

Si une application Android/iOS native est ajoutée, complétez ces réglages de plateforme :

- **Android :** ajoutez le `google-services.json` de l’application Firebase ; demandez `POST_NOTIFICATIONS` à l’exécution sous Android 13+ ; créez `urgent_alerts_channel` avant le premier envoi avec `IMPORTANCE_HIGH`/importance maximale, le son par défaut, la vibration et l’affichage public sur l’écran verrouillé ; définissez `com.google.firebase.messaging.default_notification_channel_id` à exactement `urgent_alerts_channel` dans `AndroidManifest.xml`.
- **iOS :** ajoutez le `GoogleService-Info.plist` de l’application Firebase à la cible iOS et téléversez une clé d’authentification APNs dans Firebase Console ; activez dans Xcode **Push Notifications**, **Background Modes → Remote notifications** et **Time Sensitive Notifications** ; demandez à l’application native les autorisations alerte, badge, son et interruption « time-sensitive ».

Les payloads serveur incluent déjà l’identifiant de canal Android correspondant, la haute priorité Android, la priorité APNs 10, une alerte explicite, le son par défaut et le niveau d’interruption « time-sensitive ». L’application signe côté serveur un JWT avec `FIREBASE_SERVICE_ACCOUNT_JSON`, échange ce JWT contre un jeton OAuth de courte durée, puis appelle directement l’API FCM HTTP v1. Aucun secret d’envoi n’est envoyé au navigateur.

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
