# VIVIS — Design system et ergonomie

## 1. Direction visuelle

Le CSS global de src/styles.css définit trois thèmes : classique à dominante menthe/vert, nuit avec fond sombre, et terracotta avec fond pêche/crème. Les composants utilisent principalement des variables sémantiques afin que les surfaces, le texte, les bordures et les actions suivent le thème.

| Rôle visuel | Variable |
| --- | --- |
| Fond global et texte | background, foreground |
| Carte et texte de carte | card, card-foreground |
| Action principale | primary, primary-foreground |
| Surfaces secondaires | secondary, secondary-foreground |
| Texte discret | muted, muted-foreground |
| Accent | accent, accent-foreground |
| Succès / erreur | success, destructive et variantes foreground |
| Bordure / focus | border, ring |

Le thème terracotta utilise une couleur principale déclarée en OKLCH équivalente à #E35336, sur fond pêche clair, avec du texte brun foncé. Le thème classique est vert/menthe; le thème nuit est sombre avec accents verts. Les alias bg-surface, border-color, text-primary et text-secondary sont utilisés par certains styles maison.

## 2. Typographie et composants

- Titres : Sora via la variable font-display.
- Texte courant : Manrope via font-body.
- Cartes, fiches et sections : bordures fines, rayons généreux et ombres douces.
- Boutons : variantes communes issues des composants UI et classes métier.
- Icônes : lucide-react.
- Données importantes : statuts sous forme de badge, montants FCFA clairement distincts, compteurs visibles.
- Les composants UI réutilisables sont sous src/components/ui.

## 3. Ergonomie mobile et locale

- Garder les champs de saisie à une taille de police empêchant le zoom mobile du navigateur lorsque nécessaire; privilégier un libellé persistant plutôt qu’un placeholder seul.
- Les actions de commande et de livraison doivent rester accessibles avec une zone tactile adaptée.
- Faire apparaître le sous-total, la livraison et le total séparément avant la validation.
- Permettre la saisie du quartier et du repère local; demander la position GPS au moment où elle sert au suivi ou au calcul.
- Le champ postal_address est facultatif; il ne remplace pas le quartier ou le point de repère de livraison.
- Les prix et gains sont affichés en FCFA, avec formatage français.
- Ne pas laisser un filigrane, une barre inférieure flottante ou un panneau couvrir la dernière action ou le dernier élément d’une liste.

## 4. Catégories, commerce et plats

Les fiches de commerce et filtres publics peuvent afficher le nom, une catégorie ou spécialité, l’ouverture, la localisation et l’accès au menu. Les cartes de plats présentent nom, image lorsqu’elle existe, prix, portion/temps selon les données et disponibilité. Les options du plat doivent être prises en compte dans le panier et la ligne de commande.

Le filtre public se base sur la taxonomie RESTAURANT_CATEGORIES, distincte des cinq BUSINESS_CATEGORIES de l’administration. Lors de l’ajout d’une spécialité, vérifier explicitement la fonction toRestaurantCategory avant de supposer qu’elle sera filtrable dans la vitrine.

## 5. États à concevoir et préserver

- Chargement, erreur réseau et absence de données doivent être différenciés.
- Une erreur de chargement ne doit pas être présentée comme « aucun commerce disponible ».
- Les états Ouvert/Fermé, disponible/indisponible, commande à accepter/en préparation/en livraison/livrée, paiement et annulation doivent conserver une sémantique claire.
- Un bouton principal désactivé doit avoir une raison lisible.
- Une référence de paiement Wave est facultative dans le flux de livraison décrit par la logique serveur; ne pas rendre ce champ bloquant.
- Prévoir un état hors connexion ou service indisponible pour GPS, notifications et intégration externe.

## 6. Accessibilité et lisibilité

- Contraste conforme aux couleurs du thème, notamment texte blanc seulement sur les surfaces suffisamment foncées.
- Libellés associés explicitement aux champs et erreurs placées à proximité.
- Les chevrons et icônes ne doivent pas être l’unique indication d’une action.
- Les changements d’état importants sont annoncés visuellement et dans la liste de notifications.
- Réduire les animations lorsque le système indique prefers-reduced-motion.
- Vérifier les largeurs 320–430 px, tablette et écran large, ainsi que le mode sombre.
