# Démonstration du vendredi

Prévoir huit minutes en direct sans diaporama puis cinq minutes de questions, conformément au [programme officiel](https://belugo.code4sud.fr/sujets/#sujet-2). Vérifier le briefing du vendredi à 9 h pour les éventuels ajustements. Les cas suivants sont propres à la démo synthétique. Le jury peut imposer d’autres références.

| Temps | Manipulation et point à expliquer |
|---|---|
| 0 à 1 min | Montrer l’extraction, le périmètre et le journal d’import. Expliquer pourquoi le physique inclut des pièces déjà réservées. |
| 1 à 3 min | MAG_01 demande quatre M100 pour V1. MAG_03 dispose de 27 M101. Le débit de 0,15 multiplié par trois jours puis par 1,5 donne 0,675 de sécurité. Le donneur peut céder 26 pièces entières. Montrer les 108 € de dépense évitée sur 116 € HT moins 8 € de port. |
| 3 à 4 min | Effacer V1, demander une A200. Aucun site ne couvre la demande. F1 totalise 80 points pour 23 € HT. Montrer l’impact du minimum de commande et la disponibilité faible. |
| 4 à 5 min | Filtrer Alertes sur A300, MAG_01. Les 2,5 jours estimés ne couvrent pas les trois jours de livraison. |
| 5 à 6 min | Ouvrir Stocks dormants. A400 à MAG_03 est sans sortie depuis 430 jours. Les 47 pièces disponibles au PMP de 14 € immobilisent 658 €. Montrer les destinations. |
| 6 à 7 min | Montrer la prévision et la fiabilité. Expliquer pourquoi une série courte ne justifie pas une confiance élevée. |
| 7 à 8 min | Revenir à la proposition de transfert, valider, ouvrir le journal. Aucune quantité ne change. Préparer l’assistant pour le début des questions. |

**Question libre.** Essayer « Combien économiser pour 4 pièces M100 à MAG_01 ? ». Montrer la date, les sources et la soustraction. Indiquer clairement si la classification est locale. Vérifier le modèle autorisé avant de consommer un budget Oreus.

## Questions techniques à anticiper

- **Pourquoi le résultat est-il reproductible ?** Les paramètres, les lignes de référence et les formules décident du classement. Le modèle sélectionne une intention. Une réponse hors liste n’atteint jamais l’interface.
- **Comment éviter de déplacer une rupture ?** Vérifier l’excédent entier après sécurité. En cas de manque d’historique, refuser la cession. Le délai le plus court reste une hypothèse optimiste à confirmer avec le fournisseur.
- **Que se passe-t-il si deux gestionnaires valident ?** Deux décisions peuvent être tracées. Il n’existe aucune réservation réelle. Un système d’exécution devrait verrouiller les lignes, réserver les quantités et rendre chaque opération idempotente.
- **Comment passer à vingt sites ?** Mesurer la mémoire et le temps de réponse. Préagréger les sorties par période en SQL, paginer côté serveur et mettre en cache les analyses par empreinte de lot et périmètre utilisateur.
- **Quel risque pose un import partiel ?** Les rejets peuvent fausser les débits. Montrer la liste, réparer la source puis réimporter. Les lots précédents doivent être archivés localement pour pouvoir être restaurés.
