# Winged Eats

Application de commande de repas à Ouagadougou et Bobo-Dioulasso (Burkina Faso). On commande chez un restaurant partenaire, puis :
- **livraison à domicile** : un livreur apporte la commande (frais selon la distance, rayon de 6 km) ; le client place son point de livraison exact sur une carte, et suit son livreur en direct, par les rues, avec l'heure d'arrivée ;
- **à emporter** : le client passe récupérer sa commande au restaurant, sans frais de livraison (jusqu'à 30 km).

Dans les deux cas, le paiement se fait en espèces et un code à 4 chiffres confirme la remise (au livreur, ou au comptoir). Chaque restaurant choisit les modes qu'il propose depuis son espace.

Chaque restaurant affiche un indicateur **Ouvert / Fermé**. « Ouvert » prouve qu'il peut recevoir la commande : son interrupteur est sur Ouvert **et** son espace restaurateur a été actif dans les 15 dernières minutes (`PARTNER_PRESENCE_MINUTES`). Sinon il apparaît fermé et on ne peut pas y commander : aucune commande ne reste sans personne pour la voir.

## Inscriptions et badges
- **Inscription depuis l'application** : « Inscrire mon restaurant » et « Devenir livreur » (Compte → Mon restaurant, ou Livrer avec Winged Eats, ou la page Abonnements). Le candidat remplit un court formulaire ; son téléphone garde un jeton secret pour suivre la réponse (le serveur n'en garde que l'empreinte).
- **Validation** dans l'admin, panneau « Candidatures » : l'administrateur appelle le candidat, vérifie ses pièces, puis accepte (pour un restaurant, il indique sa position si le candidat ne l'a pas envoyée depuis le restaurant) ou refuse avec un motif facultatif.
- **Code de connexion** : à la visite suivante du candidat, son application reçoit son code, **une seule fois** (créé à ce moment-là, jamais enregistré en clair) et ouvre son espace. S'il a changé de téléphone : « Nouveau code » dans l'admin.
- **Badges** montrés aux clients : « Vérifié » (pièces contrôlées) et l'abonnement — Essentiel, Pro ou Premium pour un restaurant ; Standard ou Pro pour un livreur. Tant que le paiement mobile n'existe pas, l'administrateur les attribue (case « Vérifié » et liste d'abonnement sur chaque compte). Ils apparaissent sur la page et la carte du restaurant, sur la carte du livreur pendant le suivi, et dans les espaces pro.

## Restaurants partenaires
1. Le restaurant s'inscrit depuis l'application (voir plus haut), ou l'administrateur crée son compte dans http://localhost:3000/admin/ (« Ajouter un restaurant partenaire » : nom, catégorie, quartier, repère, position, horaires, modes). Un code de connexion s'affiche **une seule fois** ; « Nouveau code » en crée un autre si besoin (l'ancien cesse de fonctionner).
2. Le restaurateur se connecte avec ce code dans l'application : **Compte → Mon restaurant**. Dans l'onglet **Mon menu**, il ajoute ses rubriques et ses plats : nom, description, prix en FCFA et choix proposés au client (accompagnement obligatoire, suppléments payants…). Il peut modifier, mettre en rupture ou retirer un plat.
3. Il ouvre son restaurant avec l'interrupteur et garde la page ouverte (l'écran reste allumé sur les navigateurs qui le permettent) : les commandes arrivent dans l'onglet Commandes.

Un plat ou une rubrique retiré est caché mais conservé, car d'anciennes commandes le citent.

Chaque plat peut avoir une **photo** (prise avec le téléphone ou choisie dans la galerie, réduite automatiquement à moins de 550 Ko). Un plat peut être rendu **indisponible** avec une raison (« Épuisé », « En cuisson »…) et une heure de retour : les clients voient « Indisponible · En cuisson · retour à 18 h 00 », et le plat redevient disponible tout seul à cette heure.

## Livreurs et suivi en direct
1. Le livreur s'inscrit depuis l'application (« Devenir livreur »), ou l'administrateur crée son compte (nom, téléphone, moto ou voiture) dans l'admin : un code s'affiche une seule fois.
2. Le livreur se connecte dans l'application (**Compte → Livrer avec Winged Eats**), se met **en ligne** et partage sa position GPS. Il voit les livraisons acceptées par un restaurant à moins de 8 km, avec son gain, et en accepte une (une seule course à la fois ; si deux livreurs acceptent en même temps, un seul l'obtient).
3. Le client voit « Recherche d'un livreur… », puis le livreur trouvé et **sa moto ou sa voiture se déplacer sur la carte**, avec le trajet parcouru et le reste du chemin (vers le restaurant, puis vers son domicile).
4. Client et livreur se joignent **uniquement dans l'application** : messages (avec réponses rapides) et **appels audio** de téléphone à téléphone. Aucun numéro n'est échangé entre eux. Chacun est prévenu par une notification, même application fermée (le client l'active depuis la conversation).
   - **Coupures de réseau** : chacun voit si l'autre est dans l'application ; un message écrit sans réseau part tout seul au retour du réseau (« Reçu », « Lu ») ; le suivi et la course restent affichés sans réseau ; le code du client saisi sans réseau est vérifié au retour du réseau.
   - **Arrivée** : à moins de 100 m du point du client (ou « Je suis arrivé »), le client est prévenu.
   - **Notes** : juste après la livraison, le client note le livreur ; 30 min à 1 h plus tard (message à 45 min), le repas du restaurant. Les moyennes s'affichent sur les restaurants, la carte du livreur, les espaces pro et l'admin.
   - **Client injoignable** : le livreur le signale, le client est relancé, et la livraison apparaît dans le panneau « Assistance » de l'admin, avec les deux numéros (`SUPPORT_PHONE` : numéro de l'assistance montré au livreur, facultatif).
5. Au restaurant, la commande prête lui est remise (« Remettre à … » côté restaurateur, ou « J'ai récupéré la commande » côté livreur).
6. Chez le client, le livreur saisit le **code à 4 chiffres** du client pour terminer la livraison (5 essais au plus) et encaisse en espèces.

Sans livreur Winged Eats, le restaurant peut toujours confier la commande à son propre livreur. Les comptes « Démo » (`SEED_DEMO=1`) créent deux livreurs, Issa (moto) et Awa (voiture), avec un bouton « Simuler le trajet » pour essayer sans se déplacer. Depuis l'étranger (à plus de 50 km de tout restaurant), ces livreurs de test sont placés à Ouagadougou pour voir les courses.

Dans l'application client, **Compte → Mes commandes** donne le suivi et l'historique des commandes passées sur l'appareil.

Les restaurants de Google Maps qui ne sont pas encore partenaires sont affichés en vitrine (appeler, itinéraire) avec la mention « Bientôt sur Winged Eats ». Leurs fiches sont **triées** pour ne garder que de vrais restaurants bien renseignés (voir plus bas).

Pharmacies de garde et mobilité sont prévues après validation du module restaurants.

Écrans en **démonstration**, clairement signalés : paiement Orange Money et Moov Money, vérification par SMS, paiement des abonnements (les offres et les badges existent ; l'administrateur les attribue).

## Prérequis
- Node.js 22.13 ou plus récent (version testée : 24.14.0).
- Windows PowerShell ou tout terminal.

## Installation et lancement
```powershell
npm install
npm test
npm start
```

- Client : http://localhost:3000/client/
- Restaurateurs et livreurs : dans l'application, **Compte → Espace pro** (code remis par l'administrateur). Les anciennes adresses `/partner/` et `/courier/` y redirigent.
- Administration du tri des restaurants Google : http://localhost:3000/admin/ (mot de passe `ADMIN_PASSWORD`)

Pour essayer la commande sans vrai restaurant, ajoutez `SEED_DEMO=1` dans `.env` : trois restaurants fictifs et deux livreurs marqués « Démo » sont créés, et leurs codes s'affichent au démarrage. **Chez Maman Rose (démo) est ouvert 24h/24** : on peut y commander à toute heure, même sans restaurateur connecté (son interrupteur Ouvert/Fermé reste respecté). Avec `DEMO_CODE_SECRET` (un secret long, au hasard), ces codes sont **fixes** : ils restent les mêmes à chaque démarrage, même si la base est effacée, et l'admin les affiche (« Code de test »).

## Structure
- `server/` : API Express, logique métier (prix, livraison et retrait, statuts), base SQLite.
  - `services/orders.js` : commandes (livraison ou retrait), prix recalculés côté serveur.
  - `services/menu.js` : menu saisi par le restaurateur ; `services/partners.js` : comptes des restaurants.
  - `services/catalog.js` : restaurants commandables et indicateur Ouvert / Fermé.
  - `services/places.js` : restaurants Google Maps en direct.
  - `services/place-quality.js` et `services/categories.js` : tri et nettoyage des fiches Google.
  - `services/curation.js` et `curation.json` : décisions de tri de l'administrateur.
- `web/client/` : application client (installable sur téléphone).
- `web/client/pro.js` et `pro.css` : espaces restaurateur et livreur, chargés à la demande dans l'application.
- `web/admin/` : administration du tri des fiches Google.
- `test/` : tests (`npm test`).
- `docs/` : feuille de route, cadrage MVP, design, guide.

## Configuration
Tarifs et paramètres : [server/config.js](server/config.js) (frais de livraison, rayons de livraison et de retrait, commission, longueur du code).

Les clés se collent dans le fichier **`.env`** à la racine (jamais versionné ; modèle : `.env.example`). Redémarrez `npm start` après chaque modification.

### Google Maps (facultatif)
```
GOOGLE_PLACES_API_KEY=...     # clé serveur : Places API (New)
GOOGLE_MAPS_BROWSER_KEY=...   # clé navigateur : Maps JavaScript API (fond de carte)
```
Dans Google Cloud : activez « Places API (New) » et « Maps JavaScript API », liez un compte de facturation, et utilisez deux clés distinctes. Restreignez la clé navigateur à Maps JavaScript API et aux sites `https://hermes-bit.github.io/*` et `https://winged-eats-1.onrender.com/*`. Si la clé serveur est restreinte par adresse IP (serveur Render), elle sera refusée sur votre ordinateur (`ACCESS_DENIED`) : ajoutez votre adresse ou créez une clé de développement.

Les restaurants Google sont demandés **en direct** : rien n'est enregistré en base, conformément aux conditions de Google. Deux plafonds protègent la facture : `GOOGLE_MAX_CALLS_PER_MINUTE` et `GOOGLE_MAX_CALLS_PER_DAY`. Sans clé, l'application fonctionne avec ses seuls restaurants partenaires.

## Données Google : tri et nettoyage
Google renvoie autour d'un point tout ce qui ressemble à un lieu où manger : hôtels, discothèques, fiches sans vraie position, adresses faites de boîtes postales ou de numéros de téléphone. Winged Eats trie chaque fiche :

| Niveau | Règles | Dans l'application |
|---|---|---|
| Écartée | Pas un restaurant (hôtel, salle d'événement…), bar ou discothèque sans restauration, fermée | Masquée |
| À vérifier | Position par défaut de la ville ou partagée par plusieurs fiches, aucun avis, fiche presque vide, nom suspect (événementiel, hôtel, traiteur, téléphone) | Masquée tant qu'elle n'est pas validée |
| Visible | Le reste | Affichée |

L'affichage est aussi nettoyé : noms en MAJUSCULES remis en casse normale, adresses sans boîte postale, téléphone, code plus ni « Unnamed Road », note cachée sous 5 avis (« 3 avis · nouveau »), doublons fusionnés, catégories corrigées (un nom explicite comme « Pizzeria » ou « Maquis » passe avant le type Google).

### Trier à la main
1. Dans `.env`, ajoutez `ADMIN_PASSWORD=` suivi d'un mot de passe long, puis `npm start`.
2. Ouvrez http://localhost:3000/admin/, cherchez un quartier (Gounghin, Zogona, Ouaga 2000…).
3. Le filtre « À vérifier » s'ouvre en premier. Pour chaque fiche : **Valider** (affichée en premier, badge « Vérifié »), **Masquer**, ou **Automatique**. Vous pouvez aussi corriger la catégorie, indiquer le quartier (affiché à la place de l'adresse Google) et masquer les photos.
4. Les décisions sont écrites dans `server/curation.json` : uniquement l'identifiant Google et vos choix, jamais de nom, d'adresse ou de photo Google. Publiez ce fichier avec le code pour qu'elles s'appliquent en ligne.

Sans `ADMIN_PASSWORD` (cas du serveur en ligne), l'administration est fermée et les décisions publiées sont seulement lues.

## Version publiée
- Site : https://hermes-bit.github.io/winged-eats/ (branche `gh-pages`, fichiers de `web/`).
- Serveur : https://winged-eats-1.onrender.com (ce dépôt, `npm start`). Le site publié l'appelle pour les restaurants, les commandes et l'espace restaurateur.
- Attention : sur l'offre gratuite de Render, le disque est effacé à chaque redémarrage. Une base SQLite y perdrait les commandes ; il faut un disque persistant ou une base hébergée avant de prendre de vraies commandes.
- Variables du serveur Render : `SEED_DEMO=1`, `DEMO_CODE_SECRET` (codes de test fixes), `ADMIN_PASSWORD`, `VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY` (notifications), clés Google. Aucune n'est dans le dépôt.
- Phase de test : les pages portent `noindex` (absentes des moteurs de recherche). À retirer au lancement public.

## Façon de travailler
- `main` est toujours publiable : Render déploie automatiquement chaque envoi sur `main`.
- Chaque évolution se fait sur une branche (`fonction/inscriptions`, `correctif/…`), puis est fusionnée dans `main` quand les tests passent.
- GitHub lance les tests à chaque envoi (`.github/workflows/tests.yml`) : coche verte = publiable.
- Chaque version publiée est notée dans [CHANGELOG.md](CHANGELOG.md) et porte une étiquette Git (`v0.7.0`…).

## Limites actuelles
- Numéros de téléphone : burkinabè uniquement (8 chiffres, avec ou sans +226 / 00226).
- Appels dans l'application : ils passent directement d'un téléphone à l'autre grâce à un serveur STUN public. Sur certains réseaux mobiles, la liaison directe est impossible : il faudra un relais TURN avant le lancement (`TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`). Un appel n'est reçu que si l'application est ouverte, ou par la notification (Android ; iPhone avec l'application installée sur l'écran d'accueil).
- Paiement en espèces uniquement.
- Frais de livraison calculés à vol d'oiseau ; le trajet et l'heure d'arrivée suivent les rues (OSRM, données OpenStreetMap). Service principal : FOSSGIS ; secours : serveur de démonstration OSRM (`ROUTING_FALLBACK_URL`). Sans réponse, le dernier itinéraire connu est repris : jamais de ligne droite.
- Restaurateurs et livreurs : connexion par code. Inscription depuis l'application, validée par l'administrateur ; abonnements attribués par l'administrateur (pas encore de paiement).
- Sur l'offre gratuite de Render, les candidatures disparaissent aussi à chaque redémarrage du serveur : l'application du candidat le signale et propose de la renvoyer.
- Paiement dans l'application (Orange Money, Moov Money) : nécessite un contrat avec un agrégateur de paiement (CinetPay, Ligdicash…).
- Clients : connexion par e-mail (Supabase) ; la connexion par téléphone +226 et SMS reste à faire.

## Données locales
La base est créée dans `data/winged_eats.db` (non versionnée). Les anciennes bases sont mises à niveau automatiquement (colonnes de livraison et de retrait).
