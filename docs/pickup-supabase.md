# Base Supabase : retrait sur place

`pickup-supabase.sql` prépare un socle séparé pour les partenaires, les plats,
leurs images et les commandes à emporter. Il ne modifie pas la table de
modération Google existante et n'importe aucune donnée fictive. Les montants
sont exprimés en francs CFA (XOF) entiers.

## Avant l'exécution

- Faire une sauvegarde et vérifier que le projet Supabase est bien celui de
  Winged Eats. Examiner les objets existants, notamment le schéma `winged_pickup`
  et l'installation PostGIS. Le script s'arrête si ce schéma existe déjà ou si
  PostGIS est installé ailleurs que dans `extensions`.
- Dans **SQL Editor**, créer une nouvelle requête, copier le contenu complet de
  `pickup-supabase.sql`, puis l'exécuter une seule fois. Tout est dans une
  transaction : une erreur annule la création. Ne pas supprimer d'objets
  existants pour contourner une erreur.
- Ne jamais communiquer de mot de passe, de chaîne de connexion ou de clé
  `service_role` dans une conversation ou dans le code client.

## Limites importantes

Le schéma est privé : aucun accès n'est accordé aux clients `anon` ou
`authenticated`. L'application actuelle n'est pas connectée à ces tables ;
leur création n'active ni les menus ni les commandes. Le serveur devra être
adapté avant utilisation et garder la clé privilégiée uniquement côté serveur.

Avant de prendre de vraies commandes, il faudra notamment mettre en place
l'authentification, les autorisations client et partenaire, les transitions de
statut, le recalcul des prix et des totaux dans une transaction côté serveur,
la validation manuelle des restaurants, plats et images, et un stockage
sécurisé. Toute modification d'un contenu approuvé devra repasser en validation
avant publication. Aucun de ces contrôles métier n'est fourni par ce script.
Les images Google restent soumises aux conditions Google ; ne pas les copier
dans ce stockage.

Le compte client est requis dans ce socle : la connexion SMS de l'application
n'est pas encore configurée. Le paiement, les options de plats, les livreurs et
les tarifs de livraison ne sont pas inclus. PostGIS est préparé pour la
recherche géographique ; une distance routière nécessitera un service
d'itinéraire.
