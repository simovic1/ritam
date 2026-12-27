import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Search } from 'lucide-react'
import type { LibraryItem } from './catalog'
import { Modal } from './Modal'
import { licenseUrl, searchWger, type RemoteItem } from './wger'
import './remote.css'

type Props = {
  onClose: () => void
  onSelect: (draft: Partial<LibraryItem>) => void
}

export function RemoteExercise({onClose, onSelect}: Props) {
  const [query, setQuery] = useState('')
  const [items, show] = useState<RemoteItem[]>([])
  const [next, setNext] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function search(offset: number) {
    if (busy) return
    const controller = new AbortController()
    pending.current = controller
    const timer = window.setTimeout(() => controller.abort(), 12000)
    setBusy(true)
    setMessage('')
    if (offset === 0) { show([]); setNext(undefined) }
    try {
      const result = await searchWger(query, offset, controller.signal)
      const merged = [...new Map([...(offset ? items : []), ...result.items].map(r => [r.id, r])).values()]
      show(merged)
      setNext(result.next)
      if (!merged.length) setMessage('Nema dostupnih rezultata. Pokušaj s engleskim nazivom.')
    } catch (error) {
      setMessage(controller.signal.aborted ? 'Wger ne odgovara. Pokušaj ponovno.' :
        error instanceof Error ? error.message : 'Pretraživanje nije uspjelo.')
    } finally {
      window.clearTimeout(timer)
      setBusy(false)
    }
  }

  return <Modal title="Pretraži wger" onClose={onClose}>
    <div className="stack rg-search">
      <p className="muted" id="rg-notice">Kad odabereš „Traži”, wger.de prima upisani pojam. Tvoj dnevnik i mjerenja ostaju na uređaju.</p>
      <form className="row" onSubmit={event => {event.preventDefault(); void search(0)}}>
        <input aria-label="Naziv vježbe na wgeru" type="search" aria-describedby="rg-notice"
          autoComplete="off" placeholder="Npr. bench press" value={query} maxLength={100}
          disabled={busy} onChange={event => {
            setQuery(event.target.value); setNext(undefined); setMessage(''); show([])
          }}/>
        <button className="btn primary" type="submit" disabled={busy || query.trim().length < 2}>
          <Search/>Traži
        </button>
      </form>
      <p className="muted" role="status">{busy ? 'Pretražujem…' : message || (items.length ?
        'Odaberi vježbu i provjeri podatke prije spremanja.' : 'Za više rezultata pokušaj s engleskim nazivom.')}</p>
      {!!items.length && <div>
        {items.map(item => <article key={item.id}>
          <button type="button" className="list-item" onClick={() => onSelect(item)}>
            <span>{item.name}
              {item.en && item.en !== item.name && <small lang="en">{item.en}</small>}
              <small>{[item.muscle, item.equipment].filter(Boolean).join(' · ')}</small>
            </span>
            <ArrowRight/>
          </button>
          <small className="rg-credit">
            <a target="_blank" rel="noopener noreferrer" href={item.source}>wger</a>
            {item.attribution !== 'wger' && ' · ' + item.attribution} ·{' '}
            <a target="_blank" rel="noopener noreferrer" href={licenseUrl(item.license)}>{item.license}</a>
          </small>
        </article>)}
      </div>}
      {next != null && <button className="btn" type="button" disabled={busy} onClick={() => void search(next)}>Učitaj još</button>}
    </div>
  </Modal>
}
