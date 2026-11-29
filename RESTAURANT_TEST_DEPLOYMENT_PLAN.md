# Module restaurant, test et déploiement

## Cahier fonctionnel

- Les commandes restaurant utilisent `type_commande = restaurant` et conservent `kind = restaurant`.
- Toutes les anciennes commandes utilisent `type_commande = standard`, sans perte ni modification de leur historique.
- Le restaurateur accepte ou refuse une commande dans les 3 minutes.
- Sans acceptation dans les 3 minutes, la commande est expirée et annulée.
- Le statut suit : recue, acceptee, refusee, en_preparation, prete, chauffeur_assigne, retiree, livree, cloturee.
- La commission est calculée entre 10 et 15 pour cent du montant des plats. Le taux reste configurable par restaurant.
- Les frais de livraison suivent les règles VIVIS déjà en vigueur.
- Le reversement peut être quotidien ou hebdomadaire. Il est calculé après livraison et confirmation du paiement.
- Les équipes du restaurant voient les opérations mais pas les montants, commissions ou relevés financiers.
- Le chauffeur confirme le retrait au restaurant puis saisit le code de livraison à 4 chiffres.
- Le paiement restaurant est encaissé à la livraison, en espèces ou transfert mobile confirmé par le livreur. Le prépaiement reste désactivé tant qu'un fournisseur et ses identifiants réels ne sont pas configurés.
- Les commandes entrantes sont actualisées toutes les 5 secondes dans l'espace restaurant. La mise à disposition d'une commande prête crée une notification chauffeur dans la file transactionnelle, envoyée immédiatement puis retentée par la tâche planifiée.
- Les données du jeu `supabase/seed_restaurant_test.sql` sont fictives et réservées aux environnements locaux/de recette. Les restaurants et moyens de reversement réels doivent être enregistrés dans l'administration après validation.

## Matrice des droits

| Action | Client | Restaurateur | Équipe | Livreur | Admin |
|---|---:|---:|---:|---:|---:|
| Voir les restaurants et menus | Oui | Oui | Oui | Données minimales | Oui |
| Commander | Oui | Limité | Non | Non | Oui |
| Accepter, refuser, préparer | Non | Oui | Oui | Non | Oui |
| Modifier le menu | Non | Oui | Non | Non | Oui |
| Ouvrir ou fermer | Non | Oui | Non | Non | Oui |
| Voir les reversements | Non | Oui | Non | Non | Oui |
| Voir les données financières | Non | Oui | Non | Portefeuille chauffeur | Oui |
| Retirer au restaurant | Non | Non | Non | Oui | Oui |
| Valider le code client | Non | Non | Non | Oui | Oui |

## Plan de test

1. Créer un restaurant actif, fermé et suspendu.
2. Vérifier que le client voit les restaurants actifs (ouverts ou fermés) et ne peut commander que lorsqu'ils sont ouverts.
3. Ajouter deux plats, une option et une rupture de stock.
4. Passer une commande complète avec prix serveur.
5. Refuser une commande depuis un autre code restaurant.
6. Accepter, préparer, marquer prête, affecter un chauffeur, retirer et livrer.
7. Vérifier le code de livraison incorrect puis correct.
8. Vérifier l'expiration après 3 minutes.
9. Confirmer le paiement après livraison et vérifier commission, part restaurant et reversement.
10. Tester quotidien puis hebdomadaire sur deux restaurants.
11. Tester annulation, remboursement, litige et injoignabilité.
12. Vérifier le manque de réseau puis la reprise de la file locale.
13. Vérifier que chaque restaurateur ne voit que son restaurant.
14. Vérifier que l'équipe ne peut ni voir les finances ni modifier les paramètres.
15. Vérifier que les anciens types restent standard et que aucun ancien enregistrement n'est changé.

## Tests RLS

- Créer les restaurants A et B avec des codes distincts.
- Appeler les nouvelles tables avec les rôles A, B et client.
- Échouer pour les lectures croisées, les insertions croisées et les mises à jour croisées.
- Vérifier que les fonctions RPC vérifient le code avant toute transition.
- Vérifier que seulement `service_role` peut appeler les fonctions administratives internes.

## Déploiement progressif

1. Sauvegarder la base Supabase et exporter les données actuelles.
2. Déployer la migration sur recette.
3. Exécuter les 15 tests fonctionnels et les tests RLS.
4. Appliquer la migration sur production.
5. Valider automatiquement `type_commande = standard` sur les anciennes commandes.
6. Enregistrer 10 à 15 restaurants pilotes à Korhogo.
7. Former les propriétaires et tester les alertes sonores sur téléphones faibles.
8. Observer 3 jours : délais, refus, annulations, notifications et paiements.
9. Activer les reversements réels après validation des relevés.
10. Étendre ensuite à tous les restaurants.

## Rollback

Le script [20261128123000_restaurant_coordinates_json.rollback.sql](D:/SI_PROJET_DIGITAL/VIVIS_APP/vivis_express/supabase/rollback/20261128123000_restaurant_coordinates_json.rollback.sql) restaure l'ancienne signature de création de commande. Le script [20261128120000_restaurant_module.rollback.sql](D:/SI_PROJET_DIGITAL/VIVIS_APP/vivis_express/supabase/rollback/20261128120000_restaurant_module.rollback.sql) supprime les tables et fonctions du module. Ce dernier doit être exécuté après sauvegarde si les nouveaux restaurants ne peuvent pas être conservés.
