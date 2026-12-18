# SIGMA

**Système Intégré de Gestion des Magasins et Ateliers** · application STOCK-IA

**L'assistant de gestion et d'approvisionnement des pièces détachées pour un réseau de magasins.**

Hackathon IA Code4Sud × Oreus · Marseille · 16–18 décembre 2026 · Équipe 02 (Epitech, École Ri7) · [Sujet SGAMI Sud](https://belugo.code4sud.fr/sujets/#sujet-2)

STOCK-IA centralise les inventaires, trouve les équivalences compatibles, anticipe les ruptures et propose le meilleur approvisionnement. L'application privilégie le stock disponible, puis les transferts internes lorsque le donneur peut conserver son stock de sécurité, puis l'achat fournisseur. Chaque recommandation est expliquée et soumise à une décision humaine.

![Tableau de bord STOCK-IA actuel, sur données synthétiques](captures/accueil.png)

## Fonctionnalités

| Fonction | Ce que permet STOCK-IA |
|---|---|
| Tableau de bord et inventaire | Suivre les stocks physiques, réservés et disponibles, les alertes, la couverture et les économies potentielles. |
| Recherche par pièce ou véhicule | Retrouver les références compatibles grâce aux équivalences et comparer les options d'approvisionnement. |
| Transferts intermagasins | Calculer le stock cessible, les frais et l'économie. Demander, valider, préparer, expédier et réceptionner un transfert avec suivi des réservations et des stocks. |
| Fournisseurs et commandes | Comparer les offres HT, délais, disponibilités et minima de commande. Préparer un panier, puis soumettre les commandes internes à validation. |
| Pilotage des stocks | Détecter les ruptures, les surstocks et les pièces dormantes, estimer leur valeur et identifier les redistributions possibles. |
| Prévisions | Projeter la consommation à 1, 3 et 6 mois à partir des sorties observées, avec les besoins nets et un indice de fiabilité. |
| Assistant IA | Interroger les données en français, expliquer les décisions, poser des questions de suivi, préparer un panier et rédiger des messages. |
| Administration | Gérer les comptes, les rôles, les magasins, les imports CSV et le journal des opérations. |

![Comparaison des solutions d'approvisionnement sur le jeu synthétique](captures/resultat.png)

## Assistant IA avec Oreus

La bulle de conversation est accessible depuis toutes les pages. L'écran **Assistant IA** permet aussi de travailler en plein écran. À la première ouverture, le chatbot présente un briefing des stocks et des risques. Il mémorise les six derniers échanges, accepte la dictée vocale sur les navigateurs compatibles et propose des liens directs vers les écrans métier.

L'assistant répond aux questions de stock, de recherche d'une pièce, de comparaison fournisseur, de sécurité du donneur, de rupture, de redistribution, de prévision, de suivi d'une demande et d'explication d'un écran. Il affiche les graphiques, les calculs, les sources et la date d'extraction disponibles. Une demande d'ajout au panier nécessite une confirmation explicite.

![Assistant STOCK-IA et réponse calculée sur le jeu synthétique](captures/assistant.png)

### Fonctionnement de l'IA

1. Le backend identifie l'intention et le contexte métier, avec l'aide d'Oreus lorsque l'analyse locale est insuffisante.
2. Les fonctions Python calculent les résultats sur les données PostgreSQL et appliquent les droits du compte connecté.
3. Le chatbot affiche immédiatement les résultats déterministes. Si Oreus est configuré, le service peut reformuler la réponse à partir des faits calculés, transmis avec une preuve signée par le serveur.
4. Les nombres, identifiants, unités et associations par phrase de la reformulation sont contrôlés. En cas d'échec du contrôle ou d'indisponibilité d'Oreus, la réponse calculée reste affichée.

Oreus est utilisé via son API d'inférence HTTPS, avec un modèle ou agent associé à une clé autorisée. Les appels peuvent consommer des crédits OR. Le backend demande à Oreus de ne pas autoriser les jetons supplémentaires hors quota. Les fonctionnalités métier restent accessibles sans configuration d'IA distante.

## Installation locale

Prérequis sous Linux ou WSL sur Windows avec Docker Desktop : Git, Docker Compose v2 et OpenSSL. Depuis un nouveau clone, créer un fichier `.env` privé. Le bloc suivant refuse d'écraser une configuration existante.

```bash
git clone https://github.com/Code4sud/2026-12-equipe-02.git
cd 2026-12-equipe-02
(
  set -euC
  umask 077
  {
    printf 'DB_PASSWORD=%s\n' "$(openssl rand -hex 24)"
    printf 'ADMIN_PASSWORD=%s\n' "$(openssl rand -hex 24)"
    printf 'RAW_DIR=./data/raw\n'
  } > .env
)
docker compose config -q
docker compose up --build -d --wait
curl -fsS http://127.0.0.1:5180/api/health
```

Ouvrir **[http://127.0.0.1:5180](http://127.0.0.1:5180)** et se connecter avec `admin` et le mot de passe `ADMIN_PASSWORD` généré dans `.env`. Le premier démarrage initialise PostgreSQL, applique les migrations et charge le jeu synthétique de 18 lignes de stock. Sur un volume existant, les comptes et les données enregistrés sont conservés.

### Activer Oreus

Compléter la configuration du backend avec les valeurs fournies dans l'espace Oreus de l'équipe.

| Variable | Description |
|---|---|
| `OREUS_BASE_URL` | Origine HTTPS du service, par exemple `https://app.oreus.ai`. L'URL complète finissant par `/api/v1/external/inference` est également acceptée. |
| `OREUS_MODEL` | Identifiant du modèle ou de l'agent autorisé pour la clé. |
| `OREUS_API_KEY` | Clé d'inférence privée, à renseigner dans `.env` ou l'environnement de Compose. |

Relancer les services avec `docker compose up -d --wait` et vérifier la configuration depuis **Administration**. Ne jamais placer la clé dans le frontend, une capture, un message public ou un commit Git.

### Charger un jeu de données

Le dépôt contient les cinq CSV synthétiques dans `data/demo/`. Pour utiliser le lot officiel, placer les cinq fichiers ensemble dans `data/raw/` ou définir `RAW_DIR` avec leur chemin absolu avant le démarrage. Depuis **Administration**, utiliser **Importer les CSV locaux**, examiner les anomalies puis confirmer le remplacement. Une modification du montage nécessite de recréer les services.

Le rapport d'import comprend les nombres de lignes acceptées et rejetées, l'origine et l'empreinte SHA-256 du lot. Les fichiers sont montés en lecture seule. Les imports officiels et les identifiants restent privés.

## Parcours de démonstration

Les questions ci-dessous sont reproductibles sur le jeu synthétique inclus dans le dépôt. Le portail web complet est disponible après démarrage de Docker.

| Situation | Question ou manipulation |
|---|---|
| Transfert | « Comment approvisionner 4 pièces M100 pour V1 à MAG_01 ? » Comparer le stock local, le donneur, le port et l'achat. |
| Achat fournisseur | « Quel fournisseur pour une pièce A200 à MAG_01 ? » Examiner le prix HT et les points attribués. |
| Risque de rupture | « Quelle est la couverture de A300 à MAG_01 ? » Comparer la couverture au délai. |
| Stocks dormants | « Quelle est la valeur des stocks dormants depuis plus de 12 mois ? » Examiner les pistes de redistribution. |
| Prévisions | « Quelles sont les prévisions à 1, 3 et 6 mois pour M100 à MAG_01 ? » Examiner les calculs et leur fiabilité. |

Après une recherche, une proposition peut être ajoutée au panier. Les transferts suivent les validations, la préparation, l'expédition et la réception. La validation réserve les pièces chez le donneur et les confirmations mettent à jour les stocks. Les commandes fournisseurs sont des demandes internes suivies et validées dans l'application, sans transmission externe ni paiement automatique.

Voir le [guide des scénarios de démonstration](docs/DEMONSTRATION.md) et le [parcours de transfert](docs/TRANSFERTS.md).

## Règles de décision

| Indicateur | Calcul |
|---|---|
| Disponible | Stock physique − stock réservé |
| Débit journalier | Sorties observées ÷ jours d'observation (180 jours maximum) |
| Stock de sécurité | Débit journalier × délai fournisseur × 1,5 |
| Stock cessible | Partie entière du maximum entre 0 et disponible − sécurité |
| Couverture | Disponible ÷ max(0,01, débit journalier) lorsque le débit est connu |
| Économie estimée | Coût d'achat comparable HT − port du transfert |
| Score fournisseur | Prix (60 points) + délai (30 points) + disponibilité (10 points) |
| Montant immobilisé | Disponible × prix moyen pondéré |
| Prévision de consommation | Débit journalier × 30 × horizon en mois |

Les équivalences sont vérifiées dans le référentiel, et la cession exclut les donneurs dont la sécurité est inconnue. Les minima de commande sont intégrés dans le coût HT. Une prévision indique un risque lorsque la consommation estimée dépasse le disponible. Le niveau de fiabilité est calculé à partir de la profondeur de l'historique et de l'erreur observée.

[Détail des formules et conventions](docs/BUSINESS_RULES.md)

## Vérification sur le lot du hackathon

L'extraction officielle du 9 décembre 2026 comporte trois magasins, 10 240 lignes de stock, 1 923 équivalences et 5 810 offres fournisseurs. Parmi 5 877 mouvements, 1 657 sont rattachés au référentiel. Les 4 220 mouvements de références absentes sont exclus et signalés dans le rapport d'import.

Les cinq scénarios du jury ont été exécutés via l'API du chatbot sur une installation PostgreSQL isolée avec ce lot. Les réponses chiffrées ont été comparées aux calculs métier, les résultats incomplets ont été corrigés, et les reformulations Oreus ont été testées en conditions réelles. Une reformulation a été acceptée et quatre réponses calculées ont été conservées. Le débit exact de crédits OR dans l'espace de facturation reste à confirmer.

Deux limites constatées dans le lot méritent d'être présentées avec les résultats. Le scénario moto comporte une unité locale disponible pour une demande de quatre. Aucun stock positif ne présente une couverture inférieure à son délai fournisseur. L'assistant distingue donc les ruptures déjà constatées des risques à un mois.

## Architecture, rôles et sécurité

```mermaid
flowchart LR
    UI[React / TypeScript] -->|API locale| API[FastAPI]
    API --> CALC[Calculs métier Python]
    API --> DB[(PostgreSQL 17)]
    CSV[Imports CSV] --> DB
    API -->|HTTPS| OREUS[Oreus]
    OREUS -->|Interprétation et reformulation| API
```

- **Frontend** — React, TypeScript, Vite, Tailwind CSS, Lucide et Recharts.
- **Backend** — Python, FastAPI, Pydantic, SQLAlchemy Core, Alembic et HTTPX.
- **Base de données** — PostgreSQL 17, avec validations transactionnelles et réservations des stocks.
- **Exécution** — Docker Compose.

Le responsable magasin consulte son périmètre et les propositions de transfert sans divulgation du stock détaillé du donneur. Le magasin donneur traite les demandes qu'il reçoit. Le gestionnaire central dispose d'une vue réseau et valide les opérations. L'administrateur gère les comptes, les magasins, les imports et le journal.

Les mots de passe sont hachés avec Argon2id. Les sessions opaques expirent après huit heures, avec un cookie HttpOnly et SameSite strict. Les permissions, les quantités et les révisions des propositions sont vérifiées côté serveur. Les migrations, les réservations et les transitions de transfert sont contrôlées dans PostgreSQL. Le port 5180 écoute en boucle locale. Une ouverture réseau nécessite TLS et des mesures d'exploitation adaptées.

## Tests et exploitation

La suite backend a passé 89 tests sur PostgreSQL lors de la validation du jury. Les contrôles ciblés de la version finale de l'assistant et des scénarios officiels ont passé 34 tests. La compilation TypeScript et Vite a également réussi.

| Besoin | Commande depuis la racine du dépôt |
|---|---|
| État des services | `docker compose ps` |
| Révision PostgreSQL | `docker compose exec backend alembic current` |
| Tests backend | `docker compose exec -T -e PGHOST=postgres -e OREUS_API_KEY= backend python -m pytest -q -p no:cacheprovider` |
| Compilation locale (Node 22) | `cd frontend && npm ci && npm run build` |
| Arrêt en conservant la base | `docker compose stop` |

Les tests dépendant du lot officiel sont ignorés lorsque les CSV sont absents. Pour les exécuter avec le dossier `data/raw` présent sur la machine, monter le dépôt dans un conteneur de test pour que Pytest puisse retrouver les fichiers à leur chemin attendu.

```bash
docker compose run --rm --no-deps \
  -v "$PWD:/workspace:ro" -w /workspace/backend \
  -e PGHOST=postgres -e DEMO_DIR=/workspace/data/demo -e OREUS_API_KEY= \
  --entrypoint python backend -m pytest -q -p no:cacheprovider tests
```

Les tests PostgreSQL utilisent des schémas isolés. Le modèle de prévision extrapole les sorties observées, sans garantie statistique de saisonnalité. La cascade choisit une source unique par demande. Les quantités fournisseurs restent à confirmer et les performances sur un réseau de vingt magasins restent à mesurer.

## Documentation et équipe

- [Architecture, données et API](docs/ARCHITECTURE.md)
- [Règles métier](docs/BUSINESS_RULES.md)
- [Démonstration et présentation au jury](docs/DEMONSTRATION.md)
- [Transferts et permissions](docs/TRANSFERTS.md)
- [Guide d'administration](docs/ADMINISTRATION.md)
- [Rapport de vérification](docs/LIVRAISON.md)
- [Vidéo de présentation du hackathon](video.mp4)

Équipe 02 · Epitech · Code4Sud. Les contributions publiques figurent dans [l'historique du projet](https://github.com/Code4sud/2026-12-equipe-02/graphs/contributors).

Licence [MIT](LICENSE). Les CSV officiels, les archives et les accès privés sont exclus du dépôt. Les captures du README utilisent exclusivement les données synthétiques versionnées.
