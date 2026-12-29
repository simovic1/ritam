import { useState, useMemo, useRef, useEffect, useId, type FormEvent } from 'react'
import {
  Activity, ArrowDown, ArrowRight, ArrowUp, Check, ChevronDown, Dumbbell, ListChecks,
  Minus, Pencil, Plus, Replace, SkipForward, Timer, Undo2, Flame,
} from 'lucide-react'
import { Barbell } from './Barbell'
import { ExercisePicker } from './ExercisePicker'
import { Modal } from './Modal'
import { amount, fmt, niceDate, rangeText, setText, volume, type Data, type Lift, type LiftSet, type Preferences, type Session, type Unit } from './model'
import {
  addWarmup, changeEntry, confirmEntry, decimal, draftOf, makeLift, newSet, nextLift, parseDraft, pending, prepareLift,
  plateLoad, previousSet, remainingSeconds, reorder, replaceLift, sessionEnd, skipOpenSets, textNumber, type SetDraft,
} from './workoutLogic'
import './workout.css'

type Props = {
  data: Data
  session: Session
  onChange: (session: Session) => void
  onCancel: () => void
}

type View = 'exercises' | 'sets' | 'add' | 'replace' | 'finish' | 'cancel' | 'edit'

const workCount = (lift: Lift) => lift.entries.filter(e => e.done && !e.warmup).length
const description = (entry: LiftSet, unit?: Unit) => setText(entry.kg, entry.reps, unit) +
  (entry.rpe != null ? ' · RPE ' + fmt(entry.rpe) : '')

function Clock({ start, until }: { start?: number; until?: number }) {
  // Read the actual end time on each tick, including after a suspended tab wakes.
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const timer = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [start, until])
  const seconds = until != null ? remainingSeconds(until, now) : Math.max(0, Math.floor((now - (start ?? now)) / 1000))
  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  return <>
    <span role="timer">{until != null ? (seconds ? 'Odmor ' + time : 'Odmor je završio') : time}</span>
    <span className="rt-sr" role="status">{until != null && !seconds && 'Odmor je završio.'}</span>
  </>
}

function LoadDisplay({ settings, kg, onPick, compact = false }: {
  settings: Preferences; kg: number; onPick?: (kg: number) => void; compact?: boolean
}) {
  const { bar, pairs } = settings
  const load = useMemo(() => plateLoad(kg, bar, pairs), [kg, bar, pairs])
  return <>
    {!compact && <div className="rt-bar"><Barbell plates={load.plates ?? []}/></div>}
    <div className="rt-load">
      {load.plates ? load.plates.length ? <>
        Po strani &nbsp;<strong>{load.plates.map(plate => fmt(plate, 3)).join(' + ')} kg</strong>
        &nbsp; · &nbsp;Šipka {fmt(bar)} kg
      </> : <>Šipka {fmt(bar)} kg · bez ploča</> : !onPick ? 'Opterećenje izvan trenutačnih postavki opreme.' : Number.isFinite(kg) ?
        <div className="rt-suggest">
          <span>{kg === 0 ? 'Odaberi opterećenje' : 'Nije izvedivo s tvojim pločama'}</span>
          {[load.lower, load.upper].map(value => value != null && <button key={value} type="button" onClick={() => onPick(value)}>{fmt(value, 3)} kg</button>)}
        </div> : 'Upiši kilažu za prikaz ploča.'}
    </div>
  </>
}

function SetFields({ lift, draft, step, update }: {
  lift: Lift; draft: SetDraft; step: number; update: (next: SetDraft) => void
}) {
  const baseId = useId()
  const labels = {
    kg: lift.equipment === 'bučice' ? 'kg po ruci' : lift.equipment === 'vlastita težina' ? 'Dodatni kg' : 'Kilaža (kg)',
    reps: lift.unit === 'm' ? 'Metri' : lift.unit === 's' ? 'Vrijeme (s)' : 'Ponavljanja', rpe: 'RPE',
  }
  const targets = { kg: 'kilažu', reps: lift.unit === 'm' ? 'broj metara' : lift.unit === 's' ? 'broj sekundi' : 'broj ponavljanja', rpe: 'RPE' }
  function change(key: keyof SetDraft, dir: number) {
    const n = decimal(draft[key])
    const inc = key === 'kg' ? (lift.equipment === 'bučice' ? step / 2 : step) : key === 'reps' ? (lift.unit ? 5 : 1) : .5
    const min = key === 'kg' ? 0 : 1
    const max = key === 'rpe' ? 10 : 9999
    let value = (Number.isFinite(n) ? n : min) + dir * inc
    if (key === 'rpe' && !Number.isFinite(n)) value = lift.rpe ?? 7
    if (key === 'rpe' && value < 1) return update({ ...draft, rpe: '' })
    update({ ...draft, [key]: textNumber(Number(Math.max(min, Math.min(max, value)).toFixed(3))) })
  }
  return <div className="rt-controls">
    {(['kg', 'reps', 'rpe'] as const).map(key =>
      <div className="rt-value" key={key}>
        <label htmlFor={baseId + key}>{labels[key]}</label>
        <input id={baseId + key} type="text" inputMode={key === 'reps' ? 'numeric' : 'decimal'} autoComplete="off"
          maxLength={8} placeholder="–" value={draft[key]} onFocus={e => e.currentTarget.select()}
          aria-describedby={key === 'rpe' ? baseId + '-help' : undefined}
          onChange={event => update({ ...draft, [key]: event.target.value })}/>
        <div className="rt-step">
          <button type="button" aria-label={'Smanji ' + targets[key]} onClick={() => change(key, -1)}><Minus size={17}/></button>
          <button type="button" aria-label={'Povećaj ' + targets[key]} onClick={() => change(key, 1)}><Plus size={17}/></button>
        </div>
      </div>
    )}
    <span id={baseId + '-help'} className="rt-sr">Napor ove serije od 1 do 10. Možeš ostaviti prazno.</span>
  </div>
}

function Finish({ session, onSave }: { session: Session; onSave: (session: Session) => void }) {
  const [estimate] = useState(() => {
    const now = Date.now(), end = sessionEnd(session, now)
    const value = Math.max(1, Math.round((end - session.startedAt) / 60000))
    return { end, idle: end < now, minutes: value > 1440 ? undefined : value }
  })
  const [minutes, setMinutes] = useState(() => String(session.minutes ?? estimate.minutes ?? ''))
  const [effort, setEffort] = useState(textNumber(session.effort))
  const [note, setNote] = useState(session.note ?? '')
  const [error, setError] = useState('')
  const undone = session.lifts.flatMap(l => l.entries).filter(e => !e.done && !e.warmup).length
  function save(event: FormEvent) {
    event.preventDefault()
    const duration = decimal(minutes)
    const rating = effort.trim() ? decimal(effort) : undefined
    if (!Number.isInteger(duration) || duration < 1 || duration > 1440)
      return setError('Trajanje mora biti cijeli broj od 1 do 1.440 minuta.')
    if (rating != null && !(rating >= 1 && rating <= 10))
      return setError('Unesi napor od 1 do 10 ili ostavi prazno.')
    const endedAt = estimate.idle || !estimate.minutes ? session.startedAt + duration * 60000 : Date.now()
    onSave({ ...session, endedAt, minutes: duration, effort: rating, note: note.trim() || undefined, restUntil: undefined })
  }
  return <form className="stack" onSubmit={save}>
    <div>
      <strong>{session.plan.name} · {niceDate(session.date)}</strong>
      {session.plan.kind === 'snaga' && <p className="muted">
        Odrađene radne serije {session.lifts.reduce((n, l) => n + workCount(l), 0)} · Volumen {fmt(volume(session))} kg
        {undone > 0 && <><br/>Neodrađene serije ({undone}) ostaju nepotvrđene.</>}
      </p>}
    </div>
    {session.plan.after && <div className="rt-instructions">{session.plan.after}</div>}
    <div className="rt-duo">
      <label className="field">Trajanje (min)<input inputMode="numeric" value={minutes} onChange={e => setMinutes(e.target.value)}/></label>
      <label className="field">Napor (1–10)<input inputMode="decimal" placeholder="Po želji" value={effort} onChange={e => setEffort(e.target.value)}/></label>
    </div>
    {!estimate.minutes ? <small className="muted">Trening je otvoren dulje od jednog dana. Upiši koliko je trajao.</small> :
      estimate.idle && <small className="muted">Trajanje je izračunato do zadnje potvrđene serije ({new Date(estimate.end).toLocaleTimeString('hr-HR', { hour: '2-digit', minute: '2-digit' })}).</small>}
    <label className="field">Bilješka<textarea rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="Po želji"/></label>
    {error && <p role="alert">{error}</p>}
    <button className="btn primary" type="submit"><Check/>Završi trening</button>
  </form>
}

export function Workout({ data, session: s, onChange, onCancel }: Props) {
  const [view, setView] = useState<View>()
  const [editing, setEditing] = useState<LiftSet>()
  const [changed, setChanged] = useState<{id: string; draft: SetDraft}>()
  const [editDraft, setEditDraft] = useState<SetDraft>()
  const [lastId, setLastId] = useState<string>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const guard = useRef(0)
  const action = useRef<HTMLButtonElement>(null)
  const focusAction = useRef(false)
  const [protectedTap, setProtectedTap] = useState(false)
  useEffect(() => {
    if (!protectedTap) {
      if (focusAction.current && document.activeElement === document.body) action.current?.focus({ preventScroll: true })
      focusAction.current = false
      return
    }
    const timer = window.setTimeout(() => setProtectedTap(false), Math.max(0, guard.current - Date.now()))
    return () => clearTimeout(timer)
  }, [protectedTap])
  const { settings } = data
  const strength = s.plan.kind === 'snaga'
  const lift = s.lifts[s.current]
  const entry = lift?.entries.find(pending)
  const draft = entry && (changed?.id === entry.id ? changed.draft : draftOf(entry))
  const next = nextLift(s)
  const last = lift?.entries.find(e => e.id === lastId && !pending(e)) ??
    lift?.entries.findLast(e => !pending(e))
  const siblings = lift?.entries.filter(e => e.warmup === !!entry?.warmup)
  const index = entry ? siblings.indexOf(entry) : undefined
  const previous = lift && previousSet(data.sessions, s, lift, !!entry?.warmup, index)
  const warmCount = lift?.entries.filter(e=>e.warmup).length ?? 0
  const canWarm = lift && !workCount(lift) && warmCount < 20
  const name = entry?.warmup ? 'Zagrijavanje' : 'Serija'
  const kg = draft ? decimal(draft.kg) : (last?.kg ?? lift?.kg)
  function show(nextView?: View) {
    setError('')
    setView(nextView)
  }
  function close() { show() }
  function select(index: number) {
    onChange({ ...s, current: index })
    setLastId(undefined)
    close()
  }
  function updateLift(updated: Lift) {
    onChange({ ...s, lifts: s.lifts.map(l => l === lift ? updated : l) })
    close()
  }
  function update(nextDraft: SetDraft) {
    if (!entry) return
    setChanged({ id: entry.id, draft: nextDraft })
    setError('')
    // Persist valid drafts without counting them in the volume or confirming the set.
    const parsed = parseDraft(entry, nextDraft, lift.unit)
    if (typeof parsed !== 'string') onChange(changeEntry(s, { ...parsed, touched: true }))
  }
  function validateAndSave(event: FormEvent, item: LiftSet, values: SetDraft) {
    event.preventDefault()
    const now = Date.now()
    if (now < guard.current && !item.done) return
    const result = parseDraft(item, values, lift.unit)
    if (typeof result === 'string') return setError(result)
    if (lift.equipment === 'šipka' && !plateLoad(result.kg, settings.bar, settings.pairs).plates)
      return setError('Odaberi izvedivu kilažu ili prilagodi opremu u postavkama.')
    if (item.done) {
      onChange(changeEntry(s, { ...result, touched: true }))
      setMessage('Izmjene su spremljene.')
    } else {
      guard.current = now + 500
      focusAction.current = !!document.activeElement?.matches(':focus-visible')
      setProtectedTap(true)
      const saved = confirmEntry(s, result, settings.rest, now)
      onChange(saved)
      setLastId(result.id)
      setChanged(undefined)
      const remaining = saved.lifts[s.current].entries.filter(pending).length
      setMessage((result.warmup ? 'Zagrijavanje potvrđeno.' : 'Serija potvrđena.') +
        ' Volumen ' + fmt(volume(saved)) + ' kg. Preostalo serija u vježbi ' + remaining + '.')
    }
    close()
  }
  function skip() {
    if (!entry) return
    onChange(changeEntry(s, { ...entry, skipped: true }))
    setLastId(entry.id)
    setMessage('Serija preskočena.')
    setError('')
  }
  function restore(item: LiftSet) {
    const updated = changeEntry(s, { ...item, done: false, skipped: false, touched: true })
    onChange({ ...updated, restUntil: undefined })
    setLastId(undefined)
    setChanged(undefined)
    setMessage('Serija vraćena u unos.')
    close()
  }
  function edit(item: LiftSet) {
    setEditing(item)
    setEditDraft(draftOf(item))
    show('edit')
  }
  function addSet() {
    const added = newSet(lift)
    const prior = previousSet(data.sessions,s,lift,false,lift.entries.length-warmCount)?.entry
      ?? lift.entries.findLast(e => e.done && !e.warmup)
    if (prior) {
      added.kg = prior.kg
      added.reps = prior.reps
      added.touched = true
    }
    updateLift({ ...lift, entries: [...lift.entries, added] })
    setMessage('Dodana je radna serija.')
  }
  function warmup(){
    if(!canWarm)return
    updateLift(addWarmup(lift,settings.bar,previousSet(data.sessions,s,lift,true,warmCount)?.entry))
    setMessage('Dodana je serija za zagrijavanje.')
  }
  function proceed() {
    if (Date.now() < guard.current) return
    if (next !== -1) select(next)
    else show('finish')
  }

  return <>
    <section className="rt-workout" aria-label="Trening u tijeku">
      <div className="rt-hero">
        <div className="rt-line rt-over">
          {strength ? <button className="rt-list" onClick={() => show('exercises')} aria-label="Vježbe i redoslijed" aria-haspopup="dialog">
            <span>{s.plan.name}</span>{lift && <b>{s.current + 1}/{s.lifts.length}</b>}<ChevronDown size={16}/>
          </button> : <span>{s.plan.kind}</span>}
          <span className="rt-live">U tijeku</span>
        </div>
        <h2>{lift?.name ?? s.plan.name}</h2>
        {strength && lift && <>
          {lift.equipment === 'šipka' ? <LoadDisplay settings={settings} kg={kg}
            onPick={draft ? value => update({ ...draft, kg: textNumber(value) }) : undefined}/> :
            <div className="rt-tool">
              <Dumbbell size={52} strokeWidth={1.4}/>
              <div>{lift.equipment}
                <strong>{lift.equipment === 'bučice' ? 'Masa po ruci' : lift.equipment === 'vlastita težina' ? 'Samo dodatno opterećenje' : 'Opterećenje u kg'}</strong>
              </div>
            </div>}
          {(lift.superset || lift.note) && <div className="rt-note">
            {lift.superset && <strong>Superserija {lift.superset} </strong>}{lift.note}
          </div>}
        </>}
        {!strength && <div className="rt-clock"><Activity size={38}/><Clock start={s.startedAt}/></div>}
      </div>
      <div className="rt-entry">
        {strength && lift ? <>
          <div className="rt-lines">
            <div className="rt-line rt-caption">
              <b>{entry ? name + ' ' + (siblings.indexOf(entry) + 1) + ' od ' + siblings.length : 'Odrađeno ' + workCount(lift) + ' od ' + siblings.length}</b>
              <span>{previous ? <>Prošli put · {niceDate(previous.date)} · {description(previous.entry, lift.unit)}</> : 'Bez prethodne serije'}</span>
            </div>
            <div className="rt-line rt-caption">
              <span>{entry?.warmup ? 'Izvan radnog volumena' :
                <>Plan {lift.kg > 0 ? fmt(lift.kg, 3) + ' kg × ' : ''}{rangeText(lift)}{!lift.kg && !lift.unit && ' pon.'}{lift.rpe != null && ' · RPE ' + fmt(lift.rpe)}</>}</span>
              <span>Volumen {fmt(volume(s))} kg</span>
            </div>
          </div>
          <div className="rt-sets" role="img" aria-label={'Potvrđene serije sa zagrijavanjem ' + lift.entries.filter(e => e.done).length + ' od ' + lift.entries.length}>
            {lift.entries.map(e => <span key={e.id} className={(e.warmup ? 'rt-warm ' : '') + (e.done ? 'rt-done' : e.skipped ? 'rt-skipped' : '')}/>)}
          </div>
          {entry && draft ?
            <form className="rt-form" onSubmit={e => validateAndSave(e, entry, draft)}>
              <SetFields lift={lift} draft={draft} step={settings.step} update={update}/>
              {error && view == null && <p role="alert" className="rt-warn">{error}</p>}
              <button type="submit" ref={action} className="rt-action" disabled={protectedTap}><Check size={21} strokeWidth={2.5}/>{entry.warmup?'Potvrdi zagrijavanje':'Potvrdi seriju'}</button>
            </form> : <>
              <div className="rt-result">
                <span>Radne serije<strong>{workCount(lift)}</strong></span>
                {lift.unit ? <span>Ukupno<strong>{amount(lift.entries.reduce((n, e) => n + (e.done && !e.warmup ? e.reps : 0), 0), lift.unit)}</strong></span> :
                  <span>Volumen vježbe<strong>{fmt(volume({ ...s, lifts: [lift] }))} kg</strong></span>}
              </div>
              <button type="button" ref={action} className="rt-action" disabled={protectedTap} onClick={proceed}>{next >= 0 ? 'Dalje · ' + s.lifts[next].name : 'Završi trening'}<ArrowRight size={20}/></button>
            </>}
          {s.restUntil != null && <div className="rt-line rt-rest">
            <span><Timer size={17}/><Clock until={s.restUntil}/></span>
            <button type="button" aria-label="Produlji odmor za 30 sekundi" onClick={() => onChange({ ...s, restUntil: Math.max(s.restUntil!, Date.now()) + 30000 })}>+30 s</button>
            <button type="button" onClick={() => onChange({ ...s, restUntil: undefined })}>Preskoči odmor</button>
          </div>}
          {last && <div className="rt-line rt-latest">
            <span>{last.skipped ? 'Preskočena serija' : description(last, lift.unit)}</span>
            {last.done && <button type="button" onClick={() => edit(last)}><Pencil size={14}/>Uredi</button>}
            <button type="button" aria-label="Poništi seriju" onClick={() => restore(last)}><Undo2 size={15}/>Poništi</button>
          </div>}
          <div className="rt-line rt-tools">
            <button type="button" onClick={() => show('sets')}><ListChecks size={17}/>Serije</button>
            {entry ? <button type="button" aria-label="Preskoči seriju" onClick={skip}>Preskoči</button> :
              <button type="button" onClick={addSet}><Plus size={15}/>Dodaj seriju</button>}
            {(entry || next >= 0) && <button type="button" onClick={() => show('finish')}>Završi trening</button>}
          </div>
          {canWarm&&<button type="button" className="rt-warm-button" onClick={warmup}><Flame size={16}/>Dodaj zagrijavanje</button>}
        </> : <>
          {strength ? <button className="rt-action" onClick={() => show('add')}><Plus size={19}/>Dodaj vježbu</button> :
            <>
              {[s.plan.before, s.plan.instructions].filter(Boolean).map((text, index) => <div className="rt-note" key={index}>{text}</div>)}
              <button className="rt-action" onClick={() => show('finish')}>Završi trening<ArrowRight size={20}/></button>
            </>}
          <button type="button" onClick={() => show('cancel')}>Otkaži trening</button>
        </>}
        <span className="rt-sr" role="status">{message}</span>
      </div>
    </section>

    {view === 'exercises' && <Modal title="Vježbe i redoslijed" onClose={close}>
      <div className="stack">
        <p className="muted">{s.plan.name} · {s.variant} · Izmjene vrijede samo za ovaj trening.</p>
        {(s.plan.before || s.plan.instructions || s.plan.after) && <details>
          <summary>Upute za trening</summary>
          {[s.plan.before, s.plan.instructions, s.plan.after].map((text, i) => text && <div key={i} className="rt-instructions">
            <strong>{['Prije treninga', 'Upute', 'Nakon treninga'][i]}</strong>{'\n'}{text}
          </div>)}
        </details>}
        <div>
          {s.lifts.map((l, i) => <div className="rt-option" key={l.id}>
            <button type="button" aria-current={i === s.current ? 'true' : undefined} onClick={() => select(i)}>
              <strong>{i + 1}. {l.name}</strong>
              <small>{l.equipment} · {l.entries.some(pending) ? 'Odrađeno' : l.entries.every(e => e.skipped) ? 'Preskočeno' : 'Gotovo'}
                {' '}{workCount(l)}/{l.entries.filter(e => !e.warmup).length}
              </small>
            </button>
            <button type="button" className="icon" aria-label={'Pomakni gore · ' + l.name} disabled={!i} onClick={() => onChange(reorder(s, i, -1))}><ArrowUp size={18}/></button>
            <button type="button" className="icon" aria-label={'Pomakni dolje · ' + l.name} disabled={i === s.lifts.length - 1} onClick={() => onChange(reorder(s, i, 1))}><ArrowDown size={18}/></button>
          </div>)}
        </div>
        <button type="button" className="btn primary" onClick={() => show('add')}><Plus size={18}/>Dodaj vježbu</button>
        {lift && <>
          <div className="rt-actions">
            <button className="btn" type="button" onClick={() => show('replace')}><Replace size={18}/>Zamijeni vježbu</button>
            {entry && <button className="btn" type="button" onClick={() => {
              const skipped = { ...s, lifts: s.lifts.map(l => l === lift ? skipOpenSets(lift) : l) }
              onChange({ ...skipped, current: next >= 0 ? next : s.current, restUntil: undefined })
              close()
            }}><SkipForward size={18}/>Preskoči vježbu</button>}
          </div>
          <small className="muted">Odabrana vježba je {lift.name}. Već potvrđene serije ostaju spremljene.</small>
        </>}
        <button type="button" className="btn danger" onClick={() => show('cancel')}>Otkaži trening</button>
      </div>
    </Modal>}
    {view === 'sets' && lift && <Modal title={lift.name + ' · serije'} onClose={close}>
      <div className="stack">
        <div>
          {lift.entries.map((set, index) => <div key={set.id} className="rt-option">
            <div>
              <strong>{set.warmup ? 'Zagrijavanje ' + (index + 1) : 'Serija ' + (index + 1 - warmCount)}</strong>
              <small>{set.skipped ? 'Preskočeno' : (set.done ? 'Odrađeno · ' : 'Prijedlog · ') + description(set, lift.unit)}</small>
            </div>
            {set.warmup&&pending(set)&&<button className="icon" type="button" aria-label={'Ukloni zagrijavanje ' + (index + 1)}
              onClick={()=>updateLift({...lift,warmup:warmCount-1,entries:lift.entries.filter(row=>row!==set)})}><Minus size={18}/></button>}
            {set.done && <button className="icon" type="button" aria-label={'Uredi seriju ' + (index + 1)} onClick={() => edit(set)}><Pencil size={18}/></button>}
            {!pending(set) && <button className="icon" type="button" aria-label={'Poništi seriju ' + (index + 1)} onClick={() => restore(set)}><Undo2 size={18}/></button>}
          </div>)}
        </div>
        <button type="button" className="btn primary" onClick={addSet}><Plus size={18}/>Dodaj seriju</button>
        {canWarm&&<button type="button" className="btn" onClick={warmup}><Flame size={18}/>Dodaj zagrijavanje</button>}
        <small className="muted">RPE je tvoj doživljaj napora od 1 do 10. Možeš ga ostaviti praznim.</small>
      </div>
    </Modal>}
    {view === 'edit' && editing && editDraft && <Modal title="Uredi seriju" onClose={close}>
      <form className="stack" onSubmit={e => validateAndSave(e, editing, editDraft)}>
        <strong>{lift.name}{editing.warmup && ' · zagrijavanje'}</strong>
        <SetFields lift={lift} draft={editDraft} step={settings.step} update={draft => { setEditDraft(draft); setError('') }}/>
        {lift.equipment === 'šipka' && <LoadDisplay compact settings={settings} kg={decimal(editDraft.kg)} onPick={kg => {
          setEditDraft({ ...editDraft, kg: textNumber(kg) })
          setError('')
        }}/>}
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="btn primary"><Check size={18}/>Spremi izmjene</button>
      </form>
    </Modal>}
    {(view === 'add' || view === 'replace') && <ExercisePicker data={data} onClose={close} onPick={exercise => {
      const next=view === 'add' ? { ...s, current: s.lifts.length, lifts: [...s.lifts, makeLift(exercise)] } : replaceLift(s, exercise)
      next.lifts[next.current]=prepareLift(data,next,next.lifts[next.current])
      onChange(next)
    }}/>}
    {view === 'finish' && <Modal title="Sažetak treninga" onClose={close}>
      <Finish session={s} onSave={finished => { close(); onChange(finished) }}/>
    </Modal>}
    {view === 'cancel' && <Modal title="Otkaži trening?" onClose={close}>
      <div className="stack">
        <p>Potvrđene serije i ostali unosi ovog treninga bit će uklonjeni. Plan ostaje nepromijenjen.</p>
        <button className="btn primary" type="button" onClick={close}>Nastavi trening</button>
        <button className="btn danger" type="button" onClick={onCancel}>Otkaži trening</button>
      </div>
    </Modal>}
  </>
}
