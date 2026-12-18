# VIVIS — Architecture et guide de maintenance

## 1. Découpage actuel

### Interface

- src/routes/index.tsx centralise les vues et la sélection d’espace selon le rôle.
- src/routes/__root.tsx porte le document racine, les providers et les métadonnées générales.
- src/components regroupe les formulaires et modules métier : inscription client, profil, catalogue, import de menu, historique, factures, stock, paiement livreur, carte GPS, notifications, imprimante thermique et thèmes.
- src/components/ui fournit les éléments visuels réutilisables de Radix.
- src/styles.css contient les variables et variantes de thème ainsi que plusieurs styles applicatifs.

### Logique métier et serveur

- src/lib/vivis.ts : contrats TypeScript de rôles, commandes, paiements, prix formatés et statistiques.
- src/lib/access.functions.ts : authentification par code et fonctions d’accès.
- src/lib/customer-profile.functions.ts et driver-profiles.functions.ts : profils et champs d’identité.
- src/lib/restaurant.functions.ts : menu, commandes et opérations restaurateur.
- src/lib/orders.functions.ts : fonctions de commande et chargement des commandes.
- src/lib/admin-operations.functions.ts : actions d’administration.
- src/lib/inventory.functions.ts : produits, dépôts et stocks via fonctions serveur.
- src/lib/delivery-pricing.ts : types, zones locales par défaut, distance et calcul client indicatif.
- src/lib/menu-import-csv.ts et menu-import-document.ts : parseurs de menu locaux.
- src/lib/menu-import.server.ts : brouillons d’import côté serveur.
- src/lib/push.functions.ts, account-push.ts, driver-push.ts et firebase-messaging.server.ts : tokens, files et envoi FCM.
- src/lib/external-api.functions.ts et external-webhook-delivery.ts : configuration et livraison de webhooks externes.
- supabase/functions/external-order-webhook : porte d’entrée Edge API pour les commandes partenaires.
- supabase/migrations : schéma, contraintes, politiques, triggers et procédures métier.

## 2. Source de vérité et types

Les migrations SQL sont l’historique du schéma; les fonctions PostgreSQL sont essentielles car elles recalculent et valident les transitions métier. Les types générés du client peuvent être en retard sur les dernières migrations. Après une évolution de schéma, régénérer les types depuis le projet Supabase puis corriger les contrats TypeScript sans recopier les types à la main.

Ne pas éditer src/routeTree.gen.ts : il est généré. Respecter la convention TanStack Start documentée dans src/routes/README.md.

## 3. Ajouter une catégorie ou une spécialité de commerce

1. Modifier BUSINESS_CATEGORIES dans src/lib/business-categories.ts avec un identifiant stable, un libellé et des spécialités.
2. Vérifier les formulaires administrateur et le mapping de toRestaurantCategory vers la taxonomie RESTAURANT_CATEGORIES de src/lib/restaurant-categories.ts.
3. Contrôler l’affichage, les filtres, le profil d’établissement, la génération du code lié et la sérialisation Supabase; ajouter une migration uniquement si le schéma change.

Les identifiants persistés ne doivent pas être remplacés par les libellés français. Renommer un libellé n’est pas équivalent à renommer l’identifiant de base.

## 4. Ajouter un quartier ou changer les tarifs

1. Mettre à jour la liste et les valeurs de secours dans src/lib/delivery-pricing.ts lorsqu’elles sont nécessaires à l’interface.
2. Mettre à jour le formulaire de saisie de quartiers et, si l’application l’exige, une migration d’initialisation idempotente de delivery_zone_rates.
3. Modifier les tarifs en base par l’écran d’administration ou une migration autorisée. La base active, pas le montant de secours frontend, fait foi pour les nouvelles commandes.
4. Vérifier la normalisation des accents et espaces ainsi que la correspondance de quartier; tester les calculs base/distance/majoration.

Ne pas changer le calcul uniquement côté navigateur : la fonction SQL de création de commande doit appliquer la même règle et stocker la ventilation.

## 5. Maintenir l’import de menu

- Le parcours CSV est automatique/local et exige au minimum catégorie, plat et prix; description peut être facultative. Les séparateurs point-virgule, virgule ou tabulation sont détectés.
- Le PDF/photo sert de référence et est analysé localement par extraction de texte ou OCR. La reconnaissance peut nécessiter une correction humaine avant enregistrement; les erreurs de prix ou de catégories doivent rester visibles.
- La taille maximale est 20 Mio, le PDF 20 pages, avec maximum 20 catégories et 60 plats pour le parseur de document.
- Les plats importés n’ont pas de photo générée. Ajouter des images depuis l’éditeur de menu après import.
- La persistance s’effectue dans les fonctions serveur; ne pas transformer le dialogue en écriture directe Supabase.
- Le flux de brouillon /api/menu/import existe séparément; vérifier s’il est relié à l’interface avant de le modifier.

Aucune clé OpenAI n’est utilisée par l’import actuel. Toute future intégration IA doit être une modification explicite, documentée, sécurisée côté serveur et assortie d’un contrôle du transfert de données.

## 6. Maintenir les notifications

1. Configurer les variables Firebase publiques VITE_FIREBASE_APP_ID, VITE_FIREBASE_API_KEY, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_VAPID_KEY pour l’environnement.
2. Stocker FIREBASE_SERVICE_ACCOUNT_JSON côté serveur uniquement et vérifier que son projet correspond au projet web Firebase.
3. Servir public/firebase-messaging-sw.js depuis la racine, utiliser HTTPS en production et demander l’autorisation utilisateur seulement depuis une action explicite.
4. Configurer PUSH_CRON_SECRET dans l’application et dans le planificateur GitHub Actions; garder le secret de rotation précédent seulement pendant la période de transition.
5. Surveiller les files driver_push_queue et account_push_queue, les tentatives et les tokens invalides.

Ce projet utilise FCM HTTP v1, pas un serveur VAPID maison. Les notifications peuvent échouer si les permissions sont refusées, l’appareil ne prend pas Firebase Messaging en charge ou les secrets Firebase ne sont pas valides.

## 7. Schéma, sécurité et déploiement

- Appliquer les migrations dans l’ordre sur un environnement de validation avant production.
- Les migrations créent des fonctions SECURITY DEFINER / politiques privilégiées : examiner leurs droits, search_path, vérifications de rôle et limites de données.
- RLS est activée; les fonctions utilisant la clé de service doivent faire l’autorisation dans leur propre logique.
- Pour les commandes, conserver kind, client_request_key, les snapshots de prix, les procédures de transition et l’archivage.
- Ne pas supprimer commandes, factures, reversements ou événements pour nettoyer des écrans. Filtrer les actifs et archiver les terminaux.
- Configurer Vercel pour le preset Nitro Vercel et injecter les secrets serveur; ne jamais préfixer une clé privée par VITE_.
- Déployer la Supabase Edge Function external-order-webhook séparément du build Vercel.
- Vérifier le workflow planifié des notifications et les URL de callback du système externe après tout changement de route.
- La configuration Capacitor charge l’app publiée depuis Vercel; les changements web requièrent toujours le déploiement web pour être visibles dans la WebView.

## 8. Séquence de publication recommandée

1. Relire le diff, conserver les fichiers de configuration et migrations propres à l’environnement.
2. Appliquer d’abord les migrations de base et vérifier les fonctions/RLS en environnement de validation.
3. Déployer les fonctions Edge Supabase quand elles changent.
4. Configurer les variables d’environnement Vercel/Firebase et vérifier les appels serveur.
5. Construire l’application, consulter les journaux serveur et valider les flux commerce, client, livreur, stock et notification.
6. Déployer le build web et surveiller les erreurs/logs. Ne pas réécrire l’historique git partagé avec Lovable.
