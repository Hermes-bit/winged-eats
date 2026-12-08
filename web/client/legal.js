'use strict';

// Pages d'information de Winged Eats : aide, compte, communication, confidentialité, accessibilité,
// conditions d'utilisation, à propos, informations sur l'entreprise. Chargé seulement à l'ouverture
// d'une de ces pages (#/infos/…), par app.js qui les met en page.
//
// Format d'une section, affichée dans cet ordre : { h: titre, p: [paragraphes], list: [puces],
// qa: [[question, réponse]], fields: [[libellé, champ de COMPANY]], note: [paragraphes après la liste],
// action: nom d'un bouton ou d'un état fourni par app.js }.
// Dans les textes, {contact} devient les coordonnées de l'assistance et {societe} le nom de la société ;
// un champ de COMPANY encore à null s'affiche « à compléter ».
//
// Textes à faire relire par un juriste avant l'ouverture au public. Références vérifiées :
// - loi n°001-2021/AN du 30 mars 2021 (protection des données personnelles), autorité : la CIL ;
// - loi n°045-2009/AN du 10 novembre 2009 (services et transactions électroniques) ;
// - loi n°016-2017/AN du 27 avril 2017 (organisation de la concurrence, protection du consommateur).

(function attach(global) {
  // Informations de la société qui édite Winged Eats : à remplir dès qu'elles sont connues.
  const COMPANY = {
    name: null, // raison sociale
    form: null, // forme juridique (SARL, SAS, entreprise individuelle…)
    capital: null, // capital social
    address: null, // siège social
    rccm: null, // numéro RCCM
    ifu: null, // numéro IFU
    director: null, // directeur de la publication
    email: null, // e-mail de l'assistance
    phone: null, // téléphone de l'assistance (+226 …)
    cil: null, // référence de la déclaration ou de l'autorisation auprès de la CIL
  };
  const UPDATED = '8 décembre 2026';

  const PAGES = [
    {
      slug: 'aide',
      title: 'Aide',
      icon: 'help',
      sub: 'Commander, suivre, payer, régler un problème',
      intro: 'Les réponses aux questions les plus fréquentes. Vous ne trouvez pas la vôtre ? Écrivez à {contact}.',
      sections: [
        { h: 'Commander', qa: [
          ['Comment passer une commande ?', 'Choisissez votre ville et votre quartier, puis un restaurant partenaire (badge « Livraison » ou « À emporter »). Ajoutez vos plats, ouvrez « Voir le panier », indiquez votre nom et votre numéro, placez votre point de livraison sur la carte, puis validez. Le restaurant reçoit la commande aussitôt.'],
          ['Livraison ou à emporter ?', 'En livraison, un livreur Winged Eats vous apporte la commande ; les frais dépendent de la distance et sont affichés avant de valider. À emporter, vous passez la récupérer au restaurant, sans frais de livraison.'],
          ['Comment payer ?', 'Pour le moment, en espèces : au livreur à la livraison, ou au comptoir pour une commande à emporter. Le paiement mobile arrive bientôt. Préparez l’appoint si vous le pouvez.'],
          ['Puis-je annuler ?', 'Oui, depuis l’écran de suivi, tant que le restaurant n’a pas accepté la commande. Ensuite, la préparation a commencé : contactez {contact}.'],
          ['À quoi sert le code de remise ?', 'Ce code à 4 chiffres prouve que la commande vous a bien été remise. Donnez-le au livreur, ou au comptoir, seulement au moment où vous recevez votre commande, jamais avant.'],
          ['Pourquoi certains établissements ne se commandent pas ?', 'Les établissements affichés depuis Google Maps ne sont pas encore partenaires de Winged Eats : vous pouvez les appeler depuis leur fiche. Seuls les restaurants partenaires se commandent dans l’application.'],
        ] },
        { h: 'Suivre ma commande', qa: [
          ['Où en est ma commande ?', 'L’écran de suivi montre l’étape (reçue, en préparation, en route, arrivée), le livreur sur la carte et l’heure d’arrivée estimée ; il se met à jour tout seul. Depuis l’accueil, touchez la carte « commande en cours ».'],
          ['Comment joindre mon livreur ?', 'Avec les boutons Message et Appeler de l’écran de suivi. Les appels passent par internet : vos numéros restent privés, de part et d’autre.'],
          ['Je n’ai plus de connexion', 'Vos messages partent dès le retour du réseau et la dernière étape connue reste affichée. Si le livreur n’arrive pas à vous joindre à votre point de livraison, il vous attend 10 minutes.'],
          ['Être prévenu, application fermée', 'Touchez « Activer » dans la conversation avec le livreur : vous recevez ses messages et ses appels même quand l’application est fermée.'],
        ] },
        { h: 'Après la livraison', qa: [
          ['Noter la livraison et le repas', 'Juste après la livraison, vous pouvez noter le livreur ; 30 minutes plus tard, le repas. Vos notes aident les autres clients et nos partenaires.'],
          ['Un problème avec ma commande ?', 'Article manquant, erreur, produit abîmé, retard important : signalez-le le jour même à {contact}, avec le numéro de la commande. Nous cherchons la solution avec le restaurant ou le livreur.'],
        ] },
        { h: 'Restaurateurs et livreurs', qa: [
          ['Inscrire mon restaurant ou devenir livreur', 'Compte → Espace pro → « Mon restaurant » ou « Livrer avec Winged Eats », puis remplissez la candidature. Winged Eats vérifie vos informations et vous donne un code de connexion personnel.'],
          ['J’ai perdu mon code de connexion', 'Contactez {contact} : un nouveau code vous est remis et l’ancien ne fonctionne plus.'],
          ['Les zones qui commandent (livreurs)', 'Dans l’onglet Courses, « Voir les zones qui commandent » montre, par quartier, les commandes à livrer de la dernière heure, celles qui attendent un livreur et les autres livreurs disponibles. Les chiffres sont mis à jour chaque minute. Rapprochez-vous des quartiers où il manque des livreurs, sans jamais prendre de risque sur la route.'],
          ['Mon historique et mes gains','Restaurateurs : onglet « Historique ». Livreurs : onglet « Gains ». Vous y retrouvez vos commandes passées et vos totaux par jour, semaine, mois ou année, et depuis le début.'],
          ['Badges et abonnements', 'Le badge « Vérifié » signifie que Winged Eats a contrôlé l’identité et les documents du partenaire. Les abonnements (livreur Standard ou Pro ; restaurant Essentiel, Pro ou Premium) donnent plus de visibilité ; pendant la phase de test, ils sont attribués par Winged Eats.'],
        ] },
      ],
    },
    {
      slug: 'compte',
      title: 'Gérer le compte Winged Eats',
      icon: 'user',
      sub: 'Vos informations, la connexion, l’effacement des données',
      sections: [
        { h: 'Votre compte', p: [
          'Winged Eats fonctionne sans création de compte : votre nom, votre numéro et vos adresses sont gardés sur ce téléphone et vous sont proposés à chaque commande.',
          'La connexion par adresse e-mail est facultative (Compte → Se connecter).',
        ] },
        { h: 'Modifier vos informations', list: [
          'Nom et numéro : modifiez-les dans le formulaire de commande ; les nouveaux sont gardés pour la fois suivante.',
          'Adresse de livraison : Compte → Ville, ou en haut de l’accueil.',
          'Photo : touchez votre photo dans Compte. Elle reste sur ce téléphone et n’est jamais envoyée.',
        ] },
        { h: 'Restaurateurs et livreurs', p: [
          'Votre espace s’ouvre avec un code de connexion personnel : ne le partagez pas. Pour vous déconnecter, utilisez « Se déconnecter » dans l’onglet Restaurant ou Profil.',
          'Changement de téléphone, code perdu, informations à corriger (nom, numéro, véhicule, adresse de l’établissement) : contactez {contact}. La photo, le logo, la couverture et le menu se modifient directement dans votre espace.',
        ] },
        { h: 'Effacer vos données', p: [
          '« Effacer les données de ce téléphone » supprime de cet appareil votre adresse, votre panier, vos favoris, votre liste de commandes, votre photo et vos préférences, et vous déconnecte.',
          'Pour supprimer aussi ce que Winged Eats garde sur ses serveurs (commandes, messages, notes, candidature), écrivez à {contact} en indiquant le numéro utilisé pour vos commandes. Nous répondons dans un délai d’un mois au plus. Certaines informations peuvent être gardées le temps imposé par la loi (comptabilité, litige en cours).',
        ], action: 'clear-device' },
      ],
    },
    {
      slug: 'communication',
      title: 'Communication',
      icon: 'bell',
      sub: 'Notifications, messages et appels',
      sections: [
        { h: 'Ce que nous vous envoyons', list: [
          'Clients : les messages et les appels de votre livreur pendant une livraison, et un seul message « Comment était votre repas ? » environ 45 minutes après la livraison.',
          'Restaurateurs : une alerte à chaque nouvelle commande.',
          'Livreurs : une alerte quand une course est disponible près de vous, et les messages du client.',
        ], note: [
          'Nous n’envoyons ni publicité, ni SMS, ni e-mail commercial. Si cela devait changer, nous vous demanderions d’abord votre accord, et vous pourriez refuser à tout moment.',
        ] },
        { h: 'Activer ou couper les notifications', p: [
          'Les notifications ne sont envoyées que si vous les avez autorisées sur ce téléphone (bouton « Activer »). Pour les couper, ouvrez les réglages de notifications de votre téléphone ou de votre navigateur, à la rubrique Winged Eats.',
        ], action: 'notifications' },
        { h: 'Messages et appels dans l’application', list: [
          'Ils servent uniquement à la commande en cours, entre le client et son livreur. La conversation se ferme à la fin de la livraison.',
          'Vos numéros de téléphone ne sont pas échangés. Les appels passent par internet, de téléphone à téléphone, et ne sont pas enregistrés.',
          'Les messages écrits sont gardés avec la commande : ils peuvent servir à régler un litige.',
        ] },
        { h: 'Règles de respect', p: [
          'Restez courtois. Insultes, menaces, harcèlement, demandes sans rapport avec la commande et contenus choquants sont interdits et peuvent entraîner la suspension de l’accès à Winged Eats. Pour signaler un comportement : {contact}.',
        ] },
      ],
    },
    {
      slug: 'confidentialite',
      title: 'Confidentialité',
      icon: 'lock',
      sub: 'Vos données et vos droits',
      intro: 'Cette politique explique quelles données Winged Eats utilise, pourquoi, avec qui elles sont partagées et comment exercer vos droits, conformément à la loi n°001-2021/AN du 30 mars 2021 portant protection des personnes à l’égard du traitement des données à caractère personnel.',
      sections: [
        { h: 'Qui est responsable ?', p: [
          'Le responsable du traitement est {societe}, qui édite Winged Eats (voir « Informations sur l’entreprise »). Pour toute question sur vos données : {contact}.',
        ] },
        { h: 'Ce qui reste sur votre téléphone', p: ['Sans compte, l’essentiel reste sur votre appareil et n’est pas envoyé à nos serveurs :'], list: [
          'votre ville, votre quartier et vos adresses récentes ;',
          'votre panier, vos favoris et vos recherches récentes ;',
          'votre nom et votre numéro, préremplis pour la commande suivante ;',
          'votre photo de profil, qui n’est jamais envoyée ;',
          'la liste de vos commandes et leurs clés d’accès.',
        ] },
        { h: 'Ce que nous recevons, et pourquoi', qa: [
          ['Quand vous commandez', 'Votre nom, votre numéro, votre point de livraison (position sur la carte et indications), les plats choisis et le montant : pour préparer, livrer et vous joindre en cas de besoin.'],
          ['Pendant une livraison', 'Les messages échangés avec le livreur et les informations techniques nécessaires aux appels (les appels eux-mêmes ne passent pas par nos serveurs) : pour vous mettre en relation sans échanger vos numéros.'],
          ['Après la livraison', 'Vos notes et commentaires : pour informer les autres clients et améliorer le service.'],
          ['Si vous activez les notifications', 'L’adresse technique d’abonnement de votre navigateur : pour vous prévenir.'],
          ['Si vous vous connectez par e-mail', 'Votre adresse e-mail : pour ouvrir votre session.'],
          ['Livreurs', 'Nom, numéro, véhicule, photo, position GPS (seulement en ligne ou en course), tracé de chaque course, courses et gains : pour proposer des courses proches, guider le client et calculer les gains.'],
          ['Restaurateurs', 'Nom de l’établissement, personne à contacter, numéro, adresse et position, menu, photos, commandes et montants : pour présenter l’établissement et gérer ses commandes.'],
          ['Candidatures', 'Nom, personne à contacter, numéro, ville, quartier, adresse, catégorie ou véhicule, position, offre souhaitée et message : pour étudier la demande.'],
          ['Fonctionnement technique', 'Comme pour tout site, nos serveurs voient l’adresse IP et le type d’appareil à chaque connexion : pour la sécurité et le bon fonctionnement.'],
        ] },
        { h: 'Qui y a accès ?', list: [
          'Le restaurant de votre commande : votre nom, votre numéro et le détail de la commande.',
          'Le livreur : votre nom, votre point de livraison et vos indications, mais pas votre numéro.',
          'Vous : pendant votre livraison, le nom, la photo, le véhicule, la note et la position du livreur.',
          'Les livreurs, pour se placer là où l’on commande : des chiffres par quartier (commandes de la dernière heure, commandes en attente d’un livreur, livreurs disponibles), sans aucune adresse de client ni position d’un autre livreur. En dessous de 3 commandes, le nombre exact n’est pas affiché.',
          'L’équipe Winged Eats, pour l’assistance et la sécurité, et les autorités lorsque la loi l’exige.',
          'Nos prestataires techniques, uniquement pour leur service : Render (serveur), GitHub (publication de l’application web), Supabase (connexion par e-mail), OpenFreeMap et OpenStreetMap (cartes), OSRM (calcul des itinéraires, à partir des seules positions), Google (fiches des établissements de Google Maps et mise en relation des appels) et les services de notifications des navigateurs (Google, Apple, Mozilla). Certains sont situés hors du Burkina Faso, notamment aux États-Unis et en Europe ; nous ne leur transmettons que ce qui est nécessaire à leur service.',
        ], note: ['Nous ne vendons pas vos données et ne faisons pas de publicité ciblée.'] },
        { h: 'Combien de temps ?', p: [
          'Pendant la phase de test, les données de nos serveurs sont effacées à chaque mise à jour du serveur.',
          'À l’ouverture au public, les commandes et leurs montants seront gardés le temps exigé par les règles comptables ; les messages et le tracé d’une course, le temps de régler un éventuel litige ; une candidature refusée, pas au-delà de son examen. Les durées exactes seront indiquées ici avant le lancement.',
        ] },
        { h: 'Vos droits', p: [
          'Vous pouvez à tout moment demander à accéder à vos données, à les faire corriger ou effacer, ou vous opposer à leur utilisation pour un motif légitime. Écrivez à {contact} en précisant votre numéro de téléphone ; nous répondons dans un délai d’un mois au plus.',
          'Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir la Commission de l’informatique et des libertés (CIL) du Burkina Faso.',
        ] },
        { h: 'Sécurité', p: [
          'Les échanges avec Winged Eats sont chiffrés (HTTPS). Les codes de connexion des partenaires et les clés d’accès aux commandes sont enregistrés sous une forme qui ne permet pas de les relire. Seules les personnes qui en ont besoin accèdent aux données.',
        ] },
        { h: 'Mineurs', p: [
          'Winged Eats s’adresse aux adultes. Les livreurs et les restaurateurs doivent être majeurs ; un mineur ne commande qu’avec l’accord de ses parents.',
        ] },
        { h: 'Mises à jour', p: [
          'Cette politique peut évoluer ; la date de mise à jour figure en haut de la page. En cas de changement important, nous vous en informerons dans l’application.',
        ] },
      ],
    },
    {
      slug: 'accessibilite',
      title: 'Accessibilité',
      icon: 'eye',
      sub: 'Une application utilisable par tous',
      sections: [
        { h: 'Notre engagement', p: [
          'Winged Eats veut être utilisable par tous : personnes malvoyantes, malentendantes, ayant des difficultés motrices ou de lecture, et personnes équipées d’un téléphone modeste ou d’une connexion lente. Nous prenons pour référence les règles internationales WCAG 2.2, niveau AA.',
        ] },
        { h: 'Ce qui est déjà en place', list: [
          'Boutons et images décrits pour les lecteurs d’écran (TalkBack, VoiceOver), et annonce des changements importants (nouveau message, étape de la commande).',
          'Agrandissement du texte et zoom possibles.',
          'Couleurs contrastées ; une information ne repose jamais sur la seule couleur (un texte ou une icône l’accompagne).',
          'Animations supprimées si votre téléphone demande à les réduire.',
          'Fenêtres qui se ferment avec un bouton, en glissant ou avec la touche Échap ; navigation au clavier sur ordinateur.',
          'Plusieurs façons de faire : quartier tapé au clavier ou position du téléphone plutôt que la carte ; message écrit ou appel avec le livreur.',
          'Application légère, pensée pour la 3G, qui garde l’essentiel en cas de coupure.',
        ] },
        { h: 'Ce qui reste à améliorer', list: [
          'La carte reste difficile à utiliser avec un lecteur d’écran : utilisez plutôt le quartier ou la position du téléphone.',
          'Certaines photos d’établissements venues de Google Maps n’ont pas de description.',
          'L’application n’existe qu’en français ; le mooré et le dioula sont en préparation.',
          'Les appels demandent l’accès au micro ; la messagerie écrite reste toujours possible.',
        ] },
        { h: 'Signaler une difficulté', p: [
          'Un obstacle vous empêche d’utiliser Winged Eats ? Écrivez à {contact} en décrivant la page et votre appareil. Nous vous aidons à commander autrement et corrigeons le problème au plus vite.',
        ] },
        { h: 'État de cette déclaration', p: [
          'Déclaration établie le 2 décembre 2026 à partir d’une évaluation interne de l’application. Elle sera mise à jour à chaque amélioration.',
        ], action: 'motion' },
      ],
    },
    {
      slug: 'conditions',
      title: 'Conditions d’utilisation',
      icon: 'note',
      sub: 'Règles pour les clients et les partenaires',
      intro: 'Ces conditions s’appliquent à toute personne qui utilise Winged Eats : clients, restaurateurs et livreurs partenaires. En utilisant l’application, vous les acceptez.',
      sections: [
        { h: '1. Le service', p: [
          'Winged Eats est une plateforme qui met en relation des clients, des restaurants partenaires et des livreurs partenaires à Ouagadougou et à Bobo-Dioulasso. Winged Eats ne prépare pas les repas : chaque restaurant est responsable de ses plats (qualité, hygiène, composition, allergènes) et des prix qu’il affiche.',
          'L’application est en phase de test : des fonctions peuvent évoluer, être interrompues ou comporter des erreurs, et les données de test peuvent être effacées.',
        ] },
        { h: '2. Commander', list: [
          'Les prix sont fixés par chaque restaurant et affichés en francs CFA. Les frais de livraison dépendent de la distance et sont indiqués avant la validation.',
          'La commande est ferme quand le restaurant l’accepte. Il peut la refuser (fermeture, plat épuisé…) : vous en êtes informé et ne payez rien.',
          'Vous pouvez annuler sans frais tant que le restaurant n’a pas accepté la commande.',
          'Vous devez donner un numéro burkinabè valide et un point de livraison exact. Les heures d’arrivée sont des estimations.',
        ] },
        { h: '3. Payer', p: [
          'Le paiement se fait en espèces à la remise : au livreur pour une livraison, au comptoir pour une commande à emporter. Le paiement mobile sera proposé plus tard ; ses conditions seront alors précisées ici.',
        ] },
        { h: '4. Recevoir sa commande', list: [
          'Le code de remise confirme que la commande vous a été remise : ne le donnez qu’au moment de la recevoir.',
          'Si le livreur ne parvient pas à vous joindre à votre point de livraison, il vous attend 10 minutes ; Winged Eats voit ensuite avec vous la suite (nouvelle tentative, retrait au restaurant ou annulation).',
          'Pour une commande à emporter, présentez-vous au comptoir avec votre code.',
        ] },
        { h: '5. Réclamations', p: [
          'Un problème (article manquant, erreur, produit abîmé, retard important) se signale le jour même à {contact}, avec le numéro de la commande. Après vérification auprès du restaurant et du livreur, Winged Eats propose une solution adaptée.',
          'Vous gardez les droits que la loi vous donne, notamment ceux de la loi n°016-2017/AN du 27 avril 2017 portant organisation de la concurrence au Burkina Faso, qui protège le consommateur.',
        ] },
        { h: '6. Notes, avis et messages', p: [
          'Vos notes et commentaires doivent être sincères, porter sur votre commande et rester respectueux. Winged Eats peut retirer un contenu injurieux, mensonger ou sans rapport. La messagerie et les appels servent uniquement à la commande en cours (voir « Communication »).',
        ] },
        { h: '7. Restaurants partenaires', list: [
          'L’espace restaurateur s’ouvre après validation de la candidature par Winged Eats, avec un code personnel.',
          'Le restaurant tient à jour son menu, ses prix, ses disponibilités et ses horaires, accepte ou refuse rapidement les commandes et prépare ce qui a été commandé, dans le respect des règles d’hygiène et de la réglementation en vigueur.',
          'Le restaurant apparaît ouvert aux clients tant que son espace est ouvert ; il se met en « Fermé » quand il ne peut plus servir.',
          'Winged Eats perçoit une commission sur chaque commande livrée ou retirée, selon l’offre ou l’accord conclu avec le restaurant ; la part du restaurant figure dans son espace (onglet Historique).',
          'Le badge « Vérifié » est attribué après contrôle des documents ; pendant la phase de test, les abonnements sont attribués par Winged Eats.',
        ] },
        { h: '8. Livreurs partenaires', list: [
          'L’espace livreur s’ouvre après validation de la candidature (identité, véhicule, documents), avec un code personnel.',
          'Le livreur respecte le code de la route, porte un casque à moto et ne prend aucun risque pour tenir un délai.',
          'En ligne ou en course, il partage sa position : elle sert à lui proposer des courses proches et, pendant une livraison, à guider le client.',
          'Il remet la commande intacte contre le code de remise et encaisse le paiement en espèces ; il remet ensuite la part du restaurant selon l’accord conclu avec Winged Eats.',
          'Ses gains sont les frais de livraison des courses terminées, visibles dans l’onglet Gains.',
        ] },
        { h: '9. Comptes et codes', p: [
          'Les codes de connexion et les clés des commandes sont personnels et confidentiels. En cas de perte ou d’usage frauduleux, prévenez {contact} sans attendre.',
          'Winged Eats peut suspendre l’accès d’un utilisateur ou d’un partenaire qui ne respecte pas ces conditions, après l’en avoir informé, sauf urgence (fraude, danger, atteinte aux personnes).',
        ] },
        { h: '10. Propriété intellectuelle', p: [
          'Le nom Winged Eats, son logo, ses illustrations et l’application appartiennent à {societe}. Les cartes sont issues d’OpenStreetMap (© les contributeurs d’OpenStreetMap) ; les fiches des établissements non partenaires viennent de Google Maps. Les photos et les menus des restaurants restent leur propriété ; les restaurants autorisent Winged Eats à les afficher.',
        ] },
        { h: '11. Responsabilité', p: [
          'Winged Eats fait son possible pour que le service fonctionne, sans pouvoir garantir une disponibilité continue (réseau, électricité, maintenance). Chaque partenaire répond de sa propre prestation : le restaurant de ses repas, le livreur du transport. Rien dans ces conditions ne limite les droits que la loi garantit aux consommateurs.',
        ] },
        { h: '12. Données personnelles', p: ['Voir la page « Confidentialité ».'] },
        { h: '13. Modifications', p: [
          'Ces conditions peuvent évoluer ; la date de mise à jour figure en haut de la page. Les changements importants sont annoncés dans l’application.',
        ] },
        { h: '14. Droit applicable et litiges', p: [
          'Ces conditions sont soumises au droit burkinabè, notamment à la loi n°045-2009/AN du 10 novembre 2009 portant réglementation des services et des transactions électroniques au Burkina Faso.',
          'En cas de désaccord, écrivez d’abord à {contact} pour chercher une solution amiable ; à défaut, les tribunaux compétents de Ouagadougou pourront être saisis.',
        ] },
      ],
    },
    {
      slug: 'a-propos',
      title: 'À propos',
      icon: 'info',
      sub: 'Winged Eats, version, crédits',
      sections: [
        { h: 'Winged Eats', p: [
          'Winged Eats est une application burkinabè de commande de repas à Ouagadougou et à Bobo-Dioulasso : livraison à moto ou retrait au restaurant, paiement en espèces, suivi en direct et échanges avec le livreur sans partager son numéro.',
          'Notre mission : faire découvrir les bonnes adresses de chaque quartier, apporter des clients aux restaurants locaux et un revenu aux livreurs.',
        ] },
        { h: 'Version', p: ['{version} · phase de test'] },
        { h: 'Crédits', list: [
          'Cartes : © les contributeurs d’OpenStreetMap, styles OpenFreeMap, affichage MapLibre.',
          'Itinéraires : OSRM (Open Source Routing Machine).',
          'Fiches des établissements non partenaires : Google Maps.',
          'Connexion par e-mail : Supabase.',
        ] },
        { h: 'Nous contacter', p: ['{contact}'] },
      ],
    },
    {
      slug: 'entreprise',
      title: 'Informations sur l’entreprise',
      icon: 'store',
      sub: 'Mentions légales',
      intro: 'Informations sur l’éditeur de l’application, conformément à la loi n°045-2009/AN du 10 novembre 2009 portant réglementation des services et des transactions électroniques au Burkina Faso.',
      sections: [
        { h: 'Éditeur', fields: [
          ['Raison sociale', 'name'], ['Forme juridique', 'form'], ['Capital social', 'capital'], ['Siège social', 'address'],
          ['RCCM', 'rccm'], ['IFU', 'ifu'], ['Directeur de la publication', 'director'], ['E-mail', 'email'], ['Téléphone', 'phone'],
        ] },
        { h: 'Activité', p: ['Plateforme de mise en relation pour la commande et la livraison de repas, à Ouagadougou et à Bobo-Dioulasso.'] },
        { h: 'Hébergement', list: [
          'Serveur et données : Render Services, Inc. (États-Unis).',
          'Application web : GitHub, Inc., service GitHub Pages (États-Unis).',
          'Connexion par e-mail : Supabase, Inc.',
        ] },
        { h: 'Données personnelles', fields: [['Déclaration auprès de la CIL', 'cil']], p: [
          'Autorité de contrôle : Commission de l’informatique et des libertés (CIL) du Burkina Faso.',
        ] },
      ],
    },
  ];

  global.WELegal = { COMPANY, UPDATED, PAGES };
}(window));
