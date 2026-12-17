# Assistant IA conversationnel · design court

## Intention
L'assistant du dépôt classait la question puis affichait une fiche brute, sans mémoire. On veut un vrai
chatbot : réponse rédigée, contexte sur plusieurs messages, redirections vers les écrans utiles.

## Approches
1. **Historique côté client, backend sans état** (retenu) : la page envoie les 6 derniers échanges
   résolus (question, sujet, magasin, pièce, quantité). Aucune migration, conversation conservée
   dans le navigateur.
2. Conversations en base PostgreSQL : partage multi-appareils mais nouvelle table et migration,
   inutile pour la démo.
3. Tout confier au LLM : réponses non vérifiables, chiffres inventés possibles. Rejeté.

## Décisions
- Sujets repris de la version locale de l'équipe : stock, recherche (cascade), offres, référentiel,
  historique, alertes, dormants, surstocks, prévisions, aide.
- Résolution des paramètres : texte de la question > échange précédent > contexte de la page.
- Oreus extrait sujet + magasin + référence + quantité en JSON, avec l'historique. Ses valeurs ne
  sont acceptées que si elles existent dans le référentiel ; son sujet seulement s'il confirme
  l'analyse locale ou si elle n'a rien trouvé.
- Oreus rédige ensuite 2 à 4 phrases à partir des seuls faits calculés. Garde-fou : tout nombre
  absent des faits fait rejeter le texte et la première ligne calculée est affichée.
- Réponse : texte, graphique en barres, détails dépliables, liens de redirection, questions de suivi.
- Question incomplète : demande de précision au lieu d'une erreur 422.
- Interface : bulle flottante sur toutes les pages + page Assistant plein écran, même conversation.

## Hors périmètre
Mode assistant généraliste, streaming, conversations partagées entre appareils.
