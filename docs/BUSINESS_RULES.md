# Règles de décision

Les cinq formules et l’ordre de préférence suivent le [sujet 2](https://belugo.code4sud.fr/sujets/#sujet-2). Les fenêtres d’observation, la normalisation et les seuils complémentaires sont des conventions d’équipe. Tous les calculs partent de la date d’extraction du stock concerné.

## Disponibilité

1. Soustraire les réservations du physique. Une réservation excessive est rejetée à l’import.
2. Compter uniquement les SORTIE. Ignorer les mouvements postérieurs à l’extraction. Le recul observé va du plus ancien mouvement connu de cette pièce sur ce site à la date d’extraction incluse.
3. Diviser les sorties récentes par le nombre de jours observés, plafonné à 180. En dessous de 30 jours observés, le débit est inconnu.
4. Retenir le plus court délai parmi les offres en stock ou en stock faible. La sécurité est le débit journalier multiplié par ce délai et par 1,5. Si un facteur manque, refuser la cession.
5. Arrondir par défaut le maximum entre zéro et disponible moins sécurité. La couverture vaut disponible / max(0,01, débit) lorsque le débit est connu, même nul. Un historique insuffisant laisse la couverture inconnue.

Exemple pédagogique avec 12 pièces dont 2 réservées, 0,5 sortie par jour et 3 jours de délai. Il reste 10 pièces, la sécurité vaut 2,25, le site peut céder 7 unités entières et sa couverture initiale est de 20 jours.

## Recherche

Le niveau local préfère une référence exacte suffisante puis une équivalence suffisante. Le référentiel rapproche les lignes de même id_equivalence et accepte une référence désignée directement par cet identifiant. Avec un véhicule, il vérifie les identifiants complets, sans recherche par sous-chaîne. Un véhicule seul permet de filtrer la liste de références à choisir avant de lancer la cascade.

Pour chaque autre magasin, exiger au moins la quantité demandée en cessible. Trier par référence exacte, frais puis délai. Le transfert utilise les frais fixes et le délai du donneur. L’économie représente une dépense d’achat HT évitée moins l’expédition, sans valoriser la pièce déjà achetée. Une valeur négative reste visible. Aucun regroupement multi-donneur. Le tableau de bord compare séparément une unité exacte pour chaque rupture et affiche la meilleure économie positive. Ces simulations ne se cumulent pas.

Les fournisseurs sont comparés même si le niveau local suffit. Multiplier le prix HT par le maximum entre la demande et le minimum de commande. Exclure les offres indisponibles. Soient C le coût, D le délai et min les minima observés parmi les offres éligibles.

| Composante | Points |
|---|---|
| Prix | 60 × Cmin / C, ou 60 si C vaut zéro |
| Délai | 30 × (1 + Dmin) / (1 + D), pour accepter un délai nul |
| Disponibilité | 10 en stock, 5 en stock faible, 0 sur commande |

Les points sont arrondis au millième et additionnés. À égalité, privilégier le total HT puis l’identifiant fournisseur. Le catalogue ne garantit aucune quantité précise. L’achat reste à confirmer.

## Alertes et dormants

- Critique en rupture ou si le disponible ne couvre pas le délai fournisseur.
- Élevée sous le seuil ou la sécurité, ou si la dernière période complète dépasse de 50 % la moyenne des trois précédentes.
- Modérée pour données insuffisantes, couverture supérieure à 180 jours ou immobilisation.

La gravité affichée est la plus haute. Les diagnostics secondaires sont conservés. Une période vaut 30 jours. Sur stock disponible positif, retenir la tranche maximale atteinte à 180, 360 ou 720 jours depuis une dernière sortie observée. Sans sortie connue, le caractère dormant n’est pas démontré. Une couverture supérieure à 540 jours déclenche aussi l’immobilisation. Le montant immobilisé vaut disponible × PMP. La valeur globale du stock utilise le physique × PMP. Les redistributions suggèrent des sites ayant consommé la même référence sur la fenêtre récente, avec un besoin net à 30 jours et un achat comparable plus cher que le port. Vérifier la quantité et le besoin avant décision.

## Prévisions

Les 24 dernières périodes complètes au plus servent à visualiser l’historique. La projection utilise le débit des sorties observées sur au plus 180 jours, y compris les jours du début de série qui ne constituent pas une période complète. Elle vaut débit × 30 × horizon (1, 3 ou 6 mois). Le risque apparaît quand cette estimation dépasse le disponible. La tendance mesure l’écart du dernier mois à la moyenne projetée. L’erreur absolue moyenne est calculée en prédisant chaque période complète à partir des six précédentes, sans anticiper les valeurs futures.

Pour un horizon h, l’indice est élevé à partir de 12 + h périodes si l’erreur est inférieure à 25 % de la moyenne positive, moyen à partir de 6 + h si elle reste sous cette moyenne et faible sinon. Sans période complète aucune prévision n’est affichée. Cet indice heuristique ne constitue pas un intervalle statistique. Les ruptures passées peuvent masquer la demande réelle et la méthode ignore la saisonnalité.
