# Journal des versions de Winged Eats

Chaque version publiée est notée ici, de la plus récente à la plus ancienne. Le numéro de version
est aussi dans `package.json`, affiché dans l'application (Compte, en bas) et donné par le serveur
(`/api/config`). Chaque version publiée porte une étiquette Git (`v0.7.0`…), visible sur GitHub.

## Règles de numérotation : MAJEUR.MINEUR.CORRECTIF

- **CORRECTIF** (0.7.0 → 0.7.1) : correction d'un défaut, sans nouvelle fonction.
- **MINEUR** (0.7.0 → 0.8.0) : nouvelle fonction, compatible avec ce qui existe.
- **MAJEUR** (0.9.0 → 1.0.0) : changement qui oblige à agir (ancienne application des stores à
  mettre à jour, données à migrer à la main), ou lancement public.
- Tant que Winged Eats est en test, les versions restent en **0.x**. La **1.0.0** sera la version
  du lancement public (stores, vrais restaurants, base de données qui conserve les données).

L'application des stores (enveloppe Flutter, `mobile/pubspec.yaml`) a son propre numéro, par
exemple `1.0.0+1` : elle ne change que si son nom, son icône ou ses autorisations changent ; le
reste (écrans, commandes, menus) est mis à jour en ligne sans passer par les stores. Le nombre
après `+` augmente à chaque envoi à Google Play ou à l'App Store.

## Façon de travailler

- `main` est toujours publiable : Render déploie automatiquement chaque envoi sur `main`.
- Chaque évolution se fait sur sa propre branche (`fonction/inscriptions`, `correctif/…`) et n'est
  fusionnée dans `main` que lorsque les tests passent.
- GitHub relance tous les tests à chaque envoi (onglet Actions) : coche verte = publiable.
- Les secrets (clés Google, clés de notification, mots de passe) restent dans `.env` en local et
  dans les variables de Render en ligne. Jamais dans le dépôt.

## Publier une version

1. `npm test` : tous les tests doivent passer.
2. Ajouter la version en haut de ce journal (Ajouté, Modifié, Corrigé, Retiré) avec la date.
3. Mettre le même numéro dans `package.json` (`npm version 0.8.0 --no-git-tag-version`).
4. Enregistrer : `git commit -m "Version 0.8.0 : …"`, puis l'étiquette : `git tag -a v0.8.0 -m "…"`.
5. Pousser : `git push origin main --follow-tags` ; Render redéploie le serveur, puis publier le site
   (branche `gh-pages`).
6. Vérifier en ligne : le bas de Compte affiche le nouveau numéro.
7. En cas de problème : Render permet de relancer la version précédente ; dans Git, l'étiquette
   précédente donne le code exact de chaque version.

## Avant le lancement public (1.0.0)

- Base de données qui conserve les données (aujourd'hui, le serveur gratuit efface tout à chaque
  redémarrage).
- Retirer `noindex` des pages (aujourd'hui, le site de test est exclu des moteurs de recherche).
- Ne plus créer les comptes de démonstration (`SEED_DEMO` vide) ; mot de passe admin changé.
- Notre propre serveur d'itinéraires (OSRM avec la carte du Burkina, `ROUTING_URL`) : le serveur
  public de FOSSGIS n'accepte qu'un usage léger (une demande par seconde au plus).

---

## 0.20.1 · 08/12/2026
### Corrigé
- Connexion par e-mail (Supabase) : les liens de confirmation et de réinitialisation ramènent toujours
  à l’application publiée (`https://hermes-bit.github.io/winged-eats/client/`), et l’arrivée par un
  de ces liens ouvre directement l’application connectée. Correction faite le 08/12 directement sur le
  site (commit 2a4eff1), reportée ici dans le code source pour qu’aucune publication ne l’efface.

## 0.20.0 · 08/12/2026
### Ajouté
- Livreur : « Voir les zones qui commandent » (écran d’attente et liste des courses). Une feuille du
  bas montre la carte des quartiers actifs (pastille plus grande et plus foncée quand ça commande plus ;
  « ! » et anneau rouge quand il manque des livreurs) et les 3 quartiers les plus actifs près du livreur,
  avec les commandes à livrer de la dernière heure, celles qui attendent un livreur, les autres livreurs
  disponibles, la distance et « Y aller ». Mis à jour chaque minute.
- Serveur : `GET /api/courier/zones`, calculé une fois par minute pour tous les livreurs ; commandes
  comptées au quartier du restaurant ; aucune adresse de client ni position d’un autre livreur ; moins
  de 3 commandes dans l’heure : nombre exact masqué. Quartiers du serveur (`server/services/quartiers.js`)
  identiques à ceux de l’application (vérifié par un test).
- Aide et Confidentialité complétées (zones des livreurs).

## 0.19.0 · 02/12/2026
### Ajouté
- Historique et bilans des partenaires :
  - restaurateur : nouvel onglet « Historique » ; livreur : sous ses gains (onglet « Gains ») ;
  - bilans par jour (14 derniers), semaine (12), mois (12) ou année (toutes), en remontant dans le
    temps avec ‹ ; barres du montant (part du restaurant, gains du livreur) ou du nombre de
    commandes ; totaux de la période et depuis le début ;
  - commandes passées (livrées, retirées, refusées, annulées ; courses livrées pour le livreur), de
    toute la période ou de la barre touchée, page par page, sans le numéro du client ;
  - serveur : `GET /api/partner/history|stats` et `GET /api/courier/history|stats`.
- Compte → « Aide et informations » (aussi depuis les espaces pro) : Aide, Gérer le compte Winged
  Eats (dont « Effacer les données de ce téléphone »), Communication, Confidentialité, Accessibilité,
  Conditions d’utilisation, À propos, Informations sur l’entreprise. Les coordonnées et
  l’immatriculation de la société restent « à compléter ». Ces pages remplacent les anciennes fiches
  « Aide » et « Paramètres ».

## 0.18.0 · 02/12/2026
### Ajouté
- Une application plus vivante (tout reste immobile si le téléphone demande moins d'animations) :
  - passage d'une page à l'autre : la page suivante arrive de la droite, et repart à droite au
    retour ; fondu entre les onglets du bas ; en ouvrant un restaurant, la photo de sa carte
    s'agrandit jusqu'en haut de sa page ;
  - accueil : les blocs et les cartes apparaissent l'un après l'autre ;
  - ajout au panier : la photo du plat file vers le panier, qui rebondit avec son compteur ;
  - commande envoyée : coche qui se dessine, « Commande envoyée ! », puis le suivi ;
  - suivi : la barre d'étapes se remplit en glissant et chaque étape s'allume, les minutes
    d'arrivée défilent, confettis à la livraison (une fois par commande) ;
  - favoris : le cœur éclate ; notes : les étoiles s'allument une à une ; cartes et lignes
    s'enfoncent légèrement sous le doigt ;
  - livreur : une nouvelle course monte avec un halo qui pulse, « En ligne » s'allume avec une
    onde verte, les gains défilent jusqu'à leur montant ;
  - restaurateur : une nouvelle commande entre en glissant, les compteurs qui changent défilent,
    une commande qui change d'étape glisse jusqu'à sa nouvelle place.

## 0.17.0 · 02/12/2026
### Ajouté
- Transition en passant d'un espace à l'autre (compte client → espace livreur ou restaurateur, et
  retour en mode client) : un voile aux couleurs de l'espace s'ouvre en cercle depuis le doigt,
  l'icône de l'espace apparaît avec ses ondes (« Espace livreur », « Mon restaurant », « Winged Eats
  · Mode client »), puis le nouvel espace s'ouvre dans une fenêtre arrondie, comme à l'ouverture de
  l'application. Le voile reste le temps que l'espace pro se charge (rien d'inachevé à l'écran).

## 0.16.0 · 02/12/2026
### Ajouté
- Nouvel écran d'ouverture, comme la vidéo de présentation : l'icône grandit dans un halo doré,
  des ondes s'en écartent, puis « Winged Eats », « Vos bonnes adresses, tout près. » et « Préparé
  avec soin pour vous » apparaissent ; l'accueil s'ouvre ensuite dans une fenêtre aux coins
  arrondis qui s'agrandit jusqu'à l'écran entier (3 s, puis 0,75 s de transition ; immobile si le
  téléphone demande moins d'animations).

### Corrigé
- Messages du livreur quand le client n'est pas sur l'écran de suivi (accueil, menus, commandes) :
  le téléphone ne les relevait plus, le livreur restait sur « Envoyé » et le client ne voyait rien.
  Pendant une livraison, l'application les relève maintenant partout : le livreur voit « Reçu »,
  le client voit un bandeau en haut de l'écran (« Voir » ouvre la conversation) et une pastille sur
  la carte de la commande en cours ; un appel du livreur affiche « Répondre ». L'écran de suivi et
  la conversation ne changent pas.

## 0.15.1 · 02/12/2026
### Corrigé
- Fiche de suivi réduite : le haut de la carte sombre du statut dépassait en bas de l'écran (iPhone
  surtout). Réduite, la fiche ne garde que l'essentiel (le livreur et ses boutons ; sans livreur, le
  haut du statut), entière, arrondie et avec sa marge du bas. Même chose pour la fiche de course du
  livreur (étape, destination, boutons Message, Appeler, GPS).

## 0.15.0 · 02/12/2026
### Ajouté
- Notes après la livraison :
  - la livraison, juste après : fenêtre « Comment s'est passée la livraison avec Issa ? » (étoiles,
    mots-clés, commentaire facultatif), proposée une fois, et sur la fiche de suivi ;
  - le repas, une fois goûté : notable 30 min après la livraison, et message « Comment était votre
    repas ? » envoyé 45 min après (une seule fois, notifications activées) ; invitation aussi sur l'accueil.
- Moyennes des notes : sur les cartes et la page des restaurants, sur la carte du livreur pendant le
  suivi, dans le profil du livreur, dans l'onglet Restaurant du restaurateur et dans l'admin.
### Modifié
- Feuilles du bas : toutes les fenêtres qui montent du bas se ferment en les tirant vers le bas ou
  avec la croix. La fiche de suivi et la fiche de course du livreur sont posées sur la carte : on les
  réduit en les tirant (ou d'un toucher sur la poignée) pour voir toute la carte. La conversation se
  ferme en la tirant vers le bas.
- Statut de la livraison : carte sombre avec l'heure d'arrivée, le véhicule, les étapes en pastilles
  (Reçue, Préparation, En route, Arrivée) et « Suivre sur la carte » (réduit la fiche). Même style pour
  la carte « commande en cours » et l'invitation à noter de l'accueil.
### Corrigé
- La carte « commande en cours » de l'accueil ne s'affichait plus.

## 0.14.1 · 02/12/2026
### Corrigé
- Carte qui restait bloquée sur « Carte indisponible » (paiement, suivi, course du livreur) :
  - la bibliothèque de carte (MapLibre 4.7.1) est servie avec l'application au lieu d'un serveur
    extérieur, et le téléphone la garde ;
  - une tuile, une police ou une image qui ne charge pas n'arrête plus la carte ;
  - le style de carte est redemandé s'il ne répond pas, et la carte s'affiche dès qu'il est prêt ;
  - en dernier recours, « Réessayer », et nouvel essai automatique au retour du réseau.
- Trajet du livreur tracé en ligne droite quand le service d'itinéraires ne répondait pas :
  - service d'itinéraires de secours (serveur OSRM de démonstration) si le principal est saturé ou en panne ;
  - sinon, le dernier itinéraire par les rues vers la même destination, repris du point le plus proche ;
  - jamais de ligne droite : sans itinéraire connu, aucun tracé (l'heure d'arrivée reste estimée) ;
    l'application garde aussi le dernier tracé par les rues entre deux actualisations.
### Modifié
- Conversation avec le livreur : effet « verre dépoli » transparent, la carte et le suivi restent
  visibles derrière ; sur téléphone, la conversation monte comme une feuille. Fiche de suivi
  translucide sur tablette.

## 0.14.0 · 02/12/2026
### Ajouté
- Messagerie client ↔ livreur dans l'application, pendant toute la livraison : messages, réponses rapides
  (« Je descends », « J'arrive dans 5 min »…), pastille des messages non lus.
- Appels audio dans l'application, de téléphone à téléphone (WebRTC) : sonnerie, Répondre / Refuser,
  micro coupé, durée ; la conversation garde la trace (« Appel · 1 min 05 », « Appel manqué »).
- Notifications des messages et appels : le livreur (s'il les a activées), le client (« Activer » dans
  la conversation), même application fermée.
- Coupures de réseau (niveau 1, sans frais) :
  - présence de l'autre (« en ligne », « hors de l'application depuis 3 min · prévenu par notification ») ;
  - messages écrits sans réseau gardés sur le téléphone (« En attente du réseau ») et envoyés tout seuls
    au retour du réseau, sans doublon ; accusés « Envoyé », « Reçu », « Lu » ;
  - suivi de commande affiché sans réseau (dernière version, code de remise compris) ; course du livreur
    affichée sans réseau ; code du client saisi sans réseau vérifié au retour du réseau ;
  - « Votre livreur est arrivé » automatique (à moins de 100 m du point du client) ou « Je suis arrivé » ;
  - « Client injoignable » : le client est relancé, le livreur l'attend 10 minutes, et le panneau
    « Assistance » de l'admin affiche la livraison avec les numéros du client et du livreur.
### Modifié
- Aucun numéro n'est plus échangé entre le client et le livreur : le bouton « Contacter » (appel,
  WhatsApp, SMS) est remplacé par Message et Appeler dans l'application. Le restaurant garde le numéro
  du livreur et celui du client.
- Numéros de téléphone : avec ou sans indicatif (+226, 00226, 226) ou les 8 chiffres seuls, toujours
  compris comme burkinabè ; le champ affiche « +226 » devant. Les autres pays sont refusés.
- Chaque commande reçoit une clé secrète gardée par le téléphone du client : elle seule ouvre la
  messagerie et les appels de cette commande.

## 0.13.0 · 01/12/2026
### Ajouté
- Inscriptions depuis l'application : « Inscrire mon restaurant » et « Devenir livreur ». Formulaire
  court (restaurant : nom, cuisine, ville, quartier, repère, position facultative prise sur place,
  responsable, téléphone ; livreur : nom, ville, quartier, moto ou voiture, pièces, téléphone),
  abonnement souhaité, consentement à être appelé.
- Suivi de la candidature dans l'espace pro : en cours d'examen (avec « Retirer ma candidature »),
  acceptée, ou non retenue avec son motif. Acceptée : le code de connexion arrive une seule fois sur le
  téléphone du candidat, qui ouvre directement son espace. Le code n'est jamais enregistré en clair.
- Administration : panneau « Candidatures » (en attente, acceptées, refusées) ; acceptation avec la
  position du restaurant, la catégorie, l'abonnement et le badge « Vérifié » ; refus avec motif.
- Badges montrés aux clients : « Vérifié » et abonnement (Essentiel, Pro, Premium pour les
  restaurants ; Standard, Pro pour les livreurs), sur la page et la carte du restaurant, sur la carte
  du livreur pendant le suivi, avec une explication en touchant les badges. Réglables dans l'admin
  sur chaque compte ; visibles dans l'onglet Restaurant et le profil du livreur.
- Comptes de démonstration : Chez Maman Rose vérifié Premium, Le Baobab vérifié Pro, Issa vérifié
  Pro, Awa vérifiée Standard.
### Modifié
- Base de données : colonnes `verified` et `plan` (restaurants, livreurs) et table `applications`,
  ajoutées automatiquement aux bases existantes.
- Page Abonnements : bouton « Inscrire mon restaurant » ou « Devenir livreur ».

## 0.12.1 · 01/12/2026
### Modifié
- « Bons plans à moins de 3 000 F » : chaque plat est une vraie carte (grande image du plat, nom,
  restaurant, prix en rouge), avec le bouton + posé sur l'image. Deux cartes et demie sur téléphone,
  trois sur petite tablette, cinq à six sur grande tablette ; toutes les cartes ont la même hauteur.
### Corrigé
- Sur tablette, les titres des rubriques de l'accueil sont alignés sur les cartes en dessous (ils
  étaient décalés vers la gauche).
- Sur petit téléphone, le titre « Bons plans » ne se coupe plus au milieu du prix (« 3 / 000 F »).

## 0.12.0 · 01/12/2026
### Ajouté
- Panier flottant : dès qu'un plat est choisi (par exemple dans « Bons plans »), le panier s'affiche
  au-dessus de la barre du bas (restaurant, nombre d'articles, total) ; une touche l'ouvre, la croix
  le vide après confirmation.
- Bouton panier en haut à droite (accueil et page du restaurant), avec le nombre d'articles.
- « Vider le panier » sur l'écran du panier.
### Modifié
- Suivi sur tablette : la carte occupe tout l'écran et la fiche de suivi flotte dessus (plus de zones
  blanches sur les côtés) ; le trajet se cadre dans la partie visible de la carte.

## 0.11.1 · 01/12/2026
### Modifié
- Où livrer : on tape son quartier et l'application propose les quartiers qui correspondent (début
  du nom d'abord, sans tenir compte des accents ; la partie tapée en gras ; Entrée choisit la première
  suggestion). Plus de liste complète ; les derniers quartiers choisis sont proposés.
### Corrigé
- L'application occupe tout l'écran sur tous les téléphones et toutes les tablettes (de 320 à 1366 px
  et plus) : rangées, listes et menu se réorganisent par paliers ; panier, compte et commandes restent
  en colonne lisible au centre des grands écrans. Vérifié sur 9 écrans × 12 tailles, sans débordement.
- Tablette, espaces restaurateur et livreur : la barre latérale passait par-dessus la barre du haut
  (logo et nom coupés sur iPad). Elle se place maintenant sous la barre du haut, quelle que soit sa
  hauteur (zone de l'heure sur iPad, rotation de l'écran) ; colonne blanche jusqu'en bas de l'écran.
- iPhone : haut de l'accueil vide quelques secondes, puis saut de la page. Ombre de l'illustration de
  la bannière retirée (très lente à dessiner sur iPhone) ; position de défilement gérée par
  l'application (Safari ne la restaure plus à la réouverture).

## 0.11.0 · 01/12/2026
### Ajouté
- Espace restaurateur façon application, sur téléphone et tablette : barre du haut (logo, nom,
  Ouvert / Fermé), onglets Commandes, Menu et Restaurant (en bas sur téléphone, à gauche sur
  tablette).
- Onglet Restaurant : photo de couverture et logo à ajouter, changer ou retirer ; modes livraison
  et retrait ; notifications ; mode client ; déconnexion.
- Photo de couverture du restaurant : en haut de sa page et sur sa carte dans l'application, à la
  place de l'illustration de sa catégorie.
- Application client sur tablette : elle s'élargit (fini la colonne de téléphone au milieu),
  rangées avec plus de restaurants, listes en grille, menu sur deux colonnes.
### Modifié
- Les modes livraison / retrait passent de l'onglet Menu à l'onglet Restaurant.
- Base : la table des photos accepte les couvertures (mise à jour automatique, photos gardées).

## 0.10.0 · 01/12/2026
### Ajouté
- Espace livreur façon application, sur téléphone et tablette : barre du haut (photo, nom, bouton
  En ligne), onglets Courses, Gains et Profil ; course en cours avec la carte en grand et une fiche
  dessous (à côté sur tablette, onglets à gauche) ; offres en cartes ; attente avec radar.
- Gains du livreur : aujourd'hui, 7 jours et depuis le début (frais des courses terminées).
- Photo du livreur (onglet Profil) : le client la voit dans le suivi, pour le reconnaître.
- Logo du restaurant : affiché sur sa carte, en haut de sa page et dans le suivi (l'envoi du logo
  arrive avec le nouvel espace restaurateur).
- Photo du client dans Compte, gardée sur son téléphone seulement.
- Adresses des photos à jeton aléatoire : on ne peut pas parcourir les photos des livreurs.
### Corrigé
- Codes de test : les mêmes partout (ordinateur et serveur en ligne). Au démarrage, les comptes de
  test retrouvent leur code fixe, même dans une base créée avant les codes fixes.

## 0.9.2 · 01/12/2026
### Modifié
- Avatar des livreurs en voiture : la voiture Winged Eats vue de dessus (fournie), tournée dans
  sa direction, comme le livreur à moto.
### Corrigé
- Suivi : la barre de navigation (Accueil, Rechercher…) ne recouvre plus la fiche de suivi ; l'écran
  est en plein écran, avec son bouton retour.
- Suivi : l'étiquette « Votre livraison » reste au-dessus du livreur quand il arrive.

## 0.9.1 · 01/12/2026
### Modifié
- Nouveau logo du livreur à moto, vu de dessus, sur la carte de suivi, la fiche du livreur, l'en-tête
  et la carte de l'espace livreur ; il se tourne dans la direction où le livreur roule. Les livreurs
  en voiture ont une voiture vue de dessus aux mêmes couleurs.
### Corrigé
- Précision des itinéraires :
  - le trajet restant ne coupe plus les virages : il repart du point de la rue où se trouve le livreur ;
  - entre deux positions reçues, le véhicule roule le long des rues, même quand une nouvelle position
    arrive avant la fin de son déplacement ;
  - l'itinéraire part de la position exacte du livreur (à ~1 m, au lieu de ~100 m), et il est
    recalculé dès que le livreur s'en écarte de 40 m ;
  - la trace du livreur est enregistrée tous les 8 m ;
  - « Simuler le trajet » passe par chaque virage (un point tous les ~40 m, une position par seconde).
- Vue d'ensemble du suivi : l'épingle « Votre livraison » n'est plus cachée par les mentions de la carte.

## 0.9.0 · 01/12/2026
### Ajouté
- Suivi de livraison façon application : grande carte avec le restaurant et « Votre livraison »
  nommés, livreur au centre d'un halo, boutons Localiser et Trajet, fiche du bas avec le livreur,
  bouton Contacter (appel, WhatsApp, SMS), « Arrivée dans X min » et barre en trois étapes.
- Itinéraires par les rues (données OpenStreetMap) au lieu de lignes droites, pour le client et le
  livreur : trajet restant en trait plein, étape suivante en pointillé, chemin parcouru en rouge.
  Le trajet suit le livreur ; s'il quitte l'itinéraire, un nouveau est calculé.
- Heure d'arrivée estimée : préparation restante, trajet jusqu'au restaurant, remise, trajet
  jusqu'au client. À emporter : heure à laquelle la commande sera prête.
- Point de livraison précis à la commande : position GPS ou épingle déplacée sur la porte.
- « Simuler le trajet » (livreurs de test) : le véhicule suit les rues.
### Retiré
- Le repère obligatoire à la commande : le livreur a le point exact sur sa carte.
### Modifié
- Les tests n'utilisent plus le fichier `.env` local ni le service d'itinéraires (`test/test.env`).

## 0.8.0 · 01/12/2026
### Ajouté
- Chez Maman Rose (démo) est ouvert 24h/24 pour les tests : on peut y commander à toute heure, même
  sans restaurateur connecté. Son interrupteur Ouvert/Fermé reste utilisable pour tester « Fermé ».
  L'admin (« Ouvert 24h/24 · test ») et son espace restaurateur l'indiquent. Les autres restaurants
  gardent la règle normale.
- Livreurs de test (Issa, Awa) utilisables depuis l'étranger : loin de Ouagadougou (plus de 50 km
  de tout restaurant), leur véhicule est placé à Ouaga. Ils voient les courses, reçoivent les
  notifications, et « Simuler le trajet » les fait rouler. Les vrais livreurs gardent leur GPS.
### Corrigé
- Les livreurs de test ne voyaient aucune course quand leur téléphone était hors du Burkina (règle
  des 8 km autour de leur position réelle).
- Espace pro : les téléphones chargent bien la dernière version (numéro de fichier oublié en 0.7.0).

## 0.7.0 · 01/12/2026
### Ajouté
- Notifications aux restaurateurs : sonnerie et vibration à chaque nouvelle commande, y compris
  téléphone verrouillé (notifications du téléphone, si le restaurateur les a autorisées).
- Notifications aux livreurs proches (8 km) dès qu'un restaurant accepte une livraison, et de nouveau
  si un livreur se désiste.
- Bouton « Pas intéressé » : un livreur écarte une course qu'il ne veut pas faire.
- Numéro de version affiché dans l'application et donné par le serveur ; ce journal des versions.
- Tests automatiques sur GitHub à chaque envoi.
### Corrigé
- Codes de test en ligne : ils changeaient à chaque réveil du serveur gratuit. Ils sont désormais
  fixes (`DEMO_CODE_SECRET`) et affichés dans l'admin.
- Suppression d'un plat ou d'une photo depuis le site publié (méthode DELETE refusée).
- Bouton « Activer » des notifications coupé sur téléphone.
### Modifié
- Site de test exclu des moteurs de recherche (`noindex`) jusqu'au lancement public.

## 0.6.0 · 01/12/2026
### Modifié
- Une seule application : les espaces restaurateur et livreur sont dans Compte → Espace pro.
  Les anciennes adresses `/partner/` et `/courier/` y redirigent.

## 0.5.0 · 01/12/2026
### Ajouté
- Livreurs Winged Eats (moto ou voiture) : courses proches, acceptation, remise avec le code du
  client. Suivi en direct du livreur sur la carte du client, avec son trajet.
- Photos des plats ; plat indisponible avec raison et heure de retour.
- Compte → Mes commandes.

## 0.4.0 · 01/12/2026
### Ajouté
- Commande en livraison à domicile ou à emporter (retrait sur place).
- Indicateur Ouvert / Fermé fondé sur la présence du restaurateur.
- Menu saisi par le restaurateur ; comptes restaurateurs créés par l'administrateur.
- Tri et nettoyage des fiches Google Maps ; administration du tri.
- Application mobile Flutter (enveloppe de l'application web).

## 0.3.0 · 28/11/2026
### Ajouté
- Restaurants réels de Google Maps, recherche par quartier, carte, favoris, connexion par e-mail.

## 0.2.0 · 25/11/2026
### Modifié
- Design de la maquette appliqué à l'application.

## 0.1.0 · 25/11/2026
### Ajouté
- Première version : commande de repas à Ouagadougou, espace restaurateur.
