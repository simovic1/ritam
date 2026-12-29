import { exerciseKey, uid } from './model'
import type { Data, Exercise, Lift, LiftSet, Session, Template, Unit } from './model'

export interface Load {
  plates: number[] | null
  lower?: number
  upper?: number
}

// Each pair can be used once. Greedy loading fails e.g. with 25 + 20 + 20
// available and a target of 40 kg per side. Keep the shortest stack for each sum.
export function plateLoad(weight: number, bar: number, pairs: Record<string, number>): Load {
  if (!Number.isFinite(weight)) return { plates: null }
  const target = Math.round(weight * 1000)
  const empty = Math.round(bar * 1000)
  if (target < empty) return { plates: null, upper: bar }
  const stacks = new Map<number, number[]>([[empty, []]])
  let upper = Infinity
  const stock = Object.entries(pairs)
    .map(([size, count]) => ({ kg: Number(size), count }))
    .filter(({kg, count}) => Number.isFinite(kg) && kg > 0 && Number.isSafeInteger(count) && count > 0)
    .sort((a, b) => b.kg - a.kg)

  for (const { kg, count } of stock) {
    const grams = Math.round(kg * 2000)
    // Binary groups keep large stocks bounded while representing every count.
    let remaining = count
    for (let size = 1; remaining; size *= 2) {
      const take = Math.min(remaining, size)
      remaining -= take
      for (const [sum, plates] of [...stacks]) {
        const total = sum + grams * take
        if (total > target) {
          upper = Math.min(upper, total)
          continue
        }
        const old = stacks.get(total)
        if (old && old.length < plates.length + take) continue
        const candidate = plates.concat(Array(take).fill(kg))
        if (old && old.length === candidate.length) {
          const first = old.findIndex((size, idx) => size !== candidate[idx])
          if (first < 0 || old[first] > candidate[first]) continue
        }
        stacks.set(total, candidate)
      }
    }
  }
  const load: Load = { plates: stacks.get(target) ?? null }
  if (Number.isFinite(upper)) load.upper = upper / 1000
  for (const total of stacks.keys()) {
    if (total < target && total / 1000 > (load.lower ?? -Infinity)) load.lower = total / 1000
  }
  return load
}

export function newSet(e: Exercise, warmup = false): LiftSet {
  return { id: uid(), kg: warmup ? 0 : e.kg, reps: e.min, done: false, warmup }
}

export function makeLift(e: Exercise): Lift {
  return {
    ...e, id: uid(),
    entries: Array.from({ length: e.warmup + e.sets }, (_, i) => newSet(e, i < e.warmup)),
  }
}

const warmupFor = (previous: LiftSet | undefined, lift: Lift) => {
  const first = lift.entries.find(e => !e.warmup)
  // A lighter day can start below an old warm-up. Never warm up above the work.
  if (previous?.done && previous.reps > 0 && (previous.kg === 0 || !first || previous.kg < first.kg))
    return { kg: previous.kg, reps: previous.reps }
}

export function addWarmup(lift:Lift,bar:number,previous?:LiftSet):Lift {
  const warm=lift.entries.filter(e=>e.warmup)
  const entry={...newSet(lift,true),kg:lift.equipment==='šipka'?bar:0,...warmupFor(previous,lift)}
  return {...lift,warmup:warm.length+1,entries:[...warm,entry,...lift.entries.filter(e=>!e.warmup)]}
}

export const pending = (entry: LiftSet) => !entry.done && !entry.skipped

export function changeEntry(session: Session, entry: LiftSet): Session {
  const lifts = session.lifts.map((lift, i) => i !== session.current ? lift : {
    ...lift, entries: lift.entries.map(set => set.id === entry.id ? entry : set),
  })
  return { ...session, lifts }
}

export function confirmEntry(session: Session, entry: LiftSet, rest: boolean, now = Date.now()): Session {
  const lift = session.lifts[session.current]
  const index = lift?.entries.findIndex(set => set.id === entry.id && pending(set))
  if (index == null || index < 0) return session
  let updated = changeEntry(session, { ...entry, done: true, skipped: false })
  const next = lift.entries[index + 1]
  // Only prefill untouched planned work sets. Effort always needs a new response.
  if (!entry.warmup && next && !next.warmup && !next.touched && pending(next) &&
      next.kg === lift.kg && next.reps === lift.min && next.rpe == null) {
    updated = changeEntry(updated, { ...next, kg: entry.kg, reps: entry.reps })
  }
  const more = updated.lifts.some(l => l.entries.some(pending))
  const seconds = entry.warmup ? Math.min(60, lift.rest) : lift.rest
  return { ...updated, activeAt: now, restUntil: rest && more && seconds > 0 ? now + seconds * 1000 : undefined }
}

// A workout left open overnight ended with its last confirmed set, not now.
export function sessionEnd(session: Session, now: number) {
  const { activeAt } = session
  return activeAt != null && now - activeAt > 30 * 60000 ? activeAt : now
}

export function reorder(session: Session, index: number, direction: -1 | 1): Session {
  const lifts = session.lifts.slice()
  const to = index + direction
  if (!lifts[index] || !lifts[to]) return session
  const active = lifts[session.current]
  lifts.splice(to, 0, ...lifts.splice(index, 1))
  return { ...session, lifts, current: lifts.indexOf(active) }
}

// Keep any logged sets under their original exercise when substituting mid-workout.
export function replaceLift(session: Session, exercise: Exercise): Session {
  const lifts = session.lifts.slice()
  let current = session.current
  const lift = lifts[current]
  const partial = lift?.entries.some(e => e.done)
  if (partial) {
    lifts[current] = skipOpenSets(lift)
    current++
  }
  lifts.splice(current, partial ? 0 : 1, makeLift(exercise))
  return { ...session, lifts, current }
}

export function skipOpenSets(lift: Lift): Lift {
  return { ...lift, entries: lift.entries.map(set => pending(set) ? { ...set, skipped: true } : set) }
}

export function nextLift(session: Session): number {
  const hasOpenSets = (lift: Lift) => lift.entries.some(pending)
  const next = session.lifts.findIndex((lift, idx) => idx > session.current && hasOpenSets(lift))
  if (next !== -1) return next
  return session.lifts.findIndex((lift, idx) => idx < session.current && hasOpenSets(lift))
}

// Sessions are normally appended in order, but imports or later edits can
// backdate them. Scan once and skip older lifts after finding a match.
export function previousMatch<T>(sessions: Session[], current: Pick<Session, 'id' | 'date' | 'startedAt'>, pick: (s: Session) => T | undefined) {
  let best: {session: Session; match: T} | undefined
  for (let i = sessions.length - 1; i >= 0; i--) {
    const s = sessions[i]
    if (s.endedAt == null || s.id === current.id || s.date > current.date ||
      (s.date === current.date && s.startedAt >= current.startedAt)) continue
    const last = best?.session
    if (last && (s.date < last.date || (s.date === last.date && s.startedAt < last.startedAt))) continue
    const match = pick(s)
    if (match !== undefined) best = { session: s, match }
  }
  return best
}

type Moment = Pick<Session, 'id' | 'date' | 'startedAt'>
function previousLift(sessions: Session[], session: Moment, lift: Exercise, warmup: boolean) {
  const key = exerciseKey(lift)
  return previousMatch(sessions, session, s => {
    for (let i = s.lifts.length - 1; i >= 0; i--) {
      const candidate = s.lifts[i]
      if (candidate.equipment !== lift.equipment || exerciseKey(candidate) !== key) continue
      if (candidate.entries.some(entry => entry.done && entry.warmup === warmup)) return candidate
    }
  })
}

// Keep skipped slots in the numbering. A skipped second set never means
// that the third set should be offered in its place.
export function previousSet(sessions: Session[], session: Session, lift: Lift, warmup: boolean, index?:number) {
  const previous = previousLift(sessions,session,lift,warmup)
  if(!previous)return
  const sets=previous.match.entries.filter(e=>e.warmup===warmup)
  const entry=index==null?sets.findLast(e=>e.done):sets[index]
  if(entry?.done)return {date:previous.session.date,entry}
}

export interface Target { kg: number; reps: number }

// Copying a period creates new ids, while its workouts keep their names.
const sameWorkout = (a: Template, b: Template) => a.id === b.id ||
  a.name.trim().toLocaleLowerCase('hr') === b.name.trim().toLocaleLowerCase('hr')

// Decide what to copy from the last comparable workout and what to only offer.
// A new weight in the plan always wins. Without a plan the last result is used.
export function proposeLift(data: Data, current: Moment, lift: Exercise, plan?: Template) {
  const key = exerciseKey(lift)
  const definition = (t?: Template) => t?.exercises.find(e => exerciseKey(e) === key)
  const planned = definition(plan)
  let source = plan && previousLift(data.sessions.filter(s => sameWorkout(s.plan, plan)), current, lift, false)
  const before = definition(source?.session.plan)
  let carry = !planned
  if (source && before && planned) {
    if (before.kg !== planned.kg) return
    carry = true
  } else {
    source = previousLift(data.sessions, current, lift, false)
    const old = definition(source?.session.plan)
    if (planned && old) carry = old.kg === planned.kg && old.min === planned.min && old.max === planned.max
  }
  if (!source) return
  const { match, session } = source
  const entries = match.entries.filter(e => !e.warmup)
  const previous = entries.filter(e => e.done)
  const sameRange = match.min === lift.min && match.max === lift.max
  const target = ({ kg, reps }: LiftSet): Target =>
    ({ kg, reps: sameRange || (reps >= lift.min && reps <= lift.max) ? reps : lift.min })
  const carried = carry ? entries.map(e => e.done && e.reps > 0 && e.reps <= 9999 && e.kg <= 9999 ? target(e) : undefined) : undefined

  const { bar, pairs, step } = data.settings
  const heavier = (kg: number) => {
    const next = Number((kg + (lift.equipment === 'bučice' ? step / 2 : step)).toFixed(3))
    if (lift.equipment !== 'šipka') return next
    const load = plateLoad(next, bar, pairs)
    return load.plates ? next : load.upper ?? kg
  }
  let offer: Target[] | undefined
  // Raise every set separately, so a planned drop between sets is kept.
  if (previous.length >= lift.sets && previous.every(e => e.kg > 0 && e.reps >= lift.max))
    offer = previous.map(e => ({ kg: heavier(e.kg), reps: lift.min }))
  const raised = !!offer?.some((o, i) => o.kg > previous[i].kg)
  if (!raised) offer = carry ? undefined : previous.map(target)
  if (!offer?.slice(0, lift.sets).some((o, i) => o.kg > (carried?.[i]?.kg ?? lift.kg))) offer = undefined
  return { date: session.date, previous, carried, offer, raised: raised && !!offer }
}

// Seed each working set once. The existing touched flag prevents confirmation
// of the preceding set from replacing a specific proposal or manual edit.
export function prepareLift(data:Data,session:Session,lift:Lift,keepPlan=false,plan?:Template,offer?:Target[]):Lift {
  const targets=offer??(keepPlan?undefined:proposeLift(data,session,lift,plan)?.carried)
  let index=0
  const ready={...lift,entries:lift.entries.map(entry=>{
    if(entry.warmup)return entry
    const target=targets?.[index]??(offer?offer.at(-1):undefined)
    index++
    return !target||entry.touched||!pending(entry)?entry:{...entry,...target,touched:true}
  })}
  if(!lift.entries.some(e=>e.warmup))return ready
  const warm=previousLift(data.sessions,session,lift,true)?.match.entries.filter(e=>e.warmup)??[]
  let warmIndex=0
  return {...ready,entries:ready.entries.map(entry=>{
    if(!entry.warmup)return entry
    const previous=warmupFor(warm[warmIndex++],ready)
    if(entry.touched||!pending(entry))return entry
    if(previous)return {...entry,...previous,touched:true}
    return lift.equipment==='šipka'&&entry.kg===0?{...entry,kg:data.settings.bar}:entry
  })}
}

export function remainingSeconds(until: number, now: number) {
  return Math.max(0, Math.ceil((until - now) / 1000))
}

export interface SetDraft { kg: string; reps: string; rpe: string }
export const textNumber = (n?: number) => n == null ? '' : String(n).replace('.', ',')
export const draftOf = (e: LiftSet): SetDraft => ({
  kg: textNumber(e.kg), reps: textNumber(e.reps), rpe: textNumber(e.rpe),
})

export function decimal(value: string) {
  return /^\d+([.,]\d{1,3})?$/.test(value.trim()) ? Number(value.replace(',', '.')) : NaN
}

export function parseDraft(entry: LiftSet, draft: SetDraft, unit?: Unit): LiftSet | string {
  const kg = decimal(draft.kg)
  const reps = decimal(draft.reps)
  const rpe = draft.rpe.trim() ? decimal(draft.rpe) : undefined
  if (!Number.isFinite(kg) || kg < 0 || kg > 9999) return 'Unesi kilažu od 0 do 9.999 kg.'
  if (!Number.isInteger(reps) || reps < 1 || reps > 9999) return 'Unesi cijeli broj ' + (unit === 'm' ? 'metara' : unit === 's' ? 'sekundi' : 'ponavljanja') + ' od 1 do 9.999.'
  if (rpe != null && !(rpe >= 1 && rpe <= 10)) return 'Unesi RPE od 1 do 10 ili ostavi prazno.'
  return { ...entry, kg, reps, rpe }
}
