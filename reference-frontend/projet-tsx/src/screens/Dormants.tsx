import { useState } from 'react'
import { useToast } from '../ui'

/* TODO BACKEND : GET /api/dormants?mois=6|12|24 → lignes + KPI.
   « Redistribuer » propose un transfert vers le magasin actif consommant la référence. */
type Ligne = { nom: string; ref: string; qte: string; pmp: string; valeur: string; dernier: string; cible: string }
const LIGNES: Ligne[] = [
  { nom: 'Pièce Divers', ref: '0001-00408', qte: '938', pmp: '59,73 €', valeur: '56 026,74 €', dernier: 'jamais sorti', cible: 'MAG_02' },
  { nom: 'Pièce Électricité', ref: '0160-00231', qte: '412', pmp: '93,25 €', valeur: '38 417,20 €', dernier: 'jamais sorti', cible: 'MAG_03' },
  { nom: 'Pièce Freinage', ref: '0130-00560', qte: '205', pmp: '120,41 €', valeur: '24 685,00 €', dernier: 'jamais sorti', cible: 'MAG_02' },
  { nom: 'Pièce Moteur', ref: '0170-00074', qte: '96', pmp: '128,44 €', valeur: '12 330,24 €', dernier: '26/03/2024', cible: 'MAG_03' },
  { nom: 'Pièce Divers', ref: '0001-01147', qte: '58', pmp: '145,73 €', valeur: '8 452,19 €', dernier: '14/11/2024', cible: 'MAG_02' },
]

const PERIODES = ['6 mois', '12 mois', '24 mois'] as const

export function Dormants() {
  const [mois, setMois] = useState<(typeof PERIODES)[number]>('12 mois')
  const [loading, setLoading] = useState(false)
  const toast = useToast()

  const flash = () => {
    setLoading(true)
    // TODO BACKEND : refetch selon la période
    setTimeout(() => setLoading(false), 700)
  }

  const redistribuer = (l: Ligne) => {
    // TODO BACKEND : POST /api/transferts { ref, destination } → attend une validation
    toast(`Redistribution proposée : ${l.ref} vers ${l.cible}`)
  }

  return (
    <main style={{ maxWidth: 1280, margin: '0 auto', padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

      <section className="fade-in" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.75rem' }}>
        <div role="group" aria-label="Ancienneté du dernier mouvement" style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
          {PERIODES.map(p => (
            <button key={p} type="button" aria-pressed={mois === p} onClick={() => { setMois(p); flash() }}
              style={{ background: mois === p ? 'var(--accent)' : 'var(--surface)', color: mois === p ? 'var(--on-state)' : 'var(--muted)', border: 'none', padding: '.5rem .9rem', minHeight: 44, fontSize: '.85rem', fontWeight: 600, cursor: 'pointer' }}>
              {p}
            </button>
          ))}
        </div>
        <span className="muted-fg" style={{ fontSize: '.75rem' }}>Un stock dort quand sa dernière sortie date de plus de la période choisie.</span>
      </section>

      <section aria-label="Chiffres du stock dormant" className="kpi-4 fade-in">
        <div className="cardx" style={{ padding: '1rem' }}>
          <span className="muted-fg" style={{ fontSize: '.75rem', fontWeight: 500 }}>Références dormantes</span>
          <p className="num" style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--warn-fg)', margin: 0 }}>643</p>
          <span className="badge badge-warn">&gt; {mois} sans sortie</span>
        </div>
        <div className="cardx" style={{ padding: '1rem' }}>
          <span className="muted-fg" style={{ fontSize: '.75rem', fontWeight: 500 }}>Unités immobilisées</span>
          <p className="num" style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>9 814</p>
          <span className="badge badge-neutral">toutes catégories</span>
        </div>
        <div className="cardx" style={{ padding: '1rem' }}>
          <span className="muted-fg" style={{ fontSize: '.75rem', fontWeight: 500 }}>Valeur immobilisée</span>
          <p className="num" style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>421 243,11 €</p>
          <span className="badge badge-warn">97 % de la valeur totale</span>
        </div>
        <div className="cardx" style={{ padding: '1rem' }}>
          <span className="muted-fg" style={{ fontSize: '.75rem', fontWeight: 500 }}>Magasin le plus touché</span>
          <p className="num mono" style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>MAG_01</p>
          <span className="badge badge-neutral">312 références</span>
        </div>
      </section>

      <section className="cardx tbl-dormants fade-in d1" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '.75rem' }}>
            <div className="skel" /><div className="skel" /><div className="skel" /><div className="skel" />
          </div>
        ) : (
          <div>
            <div className="thead">
              <span>Pièce</span><span>Quantité</span><span>PMP</span><span>Valeur</span><span>Dernier mouvement</span><span>Où redistribuer</span><span></span>
            </div>
            {LIGNES.map(l => (
              <div key={l.ref} className="trow">
                <div>{l.nom} <span className="mono muted-fg" style={{ fontSize: '.75rem' }}>{l.ref}</span></div>
                <b className="num" data-label="Quantité">{l.qte}</b>
                <span className="num" data-label="PMP">{l.pmp}</span>
                <span className="num" data-label="Valeur" style={{ fontWeight: 700 }}>{l.valeur}</span>
                <span className="muted-fg" data-label="Dernier mouvement">{l.dernier}</span>
                <span data-label="Où redistribuer"><b>{l.cible}</b> · actif</span>
                <button type="button" className="btn btn-primary" onClick={() => redistribuer(l)}>Redistribuer</button>
              </div>
            ))}
          </div>
        )}
      </section>

      <p className="muted-fg" style={{ fontSize: '.75rem', maxWidth: '70ch' }}>« Redistribuer » propose un transfert vers le magasin actif consommant cette référence : la proposition attend une validation.</p>
    </main>
  )
}
