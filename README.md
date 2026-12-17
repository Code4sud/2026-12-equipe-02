# STOCK-IA · Équipe 02

Hackathon IA Code4Sud × Oreus, Marseille, 16–18 décembre 2026. Quatre étudiants d’Epitech. [Sujet SGAMI Sud](https://belugo.code4sud.fr/sujets/#sujet-2).

Lorsqu’un atelier manque de pièces, STOCK-IA vérifie la référence et ses équivalents, cherche un donneur qui conserve son stock de sécurité puis classe les offres HT. Les magasins peuvent demander, valider, préparer, expédier et réceptionner des transferts internes. Ces confirmations modifient les stocks. Les commandes fournisseurs restent internes. Voir [le parcours de transfert et les permissions](docs/TRANSFERTS.md).

![Tableau de bord sur données synthétiques](captures/accueil.png)

## Lancer le projet

Docker avec Compose v2 suffit. Depuis la racine du dépôt sous WSL, lancer la commande suivante.

```bash
docker compose up --build
```

Ouvrir [l’application locale](http://127.0.0.1:5180). Sur un volume neuf, le compte de démonstration est **admin** avec le mot de passe **Atelier-demo-2026**. Choisir Recherche intelligente, MAG_01, M100, quantité 4 et véhicule V1. La page affiche la disponibilité locale, le transfert et les offres concurrentes. Les alertes, les prévisions et les dormants utilisent le même instantané.

| Besoin | Commande |
|---|---|
| Démarrage en arrière-plan ou reconstruction | `docker compose up --build -d --wait` |
| État et journaux | `docker compose ps` puis `docker compose logs -f backend` |
| Tests avec PostgreSQL isolé par schéma | `docker compose exec -e PGHOST=postgres backend python -m pytest -q -p no:cacheprovider` |
| Build TypeScript et Vite | `docker compose build frontend` |
| Arrêt en conservant la base | `docker compose down` |

## Configuration et sécurité

Copier `.env.example` en `.env` pour personnaliser les valeurs. **Avant le premier démarrage avec des données confidentielles**, utiliser un volume neuf et définir DB_PASSWORD et ADMIN_PASSWORD (12 à 128 caractères pour le compte). Les valeurs par défaut sont publiques. Changer les variables après initialisation ne remplace pas les mots de passe enregistrés. Après une démo, utiliser un autre nom de projet Compose pour une nouvelle base, par exemple `docker compose -p stock-prive up --build` après arrêt du projet précédent.

Le port 5180 écoute en boucle locale. Le navigateur communique avec le serveur Vite et son proxy /api. Le backend et PostgreSQL restent sur le réseau Compose. Pas de CORS inter-origines. Les mots de passe sont hachés avec Argon2id. Une session opaque par utilisateur expire après huit heures, avec cookie HttpOnly et SameSite strict. L’application est destinée à une démonstration locale. Avant une ouverture réseau, ajouter TLS, cookie Secure, limitation des tentatives, compte SQL à privilèges réduits et sauvegardes chiffrées.

Le responsable magasin consulte son site et les propositions de transfert sans les niveaux détaillés des donneurs. Le donneur peut valider ou refuser les transferts. Le gestionnaire central voit le réseau et valide. L’administrateur gère les magasins, les comptes et les imports depuis **Administration**. Il peut aussi filtrer et exporter le journal. Voir le [guide d’administration](docs/ADMINISTRATION.md).

## Qualité des données

Le dossier local de référence est `STOCK-IA_Dataset_Hackathon_3_Magasins/` à la racine. Le lot du 09/12/2026 contient 10 240 lignes de stock, 1 923 équivalences et 5 810 offres pour trois magasins. Sur 5 877 mouvements, 1 657 sont rattachés au référentiel. Les 4 220 autres concernent 3 014 références absentes. Le fichier local `data/mouvements_non_rattaches_20261209.csv` les recense pour rapprochement. Les prévisions reposent sur les mouvements retenus.

Les CSV restent hors Git. Pour une nouvelle livraison, synchroniser les cinq fichiers du dossier de référence avec le dossier monté sur `/raw` et vérifier que les mouvements opérationnels de la base sont couverts avant tout remplacement. Les copies locales ne se synchronisent pas automatiquement.

Le premier lancement importe cinq CSV synthétiques de `data/demo`. Pour importer un lot local, placer les cinq fichiers ensemble dans `data/raw` ou définir RAW_DIR avec le chemin absolu du dossier, puis recréer les services si le montage change. Dans Administration, sélectionner **Importer les CSV locaux** et confirmer le remplacement. Conserver les originaux hors Git. Les CSV sont montés en lecture seule. Le rapport d’import indique la provenance, l’empreinte SHA-256 du lot, les nombres acceptés et les anomalies par ligne.

Le contrôle local a identifié des mouvements dont la pièce ne figure dans aucun référentiel importé. Ils sont exclus et signalés. Les lignes incomplètes, les doublons après première occurrence valide, les valeurs négatives, les réservations excessives et les relations invalides sont aussi écartés. Un fichier inaccessible, sans ligne valide ou avec colonnes différentes annule le remplacement entier. Les libellés sont harmonisés par référence avec normalisation des espaces et des variantes de plaquettes avant. Un lot avec rejets peut modifier la consommation calculée. Inspecter le rapport avant décision.

## Architecture et limites

React, TypeScript, Router, Tailwind, Lucide et Recharts forment le client. FastAPI valide les demandes via Pydantic, utilise SQLAlchemy Core et PostgreSQL 17, et applique les migrations Alembic. HTTPX contacte uniquement le service Oreus configuré. Sans clé, la recherche en français se limite aux règles locales affichées comme telles.

Une solution porte sur une seule source couvrant la quantité. Les quantités fournisseurs restent à confirmer. Les prévisions extrapolent les sorties observées. Les calculs chargent le lot en mémoire et la pagination est côté client. Les performances sur 20 sites restent à mesurer. Le fichier index.html à la racine et archives/STOCK-IA-LIVRAISON sont des travaux préexistants indépendants de Compose. Le workflow Pages ne fournit pas l’API du projet. Aucun lien de démonstration hébergée n’est déclaré.

- [Architecture, données, API et Oreus](docs/ARCHITECTURE.md)
- [Calculs et conventions](docs/BUSINESS_RULES.md)
- [Scénarios et préparation du jury](docs/DEMONSTRATION.md)
- [Rapport de vérification et conformité](docs/LIVRAISON.md)

Licence MIT, voir LICENSE. Les données confidentielles des organisateurs sont exclues de la livraison.

## Assistant IA

La bulle en bas à droite ouvre l’assistant sur toutes les pages. La page **Assistant IA** affiche la même conversation en plein écran. L’assistant répond sur le stock, la solution d’approvisionnement, les offres fournisseurs, les équivalences, les sorties passées, les ruptures, les dormants, les surstocks et les prévisions. Il garde le contexte des six derniers échanges, ce qui permet d’enchaîner avec « et pour MAG_02 ? » ou « et à 6 mois ? ». Chaque réponse se termine par des liens vers l’écran concerné, déjà filtré, et par des questions de suivi.

À l’ouverture, l’assistant présente le briefing du jour : articles critiques, transferts qui évitent un achat, valeur dormante. Il tolère les fautes de frappe (« plaquete », « m 100 », « mag1 ») et accepte la dictée vocale dans les navigateurs compatibles. Les demandes « ajoute-le au panier », « commande chez F2 » ou « demande le transfert depuis MAG_03 » affichent une carte de confirmation. Rien n’est ajouté au panier sans clic, et le panier revérifie la proposition.

Les chiffres sont toujours calculés localement et la réponse calculée s’affiche immédiatement. Avec Oreus configuré, une question que l’analyse locale ne comprend pas est interprétée avec l’historique, puis chaque réponse est reformulée en arrière-plan à partir des seuls faits calculés. Un texte qui cite un nombre absent de ces faits est rejeté au profit de la réponse calculée. `OREUS_BASE_URL` accepte `https://app.oreus.ai` ou l’URL complète se terminant par `/api/v1/external/inference`.

- **Rédaction** : « Rédige la demande à MAG_03 », « Écris un message de commande au fournisseur », « Rédige une relance pour le transfert n°12 » préparent un message prêt à copier (rédigé par Oreus, chiffres vérifiés ; rien n'est envoyé automatiquement).
- **Aide à l'écran** : « Explique-moi cette page » décrit la page ouverte ; « C'est quoi la colonne cessible ? » donne la définition, la formule et un exemple réel.
- **Guide illustré** : le bouton **Guide** du chat (ou « Que sais-tu faire ? ») ouvre une fenêtre qui présente chaque fonction avec un exemple d'échange et des questions à essayer en un clic.

## Trouver une pièce et passer une commande interne

Dans **Par véhicule**, choisir le magasin et l’identifiant du véhicule. La liste complète est filtrable par référence, désignation ou fabricant. Choisir **Comparer et commander**, renseigner la quantité puis cliquer sur **Comparer**. Le niveau 3 propose un bouton de commande pour chaque offre. Vérifier la référence, le minimum, le montant HT et la recommandation de la cascade avant confirmation.

Dans **Commandes**, le magasin peut annuler une demande en attente. Un gestionnaire central ou un administrateur peut la valider ou la refuser. Le système vérifie de nouveau les conditions à la validation. Le suivi reste interne, sans transmission au fournisseur, paiement ni modification du stock.
