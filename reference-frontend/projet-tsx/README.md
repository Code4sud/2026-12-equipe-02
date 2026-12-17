# STOCK-IA · maquette React/TSX

Portage de la maquette navigable en React 18 + TypeScript + Vite : mêmes écrans, mêmes animations (barre latérale coulissante, burger mobile, squelettes, toasts, tour guidé, accordéons), mêmes chiffres.

## Lancer

```bash
npm install
npm run dev      # http://localhost:5173 (routing en hash : /#/login, /#/accueil…)
npm run build    # contrôle TypeScript + build de production
```

## Structure

```
src/
  main.tsx          point d'entrée
  App.tsx           routing (hash) + montage Header/Sidebar/GuideFab par écran
  router.ts         router minimal (usePath, useNavigate) : remplaçable par react-router sans toucher les écrans
  ui.tsx            en-tête commun, barre latérale à icônes, tour guidé, toasts, icônes SVG
  navCleanup.ts     ferme le tiroir mobile à chaque navigation
  styles.css        TOUTE la charte : jetons CSS dans :root (couleurs, rayons) + composants
  screens/          les 8 écrans (Login, Accueil, Demande, Ruptures, Dormants, Previsions, Assistant, Validations)
```

## Points de branchement pour le back (TODO BACKEND)

Chaque écran contient des marqueurs `// TODO BACKEND` qui indiquent où brancher les données réelles.
Les données de démo sont posées en constantes en tête de chaque écran, avec leurs types.

- `Demande.tsx` : recherche de pièce (`GET /api/pieces?q=`), résultat multi-niveaux (stock local / autres magasins / fournisseur), confirmation de demande (`POST /api/demandes`).
- `Ruptures.tsx` : liste des ruptures (`GET /api/ruptures`), bouton « Traiter » qui préremplit la demande.
- `Dormants.tsx` : liste des stocks dormants par période (`GET /api/dormants?mois=`), redistribution (`POST /api/transferts`).
- `Previsions.tsx` : estimations 1/3/6 mois (`GET /api/previsions`), séries 24 mois pour les courbes.
- `Assistant.tsx` : questions en français (`POST /api/assistant/ask`), réponse chiffrée + sources + règles.
- `Validations.tsx` : décisions en attente (`GET /api/validations`), valider/refuser (`POST /api/validations/:id`), réception.
- `Accueil.tsx` : 5 KPI + 4 cartes (`GET /api/accueil`), pastilles d'état de l'en-tête.
- `ui.tsx` : compte connecté + magasin courant (session), date des données.

## Charte

Une seule source de vérité : les jetons CSS de `src/styles.css` (`:root`). Un accent bleu réservé aux actions,
vert/orange/rouge uniquement pour les états, chiffres en tabular-nums, références en monospace.
Le verdict (vert/orange/rouge en tête des écrans de décision) reste toujours en première position.
