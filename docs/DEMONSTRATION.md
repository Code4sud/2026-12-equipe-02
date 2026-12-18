# Démonstration du vendredi

Préparer une base de démonstration isolée et trois comptes magasin. Utiliser des profils de navigateur distincts pour le demandeur et le donneur. Les cas suivants sont propres à la démo synthétique. Le jury peut imposer d’autres références.

| Temps | Manipulation et point à expliquer |
|---|---|
| 0 à 1 min | Montrer l’extraction, le périmètre et le journal d’import. Expliquer pourquoi le physique inclut des pièces déjà réservées. |
| 1 à 3 min | MAG_01 demande quatre M100 pour V1. MAG_03 dispose de 27 M101. Le débit de 0,15 multiplié par trois jours puis par 1,5 donne 0,675 de sécurité. Le donneur peut céder 26 pièces entières. Montrer les 108 € de dépense évitée sur 116 € HT moins 8 € de port. |
| 3 à 4 min | Effacer V1, demander une A200. Aucun site ne couvre la demande. F1 totalise 80 points pour 23 € HT. Montrer l’impact du minimum de commande et la disponibilité faible. |
| 4 à 5 min | Filtrer Alertes sur A300, MAG_01. Les 2,5 jours estimés ne couvrent pas les trois jours de livraison. |
| 5 à 6 min | Ouvrir Stocks dormants. A400 à MAG_03 est sans sortie depuis 430 jours. Les 47 pièces disponibles au PMP de 14 € immobilisent 658 €. Montrer les destinations. |
| 6 à 7 min | Montrer la prévision et la fiabilité. Expliquer pourquoi une série courte ne justifie pas une confiance élevée. |
| 7 à 8 min | Envoyer le panier. Montrer la réservation à la validation, puis préparer, expédier et confirmer la livraison. Ouvrir le journal. |

**Question libre.** Essayer « Combien économiser pour 4 pièces M100 à MAG_01 ? ». Montrer la date, les sources et la soustraction. Indiquer clairement si la classification est locale. Vérifier le modèle autorisé avant de consommer un budget Oreus.

## Variante exceptionnelle

Sur un lot synthétique neuf, demander 13 A500 depuis MAG_01 à MAG_02. Montrer le dépassement du surplus de 12 unités et les deux confirmations. Une demande de 14 dépasse le disponible et reste bloquée. Depuis MAG_02, montrer le refus avec motif et contact, puis les détails reçus par MAG_01. Ne pas exécuter ce scénario sur les stocks officiels.

## Questions techniques à anticiper

- **Pourquoi le résultat est-il reproductible ?** Les paramètres, les lignes de référence et les formules décident du classement. Oreus peut interpréter une question ou reformuler les faits calculés. Les contrôles conservent la réponse déterministe lorsque les chiffres, les identifiants ou leurs associations sont invalides.
- **Comment éviter de déplacer une rupture ?** Vérifier l’excédent entier après sécurité. En cas de manque d’historique, refuser la cession. Le délai le plus court reste une hypothèse optimiste à confirmer avec le fournisseur.
- **Deux validations simultanées** — Le serveur verrouille la demande et recontrôle son état. Une seule réservation est appliquée.
- **Comment passer à vingt sites ?** Mesurer la mémoire et le temps de réponse. Préagréger les sorties par période en SQL, paginer côté serveur et mettre en cache les analyses par empreinte de lot et périmètre utilisateur.
- **Quel risque pose un import partiel ?** Les rejets peuvent fausser les débits. Montrer la liste, réparer la source puis réimporter. Les lots précédents doivent être archivés localement pour pouvoir être restaurés.
