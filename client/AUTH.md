# Connexion e-mail

L'interface utilise le SDK officiel Supabase et une clé publiable destinée au
navigateur. Ne jamais utiliser de clé secrète ou `service_role` côté client.
Après modification de `auth-entry.js`, exécuter `npm ci` puis
`npm run build:auth` et mettre à jour les versions du script et du cache PWA.

Dans Supabase Auth :

- Activer le fournisseur e-mail, les inscriptions et la confirmation de
  l'adresse. L'accès administrateur existant doit rester limité à l'UUID
  administrateur configuré côté serveur, indépendamment des inscriptions.
- Dans URL Configuration, autoriser l'URL exacte du client GitHub Pages et
  définir la Site URL appropriée. Les liens de confirmation et de récupération
  doivent rediriger vers cette URL HTTPS.
- Configurer un service SMTP adapté avant l'ouverture au public ; l'envoi
  d'e-mails Supabase par défaut est limité et réservé aux adresses autorisées.
- Garder `winged_pickup` privé et les politiques de sécurité existantes. Une
  session authentifiée ne donne pas en soi accès aux tables ou aux commandes.

La connexion seule n'active pas les menus, commandes, synchronisation des
favoris ou SMS. Les sessions persistent sur l'appareil jusqu'à déconnexion.
L'authentification doit être vérifiée avec une vraie adresse et un lien de
confirmation ; les tests simulés ne vérifient ni SMTP ni les réglages distants.
