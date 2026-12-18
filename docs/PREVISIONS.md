# Audit des prévisions du 9 décembre 2026

Contrôle en lecture seule du lot officiel et de PostgreSQL le 18 décembre. Les trois magasins sont actifs. La date de calcul est la date d’extraction de chaque ligne de stock, ici le 09/12/2026. L’horloge système ne vieillit aucune série. Le disponible affiché reste celui du stock courant.

## Rapprochement des sources

| Magasin | CSV | Rejetés | Importés du CSV | Sans stock local | Rattachés au stock local | Dont sorties locales | Période locale |
|---|---:|---:|---:|---:|---:|---:|---|
| MAG_01 | 3 169 | 2 367 | 802 | 504 | 298 | 271 | 20/07/2004 – 01/11/2026 |
| MAG_02 | 1 554 | 1 042 | 512 | 258 | 254 | 235 | 16/12/2004 – 01/11/2026 |
| MAG_03 | 1 154 | 811 | 343 | 184 | 159 | 144 | 01/12/2004 – 26/10/2026 |

Les fichiers mouvements_stocks.csv du dossier officiel et de data/raw ont la même empreinte SHA-256. La comparaison des six champs de chaque ligne avec leur multiplicité donne exactement 1 657 mouvements importés et 4 220 rejets recensés dans data/mouvements_non_rattaches_20261209.csv. Ces rejets concernent 3 014 pièces absentes de la table parts. Aucun identifiant de mouvement répété, doublon métier exact, magasin inconnu, date invalide ou postérieure à l’extraction dans le CSV. Les 10 240 couples de stock du CSV correspondent à ceux de PostgreSQL.

Les 946 mouvements importés sans ligne de stock pour le même couple magasin et pièce sont conservés dans la base. Les affecter à un autre magasin ou à un équivalent fausserait sa consommation. Un rapprochement par le propriétaire du référentiel est nécessaire pour exploiter davantage de lignes.

| Magasin | Mouvements en base | SORTIE | ENTREE | TRANSFERT | Première et dernière dates en base | Pièces avec sortie en base | Avec sortie et stock local |
|---|---:|---:|---:|---:|---|---:|---:|
| MAG_01 | 803 | 756 | 46 | 1 | 20/07/2004 – 18/12/2026 | 491 | 178 |
| MAG_02 | 513 | 482 | 30 | 1 | 23/07/2004 – 18/12/2026 | 338 | 142 |
| MAG_03 | 343 | 320 | 23 | 0 | 13/07/2004 – 26/10/2026 | 235 | 90 |

Les deux écritures supplémentaires correspondent aux deux côtés d’un transfert du 18 décembre. Aucune ne compte comme sortie de consommation. Le dernier mouvement du fichier source est daté du 23 novembre. Les dates extrêmes ne garantissent pas une collecte continue.

## Origine des résultats

Les 142 séries de MAG_02 ont toutes au moins 30 jours de recul. Parmi elles, 138 ne montrent aucune sortie sur les 180 derniers jours. Une absence de sortie enregistrée ne prouve pas une absence de demande. Le zéro calculé sur ces séries est peu fiable. Les 2 337 autres pièces n’ont aucune sortie rattachable et ne doivent pas recevoir de valeur par défaut.

L’ancienne courbe ramenait la durée à un nombre entier de périodes de 30 jours. Pour 0001-04402, 0110-00709 et 0170-01185, la première sortie tombait dans la fraction de période écartée. La consommation quotidienne restait positive mais la projection affichait zéro. Seule 0001-03098 contribuait aux 6 unités mensuelles. L’ancienne carte « Besoin » additionnait les consommations arrondies sans déduire le disponible.

Aucun filtre de véhicule, de catégorie ou de gravité n’est actif par défaut. Les compteurs portent sur la sélection complète, avant pagination. Pour reproduire le contrôle, grouper les sorties par magasin et référence exacte, restreindre les dates à la date d’extraction puis joindre sur les deux clés de stocks. Ne jamais agréger sur la référence seule.

## Contrôle hors échantillon

Trois séries seulement ont 18 périodes complètes ou plus et au moins trois périodes de consommation positive avant les six dernières. Pour chaque série et chacune des six dernières périodes, on prédit un mois avec les seules observations antérieures. Voici les erreurs absolues moyennes en unités par mois.

| Série | Moyenne sur 3 périodes | Moyenne sur 6 périodes | Moyenne de tout le passé visible |
|---|---:|---:|---:|
| MAG_01 · 0799-00057 | 1,722 | 1,639 | 1,676 |
| MAG_02 · 0001-03098 | 2,444 | 3,194 | 3,916 |
| MAG_03 · 0799-00057-EQ1 | 0,611 | 0,500 | 0,505 |

Ce petit échantillon ne départage pas les méthodes pour tout le réseau. La fenêtre de 180 jours reste cohérente avec le calcul de couverture. Les nombreuses séries à sortie unique ne permettent pas d’estimer de manière robuste des intervalles entre sorties pour Croston. Une pondération ou un lissage ajouteraient un paramètre sans jeu de validation suffisamment représentatif.

## Simulation sur les données du contrôle

La variante exploite les jours observés, y compris le début incomplet de la série. Elle exige au moins une sortie historique et 30 jours de recul. Pour chaque horizon, la consommation est la somme des sorties des 180 derniers jours divisée par le nombre de jours observés plafonné à 180, multipliée par 30 puis par le nombre de mois. Les entrées et transferts ne contribuent jamais au numérateur. Les projections sont des espérances fractionnaires. Le réapprovisionnement additionne uniquement les manques positifs, arrondis par pièce à l’unité supérieure.

| Magasin | Références | Avec prévision | Couverture | Sans historique | Recul insuffisant | Demande 1 mois avant → simulation | Risques avant → simulation | Réapprovisionnement simulé à 1 / 3 / 6 mois |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| MAG_01 | 5 549 | 178 | 3,21 % | 5 371 | 0 | 3,9 → 4,026 | 1 → 2 | 4 / 11 / 23 |
| MAG_02 | 2 479 | 142 | 5,73 % | 2 337 | 0 | 6 → 7,264 | 1 → 4 | 6 / 20 / 42 |
| MAG_03 | 2 212 | 90 | 4,07 % | 2 122 | 0 | 0,6 → 3,172 | 1 → 7 | 7 / 11 / 20 |

Exemple de MAG_02 à un mois, la référence 0001-03098 demande 6 unités pour 3 disponibles. Les trois autres demandes positives sont 30/140, 60/127 et 30/52 pour des stocks disponibles nuls. Le besoin total est donc 3 + 1 + 1 + 1 = 6 unités. Cette coïncidence avec l’ancienne valeur affichée ne correspond pas au même indicateur. Aucun achat n’est lancé automatiquement.

Le [sujet officiel de Bélugo](https://belugo.code4sud.fr/sujets/#sujet-2) demande les trois horizons avec un indice de fiabilité pour chacun. Il définit la couverture à partir de la consommation journalière et laisse le choix de la méthode de projection. Le risque à horizon fixe est distinct de l’alerte sur le délai fournisseur.
