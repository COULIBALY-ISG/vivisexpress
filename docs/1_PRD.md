# VIVIS — Product Requirements Document

## 1. Résumé du produit

VIVIS Express est une application web de commerce, de commande et de livraison locale, conçue autour des usages de Korhogo. Elle permet de découvrir des commerces sans compte, de commander auprès des restaurants et partenaires actifs, de suivre une livraison et de piloter les opérations selon le rôle de l’utilisateur.

Le dépôt contient aussi des parcours pour les livreurs, les administrateurs, les distributeurs, les fournisseurs et les envois de colis entre particuliers. Le code propose une interface responsive et une version Capacitor qui ouvre l’application hébergée sur Vercel.

## 2. Profils et responsabilités observés

| Profil de l’application | Rôle technique | Fonctions principales visibles |
| --- | --- | --- |
| Client | client | Explorer les commerces et les menus, créer un compte, commander, renseigner l’adresse, suivre les commandes et colis, consulter l’historique et le profil. |
| Partenaire / commerce | restaurateur, restaurateur_equipe, restaurant | Gérer les commandes du commerce, le menu et les plats, les clients, les ventes et l’historique. Le rôle restaurant est conservé pour les anciens parcours. Les droits de l’équipe sont distincts du compte restaurateur. |
| Livreur | livreur | Recevoir ou accepter des courses selon sa disponibilité, consulter l’itinéraire, signaler les étapes de prise en charge/livraison, suivre son portefeuille et son activité. |
| Administrateur plateforme | admin | Superviser les commandes, affecter les livreurs, gérer commerces et codes, consulter finances et réglages. L’accès administrateur est vérifié côté serveur. |
| Distributeur | distributeur | Gérer les bons, statistiques, factures, stocks, carte et règles selon les fonctions disponibles dans son espace. |
| Fournisseur | fournisseur | Consulter et gérer les stocks/API autorisés pour le fournisseur. |
| Particulier | particulier | Créer et suivre un envoi de colis, gérer son profil et consulter son historique. |

Les permissions ne sont pas accordées par la seule présence d’un bouton dans le navigateur. Les fonctions serveur vérifient le code d’accès, le rôle, l’état du compte et, pour l’administration, le secret administrateur configuré sur le serveur. Les opérations durables de catalogue et de stock passent par des fonctions serveur.

## 3. Catégories de commerce

Le formulaire de création de commerce utilise cinq catégories principales et filtre les spécialités selon la catégorie sélectionnée :

| Catégorie principale | Spécialités |
| --- | --- |
| Grillades et Braises | Choukouya & Braisseries; Poulet Braisé & Alloco; Poissons Braisés |
| Restauration Locale et Traditionnelle | Maquis & Restaurants; Garbadromes; Kiosques; Salon de thé & Cafétérias |
| Restauration Rapide (Fast-Food) | Burgers; Tacos & Chawarmas; Pizzerias; Rôtisseries |
| Pâtisserie, Glaces et Boissons | Boulangeries & Pâtisseries; Glaciers & Jus naturels; Dépôts de boissons & Caves |
| Courses et Alimentation (Épicerie) | Supermarchés & Supérettes; Boucheries & Poissonneries; Fruits & Légumes |

Les filtres de la page publique sont une taxonomie distincte : Fast Food, Choukouya & Braises, Garbadromes, Grillades et Maquis. La fonction de correspondance n’affecte pas automatiquement toutes les catégories principales à un filtre public; les catégories pâtisserie et alimentation n’ont pas de correspondance dans ces cinq filtres.

## 4. Commande, prix et paiement

### Commande d’un restaurant

1. Le client sélectionne un commerce actif et des plats de son menu.
2. Il choisit le mode de paiement et fournit le quartier, l’adresse/repère et éventuellement les coordonnées GPS.
3. Le serveur recalcule les montants et valide la création par une fonction RPC Supabase idempotente. Le client ne détermine pas le montant définitif.
4. Le commerce accepte ou refuse la commande, puis suit sa préparation.
5. L’administration affecte un livreur; le livreur accepte/prend en charge la commande, puis la marque livrée.
6. Le paiement/clôture et l’archivage sont distincts des étapes de préparation et livraison.

Les méthodes représentées dans le code sont Espèces, Wave, Orange Money, MTN MoMo et Moov Money. Le paiement prépayé au restaurant dépend du fournisseur de paiement configuré pour ce commerce; en paiement à la livraison, les options prévues dans le parcours restaurant sont Espèces ou Wave. La référence Wave est facultative dans le flux décrit par le serveur.

### Calcul des frais de livraison

Pour les commandes restaurant, les règles actives de la table delivery_zone_rates sont la source de vérité. La tarification utilise le quartier et, lorsque les coordonnées sont disponibles, la distance à vol d’oiseau entre le commerce et le point de livraison.

Formule implémentée :

**Frais = tarif de base + frais de distance au-delà de la distance incluse + majoration**

La majoration est le maximum entre la majoration nocturne et celle d’accès difficile; ces deux montants ne s’additionnent pas. Le mode nuit utilise le fuseau Africa/Abidjan et la plage de 21 h à 6 h. Les valeurs initiales locales proposées dans le code sont 500 F, 750 F et 1 200 F selon les zones, mais les valeurs actives enregistrées en base doivent être considérées comme effectives.

Le total client est le montant des plats plus les frais de livraison. La commission du restaurant et la répartition du gain livreur sont des calculs de reversement distincts : ils ne remplacent pas le total facturé au client. Les taux de commission sont stockés en points de base; la valeur par défaut documentée par les migrations est 12 %, avec un plafond de 15 %.

### Types et statuts

La commande porte un discriminateur persistant kind. Valeurs typées dans l’application : course, catalogue, bon, repas, restaurant, colis. Ne pas inférer le type à partir de la description ou de la référence, qui peut évoluer lors de la facturation.

Les statuts métier visibles dans les migrations et l’application comprennent notamment nouvelle, acceptee, en_preparation, prete, chauffeur_assigne, retiree, en_livraison, livree, payee, annulee, cloturee, bon. Le champ statut_preparation représente séparément les étapes propres au restaurant (recue, acceptee, refusee, en_preparation, prete, livree, expiree). Les statuts de préparation, de livraison, de paiement et d’archivage ne doivent pas être confondus.

Les commandes restaurant possèdent également une clé client_request_key pour prévenir les doublons à la création. Les délais d’acceptation expirés sont traités par les fonctions de maintenance exposées dans l’application.

## 5. Onboarding des commerces

Le parcours administrateur « Ajouter un commerce / restaurant » crée la fiche commerce et son code d’accès restaurateur associé dans le même flux. La fiche peut inclure nom commercial, gérant, catégorie, spécialité, adresse postale facultative, quartier, adresse, repère, téléphone, coordonnées, mode/numéro de reversement, commission et fréquence de reversement. Le statut initial est en attente d’activation.

Les codes séquentiels sont générés par la fonction SQL create_access_code et les compteurs de la table access_code_counters. Pour l’onboarding restaurateur, les informations du commerce sont copiées vers le code associé. La connexion du partenaire utilise ensuite ce code et les fonctions serveur correspondantes.

## 6. Exigences non fonctionnelles

- Interface française et prix exprimés en FCFA.
- Parcours consultable sans compte pour la découverte publique des commerces.
- Formulaires adaptés aux adresses locales : quartier, adresse, repère et GPS; postal_address est facultatif.
- Filtrage et calcul de prix de confiance côté serveur.
- Archivage des états terminaux sans effacer l’historique financier.
- Notifications push conditionnées par la configuration et les permissions du navigateur/appareil.
- L’application appelle actuellement des fonctions de rafraîchissement périodique pour actualiser plusieurs vues; le code consulté ne déclare pas d’abonnement Supabase postgres_changes.

## 7. Hors périmètre confirmé par le code

- Aucun appel à l’API OpenAI n’a été trouvé pour importer les menus.
- Les documents de menu ne sont pas automatiquement associés à des images de plats par génération IA.
- Les filtres publics de restaurants ne couvrent pas toutes les spécialités des cinq catégories administratives.
- La documentation ne garantit pas que les paramètres de production (Supabase, Firebase, Vercel, cron) soient déjà configurés; ils doivent être vérifiés dans les consoles correspondantes.
