# Paniers et demandes groupées · version 004

## Commander plusieurs références

Dans **Demander une pièce**, comparer les solutions puis sélectionner **Ajouter à la commande** au niveau 3. Recommencer pour chaque référence. Les liens depuis les stocks et les alertes ouvrent la comparaison afin de choisir le fournisseur. Les brouillons sont privés et enregistrés en base par utilisateur, magasin, type et partenaire. Les demandes rapides à une ligne restent disponibles.

Dans **Panier**, quitter le champ de quantité pour enregistrer le nouveau besoin. Le minimum fournisseur s'applique au besoin cumulé pour une même pièce et un même contexte de recherche. Vérifier la quantité retenue et le montant HT. Enregistrer les remarques, puis choisir **Vérifier le récapitulatif** et **Soumettre pour validation**. Un numéro B désigne un brouillon. Le numéro définitif est attribué lors de la soumission.

Le central ou l'administrateur ouvre **Validations** et vérifie toutes les lignes. La validation reste interne. Si les conditions changent après soumission, refuser la commande et refaire la comparaison. Les seules décisions disponibles sont validation, refus et annulation.

## Transférer plusieurs références

Choisir **Demander un transfert** au niveau 2 pour chaque article proposé par le même donneur. Dans le panier, renseigner le motif, la priorité et, si nécessaire, la date souhaitée. Le coût affiché estime une expédition commune au tarif du donneur. Vérifier puis envoyer. Le demandeur ne voit pas le détail confidentiel du stock donneur.

Dans un autre profil de navigateur, ouvrir le compte donneur et **Transferts intermagasins → Demandes reçues**. Accepter ou refuser avec un motif et un contact professionnel. Le donneur confirme ensuite la préparation puis l'expédition. Le destinataire confirme la réception. Chaque étape concerne toutes les lignes ou aucune. Voir [les règles de stock et les droits](TRANSFERTS.md).

## Documents et persistance

Enregistrer les modifications avant de télécharger le PDF du panier. Le bouton de téléchargement est aussi disponible depuis le récapitulatif, les commandes et les fiches de transfert. Le PDF reflète le dernier état chargé. Actualiser le suivi après une décision prise sur un autre poste.

La migration Alembic 004 crée les tables drafts et document_lines. Les anciens enregistrements à ligne unique restent lisibles. GET /api/drafts liste les brouillons personnels. POST /api/drafts ajoute une ligne à partir d'une comparaison et de son identifiant de révision. POST /api/drafts/{id} modifie le brouillon avec contrôle de version. POST /api/drafts/{id}/submit revérifie les conditions et crée un seul document par groupe. Une modification des conditions renvoie le brouillon actualisé pour une nouvelle confirmation.
