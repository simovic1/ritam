import { addDays, exerciseKey, monday, type LiftSet, type Measurement, type Session, type Unit } from './model'

export type Metric = 'strength' | 'mass' | 'waist'
export type Mode = 'estimate' | 'load' | 'volume' | 'reps'
export type Range = '30' | '90' | 'year' | 'all'
export interface Point {
  id: string
  date: string
  value: number
  set?: LiftSet
  unit?: Unit
  count?: number
  record?: boolean
  average?: number
  missing?: number
}
export type Sample = Pick<Point, 'date' | 'value'>

// Date strings refer to local calendar dates. UTC arithmetic here avoids 23/25-hour days.
export const dayNumber = (date: string) => Date.parse(date + 'T00:00:00Z') / 86400000
export function rangeStart(range: Range, today: string, first = today) {
  if (range === 'year') return today.slice(0, 4) + '-01-01'
  if (range === 'all') return first
  return addDays(today, 1 - Number(range))
}

export function estimate(kg: number, reps: number) {
  if (!Number.isFinite(kg) || kg <= 0 || !Number.isInteger(reps) || reps < 1 || reps > 10) return undefined
  return reps === 1 ? kg : kg * (1 + reps / 30)
}

export function percentage(first: number, last: number) {
  if (first > 0) return 100 * (last - first) / first
}

export function completed(sessions: Session[], through: string) {
  return sessions.filter(s => s.endedAt != null && s.date <= through)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt || a.id.localeCompare(b.id))
}

export const working = (s: LiftSet) => s.done && !s.skipped && !s.warmup

// Keep the full history until after calculating records. A range change cannot create a PR.
export function strengthTrend(history: Session[], key: string, mode: Mode): Point[] {
  const points: Point[] = []
  let unit: Unit | undefined
  let best: number | undefined
  for (const session of history) {
    const lifts = session.lifts.filter(lift => exerciseKey(lift) === key)
    if (lifts.length) unit = lifts[0].unit
    // Metres and seconds have no 1RM or volume. Their best result counts at any load.
    if (unit && (mode === 'estimate' || mode === 'volume')) continue
    const sets = lifts.flatMap(lift => lift.entries).filter(set => working(set) && set.reps > 0 &&
      (mode === 'reps' ? !!unit || set.kg === 0 : set.kg > 0))
    if (!sets.length) continue
    let value = 0, source: LiftSet | undefined
    for (const set of sets) {
      if (mode === 'volume') {
        value += set.kg * set.reps
      } else {
        const n = mode === 'estimate' ? estimate(set.kg, set.reps) : mode==='reps' ? set.reps : set.kg
        if (n != null && (n > value || (n === value && source && set.reps > source.reps))) {
          value = n
          source = set
        }
      }
    }
    if (!value) continue
    const record = best !== undefined && value > best + 1e-8
    best = Math.max(value, best ?? 0)
    points.push({ id: session.id, date: session.date, value, set: source, unit, count: sets.length, record })
  }
  return points
}

// Deduplication also protects the seven-day window when viewing unmerged imports.
export function daily(readings: Measurement[], field: 'mass' | 'waist', through: string): Point[] {
  const days = new Map<string, Point>()
  for (const reading of readings) {
    const value = reading[field]
    if (reading.date <= through && value != null && value > 0) {
      days.set(reading.date, {date: reading.date, id: reading.id, value})
    }
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export function waistTrend(readings: Measurement[], today: string) {
  const weeks = new Map<string, Point>()
  for (const p of daily(readings, 'waist', today)) weeks.set(monday(p.date), p)
  return [...weeks.values()]
}

export function massTrend(readings: Measurement[], today: string) {
  const points = daily(readings, 'mass', today)
  // A weighing contributes to seven calendar windows, including days without a weighing.
  const windows = new Map<string, {sum: number, count: number}>()
  for (const p of points) {
    for (let i = 0; i < 7; i++) {
      const end = addDays(p.date, i)
      if (end > today) break
      const span = windows.get(end) ?? {sum: 0, count: 0}
      span.sum += p.value
      span.count++
      windows.set(end, span)
    }
  }
  function summary(date: string) {
    const span = windows.get(date)
    return {
      average: span && span.count >= 4 ? span.sum / span.count : undefined,
      missing: Math.max(0, 4 - (span?.count ?? 0)),
    }
  }
  const line: Sample[] = []
  for (const [date, span] of windows) {
    if (span.count >= 4) line.push({date, value: span.sum / span.count})
  }
  return {points: points.map(p => ({...p, ...summary(p.date)})), line, today: summary(today)}
}

export function byDay(history: Session[]) {
  const days = new Map<string, Session[]>()
  for (const session of history) {
    const entries = days.get(session.date) ?? []
    entries.push(session)
    days.set(session.date, entries)
  }
  return days
}

export function scaleTicks(values: number[], minimumStep: number, whole=false) {
  let min = Infinity, max = -Infinity
  for (const value of values) {
    min = Math.min(min, value)
    max = Math.max(max, value)
  }
  if (min === Infinity) return []
  const rawStep = Math.max((max - min) / 3.8, minimumStep)
  const order = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const step = ([1, 2, 2.5, 5, 10].find(factor => order * factor >= rawStep && (!whole || Number.isInteger(order * factor))) ?? 10) * order
  const low = Math.max(0, Math.floor(min / step - 0.1))
  const high = Math.max(low + 2, Math.ceil(max / step + 0.1))
  return Array.from({length: high - low + 1}, (_, i) => (low + i) * step)
}
