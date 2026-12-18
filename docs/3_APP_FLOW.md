# VIVIS — Parcours et flux applicatifs

## 1. Entrée dans l’application

- L’utilisateur arrive sur / et peut consulter la vitrine publique des commerces sans être connecté.
- L’inscription et les accès au compte sont déclenchés depuis l’interface d’accueil.
- Les clients peuvent se connecter par compte client, code VIVIS selon rôle, ou fournisseur OAuth Google selon le parcours configuré.
- Les profils partenaires sont créés ou activés par l’administration; le commerce est lié à un code d’accès restaurateur.
- L’écran racine distribue les onglets selon le rôle actif.

## 2. Cycle typique d’une commande restaurant

~~~mermaid
sequenceDiagram
    actor Client
    participant App as Application VIVIS
    participant DB as Supabase
    participant Commerce
    participant Admin as Administrateur
    participant Livreur

    Client->>App: Choisit commerce, plats, quartier et paiement
    App->>DB: Envoie la demande avec une clé idempotente
    DB->>DB: Vérifie le rôle, les montants, le paiement et les frais
    DB-->>App: Référence et statut nouvelle
    App-->>Commerce: La commande apparaît dans les commandes entrantes
    Commerce->>DB: Accepte ou refuse; prépare puis marque prête
    DB-->>Client: Statut, facture restaurant si émission déclenchée
    Admin->>DB: Attribue un livreur
    Livreur->>DB: Accepte, récupère, puis livre
    DB-->>Client: Suivi et état de livraison
    DB-->>Commerce: Historique et facture VIVIS après livraison
    DB-->>Admin: Commande, états et documents associés
~~~

Le diagramme décrit le chemin habituel. Les fonctions diffèrent selon le kind de commande et certaines transitions sont contrôlées par des procédures PostgreSQL. Ne pas utiliser la description ou la référence pour distinguer un colis d’une commande restaurant.

## 3. Parcours client

1. Accueil public : recherche ou filtre des commerces, puis ouverture d’une fiche et du menu.
2. Choix des plats : le panier conserve les identifiants de plats et options; les montants sont recalculés par le serveur à la création.
3. Adresse : quartier, repère/adresse et GPS lorsque nécessaire; postal_address est facultatif dans les écrans de compte.
4. Paiement : choix du mode disponible pour le commerce. Les frais de livraison sont calculés depuis les règles actives et le quartier/distance.
5. Confirmation : commande créée de manière idempotente, puis affichée avec son statut.
6. Suivi : consultation du statut, des informations de livraison et documents disponibles. Les données de suivi se rafraîchissent périodiquement; le GPS nécessite les permissions et l’état de course appropriés.
7. Après livraison : consultation de l’historique, des factures et avis lorsque l’éligibilité est atteinte.

Les colis particuliers utilisent un flux distinct comportant les contacts et adresses de retrait/livraison. Son type est persisté dans orders.kind.

## 4. Parcours partenaire / commerce

~~~mermaid
flowchart TD
    A[Administrateur crée la fiche commerce] --> B[Catégorie, spécialité et coordonnées]
    B --> C[Code restaurateur généré et lié]
    C --> D[Partenaire active sa session avec le code]
    D --> E[Configure horaires, fiche et menu]
    E --> F[Reçoit une commande entrante]
    F --> G{Décision du commerce}
    G -->|Refuser| H[Commande refusée]
    G -->|Accepter| I[Préparation]
    I --> J[Commande prête]
    J --> K[Attribution et retrait par un livreur]
    K --> L[Livraison et historique]
~~~

Les rôles restaurateur et restaurateur_equipe ont des espaces dédiés. Les menus sont des catégories et plats rattachés à la fiche restaurant. Les opérations d’ajout durable passent par les fonctions serveur. Les changements de menu sont visibles après le rafraîchissement de données prévu par l’interface.

## 5. Parcours livreur

1. Le livreur se connecte avec son code d’accès et règle sa disponibilité.
2. Il consulte les courses disponibles ou celles qui lui sont affectées.
3. Il accepte la course et suit l’adresse de retrait/livraison, l’itinéraire et le point GPS si le suivi est actif.
4. Il confirme la prise en charge, puis la livraison selon les transitions autorisées.
5. Les gains, wallet et activité sont calculés depuis les commandes enregistrées et les règlements; le périmètre est limité au code du livreur.

Le livreur voit le bon opérationnel et les informations utiles à la course; les factures de restaurant sont des documents destinés au client/commerce et ne constituent pas son écran de livraison.

## 6. Parcours administrateur

- Générer des codes d’accès pour les rôles compatibles.
- Créer un commerce réel via le formulaire commerce; cette création génère et lie un code restaurateur, avec profil en attente d’activation.
- Consulter les commandes par état et affecter les livreurs en ligne.
- Administrer commerces, livreurs, paramètres de livraison, finances, historiques, notifications et intégration API.
- Certains rôles commerciaux et réglages ont des sous-écrans dédiés; l’accès aux fonctions serveur est vérifié côté serveur.

## 7. Onglets observés par rôle

| Rôle | Onglets principaux déclarés dans l’interface |
| --- | --- |
| admin | Commandes, Livreurs, Commerces, Finances, Réglages |
| client | Restaurants, Colis, Suivi, Profil |
| livreur | Courses, Itinéraire, Portefeuille, Activité, Profil |
| restaurateur | Commandes, Menu, Clients, Profil, Ventes, Historique |
| restaurateur_equipe | Commandes, Menu, Clients, Historique |
| restaurant (ancien rôle) | Repas, Provisions, Catalogue, Suivi, Historique |
| distributeur | Bons, Stats, Factures, Stocks, Carte, Règles |
| fournisseur | Stocks, API |
| particulier | Nouveau colis, Profil, Suivi, Historique |

Les libellés et l’ordre peuvent être ajustés dans src/routes/index.tsx; ce tableau reflète le code examiné et non une spécification immuable.
