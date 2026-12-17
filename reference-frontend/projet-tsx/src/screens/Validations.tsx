import { useState } from 'react'
import { useToast } from '../ui'

/* TODO BACKEND : GET /api/validations → décisions en attente et passées.
   POST /api/validations/:id { décision: 'valider'|'refuser'|'reception' } */
type Ligne = { id: string; type: string; nom: string; ref: string; qte: string; cout: string; origine: string; statut: 'en attente' | 'validée' | 'refusée' | 'reçue'; act: 'decide' | 'reception' | 'none' }
const LIGNES: Ligne[] = [
  { id: '#5', type: 'Transfert', nom: 'Pièce Moteur', ref: '0170-01185', qte: '1 u', cout: '15,50 €', origine: 'MAG_03', statut: 'en attente', act: 'decide' },
  { id: '#4', type: 'Transfert', nom: 'NECESSAIRE FILTRE HUILE R1100 1150 RT', ref: '0110-00096', qte: '4 u', cout: '62,00 €', origine: 'MAG_03', statut: 'validée', act: 'reception' },
  { id: '#3', type: 'Commande', nom: 'Pièce Électricité', ref: '0160-00457', qte: '2 u', cout: '118,53 €', origine: 'Fournisseur', statut: 'validée', act: 'reception' },
  { id: '#2', type: 'Transfert', nom: 'Pièce Divers', ref: '0001-00408', qte: '10 u', cout: '0,00 €', origine: 'MAG_02', statut: 'refusée', act: 'none' },
]

const badge = (s: Ligne['statut']) =>
  s === 'refusée' ? 'badge-danger' : s === 'en attente' ? 'badge-warn' : 'badge-ok'

export function Validations() {
  const [lignes, setLignes] = useState(LIGNES)
  const toast = useToast()

  const decide = (id: string, label: string) => {
    setLignes(ls => ls.map(l => l.id === id ? { ...l, statut: label === 'refusée' ? 'refusée' : 'validée', act: 'none' } : l))
    toast(`Décision ${label} enregistrée`, label === 'refusée' ? 'var(--danger)' : 'var(--ok)')
  }
  const reception = (id: string) => {
    setLignes(ls => ls.map(l => l.id === id ? { ...l, statut: 'reçue', act: 'none' } : l))
    toast('Réception confirmée : stock du magasin demandeur mis à jour')
  }

  return (
    <main style={{ maxWidth: 1280, margin: '0 auto', padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

      <section className="cardx fade-in" style={{ padding: '1.25rem' }}>
        <h2 style={{ fontWeight: 600, margin: 0, fontSize: '1rem' }}>Comment ça marche</h2>
        <ol className="steps-3" style={{ marginTop: '.75rem' }}>
          {['Vous cherchez, l\'outil propose : stock local, autre magasin ou fournisseur.', 'Vous confirmez : un bon part à l\'origine, la demande attend une validation.', 'Vous validez ou refusez, puis vous confirmez la réception.'].map((t, i) => (
            <li key={i} style={{ display: 'flex', gap: '.6rem' }}>
              <span className="step-num" style={{ width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '.75rem', flexShrink: 0 }}>{i + 1}</span>
              <span>{t}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="cardx tbl-validations fade-in d1" style={{ overflow: 'hidden' }}>
        <div className="thead">
          <span>#</span><span>Type</span><span>Pièce</span><span>Qté</span><span>Coût</span><span>Origine</span><span>Statut</span><span>Décision</span>
        </div>
        {lignes.map(l => (
          <div key={l.id} className="trow">
            <span className="num mono" data-label="Référence">{l.id}</span>
            <span data-label="Type">{l.type}</span>
            <div><b>{l.nom}</b> <span className="mono muted-fg" style={{ fontSize: '.75rem' }}>{l.ref}</span></div>
            <span className="num" data-label="Quantité">{l.qte}</span>
            <span className="num" data-label="Coût">{l.cout}</span>
            <span data-label="Origine"><b>{l.origine}</b></span>
            <span data-label="Statut">
              <span className={`badge ${badge(l.statut)}`}>{l.statut}</span>
            </span>
            <span className="actions">
              {l.act === 'decide' && <>
                <button type="button" className="btn btn-ok" onClick={() => decide(l.id, 'validée')}>Valider</button>
                <button type="button" className="btn btn-danger" onClick={() => decide(l.id, 'refusée')}>Refuser</button>
              </>}
              {l.act === 'reception' && <button type="button" className="btn btn-ghost" onClick={() => reception(l.id)}>Réception OK</button>}
              {l.act === 'none' && <span className="muted-fg">décision enregistrée</span>}
            </span>
          </div>
        ))}
      </section>

      <p className="muted-fg" style={{ fontSize: '.75rem', maxWidth: '70ch' }}>Une validation déclenche le bon de départ chez le magasin d'origine ; un refus le bloque. La réception met à jour le stock du magasin demandeur.</p>
    </main>
  )
}
