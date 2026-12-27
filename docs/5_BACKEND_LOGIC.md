# VIVIS — Base de données et logique métier

## 1. Source de vérité

Le schéma de production est défini par les migrations ordonnées de supabase/migrations. src/integrations/supabase/types.ts est un instantané généré et n’inclut pas encore toutes les tables les plus récentes; les migrations après sa génération ajoutent notamment les réglages FNE, les consentements, les factures et les fonctions d’API externe. Vérifier le schéma réellement appliqué à Supabase avant de conclure qu’une migration est active.

Il n’existe pas de table métier profiles/users dans le schéma observé. L’identité d’authentification client se trouve dans Supabase Auth; la relation métier et les codes/rôles sont dans access_codes; les informations d’établissement sont dans restaurants.

## 2. Index des tables et colonnes

Les colonnes ci-dessous correspondent aux Row types actuellement générés lorsqu’ils sont présents, complétés par les colonnes exactes introduites dans les migrations ultérieures. Les vues, index, contraintes, triggers et fonctions RPC sont aussi une partie du schéma, mais ne sont pas des tables.

### Comptes, identité et adresses

| Table | Colonnes |
| --- | --- |
| access_codes | account_email, account_phone, active, auth_user_id, available, code, created_at, customer_profile_photo_path, driver_birth_date, driver_affiliation, driver_emergency_name, driver_emergency_phone, driver_identity_document_path, driver_identity_expires_at, driver_identity_number, driver_identity_type, driver_legal_name, driver_license_category, driver_license_document_path, driver_license_expires_at, driver_license_number, driver_nationality, driver_phone, driver_profile_photo_path, driver_payment_frequency, driver_payment_method, driver_payment_other_label, driver_vehicle_registration, driver_vehicle_model, driver_vehicle_type, name, postal_address, restaurant_id, business_category, business_specialty, business_name, manager_name, role, legal_terms_version, legal_privacy_version, legal_consent_at, marketing_opt_in, account_deletion_requested_at |
| customer_delivery_locations | address, client_code, lat, lng, updated_at |
| access_code_counters | code_year, last_number |
| legal_consent_events | id, access_code, auth_user_id, account_role, terms_version, privacy_version, marketing_opt_in, accepted_at, source |
| account_deletion_requests | id, account_code, auth_user_id, account_role, status, requested_at, completed_at |

### Commerces, menus, produits et stocks

| Table | Colonnes |
| --- | --- |
| restaurants | adresse, api_dispatch_mode, api_integration_enabled, api_key_hash, api_key_prefix, api_webhook_url, categorie_restaurant, created_at, description, horaires, id, invoice_code, latitude, logo_url, longitude, mobile_money_fournisseur, mobile_money_numero, mode_reversement, nom, postal_address, ouvert, partenaire, quartier, repere, business_category, business_specialty, business_name, manager_name, statut, taux_commission_bps, telephone, updated_at |
| menu_categories | actif, created_at, id, nom, ordre, restaurant_id |
| plats | categorie_id, archived_at, created_at, description, disponible, id, ingredients, nom, photo_url, portion, prix, prix_promo, promotion_debut, promotion_fin, mis_en_avant, restaurant_id, temps_preparation, updated_at |
| plat_options | actif, id, nom, ordre, plat_id, prix_additionnel, type |
| catalog_products | created_at, id, name, price, unit |
| depot_stock | depot_id, product_id, quantity, updated_at |
| supplier_stock_events | created_at, depot_id, event_type, id, previous_quantity, product_id, quantity |
| support_settings | id, updated_at, updated_by, whatsapp_enabled, whatsapp_greeting, whatsapp_number |
| thermal_printer_settings | auto_print, id, paper_width, restaurant_id, scope_type, updated_at, updated_by_role |

Les cinq BUSINESS_CATEGORIES et leurs spécialités sont des constantes TypeScript dans src/lib/business-categories.ts; elles ne sont pas une table dédiée. Les catégories de menu des restaurateurs sont stockées dans menu_categories. La liste des tarifs/quartiers configurés est stockée séparément dans delivery_zone_rates.

### Commandes, livraison, paiement et historique

| Table | Colonnes |
| --- | --- |
| orders | accepted_at, admin_assigned_at, admin_assigned_by, address, alerted_at, archived_at, client_code, client_request_key, client_name, code_confirmation_livraison, commission_vivis, created_at, delivered_at, delai_preparation_minutes, delivery_difficult_access, delivery_contact, delivery_distance_km, delivery_distributor_amount, delivery_driver_amount, delivery_driver_share_percent, delivery_night, delivery_quartier, delivery_zone, delivery_vivis_amount, driver_dispatch_enabled, driver_lat, description, driver_code, driver_location_updated_at, driver_lng, driver_name, estimation_preparation_minutes, external_order_ref, fee, goods, heure_acceptation, heure_cloture, heure_prete, heure_retrait, id, kind, lat, lines, litige, lng, mode, motif_annulation, paid_at, paiement_mode, paiement_statut, payment_method, part_restaurant, payment_reference, pickup_address, pickup_contact, rated_at, rating, ref, restaurant_id, restaurant_delivered_at, review, status, source_type, statut_preparation, type_commande |
| commande_lignes | created_at, id, nom_plat, note_client, options, order_id, plat_id, prix_options, prix_unitaire_fige, quantite |
| external_order_lines | id, order_id, name, quantity, unit_price, line_total, created_at |
| order_refusals | created_at, driver_code, driver_name, id, order_id, reason |
| order_history_actions | access_code, action, order_id, updated_at |
| order_history_action_events | action, actor_code, created_at, id, order_id, target_code |
| admin_order_events | client_name, client_code, created_at, driver_code, event_type, id, kind, order_id, order_ref, payment_status, previous_payment_status, previous_restaurant_status, previous_status, restaurant_id, restaurant_status, status |
| delivery_settings | driver_share_percent, id, updated_at |
| delivery_zone_rates | accessibility_surcharge, active, base_fee, created_at, id, included_distance_km, night_surcharge, per_km_fee, quartier, updated_at, zone |
| customer_delivery_locations | address, client_code, lat, lng, updated_at |
| order_driver_locations | captured_at, id, lat, lng, order_id |
| driver_payouts | amount, driver_code, frequency, id, note, paid_at, paid_by, payment_method, period_end, period_label, period_start, reference, wallet_adjustment_id |
| reversements_restaurants | commission, created_at, date_paiement, id, net_a_verser, periode_debut, periode_fin, reference_paiement, restaurant_id, statut, ventes_brutes |

La table orders possède kind comme discriminateur métier persistant. Les colonnes type_commande et la description ne doivent pas être utilisées pour remplacer kind. Lines peut conserver une représentation historique; commande_lignes conserve les lignes de restaurant avec prix figés et options.

### Portefeuilles et notifications

| Table | Colonnes |
| --- | --- |
| wallet_accounts | created_at, owner_code, owner_name, owner_role |
| wallet_adjustments | action, actor_code, amount, created_at, id, owner_code, reason, source_adjustment_id, source_order_id |
| driver_payouts | amount, driver_code, frequency, id, note, paid_at, paid_by, payment_method, period_end, period_label, period_start, reference, wallet_adjustment_id |
| push_tokens | created_at, owner, token |
| driver_push_queue | attempts, client_name, delivered_at, fee, id, next_attempt_at, order_id, ref, target_driver_code, token |
| account_push_queue | attempts, body, created_at, data, delivered_at, event_id, event_source, id, last_error, lease_until, next_attempt_at, owner_code, title, token |
| notification_read_state | order_event_id, owner_code, stock_event_id, updated_at |
| admin_counter_resets | admin_code, created_at, id |

Les soldes sont dérivés des commandes payées et des ajustements/règlements enregistrés. L’accès livreur est filtré par son code. La pagination doit être conservée quand on lit l’intégralité des historiques.

### Avis, facturation et paramètres légaux

| Table | Colonnes |
| --- | --- |
| restaurant_reviews | client_code, created_at, dish_id, id, order_id, rating, restaurant_id, review |
| restaurant_dish_likes | client_code, created_at, dish_id |
| restaurant_order_invoice_sequences | series_key, invoice_year, last_value |
| restaurant_order_invoices | created_at, currency, delivery_fee, delivery_neighborhood, goods_amount, id, invoice_number, invoice_type, issued_at, issuer_address, issuer_code, issuer_name, issuer_phone, line_items, order_id, order_ref, recipient_name, recipient_phone, restaurant_id, total_amount; les migrations ultérieures ajoutent fne_status, fne_number, fne_qr_code_url, fne_certified_at |
| fne_issuer_settings | id, issuer_type, restaurant_id, enabled, updated_by_role, updated_at |
| menu_import_drafts | created_at, created_by_code, expires_at, id, menu_json, published_result, restaurant_id, status, updated_at |

FNE est un réglage facultatif et désactivé par défaut. L’existence des colonnes de suivi FNE ne signifie pas qu’un raccordement à la plateforme fiscale est configuré.

### Intégration API externe

| Table | Colonnes |
| --- | --- |
| external_api_rate_limits | api_key_hash, window_started_at, request_count |
| external_webhook_outbox | attempts, created_at, dead_letter_at, delivered_at, driver_name, driver_phone, event_type, external_order_ref, id, last_error, lease_until, next_attempt_at, order_id, restaurant_id, status |

Les migrations ajoutent aussi des colonnes d’intégration aux restaurants et aux orders : API et webhook sur restaurants; source_type, external_order_ref et driver_dispatch_enabled sur orders.

## 3. Entités principales et liens

- access_codes.restaurant_id relie le compte partenaire à restaurants.id; le code client relie le compte authentifié à ses commandes.
- restaurants.id est parent de menu_categories, plats, reversements_restaurants et factures.
- menu_categories.id est référencé par plats.categorie_id; plats.id est référencé par plat_options et commande_lignes.
- orders.restaurant_id, orders.client_code et orders.driver_code relient les acteurs de la commande.
- commande_lignes.order_id référence orders.id; commande_lignes.plat_id référence plats.id lorsque la ligne vient du menu.
- external_order_lines garde le détail texte/prix d’une ligne importée d’un système externe sans dépendre d’un plat local.
- restaurant_order_invoices.order_id et restaurant_id relient les deux types de document à la commande et au commerce.

## 4. Sécurité et accès aux données

Les migrations activent RLS sur les tables métier et retirent les droits généraux des rôles anon/authenticated sur les données sensibles; les politiques serveur accordent l’accès au service_role. Les fonctions serveur utilisent le client Supabase privilégié et doivent donc vérifier elles-mêmes identité, code, rôle, état actif et portée de l’opération avant toute écriture ou lecture sensible.

Conséquences pour les changements futurs :

- Ne pas écrire directement dans le catalogue ou le stock depuis le navigateur. Utiliser les fonctions serveur vérifiées par code d’accès.
- L’ajout de stock et les remplacements de stock par dépôt doivent conserver les RPC/fonctions autorisées.
- La suppression d’un code passe par la vérification administrateur existante et ne supprime que le code choisi; elle ne doit pas effacer les commandes historiques.
- Ne jamais exposer SUPABASE_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY, ACCESS_CODE_PEPPER, Firebase service account ou secret d’API dans le bundle client.
- Les codes d’accès VIVIS sont des secrets aléatoires séparés des identifiants de compte, hachés en base puis affichés uniquement lors de leur création ou régénération. Les fonctions serveur utilisent une session HTTPOnly courte; un identifiant de compte transmis seul n’authentifie jamais une action.
- Les documents privés du livreur sont dans un espace de stockage privé; les images de commerce utilisent un stockage prévu pour les médias publics.
- Les API externes utilisent une empreinte de clé stockée, un contrôle de débit et une validation serveur.

## 5. Fonctions métier importantes

- Création de compte client : Supabase Auth et RPC create_customer_access_code pour lier le compte à access_codes.
- Code d’accès : create_access_code utilise des compteurs séquentiels et un préfixe par rôle.
- Création commande restaurant : creer_commande_restaurant_avec_paiement / variantes tarifées et create_restaurant_order_idempotent. Le serveur contrôle la commande, le paiement, les frais et la clé client_request_key.
- Création colis client : create_customer_parcel_order; transitions par transition_livraison_colis.
- Acceptation et opérations commerce : restaurant_action, transitions dédiées et contrôle du statut de préparation.
- Affectation livreur : assign_order_to_driver; acceptation de course par accept_order_as_driver; transitions de livraison selon kind.
- Archivage : archived_at se règle à l’arrivée d’états terminaux par trigger; archive_daily_orders gère les enregistrements plus anciens.
- Factures : issue_restaurant_order_invoices émet le document restaurant au déclencheur prévu et le document VIVIS à la fin de course; FNE optionnel.
- Avis : restaurant_reviews est rattachée à une commande réelle livrée; unicité et vérifications empêchent les avis sans commande admissible. Les statistiques de plats et likes passent par fonctions dédiées.
- Stocks : catalog_products et depot_stock servent au catalogue partagé et aux quantités par dépôt; supplier_stock_events garde l’audit des changements.
- Notifs : les triggers alimentent les files persistantes, les endpoints planifiés récupèrent les éléments à traiter, Firebase FCM livre le message.
- Import menu : le parseur est local, puis l’écriture est vérifiée côté serveur. Les brouillons menu_import_drafts sont gérés par une route séparée.
- API externe : external-order-webhook vérifie une clé, limite le débit, insère une commande externe et outbox les changements d’état avec retries et signature HMAC.

## 6. API externe commandes

La Supabase Edge Function external-order-webhook reçoit un POST sur /functions/v1/external-order-webhook. L’établissement doit être configuré avec api_integration_enabled, une empreinte de clé API, et éventuellement une URL de webhook sortant. La clé peut arriver dans x-api-key ou Bearer selon l’implémentation. Le code utilise un plafond de débit par clé et par fenêtre de temps.

Les commandes externes ont source_type = external_api et une référence externe unique par établissement. Les lignes sont enregistrées dans external_order_lines. VIVIS calcule les frais disponibles depuis les paramètres de quartier; sans GPS, l’estimation ne peut pas utiliser la distance routière réelle. Les événements sortants sont mis en file dans external_webhook_outbox, avec tentatives, leases, erreurs et dead-letter.

## 7. Temps réel et limites opérationnelles

Les changements d’écran sont rafraîchis par polling côté interface et notifications push; l’analyse du code n’a pas trouvé d’abonnement Supabase Realtime postgres_changes. Le rafraîchissement automatique réduit les rechargements manuels, mais ne garantit pas une latence nulle.

Le suivi GPS doit être limité à une course active et interrompu quand le suivi s’arrête. Les données historiques de commande et comptables ne doivent pas être supprimées pour « vider » un tableau de bord; utiliser archived_at et les filtres d’affichage.
