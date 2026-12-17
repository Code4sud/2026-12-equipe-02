# Transferts intermagasins · version 005

## Utilisation

Le magasin qui a besoin de pièces lance **Demander une pièce**, précise le véhicule si nécessaire et compare les solutions. Si le stock local et ses équivalents ne suffisent pas, chaque donneur retenu au niveau 2 peut recevoir une demande. Choisir la référence et confirmer. La demande devient visible dans **Transferts** et, pour les utilisateurs habilités, dans **Validations**. Pour une démonstration simultanée, utiliser des profils de navigateur distincts. Les onglets d’un même profil partagent le cookie de connexion.

| Étape | Utilisateurs habilités | Effet enregistré |
|---|---|---|
| Demande | Destinataire ou supervision centrale | Aucun mouvement |
| Validation | Donneur, gestionnaire central ou administrateur | Nouvelle vérification de la cascade puis réservation |
| Refus | Donneur ou supervision centrale | Motif et contact professionnel obligatoires, aucun mouvement |
| Annulation avant expédition | Destinataire ou supervision centrale | Libération de la réservation éventuelle |
| Préparation | Donneur | Réservation maintenue |
| Expédition | Donneur | Débit physique et libération de la réservation, mouvement sortant |
| Réception | Destinataire | Crédit physique de la référence effectivement envoyée, mouvement entrant |

Les comptes centraux supervisent le réseau. Sélectionner un site filtre leur vue et ne leur donne pas les droits de confirmation physique du magasin. Le bouton d’avis central historique reste distinct du parcours de transfert. Les commandes fournisseurs sont des demandes internes sans achat externe.

## API et traçabilité

- GET /api/transfers renvoie les demandes visibles, les actions autorisées et la chronologie.
- POST /api/transfers reçoit request (paramètres et revision de /api/search), donor et part.
- POST /api/transfers/{id}/actions reçoit action, et reason pour un refus.
- GET /api/movements accepte store, part et offset. La page affiche 50 lignes et utilise la 51e pour déterminer la présence d’une suite.

La migration Alembic 003 ajoute la table transfers et deux index. Les écritures partagent un verrou transactionnel PostgreSQL entre transferts et imports. Une ligne verrouillée et les transitions autorisées empêchent les doubles expéditions et réceptions. Un import est interdit tant qu’une demande reste ouverte. Après clôture, un nouvel import remplace les stocks et les mouvements par le lot fourni. Vérifier que le lot inclut les opérations effectuées avant de le charger. La chronologie des transferts et le journal restent disponibles.

La réception recalcule le PMP selon les quantités et le PMP du donneur. Une référence absente du magasin destinataire est créée avec le libellé, la catégorie, le PMP et la date d’extraction du donneur, un seuil initial nul et aucune réservation. Le seuil devra être revu dans la source métier. Les dates d’extraction restent celles des CSV. Les horodatages des opérations figurent dans la chronologie.

## Limites et vérifications

Les notifications utilisent les demandes et alertes enregistrées. Actualisation après action, au retour dans la fenêtre et toutes les 10 secondes au premier plan. Le compteur regroupe alertes critiques, stocks dormants, commandes et transferts en attente. Il ne représente pas un nombre de messages non lus. Le gain après réception compare le prix HT de référence au coût logistique estimé. Aucune facture ne permet de certifier une économie comptable.

Les tests isolés dans backend/tests/test_transfers.py couvrent les six directions, les droits, la réservation, le refus, l’annulation, les demandes concurrentes, les doublons d’étapes et le blocage des imports. Pour les exécuter avec les autres tests, utiliser la commande Pytest du README. Le test crée ses propres schémas avec le jeu synthétique. Ne pas utiliser le réseau officiel pour les démonstrations de mouvements.

## Demandes intermagasins et échanges

Le bouton **Demander des pièces à un autre magasin** ouvre le formulaire depuis l’accueil, les stocks, les véhicules, la recherche, les prévisions, les alertes et les transferts. Sélectionner le donneur, saisir les pièces et le motif puis vérifier les disponibilités. Le serveur contrôle les équivalences et le seuil de sécurité à l’envoi puis à la validation.

Dans **Transferts intermagasins → Demandes reçues**, ouvrir la fiche pour répondre, demander des précisions ou proposer une nouvelle quantité pour une ligne. Tant que le demandeur ne s’est pas prononcé sur cette proposition, l’acceptation reste bloquée. La confirmation change la quantité et laisse la demande en attente. Le donneur ou le central doit ensuite l’accepter pour réserver les pièces. Un changement de référence nécessite une nouvelle demande. La discussion passe en lecture seule à la clôture. Les comptes centraux la consultent sans écrire au nom des magasins.

- POST /api/transfers/availability renvoie les donneurs possibles puis les quantités disponibles et transférables pour les pièces demandées et leurs équivalents compatibles.
- POST /api/transfers accepte également un groupe comprenant store, donor, pieces, selected, priority, reason, desired et note.
- POST /api/transfers/{id}/messages reçoit la version du fil, le type d’échange et son contenu. Les propositions précisent la référence et la quantité.
- GET /api/transfers sépare la chronologie métier des messages enregistrés dans le même champ PostgreSQL. Après confirmation d’une alternative, l’acceptation nécessite le paramètre de requête version obtenu avec la fiche la plus récente.

Le badge camion compte les demandes reçues en attente. Le badge enveloppe compte les notifications non lues.

## Stocks et boîte de réception

1. Dans **Stocks → Rechercher une pièce**, sélectionner une référence ou une désignation, le véhicule si nécessaire, la quantité et le magasin demandeur. Le résultat compare le stock local, les donneurs et les offres classées. Un article disponible chez le donneur peut rester inéligible en raison du seuil de sécurité ou de la disponibilité locale.
2. Choisir **Ajouter au panier intermagasins**, puis répéter pour les autres pièces. Ouvrir le panier, compléter le motif et vérifier le récapitulatif avant envoi. Chaque donneur et destinataire a son propre groupe.
3. Dans un autre profil de navigateur, ouvrir le compte donneur et **Boîte de réception → Demandes reçues**. Vérifier les lignes puis accepter ou refuser. Un refus exige un commentaire et un contact professionnel valide. Le demandeur peut déplier **Détails du refus** et télécharger le PDF.
4. Le donneur confirme la préparation et l’expédition. Le destinataire ouvre **Livraisons à confirmer**, contrôle le colis puis saisit les quantités reçues. En cas d’écart, utiliser le signalement dans le fil. Le transfert reste expédié et aucune quantité n’est créditée avant réception complète.

### Persistance et droits

La migration additive 005 crée uniquement inbox_reads. Les événements proviennent des commandes et des transferts visibles. GET /api/inbox renvoie les versions et les notifications non lues des autres utilisateurs. POST /api/inbox/read reçoit les versions affichées par document. Une lecture tardive ne masque pas un événement postérieur. Le suivi est individuel et persiste après déconnexion. Les anciens documents peuvent apparaître non lus à la première ouverture.

POST /api/transfers/{id}/actions demande reason et au moins un champ phone ou email pour rejected. Pour received, quantities associe chaque référence expédiée au nombre contrôlé. La validation serveur précède les écritures de stock. La date de déclaration est l’horodatage du serveur. Aucune réception partielle n’est comptabilisée.
