# Rapport de livraison · 17 décembre 2026

Référence utilisée pour la conformité et le barème, [sujet officiel en ligne](https://belugo.code4sud.fr/sujets/#sujet-2) transmis par l’équipe. Aucun PDF distinct identifié. Les indications du dépôt régissent la fiche, les captures et la vidéo. Les cas synthétiques exercent les scénarios du jury sans prétendre reproduire ses réponses privées.

## Fichiers

Modifications de README.md, projet.json et .gitignore. Ajouts ci-dessous. Le fichier index.html racine était déjà modifié et le prototype STOCK-IA-LIVRAISON existait hors suivi. Ils n’ont pas été remplacés. Vérifier séparément leur contenu avant toute publication, notamment les données incorporées au HTML. Aucun changement de LICENSE ou de .github/workflows/pages.yml.

```text
.
├── .env.example · docker-compose.yml · video.mp4
├── backend/
│   ├── .dockerignore · Dockerfile · requirements.txt · alembic.ini
│   ├── app/
│   │   ├── db.py · tables.py · schema.py · importer.py
│   │   ├── analysis.py · cascade.py · assistant.py
│   │   └── main.py · schemas.py · security.py
│   ├── migrations/env.py · migrations/versions/initial.py
│   └── tests/test_service.py · tests/test_http.py
├── frontend/
│   ├── .dockerignore · Dockerfile · index.html
│   ├── package.json · package-lock.json · postcss.config.cjs
│   ├── tsconfig.json · vite.config.ts
│   └── src/main.tsx · src/Views.tsx · src/Search.tsx · src/api.ts · src/style.css
├── data/
│   ├── raw/.gitkeep
│   └── demo/
│       ├── stocks_magasins.csv · mouvements_stocks.csv
│       ├── referentiel_equivalences.csv · referentiel_magasins.csv
│       └── catalogue_fournisseurs.csv
├── captures/accueil.png · captures/resultat.png
└── docs/ARCHITECTURE.md · BUSINESS_RULES.md · DEMONSTRATION.md · LIVRAISON.md
```

## Vérifications exécutées

| Contrôle | Résultat observé |
|---|---|
| Compose config et up --build -d --wait | Services frontend, backend et postgres sains |
| PostgreSQL 17 et migrations | Initialisation et redémarrage, alembic current indique 001 (head) |
| Pytest dans le backend Compose | 13 réussis, aucun ignoré, un avertissement de dépréciation du client de test Starlette avec HTTPX |
| TypeScript et Vite | Compilation et build réussis. Avertissements de directives use client ignorées et taille du paquet JavaScript supérieure à 500 ko |
| Navigateur Chrome | Connexion via 5180, inventaire, transfert, achat, alertes, dormants, prévisions et question locale enregistrés sur le jeu synthétique |
| Contrôle local des CSV | En-têtes et import transactionnel sur PostgreSQL temporaire, calculs puis rollback. Aucun résultat métier officiel publié |
| Média | Deux captures Chrome de 1520 px de large inférieures à 1 Mo. Vidéo muette du navigateur en H.264, 1920 × 1080, 79 secondes, environ 2,5 Mo |
| Confidentialité | .env et CSV bruts ignorés. Aucun push, déploiement ou appel payant Oreus |

Les tests unitaires utilisent SQLite en mémoire pour l’import synthétique. Le test HTTP crée un schéma temporaire PostgreSQL et le supprime après les assertions. Les erreurs et sorties non autorisées du modèle sont simulées dans les tests uniquement. Voir les commandes reproductibles dans le README.

## Checklist du sujet

| Critère | État | Justification ou limite |
|---|---|---|
| Cascade et pertinence métier, 30 % | Réalisé sur démo | Exact, équivalent, véhicule, surplus, coût, délai, score et minima. Pas de fractionnement |
| Référentiel et prévisions, 25 % | Réalisé avec conventions | Cinq CSV, harmonisation, rapport, alertes, tranches de dormance, redistribution, estimation à trois horizons, erreur et indice. Seuils à confronter au jury |
| IA et conformité, 20 % | Partiel | Fonctions contrôlées, sources, calculs Python, décisions humaines tracées. Client HTTP Oreus sans SDK dédié. Serveur, modèle et clé à confirmer. Aucun test distant |
| Expérience utilisateur, 15 % | Démontrée sur ordinateur | Navigation, tableaux, graphiques et conversation. Responsive prévu, sans campagne multiappareil |
| Passage à vingt sites, 10 % | Non mesuré | Clés et index relationnels, lots de 2 000 lignes. Instantané et calculs en mémoire par requête |
| Scénario 1, moto | Testé | test_moto, quatre pièces compatibles à MAG_03 |
| Scénario 2, auto | Testé | test_auto, classement HT et minimum |
| Scénario 3, rupture | Testé | test_shortage, couverture sous délai |
| Scénario 4, dormant | Testé | test_dormant, valeur et destinataire |
| Scénario 5, question libre | Partiel | test_question et test_free_text, classification locale et panne Oreus. Questions libres limitées aux intentions prises en charge |
| Livrables | Présents en local | README, projet.json, vidéo, captures, guide de démonstration de huit minutes et questions de cinq minutes. Pas de diaporama |
| Publication | En attente d’autorisation | URL demo vide, aucun push |

## À confirmer par l’équipe

Configurer les secrets sur une base neuve avant d’utiliser les données confidentielles. Obtenir l’origine HTTPS, la clé et le modèle auprès d’Oreus. Vérifier les règles finales du briefing, l’acceptation du client HTTP et les résultats sur les cas imposés. Les noms des quatre équipiers n’ont pas été communiqués.
