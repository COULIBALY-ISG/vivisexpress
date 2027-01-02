# VIVIS — Technical Requirements Document

## 1. Stack réellement déclarée

| Couche | Technologie présente |
| --- | --- |
| Langage | TypeScript |
| Interface | React 19 |
| Routage et rendu serveur | TanStack Start / TanStack Router, routes basées sur les fichiers |
| Compilation | Vite 8 et configuration Lovable TanStack |
| Styles | Tailwind CSS 4, feuilles CSS et variables de thème |
| Composants | Radix UI et composants locaux |
| Données et authentification | Supabase JS, Supabase Auth, PostgreSQL et migrations SQL |
| Déploiement web | Nitro avec preset Vercel |
| Notifications web | Firebase Cloud Messaging HTTP v1 |
| Documents menu | Parsing CSV, PDF.js et Tesseract.js côté navigateur |
| Application mobile | Capacitor Android; la configuration charge https://vivisexpress.com en WebView |

Les dépendances exactes évoluent avec package-lock.json. Les versions déclarées au moment de cette analyse sont React 19.2, Vite 8.1 et TanStack Start 1.168.60.

## 2. Architecture de dossiers

- src/routes/__root.tsx : enveloppe de l’application et racine TanStack.
- src/routes/index.tsx : écran principal et espaces multi-rôles.
- src/routes/legal.tsx et src/routes/suppression-compte.tsx : documents légaux et demande de suppression/anonymisation.
- src/routes/api : routes serveur TanStack, notamment import menu et tâches d’envoi/reprise des notifications.
- src/components : écrans et composants du profil, panier, historique, menu, import, factures, GPS, portefeuille, notifications, thèmes et UI.
- src/lib : contrats métier, fonctions serveur, sécurité, tarifs, authentification, notifications, import et utilitaires.
- src/integrations/supabase : client et types générés Supabase.
- supabase/migrations : source de vérité versionnée du schéma et des procédures PostgreSQL.
- supabase/functions/external-order-webhook : réception des commandes d’API externes.
- public/firebase-messaging-sw.js : service worker de notifications Firebase.
- drizzle/schema.ts : fichier auto-généré laissé vide; il ne constitue pas la source active du schéma.
- capacitor.config.ts : application mobile configurée pour ouvrir https://vivisexpress.com.

Les routes API présentes incluent /api/menu/import et /api/public/jobs/account-notifications, /api/public/jobs/driver-notifications et /api/public/jobs/unaccepted-orders. Le webhook partenaire externe est une Supabase Edge Function, distincte des routes TanStack.

## 3. Variables d’environnement

Le modèle de noms est .env.example. Ne copiez jamais de valeur secrète dans le dépôt ou dans une variable VITE_*.

| Variable | Exposition et usage |
| --- | --- |
| SUPABASE_URL | URL Supabase côté serveur. |
| SUPABASE_PUBLISHABLE_KEY | Clé publiable côté serveur; l’équivalent navigateur est VITE_SUPABASE_PUBLISHABLE_KEY. |
| SUPABASE_SECRET_KEY | Clé secrète Supabase, serveur seulement. |
| SUPABASE_SERVICE_ROLE_KEY | Ancienne alternative acceptée au code serveur; serveur seulement. |
| VITE_SUPABASE_URL | URL utilisée par le client navigateur. |
| VITE_SUPABASE_PUBLISHABLE_KEY | Clé publique exposée au navigateur. |
| SUPABASE_JWKS_URL | Présente dans .env.example; aucune utilisation n’a été trouvée dans le code examiné. |
| ACCESS_CODE_PEPPER | Clé aléatoire serveur utilisée pour l’audit d’authentification; garder secrète. |
| ACCESS_CODE_ENCRYPTION_KEY | Clé serveur AES-256-GCM utilisée pour chiffrer les codes d’accès consultables par l’admin; garder une sauvegarde secrète et durable. |
| ADMIN_AUTH_USER_IDS | Liste séparée par des virgules des UUID Supabase Auth autorisés pour l’administration; chaque compte est protégé par TOTP. |
| FIREBASE_SERVICE_ACCOUNT_JSON | JSON de compte de service Firebase, serveur uniquement pour signer le JWT OAuth et envoyer par FCM. |
| PUSH_CRON_SECRET | Secret d’authentification des appels planifiés de reprise des notifications. |
| PUSH_CRON_SECRET_PREVIOUS | Secret précédent accepté pour rotation sans interruption. |
| VITE_FIREBASE_APP_ID | Configuration publique Firebase Web. |
| VITE_FIREBASE_API_KEY | Configuration publique Firebase Web. |
| VITE_FIREBASE_PROJECT_ID | Identifiant du projet Firebase Web. |
| VITE_FIREBASE_VAPID_KEY | Clé publique Web Push remise à Firebase getToken. |

Il n’existe pas de OPENAI_API_KEY dans le modèle d’environnement et aucun appel OpenAI n’a été trouvé. L’application n’utilise pas de paire VAPID publique/privée auto-hébergée : le navigateur s’enregistre auprès de Firebase et le serveur envoie avec les identifiants de service FCM. Le champ VITE_FIREBASE_VAPID_KEY est public; FIREBASE_SERVICE_ACCOUNT_JSON est privé.

La configuration Vite charge les variables locales serveur pour le développement, sans écraser les valeurs déjà injectées par l’hébergeur. Le runtime Vercel doit être défini dans le projet d’hébergement; package.json ne fixe pas à lui seul une version Node.

## 4. Commandes locales

Prérequis : Node.js compatible avec les versions de dépendances du projet et npm.

~~~sh
npm ci
npm run dev
npm run lint
npm test
npm run build
npm run preview
~~~

Le preview nécessite un build préalable. Les tests présents utilisent Vitest. Cette documentation n’exécute ni tests ni migrations.

## 5. Import des menus : limites techniques à connaître

MenuImportDialog appelle parseMenuDocument dans le navigateur puis importRestaurantMenu. Le CSV est analysé localement. Un PDF est d’abord lu par PDF.js; une image ou un PDF scanné peut utiliser Tesseract.js en français/anglais. La taille maximale du fichier est de 20 Mio, la limite PDF de 20 pages, avec un maximum d’environ 20 catégories et 60 plats par import.

Le fichier ou son contenu n’est pas transmis à une IA. Le parseur extrait des noms, catégories et prix; il n’ajoute pas automatiquement des photos aux plats. Après validation, l’enregistrement est effectué par une fonction serveur vérifiée.

Une route de brouillon séparée existe dans /api/menu/import et menu-import.server.ts. Elle utilise menu_import_drafts avec les actions de préparation/publication/annulation et une expiration de brouillon. Le dialogue principal actuellement observé appelle directement importRestaurantMenu : ne pas supposer que le parcours de brouillon est son mécanisme actif.

## 6. Notifications et rafraîchissement

Le client utilise Firebase Messaging et le service worker public. L’utilisateur doit activer les notifications à partir d’un clic et autoriser le navigateur. Les tokens sont rattachés au compte via les fonctions serveur.

Le serveur signe un JWT RS256 avec FIREBASE_SERVICE_ACCOUNT_JSON, échange ce JWT contre un jeton OAuth Google à durée limitée, puis appelle l’API FCM HTTP v1. Les files driver_push_queue et account_push_queue conservent des notifications à reprendre. Un workflow GitHub Actions appelle les endpoints de tâches à intervalle régulier, avec un secret de cron serveur.

Les vues de commande sont actualisées par intervalles de quelques secondes à quelques dizaines de secondes selon la vue. Aucun abonnement Supabase postgres_changes n’a été trouvé dans src. Une notification push et un rafraîchissement d’interface sont deux mécanismes indépendants.

## 7. Déploiement

Vite configure Nitro avec preset vercel. Les routes serveur sont donc incluses dans le build côté serveur Vercel. Les Edge Functions Supabase doivent être déployées sur Supabase séparément. Les migrations PostgreSQL doivent être appliquées avant d’utiliser les tables, colonnes et fonctions RPC correspondantes.

Avant une mise en production, confirmer dans Vercel les variables serveur et publiques, le runtime, la branche et le build; dans Supabase, vérifier les migrations, les fonctions Edge, les politiques, le stockage et les paramètres régionaux; dans Firebase, valider les identifiants Web, le service worker et le compte de service.
