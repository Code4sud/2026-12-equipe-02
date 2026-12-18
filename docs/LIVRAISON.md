# Vérification de livraison · 18 décembre 2026

## Périmètre

Le dépôt contient le client React, l’API FastAPI, les migrations Alembic 001 à 006, les tests, le jeu synthétique, les guides et la présentation statique. La vidéo et les captures illustrent des étapes du projet. Les intitulés de la version actuelle peuvent différer.

Les maquettes de référence, les archives, le lot officiel, les listes de comptes et la configuration privée restent locaux. L’inventaire statique de la page GitHub Pages reprend les 18 lignes de démonstration. La connexion, les transferts et les opérations d’administration nécessitent les services Docker.

## Contrôles sur une installation distincte

| Vérification | Résultat |
|---|---|
| Installation npm, vérification TypeScript avec contrôle des imports inutilisés et compilation Vite | Réussies |
| Docker Compose, dépendances Python et migration PostgreSQL | Trois services opérationnels, révision 006 |
| Suite Pytest | 40 tests réussis, un avertissement de dépréciation du client de test |
| Accès, comptes et magasins | Création de MAG_04 sans stock, changement obligatoire, révocation, rôles, désactivation et réactivation |
| Flux métier | Équivalences, prévisions, paniers, transferts, refus, exceptions, réservations, expédition et réception |
| Chrome | Navigation, filtre véhicule, création du magasin, première connexion, recherche réseau, exports CSV et PDF du journal |
| Redémarrage de PostgreSQL | Quatre magasins après création, 18 lignes de stock, première requête de santé réussie après reprise |

L’assistant a été testé avec les règles locales et les réponses HTTP contrôlées des tests. La disponibilité du fournisseur, le quota et la facturation ne sont pas vérifiés par cette suite. Les contrôles de livraison ne couvrent pas les performances en charge ni une revue de sécurité externe.
