"""STOCK-IA · Schéma des fichiers d'entrée (séparateur « ; », UTF-8 BOM ok)."""

FIELDS = {
    "stocks_magasins": [
        "id_magasin",
        "id_piece",
        "designation",
        "categorie",
        "stock_physique",
        "stock_reserve",
        "seuil_min",
        "pmp_euro",
        "date_extraction",
    ],
    "catalogue_fournisseurs": [
        "id_fournisseur",
        "id_piece",
        "prix_unitaire_ht",
        "delai_livraison_jours",
        "quantite_min_commande",
        "disponibilite",
    ],
    "mouvements_stocks": [
        "id_mouvement",
        "id_magasin",
        "id_piece",
        "type_mvt",
        "quantite",
        "date_mvt",
    ],
    "referentiel_equivalences": [
        "id_piece",
        "id_equivalence",
        "fabricant_anon",
        "type_fabricant",
        "ids_vehicules_compatibles",
    ],
    "referentiel_magasins": [
        "id_magasin",
        "zone_anon",
        "delai_transfert_interne_jours",
        "cout_expedition_estime",
    ],
}

TYPES_MVT = ("SORTIE", "ENTREE", "TRANSFERT")
TYPES_FAB = ("OEM", "EQUIPEMENTIER")
CATEGORIES = ("AUTO", "MOTO")
AVAILABILITES = ("EN_STOCK", "STOCK_FAIBLE", "SUR_COMMANDE")
