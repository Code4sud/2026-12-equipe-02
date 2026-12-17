import { useState } from 'react'
import { useToast } from '../ui'

/* TODO BACKEND : POST /api/assistant/ask { question } → { texte, lignes: [...], calcul, sources, regles }
   La ligne de contrôle verte doit rester : tous les nombres proviennent de la base. */
const EXEMPLES = [
  'Quels transferts évitent une commande ce mois-ci ?',
  'Quelles références vont manquer avant Noël ?',
  'Combien vaut le stock qui dort chez MAG_01 ?',
]

export function Assistant() {
  const [q, setQ] = useState(EXEMPLES[0])
  const [open, setOpen] = useState([false, false, false])
  const toast = useToast()

  const toggle = (i: number) => setOpen(o => o.map((v, j) => (j === i ? !v : v)))
  const ask = () => {
    // TODO BACKEND : envoi de la question, réponse remplace la section ci-dessous
    toast('Réponse recalculée sur les données du 09/12/2026')
  }

  const accs = [
    { t: 'Chiffres et calculs', b: 'Chaque ligne compare le prix fournisseur (commande) et le PMP du stock existant (transfert) : 15,50 + 15,50 + 118,53 = 149,53 € sur ces 3 exemples, 367,03 € sur les 7 références. Délai transfert 2 j contre 5 j en commande.' },
    { t: 'Sources', b: 'Tables lues : stock (10 240 lignes, 09/12/2026), mouvements, demandes en cours. Aucune estimation hors base : chaque nombre provient d\'une ligne de stock ou d\'un mouvement enregistré.' },
    { t: 'Règles de calcul', b: 'Un transfert est proposé si la référence est cessible chez un autre magasin (quantité au-dessus du stock de sécurité) et si son coût total reste inférieur à la commande fournisseur équivalente.' },
  ]

  const rows = [
    { nom: 'GAINE FLEXIBLE D 10 PREMIUM', ref: '0001-00076', det: 'MAG_03 → MAG_01 · 4 unités', v: '15,50 €' },
    { nom: 'Pièce Moteur', ref: '0170-01185', det: 'MAG_03 → MAG_01 · 1 unité', v: '15,50 €' },
    { nom: 'Pièce Électricité', ref: '0160-00457', det: 'MAG_02 → MAG_01 · 2 unités', v: '118,53 €' },
  ]

  return (
    <main style={{ maxWidth: 820, margin: '0 auto', padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

      <section className="cardx p-4 fade-in" style={{ padding: '1.25rem' }}>
        <h2 className="font-heading text-base font-semibold" style={{ fontWeight: 600, margin: 0 }}>Posez votre question</h2>
        <form style={{ display: 'flex', gap: '.5rem', marginTop: '.75rem' }} onSubmit={e => { e.preventDefault(); ask() }}>
          <input id="q" className="input" type="text" value={q} onChange={e => setQ(e.target.value)} aria-label="Votre question" />
          <button type="submit" className="btn btn-primary" style={{ flexShrink: 0 }}>Demander</button>
        </form>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem', marginTop: '.75rem' }} aria-label="Exemples de questions">
          {EXEMPLES.map(ex => (
            <button key={ex} type="button" className="chip" onClick={() => setQ(ex)}>{ex}</button>
          ))}
        </div>
      </section>

      <section className="cardx p-4 fade-in d1" aria-label="Réponse" style={{ padding: '1.25rem' }}>
        <p style={{ fontSize: '.875rem' }}>
          <b>Voici 7 référence(s) où un transfert interne évite une commande</b>, pour un total de <b className="num">367,03 €</b> d'achats évités.
        </p>
        <div style={{ marginTop: '1rem' }}>
          {rows.map(r => (
            <div key={r.ref} className="answer-row">
              <span>
                <b>{r.nom}</b> <span className="mono muted-fg" style={{ fontSize: '.75rem' }}>{r.ref}</span>
                <br /><span className="muted-fg">{r.det}</span>
              </span>
              <span className="num">{r.v}</span>
            </div>
          ))}
        </div>

        <div style={{ marginTop: '1.25rem' }}>
          {accs.map((a, i) => (
            <div key={a.t} className="acc">
              <button type="button" className="acc-h" aria-expanded={open[i]} onClick={() => toggle(i)}>
                <span>{a.t}</span>
                <svg className="chev" aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" style={{ transform: open[i] ? 'rotate(180deg)' : undefined }}>
                  <path d="M5.5 7.5 10 12l4.5-4.5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
                </svg>
              </button>
              {open[i] && <div className="acc-b"><p style={{ margin: 0 }}>{a.b}</p></div>}
            </div>
          ))}
        </div>

        <p className="ok-line" style={{ marginTop: '1rem' }}>Date des données : 09/12/2026 · contrôle : tous les nombres proviennent de la base</p>
      </section>

    </main>
  )
}
