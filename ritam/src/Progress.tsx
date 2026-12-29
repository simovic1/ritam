import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import {
  Activity, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Dumbbell, Footprints,
  Minus, Plus, Search, Table2, TrendingDown, TrendingUp, Trophy, Ruler, Utensils, X
} from 'lucide-react'
import {
  addDays, exerciseKey, fmt, setText, volume, weekday,
  type Data, type Exercise, type FoodDay, type Measurement, type Period, type Session, type Unit
} from './model'
import {
  byDay, completed, dayNumber, massTrend, percentage, rangeStart, scaleTicks, strengthTrend,
  waistTrend, working, type Metric, type Mode, type Point, type Range, type Sample
} from './analytics'
import { Modal } from './Modal'
import { StepChart } from './StepChart'
import { totals } from './nutrition'
import { unitNames } from './planLogic'
import { libraryId, rankQuery, relatedItems } from './catalog'
import './progress.css'

interface CommonProps {
  data: Data
  today: string
  onRecord: (id: string) => void
  onMeasure: (date: string, field?: 'mass' | 'waist' | 'steps') => void
  onStepGoal: () => void
}
interface ProgressProps extends CommonProps {
  compact?: boolean
  exercise?: Exercise
  fromLibrary?: string
}

const ranges = { '30': '30 dana', '90': '90 dana', year: 'Ova godina', all: 'Sve' }
const weightedModes = { estimate: 'Procjena 1RM', load: 'Najveća kilaža', volume: 'Volumen' }
const modes = { ...weightedModes, reps:'Najviše ponavljanja' }
const modesFor = (unit?: Unit): Record<Mode, string> => unit ?
  {...modes, reps: unit === 'm' ? 'Najveća udaljenost' : 'Najduže vrijeme'} : modes
const metrics = { strength: 'Snaga', mass: 'Masa', waist: 'Struk' }
const accents = { strength: 'var(--fire)', mass: 'var(--blue)', waist: 'var(--teal)' }
const monthNames = ['Siječanj', 'Veljača', 'Ožujak', 'Travanj', 'Svibanj', 'Lipanj',
  'Srpanj', 'Kolovoz', 'Rujan', 'Listopad', 'Studeni', 'Prosinac']
const monthName = (date: string) => monthNames[Number(date.slice(5, 7)) - 1] + ' ' + date.slice(0, 4) + '.'
const stamp = (date: string, year = false) => Number(date.slice(8)) + '. ' + Number(date.slice(5, 7)) + '.' + (year ? ' ' + date.slice(0, 4) + '.' : '')
const dated = (date: string, today: string) => date === today ? 'Danas' : stamp(date, date.slice(0, 4) !== today.slice(0, 4))
const singular = (n: number) => n % 10 === 1 && n % 100 !== 11
const few = (n: number) => [2,3,4].includes(n % 10) && ![12,13,14].includes(n % 100)
const workouts = (n: number) => n + (singular(n) ? ' trening' : ' treninga')
const activeDays = (n: number) => n + (singular(n) ? ' aktivan dan' : few(n) ? ' aktivna dana' : ' aktivnih dana')
const setLabel = (p: Point) => p.set ? p.unit ? setText(p.set.kg, p.set.reps, p.unit) : (p.set.kg ? fmt(p.set.kg, 3) + ' kg × ' + p.set.reps : 'Bez dodatne težine') :
  p.count + (singular(p.count ?? 0) ? ' radna serija' : few(p.count ?? 0) ? ' radne serije' : ' radnih serija')
const deltaLabel = (n: number, precision: number) => n === 0 ? 'Bez promjene' :
  (n > 0 ? '+' : '−') + (Math.abs(n) < .005 ? '< 0,01' : fmt(Math.abs(n), Math.abs(n) < .1 ? 2 : precision))

function Picker<T extends string>({name, value, options, onChange, label}: {
  name: string, value: T, options: Record<T, string>, onChange: (choice: T) => void, label?: string
}) {
  return <label className="rp-picker">
    <span>{label ?? options[value]}</span><ChevronDown size={14} aria-hidden />
    <select value={value} aria-label={name} onChange={e => onChange(e.target.value as T)}>
      {(Object.keys(options) as T[]).map(id => <option key={id} value={id}>{options[id]}</option>)}
    </select>
  </label>
}

interface ChartProps {
  title: string
  unit: string
  metric: Metric
  points: Point[]
  averages: Sample[]
  today: string
  start: string
  goal?: number
  selected: number
  setSelected: (index: number) => void
  open: (point: Point) => void
  periods: Period[]
}

function Plot({points, averages, metric, start, today, title, unit, goal, selected, setSelected, open, periods}: ChartProps) {
  const box = useRef<HTMLDivElement>(null)
  const tap = useRef<{index: number, x: number, y: number} | null>(null)
  const gradient = useId()
  const [dimensions, resize] = useState({width: 0, height: 0})
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect
      resize({width: Math.floor(width), height: Math.floor(height)})
    })
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  const {width, height} = dimensions
  const ticks = scaleTicks([...points, ...averages].map(p => p.value).concat(goal == null ? [] : [goal]), ['pon.','m','s'].includes(unit) ? 1 : metric === 'strength' ? 2.5 : .5,['pon.','m','s'].includes(unit))
  const left = 9, right = width - 18 - Math.max(...ticks.map(t => fmt(t).length)) * 6.7
  const top = 14, bottom = height - 31
  const duration = dayNumber(today) - dayNumber(start)
  const x = (date: string) => duration === 0 ? (left + right) / 2 :
    left + (dayNumber(date) - dayNumber(start)) / duration * (right - left)
  const y = (value: number) => bottom - (value - ticks[0]) / (ticks.at(-1)! - ticks[0]) * (bottom - top)
  const coordinates = points.map(p => ({x: x(p.date), y: y(p.value)}))
  const mark = coordinates[selected]
  const current = points[selected]
  const line = coordinates.map((c, i) => (i ? 'L' : 'M') + c.x + ' ' + c.y).join(' ')
  const averageLine = averages.map((p, i) =>
    (i && dayNumber(p.date) - dayNumber(averages[i - 1].date) === 1 ? 'L' : 'M') +
    x(p.date) + ' ' + y(p.value)).join(' ')
  const divisions = Math.min(duration, Math.max(2, Math.min(7, Math.floor((right - left) / (duration > 365 ? 112 : 80)))))
  const dates = Array.from({length: divisions + 1}, (_, i) =>
    addDays(start, Math.round(i * duration / (divisions || 1))))

  function nearest(e: {clientX: number, clientY: number}) {
    const bounds = box.current!.getBoundingClientRect()
    const dx = e.clientX - bounds.left, dy = e.clientY - bounds.top
    let best = Infinity, index = 0
    coordinates.forEach((c, i) => {
      const distance = Math.hypot(c.x - dx, (c.y - dy) * .2)
      if (distance <= best) { index = i; best = distance }
    })
    return index
  }

  function pointer(e: PointerEvent<HTMLDivElement>) {
    if (e.type !== 'pointerdown' && !e.buttons) return
    const index = nearest(e)
    if (e.type === 'pointerdown') {
      const bounds = e.currentTarget.getBoundingClientRect()
      const direct = Math.hypot(e.clientX - bounds.left - coordinates[index].x, e.clientY - bounds.top - coordinates[index].y) <= 12
      tap.current = direct && index === selected ? {index, x:e.clientX, y:e.clientY} : null
    }
    setSelected(index)
  }

  return <div ref={box} className="rp-plot" role="slider" aria-label={title + '. Strelice za promjenu, Enter za zapis.'}
    aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={selected + 1}
    aria-valuetext={stamp(current.date, true) + ' ' + fmt(current.value, 1) + ' ' + unit}
    tabIndex={0} onPointerDown={pointer} onPointerMove={pointer} onPointerCancel={() => {tap.current = null}}
    onPointerUp={e => {
      const hit = tap.current
      tap.current = null
      if (hit && Math.hypot(e.clientX - hit.x, e.clientY - hit.y) < 6) open(points[hit.index])
    }}
    onKeyDown={e => {
      if (e.key === 'Enter' || e.key === ' ') open(current)
      else if (['ArrowLeft', 'ArrowDown'].includes(e.key)) setSelected(Math.max(0, selected - 1))
      else if (['ArrowRight', 'ArrowUp'].includes(e.key)) setSelected(Math.min(points.length - 1, selected + 1))
      else if (e.key === 'Home') setSelected(0)
      else if (e.key === 'End') setSelected(points.length - 1)
      else return
      e.preventDefault()
    }}>
    {width > 0 && height > 0 && <svg width={width} height={height} aria-hidden>
      <defs><linearGradient id={gradient} x2="0" y2="1">
        <stop stopColor="var(--rp-accent)" stopOpacity=".29" />
        <stop offset="1" stopColor="var(--rp-accent)" stopOpacity=".02" />
      </linearGradient></defs>
      {ticks.map(t => <g key={t}>
        <path d={'M' + left + ' ' + y(t) + 'H' + right} stroke="var(--rule)" strokeDasharray="3 4" />
        <text x={width} y={y(t) + 4} textAnchor="end">{fmt(t)}</text>
      </g>)}
      {dates.map((d, i) => <text key={d} x={i || !divisions ? x(d) : 0} y={height - 5}
        textAnchor={!divisions ? 'middle' : i === 0 ? 'start' : i === divisions ? 'end' : 'middle'}>
        {d === today ? 'Danas' : duration > 365 ? Number(d.slice(5, 7)) + '/' + d.slice(0, 4) : stamp(d)}
      </text>)}
      {periods.map(p => <g key={p.id}><title>{p.name} · {stamp(p.start, true)}</title>
        <path d={'M' + x(p.start) + ' ' + top + 'V' + bottom} stroke="var(--soft)" opacity=".4" strokeDasharray="2 4"/>
        <circle cx={x(p.start)} cy={top} r="3" fill="var(--soft)" />
      </g>)}
      {goal != null && <path d={'M' + left + ' ' + y(goal) + 'H' + right}
        stroke="var(--rp-accent)" strokeDasharray="7 5" strokeWidth="1.5" opacity=".8" />}
      {metric === 'mass' ? <>
        {averageLine && <path d={averageLine} className="rp-line" />}
        {averages.map(a => <circle key={a.date} r="1.65" cx={x(a.date)} cy={y(a.value)} fill="var(--rp-accent)" />)}
      </> : points.length > 1 && <>
        <path d={line + 'V' + bottom + 'H' + coordinates[0].x + 'Z'} fill={'url(#' + gradient + ')'} />
        <path d={line} className="rp-line" />
      </>}
      {coordinates.map((c, i) => <circle key={points[i].id}
        cx={c.x} cy={c.y} r={points[i].record ? 3.4 : 2.25}
        fill={points[i].record ? 'var(--panel)' : 'var(--rp-accent)'} opacity={metric === 'mass' ? .5 : 1}
        stroke={points[i].record ? 'var(--rp-accent)' : 'none'} strokeWidth={2} />)}
      <path d={'M' + mark.x + ' ' + mark.y + 'V' + bottom} stroke="var(--rp-accent)" opacity=".6" strokeDasharray="3 3" />
      <circle cx={mark.x} cy={mark.y} r={10} fill="var(--rp-accent)" opacity=".17" />
      <circle key={points.at(-1)!.id + ':' + points.at(-1)!.value} className="rp-pulse"
        cx={mark.x} cy={mark.y} r={5.6} strokeWidth={2.2} stroke="var(--panel)" fill="var(--rp-accent)" />
    </svg>}
  </div>
}

const pageSize = 40
function ShowMore({limit, total, onMore}: {limit: number, total: number, onMore: () => void}) {
  if (total <= pageSize) return null
  return <div className="rp-more">
    <span role="status">Prikazano {Math.min(limit, total)} od {total}</span>
    {limit < total && <button className="btn" onClick={onMore}>Prikaži još <ChevronDown size={16}/></button>}
  </div>
}

function PointTable({points, unit, mode, metric, title, open}: Pick<ChartProps, 'points' | 'unit' | 'metric' | 'title' | 'open'> & {mode: Mode}) {
  const [limit, setLimit] = useState(pageSize)
  return <div className="rp-table-scroll">
    <table aria-label={title}>
      <thead><tr><th>Datum</th>
        {metric !== 'waist' && <th>{metric === 'mass' ? 'Prosjek 7 dana' : mode === 'volume' ? 'Serije' : 'Serija'}</th>}
        <th>{metric === 'strength' ? modesFor(points[0]?.unit)[mode] : metrics[metric]}</th>
      </tr></thead>
      <tbody>{points.slice(-limit).reverse().map(p => <tr key={p.id}>
        <td><button onClick={() => open(p)}>{stamp(p.date, true)}</button></td>
        {metric !== 'waist' && <td>{metric === 'mass' ? p.average == null ? '—' :
          fmt(p.average, 1) + ' kg' : mode === 'volume' ? p.count : setLabel(p)}</td>}
        <td>{p.record && <Trophy size={13} aria-label="Osobni rekord" />} {fmt(p.value, metric === 'strength' ? mode === 'estimate' ? 1 : 3 : 2)} {unit}</td>
      </tr>)}</tbody>
    </table>
    <ShowMore limit={limit} total={points.length} onMore={() => setLimit(n => n + pageSize)} />
  </div>
}

function explanation(metric: Metric, mode: Mode, measured?: Unit) {
  if (metric === 'mass') return 'Točke su dnevna vaganja. Linija je prosjek zadnjih 7 dana s barem 4 dana vaganja. Isprekidana crta označava cilj ako je zadan.'
  if (metric === 'waist') return 'Za svaki tjedan od ponedjeljka do nedjelje prikazuje se zadnje mjerenje. Sva su mjerenja dostupna u Povijesti.'
  if (measured && mode === 'reps') return 'Za svaki trening prikazuje se ' + (measured === 'm' ? 'najveća udaljenost' : 'najduže vrijeme u sekundama') + ' u jednoj potvrđenoj radnoj seriji, neovisno o opterećenju. Metri i vrijeme ne ulaze u volumen ni procjenu 1RM.'
  if (mode === 'reps') return 'Za svaki trening prikazuje se najveći broj ponavljanja u jednoj potvrđenoj radnoj seriji bez dodatne težine. Serije s dodatnim utezima uspoređuju se zasebno.'
  const method = {
    estimate: 'Za 2 do 10 ponavljanja koristimo Epleyjevu formulu kg × (1 + ponavljanja / 30). Za jedno ponavljanje prikazujemo podignutu kilažu. Dulje serije izostavljamo jer je procjena manje pouzdana.',
    volume: 'Zbroj opterećenja puta broj ponavljanja u svakoj radnoj seriji vježbe.',
    load: 'Prikazuje se najveća podignuta kilaža na svakom treningu, neovisno o broju ponavljanja.'
  }
  return method[mode] + ' Uspoređujemo potvrđene radne serije iste vježbe s istom opremom i vanjskim opterećenjem. Preimenovanje u biblioteci čuva povijest. Za bučice se računa po ruci.'
}

export function Progress({compact, data, today, exercise, fromLibrary, onRecord, onMeasure, onStepGoal}: ProgressProps) {
  // Editing a live set replaces the sessions array, but leaves every completed
  // workout intact. Keep the chart and its calculations stable in that case.
  const cachedHistory=useRef<Session[]>([])
  const history = useMemo(() => {
    const next=completed(data.sessions,today)
    const old=cachedHistory.current
    return old.length===next.length&&next.every((s,i)=>s===old[i])?old:next
  }, [data.sessions, today])
  useLayoutEffect(()=>{cachedHistory.current=history},[history])
  const preferred=useMemo(()=>exercise&&({name:exercise.name,equipment:exercise.equipment,catalogId:exercise.catalogId,unit:exercise.unit}),
    [exercise?.name,exercise?.equipment,exercise?.catalogId,exercise?.unit])
  const exercises = useMemo(() => {
    type Label=Pick<Exercise,'name'|'equipment'|'catalogId'|'unit'>
    const choices = new Map<string, Label>()
    const labels = new Map(data.library.map(i=>[i.id,i.name]))
    const add = (e: Label) => {
      const key=exerciseKey(e)
      if (choices.has(key)) return
      const catalogId=libraryId(e), name=labels.get(catalogId)
      choices.set(key, name ? {...e, name, catalogId} : e)
    }
    if (preferred) add(preferred)
    for (const s of history.slice().reverse()) s.lifts.filter(l => l.entries.some(working)).forEach(add)
    for (const p of data.periods.slice().sort((a, b) => b.start.localeCompare(a.start)))
      for (const t of p.templates) t.exercises.forEach(add)
    for (const s of history) s.lifts.forEach(add)
    return choices
  }, [data.periods, data.library, preferred, history])
  const [picked, choose] = useState(fromLibrary??'')
  const choice = exercises.get(picked) ?? exercises.values().next().value
  const key = choice ? exerciseKey(choice) : ''
  const [metric, setMetric] = useState<Metric>(() => !choice && data.measurements.some(m => m.mass != null) ? 'mass'
    : !choice && data.measurements.some(m => m.waist != null) ? 'waist' : 'strength')
  const [preferredMode, setMode] = useState<Mode>(fromLibrary?'load':'estimate')
  const loads = useMemo(() => {
    let unloaded=false,weighted=false
    for (const s of history) for (const lift of s.lifts) {
      if (exerciseKey(lift)!==key) continue
      for (const entry of lift.entries) if(working(entry)){
        if(entry.kg===0)unloaded=true
        else weighted=true
        if(unloaded&&weighted)return {unloaded,weighted}
      }
    }
    return {unloaded,weighted}
  }, [history,key])
  const measured=choice?.unit
  const mode:Mode=measured?(preferredMode==='load'&&loads.weighted?'load':'reps'):loads.unloaded&&!loads.weighted?'reps':preferredMode==='reps'&&!loads.unloaded?'load':preferredMode
  // Give a new diary's first few points the full canvas. An explicit range
  // always wins and every distance on the x axis still represents real days.
  const [manualRange, setRange] = useState<Range|undefined>(fromLibrary?'all':undefined)
  const monthStart = addDays(today, -29)
  const range = manualRange ?? (history[0]?.date < monthStart ||
    data.measurements.some(m=>m.date<monthStart) ? '90' : 'all')
  const [table, showTable] = useState(false)
  const [info, showInfo] = useState(false)
  const [selection, select] = useState<string>()
  const [modal, setModal] = useState<{title: string, sessions: Session[], month?: string}>()
  const activeKey = exercise ? exerciseKey(exercise) : undefined
  useLayoutEffect(() => {
    if (activeKey) {
      choose(activeKey)
      setMetric('strength')
      select(undefined)
    }
  }, [activeKey])
  const previous = useRef({measurements: data.measurements, history})
  useLayoutEffect(() => {
    // Surface a saved measurement even if the entry dialog opened outside this card.
    const before = previous.current
    previous.current = {measurements: data.measurements, history}
    if (before.measurements !== data.measurements) {
      const old = new Map(before.measurements.map(m => [m.id, m]))
      const changed = data.measurements.filter(m => m.mass !== old.get(m.id)?.mass || m.waist !== old.get(m.id)?.waist)
      const row = changed.length === 1 ? changed[0] : undefined
      if (row) {
        const fields = metric === 'waist' ? ['waist', 'mass'] as const : ['mass', 'waist'] as const
        const field = fields.find(f => row[f] != null && row[f] !== old.get(row.id)?.[f])
        if (field) {
          setMetric(field)
          select(row.date === today ? undefined : row.id)
          if (range !== 'all' && row.date < rangeStart(range, today)) setRange('all')
        }
      }
    }
    if (history.length === before.history.length + 1) {
      const old = new Set(before.history.map(s => s.id))
      const added = history.find(s => !old.has(s.id))
      const lift = added?.lifts.find(l => l.entries.some(s => working(s) && s.kg > 0)) ?? added?.lifts.find(l=>l.entries.some(working))
      if (added && lift) {
        choose(exerciseKey(lift))
        setMetric('strength')
        if (lift.unit) setMode('reps')
        else if (!lift.entries.some(s=>working(s)&&s.kg>0)) setMode('reps')
        else if (mode==='reps'||(mode === 'estimate' && !lift.entries.some(s => working(s) && s.kg > 0 && s.reps <= 10))) setMode('load')
        select(added.date === today ? undefined : added.id)
        if (range !== 'all' && added.date < rangeStart(range, today)) setRange('all')
      }
    }
  }, [data.measurements, history, metric, mode, range, today])
  const mass = useMemo(() => metric === 'mass' ? massTrend(data.measurements, today) : undefined, [metric, data.measurements, today])
  const fullSeries = useMemo(() => {
    if (metric === 'strength') return strengthTrend(history, key, mode)
    if (mass) return mass.points
    return waistTrend(data.measurements, today)
  }, [metric, history, key, mode, mass, today, data.measurements])
  const start = rangeStart(range, today, fullSeries[0]?.date)
  const points: Point[] = useMemo(() => fullSeries.filter(p => p.date >= start), [fullSeries, start])
  const averages = useMemo(() => mass?.line.filter(a => a.date >= start) ?? [], [mass, start])
  const boundaries = useMemo(() => data.periods.filter(p => p.start >= start && p.start <= today), [data.periods, start, today])
  const selected = points.findIndex(p => p.id === selection)
  const index = selected < 0 ? points.length - 1 : selected
  const point = points[index]
  const first = points[0]
  const goal = metric === 'mass' ? data.settings.massGoal : metric === 'waist' ? data.settings.waistGoal : undefined
  const byHand = metric === 'strength' && mode!=='reps' && choice?.equipment === 'bučice'
  const unit = metric === 'waist' ? 'cm' : metric==='strength'&&mode==='reps'?measured??'pon.':'kg'
  const decimals = metric === 'strength' ? mode === 'estimate' ? 1 : 3 : 2
  const title = metric === 'strength' ? (choice ? choice.name + ' · ' : '') + modesFor(measured)[mode] :
    metric === 'mass' ? 'Tjelesna masa' : 'Opseg struka'
  const change = index > 0 ? metric === 'strength' ? percentage(first.value, point.value) : point.value - first.value : undefined
  const Trend = change && change > 0 ? TrendingUp : change && change < 0 ? TrendingDown : Minus
  const todayEntered = metric !== 'strength' && data.measurements.some(m => m.date === today && m[metric] != null)
  const exerciseOptions = Object.fromEntries([...exercises].map(([id, e]) => [id, e.name + ' · ' + e.equipment + (e.unit ? ' · ' + unitNames[e.unit].toLowerCase() : '')]))
  const repeatedName = choice && [...exercises.values()].some(e => e.name === choice.name && (e.equipment !== choice.equipment || e.unit !== choice.unit))
  const notEnough = metric === 'mass' && point && point.average == null
  const detail = point && [
    dated(point.date, today),
    metric === 'strength' && setLabel(point),
    metric === 'mass' && (notEnough ? 'Još ' + point.missing + (point.missing === 1 ? ' vaganje' : ' vaganja') + ' za prosjek' :
      'Prosjek 7 dana ' + fmt(point.average!, 1) + ' kg'),
    metric === 'waist' && goal != null && (goal === point.value ? 'Ciljna vrijednost' : fmt(Math.abs(point.value - goal)) + ' cm do cilja'),
    index > 0 ? 'u odnosu na ' + dated(first.date, today).toLowerCase() : metric !== 'mass' && 'Prvi zapis u razdoblju'
  ].filter(Boolean).join(' · ')
  const open = (p: Point) => metric === 'strength' ? onRecord(p.id) : onMeasure(p.date, metric)
  const openDay = (sessions: Session[]) => {
    if (sessions.length === 1) onRecord(sessions[0].id)
    else setModal({title: stamp(sessions[0].date, true), sessions})
  }
  const openMonth = (month: string) => setModal({title: monthName(month), month, sessions: history.filter(s => s.date.startsWith(month))})

  return <div className={'rp-root' + (compact ? ' rp-compact' : '')} style={{'--rp-accent': accents[metric]} as CSSProperties}>
    <section className="card rp-chart" aria-label="Graf napretka">
      <div className="rp-tabs">
        {(Object.keys(metrics) as Metric[]).map(id => <button key={id} aria-pressed={metric === id}
          onClick={() => {setMetric(id); select(undefined); showInfo(false)}}>{metrics[id]}</button>)}
        <Picker name="Razdoblje grafa" options={ranges} value={range} onChange={r => {setRange(r); select(undefined)}} />
        <button className="rp-square" aria-label={table ? 'Sakrij tablicu' : 'Prikaži tablicu'}
          disabled={!point} aria-expanded={!!point && table} onClick={() => showTable(!table)}><Table2 size={18} /></button>
      </div>
      <div className="rp-criteria">
        {metric === 'strength' ? <>
          {choice && <>
            <Picker name="Vježba" options={exerciseOptions} value={key} label={repeatedName ? exerciseOptions[key] : choice.name}
              onChange={k => {choose(k); select(undefined)}} /><span aria-hidden>·</span>
          </>}
          {measured?loads.weighted?
              <Picker name="Mjerilo snage" options={{reps:modesFor(measured).reps,load:modes.load}} value={mode as 'reps'|'load'} onChange={m => {setMode(m); select(undefined)}} />:
              <span>{modesFor(measured).reps}</span>:
            loads.unloaded&&!loads.weighted?<span>{modes.reps}</span>:
            loads.unloaded||mode==='reps'?
              <Picker name="Mjerilo snage" options={modes} value={mode} onChange={m => {setMode(m); select(undefined)}} />:
              <Picker name="Mjerilo snage" options={weightedModes} value={mode} onChange={m => {setMode(m); select(undefined)}} />}
        </> : <span>{title}</span>}
        <button className="rp-square" aria-expanded={info} aria-label="Kako se računa?" onClick={() => showInfo(!info)}>
          <CircleHelp size={16} />
        </button>
      </div>
      {info && <p className="rp-help">{explanation(metric, mode, measured)} Dodirni graf za vrijednost. Istaknuta točka i opis ispod otvaraju zapis.</p>}
      {point ? <>
        <div className="rp-stat">
          <strong>{fmt(point.value, decimals)}<small> {unit}{byHand && ' po ruci'}</small></strong>
          {change != null && <span className="rp-chip">
            <Trend size={16} />{deltaLabel(change, metric === 'strength' ? 1 : 2)}{change !== 0 && (metric === 'strength' ? ' %' : ' ' + unit)}
          </span>}
          {point.record && <span className="rp-pr" title="Osobni rekord" aria-label="Osobni rekord"><Trophy size={17} /><span>Rekord</span></span>}
          {metric !== 'strength' && <button className="btn rp-add" onClick={() => onMeasure(today, metric)}>
            {!todayEntered && <Plus size={15}/>} {todayEntered ? 'Uredi' : 'Unesi'}
          </button>}
        </div>
        <Plot title={title} unit={unit} points={points} averages={averages} start={start} today={today} goal={goal}
          metric={metric} selected={index} setSelected={i => select(i === points.length - 1 ? undefined : points[i].id)}
          open={open} periods={boundaries} />
        <button className="rp-caption" onClick={() => open(point)} title="Otvori zapis">
          <span>{detail}</span><ChevronRight size={16} />
        </button>
        {!compact && <div className="rp-legends">
          {goal != null && <span className="rp-goal">Cilj {fmt(goal)} {unit}</span>}
          {mass && <span className="rp-smooth">{mass.today.average == null ?
            'Zadnjih 7 dana · nedostaje ' + mass.today.missing + (mass.today.missing === 1 ? ' vaganje' : ' vaganja') :
            'Prosjek zadnjih 7 dana · ' + fmt(mass.today.average, 1) + ' kg'}</span>}
          {metric === 'waist' && <span>Zadnje mjerenje u tjednu</span>}
          {points.some(p => p.record) && <span className="rp-record">Osobni rekord</span>}
          {boundaries.map(p => <span className="rp-period" key={p.id}>{dated(p.start, today)} · {p.name}</span>)}
        </div>}
        {table && <PointTable key={JSON.stringify([metric, mode, key, range])} points={points} unit={unit} mode={mode} metric={metric} title={title} open={open} />}
      </> : <div className="rp-empty">
        {fullSeries.length > 0 ? <>
          <strong>Nema zapisa u ovom razdoblju</strong>
          <button className="btn" onClick={() => setRange('all')}>Prikaži sve</button>
        </> : metric === 'strength' ? <>
          <strong>{choice ? 'Prvi rezultat' : 'Snaga po vježbi'}</strong>
          {choice && mode === 'estimate' && strengthTrend(history, key, 'load').length > 0 ?
            <><p>Za procjenu treba radna serija od 1 do 10 ponavljanja.</p>
              <button className="btn" onClick={() => setMode('load')}>Prikaži najveću kilažu</button></> :
            <p>{measured ? 'Nakon treninga ovdje ćeš vidjeti potvrđene radne serije.' : choice ? 'Nakon treninga ovdje ćeš vidjeti potvrđene radne serije s opterećenjem.' :
              'Završi trening s utezima za prvi rezultat ili upiši današnju masu.'}</p>}
          {!choice && <button className="btn" onClick={() => {setMetric('mass'); onMeasure(today, 'mass')}}>Upiši masu</button>}
        </> : <>
          <strong>Prvo mjerenje</strong>
          <p>Unesi {metric === 'mass' ? 'masu' : 'opseg struka'} za prvu točku na grafu.</p>
          <button className="btn" onClick={() => onMeasure(today, metric)}><Plus size={16}/> Unesi</button>
        </>}
      </div>}
    </section>
    {!compact&&<StepChart rows={data.measurements} today={today} end={today} onEdit={onMeasure} goal={data.settings.stepGoal} onGoal={onStepGoal}/>}
    {history.length > 0 && (compact ?
      <CompactCalendar history={history} today={today} openDay={openDay} onAll={(sessions,span) => setModal({title: 'Zadnjih '+span+' dana', sessions})} /> :
      <YearCalendar history={history} today={today} periods={data.periods} openDay={openDay} openMonth={openMonth} />)}
    {modal && <Modal title={modal.title} onClose={() => setModal(undefined)}>
      <div className="rp-archive">
        {modal.month && <MonthSummary history={history} month={modal.month} sessions={modal.sessions} chosen={key} />}
        {!modal.sessions.length && <p className="rp-muted">Nema završenih treninga u ovom razdoblju.</p>}
        {modal.sessions.slice().reverse().map(s => <WorkoutRow key={s.id} session={s}
          record={id => {setModal(undefined); onRecord(id)}} />)}
      </div>
    </Modal>}
  </div>
}

interface CalendarProps {
  history: Session[]
  today: string
  openDay: (sessions: Session[]) => void
}

function Heatmap({start, end, today, days, boundaries, openDay}: Pick<CalendarProps, 'today' | 'openDay'> & {
  start: string, end: string, days: Map<string, Session[]>, boundaries?: Map<string, string>
}) {
  const offset = weekday(start) - 1
  const length = dayNumber(end) - dayNumber(start) + 1 + offset
  const [picked, setPicked] = useState('')
  const dates = [...days.keys()].filter(d => d >= start && d <= end)
  const cursor = dates.includes(picked) ? picked : dates.at(-1)
  return <div className="rp-grid">
    <div className="rp-weekdays" aria-hidden>{['Pon', '', 'Sri', '', 'Pet', '', 'Ned'].map((l, i) => <span key={i}>{l}</span>)}</div>
    <div className="rp-matrix" role="group" aria-label="Aktivni dani. Listaj strelicama." onKeyDown={event => {
      if (!cursor) return
      const current = dates.indexOf(cursor)
      let next = current
      if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = dates.length - 1
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = Math.max(0, current - 1)
      else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = Math.min(dates.length - 1, current + 1)
      else return
      event.preventDefault()
      event.currentTarget.querySelectorAll('button')[next]?.focus()
    }}>
      {Array.from({length}, (_, i) => {
        if (i < offset) return <i key={i} />
        const day = addDays(start, i - offset)
        const sessions = days.get(day)
        const period = boundaries?.get(day)
        const className = 'rp-cell' + (day === today ? ' rp-now' : '') + (period ? ' rp-boundary' : '') + (day > today ? ' rp-future' : '')
        const label = stamp(day, true) + (period ? ' · ' + period : '')
        if (!sessions) return <span key={day} title={label} className={className} />
        const strength = sessions.some(s => s.plan.kind === 'snaga')
        const other = sessions.some(s => s.plan.kind !== 'snaga')
        const caption = label + ' · ' + sessions.map(s => s.plan.name).join(' · ')
        return <button key={day + '-' + sessions.length} title={caption} aria-label={caption}
          tabIndex={day === cursor ? 0 : -1} onFocus={() => setPicked(day)}
          className={className + (strength && other ? ' rp-both' : strength ? ' rp-lifting' : ' rp-other')}
          onClick={() => openDay(sessions)} />
      })}
    </div>
  </div>
}

function Legend() {
  return <div className="rp-key"><span>Snaga</span><span>Ostalo</span></div>
}

function CompactCalendar({history, today, openDay, onAll}: CalendarProps & {onAll: (sessions: Session[],span:number) => void}) {
  const age=dayNumber(today)-dayNumber(history[0].date)
  const span=age<7?7:age<30?30:90
  const start = addDays(today,1-span)
  const sessions = history.filter(s => s.date >= start)
  const days = byDay(sessions)
  return <section className="card rp-mini" aria-label={'Kalendar aktivnosti u zadnjih '+span+' dana'}>
    <button className="rp-count" aria-label={'Pregled treninga u zadnjih '+span+' dana'} onClick={() => onAll(sessions,span)}>
      <b>Treninzi <ChevronRight size={15}/></b>
      <strong>{sessions.length}</strong><span>u {span} dana</span><span>{activeDays(days.size)}</span>
    </button>
    {span===7?<div className="rp-first-week">{Array.from({length:7},(_,i)=>{
      const d=addDays(start,i), rows=days.get(d)
      const name=['N','P','U','S','Č','P','S'][new Date(d+'T12:00:00').getDay()]
      return <div key={d}><span>{name}</span>{rows?<button aria-label={stamp(d,true)+' · '+workouts(rows.length)} onClick={()=>openDay(rows)}>✓</button>:<i>{Number(d.slice(8))}</i>}</div>
    })}</div>:<div><Heatmap start={start} end={today} days={days} today={today} openDay={openDay} /><Legend /></div>}
  </section>
}

function YearCalendar({history, periods, today, openDay, openMonth}: CalendarProps & {
  periods: Period[], openMonth: (month: string) => void
}) {
  const thisYear = Number(today.slice(0, 4))
  const [pickedYear, setYear] = useState(thisYear)
  const firstYear = Number(history[0]?.date.slice(0, 4) ?? thisYear)
  const year = Math.max(firstYear, Math.min(thisYear, pickedYear))
  const sessions = history.filter(s => s.date.startsWith(String(year)))
  const days = byDay(sessions)
  const visible = periods.filter(p => p.start.startsWith(String(year)))
  const boundaries = new Map(visible.map(p => [p.start, p.name]))
  return <section className="card rp-year" aria-label="Godišnji kalendar">
    <div className="rp-year-head">
      <div><h3>Treninzi</h3><span>{workouts(sessions.length)} · {activeDays(days.size)}</span></div>
      <div className="rp-step">
        <button className="rp-square" aria-label="Prethodna godina" disabled={year <= firstYear}
          onClick={() => setYear(year - 1)}><ChevronLeft size={18}/></button>
        <span>{year}.</span>
        <button className="rp-square" aria-label="Sljedeća godina" disabled={year >= thisYear}
          onClick={() => setYear(year + 1)}><ChevronRight size={18}/></button>
      </div>
    </div>
    <div className="rp-halves">
      {[0, 1].map(half => <div key={half}>
        <div className="rp-months">{monthNames.slice(half * 6, half * 6 + 6).map((name, i) => {
          const month = year + '-' + String(i + 1 + 6 * half).padStart(2, '0')
          return <button key={month} disabled={month > today.slice(0, 7)} aria-label={monthName(month)}
            onClick={() => openMonth(month)}>{name.slice(0, 3)}</button>
        })}</div>
        <Heatmap start={year + (half ? '-07-01' : '-01-01')} end={year + (half ? '-12-31' : '-06-30')}
          days={days} today={today} openDay={openDay} boundaries={boundaries} />
      </div>)}
    </div>
    <div className="rp-year-tail">
      {visible.map(p => <button key={p.id} onClick={() => openMonth(p.start.slice(0, 7))}>
        {stamp(p.start)} · {p.name}
      </button>)}
      <Legend />
    </div>
  </section>
}

function MonthSummary({history, sessions, month, chosen}: {
  history: Session[], sessions: Session[], month: string, chosen: string
}) {
  const available = useMemo(() => {
    const choices = new Map<string, Exercise>()
    for (const s of sessions) {
      for (const lift of s.lifts) {
        if (lift.entries.some(e => working(e) && e.kg > 0)) choices.set(exerciseKey(lift), lift)
      }
    }
    const result = []
    for (const [id, lift] of choices) {
      const estimates = strengthTrend(history, id, 'estimate').filter(p => p.date.startsWith(month))
      const mode = estimates.length ? 'estimate' : 'load'
      const points = estimates.length ? estimates : strengthTrend(history, id, mode).filter(p => p.date.startsWith(month))
      if (points.length) result.push({id, lift, points, mode} as const)
    }
    return result
  }, [history, sessions, month])
  const [picked, setPicked] = useState(chosen)
  const current = available.find(item => item.id === picked) ?? available[0]
  if (!sessions.length) return null
  return <div className="rp-month-summary">
    <strong>{workouts(sessions.length)} · {activeDays(byDay(sessions).size)}</strong>
    {current && <>
      <Picker name="Vježba za mjesečnu usporedbu" options={Object.fromEntries(available.map(({id, lift}) => [id, lift.name + ' · ' + lift.equipment]))}
        value={current.id} onChange={setPicked}/>
      <div className="rp-pair">
        {[current.points[0], ...(current.points.length > 1 ? [current.points.at(-1)!] : [])].map(p =>
          <div key={p.id}><span>{stamp(p.date)} · {setLabel(p)}</span><b>{modes[current.mode]} {fmt(p.value, 1)} kg</b></div>)}
      </div>
      {available.some(item => item.points.some(p => p.record)) && <b>Osobni rekordi</b>}
      {available.flatMap(({lift, mode, points}) => points.filter(p => p.record).map(p =>
        <div className="rp-achievement" key={p.id + ':' + lift.id}>
          <Trophy size={16}/> <span>{stamp(p.date)} · {lift.name}, {lift.equipment} · {modes[mode]} {fmt(p.value, 1)} kg</span>
        </div>))}
    </>}
  </div>
}

const simple = (value: string) => value.toLocaleLowerCase('hr').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim()
function WorkoutRow({session: s, record, matchesLift}: {session: Session, record: (id: string) => void, matchesLift?: (e:Exercise)=>boolean}) {
  const Icon = s.plan.kind === 'snaga' ? Dumbbell : s.plan.kind === 'šetnja' ? Footprints : Activity
  const total = volume(s)
  const extras = [s.minutes != null && s.minutes + ' min', total > 0 && fmt(total) + ' kg',
    s.effort != null && 'Napor ' + s.effort + '/10'].filter(Boolean).join(' · ')
  const lifts = s.lifts.filter(l => l.entries.some(working))
  const matches = matchesLift ? lifts.filter(matchesLift) : []
  return <button className="rp-log" onClick={() => record(s.id)}>
    <span className="rp-icon"><Icon size={20} /></span>
    <span className="rp-main">
      <b>{s.plan.name}</b>
      {matches.length ? matches.map(lift => <span key={lift.id}>{lift.name} · {lift.entries.filter(working)
        .map(e => (lift.unit ? setText(e.kg, e.reps, lift.unit) : (e.kg > 0 ? fmt(e.kg) + ' kg × ' : '') + e.reps) + (e.rpe != null ? ' RPE ' + fmt(e.rpe) : '')).join(', ')}</span>) :
        <span>{extras || lifts.map(l => l.name).join(' · ') || s.plan.kind}</span>}
      {s.note && <span className="rp-note">{s.note}</span>}
    </span>
    <time dateTime={s.date}>{stamp(s.date)}</time><ChevronRight size={17} />
  </button>
}

function summary(m: Measurement) {
  return [
    m.steps != null && 'Koraci ' + fmt(m.steps,0),
    m.mass != null && 'Masa ' + fmt(m.mass) + ' kg',
    m.waist != null && 'Struk ' + fmt(m.waist) + ' cm',
    m.sleep != null && 'San ' + fmt(m.sleep) + ' h',
    m.pulse != null && 'Puls ' + fmt(m.pulse),
    m.wakes != null && 'Buđenja ' + m.wakes,
    m.pain != null && 'Bol ' + m.pain + '/10',
    m.ongoing != null && (m.ongoing ? 'Bol traje' : 'Bol je prošla'),
    m.rested != null && (m.rested ? 'Naspavan' : 'Neispavan'),
    m.illness != null && (m.illness ? 'Bolest' : 'Bez bolesti')
  ].filter(Boolean).join(' · ')
}

const filters = {all: 'Sve', workouts: 'Treninzi', measurements: 'Mjerenja', meals:'Obroci'}
type ArchiveRow = {date: string} & ({session: Session} | {food: FoodDay} | {measurement: Measurement})

function FoodRow({food, query, onFood}: {food: FoodDay, query: string, onFood?: (date: string) => void}) {
  const {kcal, protein, partialProtein} = totals(food)
  const total = food.meals.length
  const caption = total + (singular(total) ? ' obrok' : ' obroka') +
    (protein === undefined ? '' : ' · ' + (partialProtein ? '≥ ' : '') + fmt(protein) + ' g proteina')
  return <button className="rp-log" onClick={() => onFood?.(food.id)}>
    <span className="rp-icon"><Utensils size={19}/></span>
    <span className="rp-main"><b>Prehrana · {fmt(kcal!)} kcal</b><span>{caption}</span>
      {query && food.meals.filter(m => simple(m.kind+' '+(m.name??'')).includes(query)).map(m =>
        <span key={m.id}>{m.name || m.kind} · {fmt(m.kcal)} kcal</span>)}
      <span>{food.complete ? 'Potpun unos' : 'Djelomičan unos'}</span>
    </span>
    <time dateTime={food.id}>{stamp(food.id)}</time><ChevronRight size={17} />
  </button>
}

function searchRow(item: ArchiveRow) {
  const date = stamp(item.date, true) + ' ' + monthName(item.date) + ' ' + item.date
  if ('session' in item) {
    const {plan, note, lifts} = item.session
    return {
      text: simple([date, plan.name, plan.kind, note].join(' ')),
      lifts: lifts.filter(l => l.entries.some(working)).map(l => ({
        name: simple(l.name + ' ' + l.equipment), id: libraryId(l)
      }))
    }
  }
  if ('food' in item) {
    const names = item.food.meals.map(m => m.kind + ' ' + (m.name ?? '')).join(' · ')
    return {text: simple([date, 'Prehrana Obroci', totals(item.food).kcal, 'kcal', names].join(' '))}
  }
  return {text: simple(date + ' Dnevni unos Jutarnji unos ' + summary(item.measurement) +
    (item.measurement.steps!=null?' koraka '+item.measurement.steps:''))}
}

export function History({data, today, onRecord, onMeasure,onFood}: CommonProps&{onFood?:(date:string)=>void}) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<keyof typeof filters>('all')
  const [month, setMonth] = useState('all')
  const query = simple(search)
  const [limit, setLimit] = useState(pageSize)
  const items = useMemo<ArchiveRow[]>(() => [
    ...completed(data.sessions, today).reverse().map(session => ({date: session.date, session})),
    ...data.nutrition.filter(d => d.id <= today).map(food => ({date: food.id, food})),
    ...data.measurements.filter(m => m.date <= today).map(measurement => ({date: measurement.date, measurement}))
  ].sort((a, b) => b.date.localeCompare(a.date)), [data.sessions, data.measurements, data.nutrition, today])
  const months = useMemo(() => {
    const options: Record<string, string> = {all: 'Svi mjeseci'}
    for (const {date} of items) {
      const month = date.slice(0, 7)
      options[month] ??= monthName(date)
    }
    return options
  }, [items])
  const selectedMonth = month in months ? month : 'all'
  const scoped = useMemo(() => items.filter(item => (filter === 'all' ||
    filter === ('session' in item ? 'workouts' : 'food' in item ? 'meals' : 'measurements')) &&
    (selectedMonth === 'all' || item.date.startsWith(selectedMonth))), [items, filter, selectedMonth])
  // Index on demand and search all matching dates, including rows not yet mounted.
  const searching = !!query
  const index = useMemo(() => searching ? scoped.map(searchRow) : [], [searching, scoped])
  const includeLifts = searching && (filter === 'all' || filter === 'workouts')
  const catalog = useMemo(() => includeLifts ? [...relatedItems(data).values()] : [], [includeLifts, data])
  const aliases = useMemo(() => {
    if(!/[a-z0-9]/.test(query)) return new Set<string>()
    const rank=rankQuery(query)
    return new Set(catalog.filter(i=>rank(i)>=0).map(i=>i.id))
  }, [query, catalog])
  const matchesLift = (e: Exercise) => simple(e.name+' '+e.equipment).includes(query) || aliases.has(libraryId(e))
  const results = useMemo(() => !query ? scoped : scoped.filter((_, i) =>
    index[i].text.includes(query) || index[i].lifts?.some(l => l.name.includes(query) || aliases.has(l.id))
  ), [query, scoped, index, aliases])
  function searchFor(value: string) { setSearch(value); setLimit(pageSize) }
  return <section className="card rp-history" aria-label="Povijest treninga, mjerenja i obroka">
    <div className="rp-search">
      <Search size={20} aria-hidden />
      <input aria-label="Pretraži povijest" placeholder="Vježba, trening, mjerenje ili obrok" value={search}
        onChange={e => searchFor(e.target.value)} />
      {search && <button className="rp-square" aria-label="Očisti pretragu" onClick={() => searchFor('')}><X size={17} /></button>}
    </div>
    <div className="rp-tabs">
      {(Object.keys(filters) as (keyof typeof filters)[]).map(id => <button key={id}
        aria-pressed={filter === id} onClick={() => {setFilter(id); setLimit(pageSize)}}>{filters[id]}</button>)}
      <Picker name="Mjesec" value={selectedMonth} options={months} onChange={m => {setMonth(m); setLimit(pageSize)}} />
    </div>
    {!results.length && <div className="rp-empty">
      <strong>{items.length ? 'Nema rezultata' : 'Prvi zapis'}</strong>
      {filter==='meals'&&!data.nutrition.length&&onFood?
        <><p>Unesi prvi obrok da ovdje vidiš dnevni zbroj.</p>
        <button className="btn" onClick={()=>onFood(today)}>Otvori prehranu</button></>:items.length ?
        <button className="btn" onClick={() => {setFilter('all'); setMonth('all'); searchFor('')}}>Poništi filtre</button> :
        <><p>Ovdje ćeš pronaći završene treninge, mjerenja i obroke.</p>
          <button className="btn" onClick={() => onMeasure(today)}>Upiši mjerenje</button></>}
    </div>}
    {results.slice(0, limit).map((item, i) => {
      const current = item.date.slice(0, 7)
      const session = 'session' in item
      return <div key={session ? 's' + item.session.id : 'food' in item?'f'+item.date:'m' + item.measurement.id}>
        {results[i - 1]?.date.slice(0, 7) !== current && <h3>{monthName(current)}</h3>}
        {session ? <WorkoutRow session={item.session} record={onRecord} matchesLift={query?matchesLift:undefined} /> :
          'food' in item ? <FoodRow food={item.food} onFood={onFood} query={query}/> :
          <button className="rp-log" onClick={() => onMeasure(item.date)}>
            <span className="rp-icon rp-body"><Ruler size={20}/></span>
            <span className="rp-main"><b>Dnevni unos</b><span>{summary(item.measurement)}</span></span>
            <time dateTime={item.date}>{stamp(item.date)}</time><ChevronRight size={17} />
          </button>}
      </div>
    })}
    <ShowMore limit={limit} total={results.length} onMore={() => setLimit(n => n + pageSize)} />
  </section>
}
