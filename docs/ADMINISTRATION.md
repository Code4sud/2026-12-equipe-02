# Administration de STOCK-IA

Le menu **Administration** regroupe la vue d’ensemble, les magasins, les comptes et le journal. Les indicateurs administratifs couvrent tout le réseau. Le sélecteur d’en-tête filtre les pages métier par magasin actif sans changer l’identité de l’administrateur.

## Créer un magasin

1. Dans **Gestion des magasins**, choisir **Créer un magasin**. L’identifiant proposé est revérifié à la confirmation. Si un autre administrateur vient de l’attribuer, actualiser la liste.
2. Saisir le nom, les coordonnées disponibles, le délai interne, le coût d’envoi et l’identifiant du responsable.
3. Copier le mot de passe temporaire, puis confirmer avec son propre mot de passe administrateur. Transmettre les accès par un canal sécurisé. Effacer le presse-papiers après usage.
4. Le responsable remplace le mot de passe temporaire à sa première connexion. Son inventaire reste vide jusqu’à une entrée réelle ou un import autorisé.

Dans **Actions**, la modification des informations du site conserve les identifiants. Désactiver conserve le stock consultable en lecture seule. Régulariser d’abord les transferts ouverts et les commandes en attente. La suppression exige la saisie de l’identifiant et l’absence de dépendances. Les identifiants de magasins supprimés restent réservés.

## Gérer un compte

Dans **Gestion des comptes**, choisir **Actions** puis **Réinitialiser le mot de passe**. Copier le mot de passe avant de fermer la fenêtre et confirmer avec le mot de passe administrateur. La session précédente est révoquée. **Révoquer les sessions** force une reconnexion sans changement de mot de passe.

Les mots de passe générés ont 24 caractères. Les saisies manuelles exigent au moins 20 caractères avec majuscule, minuscule, chiffre et caractère spécial. Le serveur compare les nouveaux mots de passe aux empreintes Argon2id précédentes. Après six échecs en cinq minutes, les nouvelles tentatives sur cet identifiant sont temporairement limitées.

## Consulter le journal

Ouvrir **Journal d’activité**, choisir les filtres et déplier **Voir les détails**. Les exports CSV et PDF reprennent les colonnes de synthèse de toutes les pages filtrées. Restreindre leur diffusion aux personnes habilitées. Les événements antérieurs à la migration peuvent ne pas renseigner le rôle, la date de création ou le magasin.

Le journal enregistre la durée et le statut HTTP du point d’accès assistant. Un succès HTTP peut inclure une réponse locale. Aucun texte de conversation n’est ajouté par ce suivi.

La fenêtre de consultation et d’export vaut 365 jours par défaut. Le réglage serveur AUDIT_VIEW_DAYS permet de la modifier. Le tableau de bord affiche séparément les dernières activités et alertes. Aucun effacement automatique des événements existants. Prévoir une revue annuelle des durées avec le responsable de traitement, selon les obligations de conservation et les besoins de traçabilité. Les éventuels archivages et purges nécessitent une procédure distincte et autorisée.

## Exploitation

La migration additive Alembic 006 complète les comptes et sépare les profils des magasins des données CSV. Les comptes existants ne sont pas forcés à changer de mot de passe. Les anciennes dates inconnues restent vides.

L’import local conserve les profils et les magasins ajoutés. Il bloque le remplacement en présence de transferts ouverts ou de mouvements opérationnels à rapprocher. Ne pas supprimer ces mouvements pour forcer un import. Les anciens clients des routes /users et /import doivent transmettre la réauthentification et, pour les comptes, le modèle d’opération sécurisé.
