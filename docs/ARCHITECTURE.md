# Architecture et contrats

```mermaid
flowchart LR
  Client[Navigateur] -->|127.0.0.1 port 5180| UI[React servi par Vite]
  UI -->|proxy /api| API[FastAPI]
  API --> M[Calculs et cascade Python]
  API -->|SQLAlchemy Core| DB[(PostgreSQL 17)]
  CSV[CSV locaux en lecture seule] --> I[Validation et import]
  I --> DB
  API -->|question, contexte et faits calculés via HTTPS| O[Oreus facultatif]
  O -->|interprétation et reformulation contrôlées| API
```

Le navigateur reçoit un inventaire enrichi des diagnostics sur son périmètre. Chaque recherche relit un instantané transactionnel REPEATABLE READ. Une validation reprend les paramètres, verrouille les stocks en lecture partagée et recalcule la proposition. Si son empreinte a changé, la route renvoie 409. Le journal enregistre la décision et ses arguments. La route /approve consigne une recommandation. Les actions de transfert, elles, mettent à jour les réservations et les stocks.

## Modèle relationnel

```mermaid
erDiagram
  stores ||--o{ stocks : detient
  stores ||--o{ moves : observe
  parts ||--o{ stocks : reference
  parts ||--o{ moves : concerne
  parts ||--o{ links : identifie
  parts ||--o{ offers : propose
  users ||..o{ audit : acteur
```

Les clés de stocks, offers et links sont respectivement (magasin, pièce), (fournisseur, pièce) et (pièce, groupe). Les mouvements ont un identifiant unique. Les montants utilisent NUMERIC(16,4). Les index supplémentaires couvrent moves(store,part,day) et offers(part). Les acteurs restent textuels dans audit après suppression du compte. L’affectation du magasin est contrôlée à la création du compte. Revoir les affectations après changement de réseau. Le lot remplace seulement les six tables métier. Les comptes et le journal persistent.

La révision 001 fige le schéma initial. Vérifier la révision via `docker compose exec backend alembic current`. Pour évoluer, créer une nouvelle révision avec les opérations de montée et de retour, puis adapter app/tables.py. Le démarrage applique automatiquement les migrations.

## Routes HTTP

Toutes les routes ci-dessous sont sous /api. Corps JSON, cookie de session transmis automatiquement par le navigateur.

| Méthode et route | Accès et effet |
|---|---|
| GET /health | Public, vérifie la connexion SQL |
| POST /login | login et password, renouvelle la session |
| POST /logout | Invalide le jeton du compte connecté |
| GET /inventory | Site autorisé, catalogue, liens, analyses et pistes d’économies |
| POST /search | Recherche pour store, part, qty et vehicle facultatif |
| POST /assistant | Question en français, contexte de page et historique facultatifs, réponse calculée et preuve de reformulation |
| POST /assistant/write | Reformulation des faits signés pour le compte connecté, avec contrôle des chiffres, références et unités |
| POST /approve | Central ou admin, mêmes paramètres avec revision reçue de search |
| GET /admin | Admin, comptes et journal dont rapports d’import |
| POST /admin/sites et /admin/accounts | Admin réauthentifié, opération et cible explicites |
| POST /password/generate et /password/change | Génération pour admin ou session temporaire, remplacement obligatoire en session temporaire |
| GET /audit | Admin, journal consultable en lecture seule |
| POST /users | Création via le même modèle sécurisé que /admin/accounts |
| DELETE /users/{login} | Admin réauthentifié, confirmation de la cible et contrôle des dépendances |
| POST /import | Admin réauthentifié, lit les cinq fichiers montés dans /raw |
| GET /models | Admin, interroge le catalogue Oreus configuré |

Requête synthétique de recherche à transmettre depuis une session ouverte.

```json
{"store":"MAG_01","part":"M100","qty":4,"vehicle":"V1"}
```

401 indique une session absente ou expirée, 403 un périmètre interdit, 409 un conflit, 422 une entrée invalide et 503 une indisponibilité du catalogue Oreus.

## Oreus

Obtenir auprès des organisateurs l’origine HTTPS, la clé d’inférence et le modèle ou agent autorisé. Renseigner `OREUS_BASE_URL`, `OREUS_API_KEY` et `OREUS_MODEL` dans `.env` puis relancer Compose. La vérification Oreus dans Administration appelle le catalogue. Une demande à l’assistant peut consommer des crédits OR.

Le client HTTPX appelle l’API d’inférence avec un jeton Bearer, l'identifiant du modèle et l'en-tête `X-Oreus-Allow-Extra-Ai-Token: false`. L’interprétation distante utilise la question et son historique lorsque l’analyse locale est insuffisante. Les références et magasins sont confrontés aux identifiants connus puis aux droits. La réponse immédiate provient des calculs métier. Pour la reformulation, le serveur signe les faits envoyés au navigateur et vérifie cette preuve lors de l’appel suivant. La reformulation est contrôlée par rapprochement des nombres, identifiants, unités et associations par phrase avec les faits. Un échec réseau, un délai de réponse dépassé ou un résultat invalide laisse la réponse calculée disponible. Les cinq questions du jury ont été testées avec l’API Oreus réelle.

## Commandes internes · migration 002

La table orders conserve la demande et une copie de l’offre recalculée côté serveur pour préserver l’historique lors des réimports. GET /api/orders limite les résultats au magasin affecté. POST /api/orders reçoit request (paramètres de recherche et revision), supplier et part. POST /api/orders/{id} reçoit state parmi Validée, Refusée ou Annulée. La ligne est verrouillée pendant la décision. Les droits et l’état initial sont vérifiés avant écriture du journal.

## Organisation du dépôt

| Emplacement | Rôle |
|---|---|
| frontend/src/forecasts | Écran Prévisions et styles liés à la maquette. Les séries et les indices proviennent de /api/inventory. |
| frontend/src/purchasing | Panier, achats, sélection par véhicule, documents et exports PDF partagés |
| frontend/src/transfers | Formulaire, suivi, mouvements et fil de discussion |
| frontend/src/main.tsx, api.ts et flow.ts | Navigation, session, requêtes et actualisation des activités |
| backend/app | API et règles métier. transfers.py gère les étapes et conversations.py les échanges et le contrôle des disponibilités. |
| backend/migrations et backend/tests | Évolutions du schéma et tests isolés |
| data/demo et data/raw | Jeu synthétique et emplacement réservé aux imports locaux |
| reference-frontend | Maquette HTML et projet TSX de référence, indépendants du build |
| archives | Ancien prototype local hors suivi Git. Ne pas publier ce dossier, qui contient un état privé. |

Les fichiers de présentation à la racine restent à leurs chemins déclarés par le projet et le workflow Pages. Docker utilise les dossiers frontend et backend.

### Stocks et notifications

Le composant Stocks.tsx conserve les filtres et la pagination de l’inventaire. Le dossier frontend/src/stock contient la recherche guidée qui appelle la comparaison métier et la disponibilité par référence. Inbox.tsx réutilise les fiches de transfert et les récapitulatifs fournisseurs. Le module backend/app/inbox.py applique les mêmes restrictions de magasin que les historiques. La migration 005 ajoute un curseur de lecture individuel. Voir [le parcours intermagasins](TRANSFERTS.md).

## Comptes et parcours transactionnels

La migration 006 ajoute les profils des magasins et les statuts des comptes. FastAPI vérifie à chaque requête le cookie de session, son expiration et les droits. Les comptes temporaires doivent remplacer leur mot de passe avant de consulter les données. Les mutations administratives demandent une nouvelle authentification. Le compte central supervise le réseau sans prendre l’identité d’un magasin.

Les routes /api/drafts regroupent les lignes par partenaire. Le serveur recalcule les conditions à l’envoi. Une demande exceptionnelle peut dépasser le surplus recommandé sans entamer les quantités réservées. Seul le donneur peut autoriser ce dépassement et doit le justifier.

Les actions de /api/transfers/{id}/actions sont transactionnelles. L’acceptation réserve les pièces, la préparation conserve la réservation, l’expédition débite le donneur et la réception crédite le destinataire après contrôle des quantités. Une décision concurrente est bloquée si la demande a changé. Les messages et les alternatives sont conservés dans le fil du transfert.
