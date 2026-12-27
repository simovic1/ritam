import { exerciseKey, uid } from './model'
import type { Exercise, Lift, LiftSet, Session } from './model'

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
  return { ...updated, activeAt: now, restUntil: rest && more && lift.rest > 0 ? now + lift.rest * 1000 : undefined }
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

export function previousSet(sessions: Session[], session: Session, lift: Lift, warmup: boolean) {
  const key = exerciseKey(lift)
  const result = previousMatch(sessions, session, s => {
    for (let i = s.lifts.length - 1; i >= 0; i--) {
      const candidate = s.lifts[i]
      if (candidate.equipment !== lift.equipment || exerciseKey(candidate) !== key) continue
      const last = candidate.entries.findLast(entry => entry.done && entry.warmup === warmup)
      if (last) return last
    }
  })
  if (result) return { date: result.session.date, entry: result.match }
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

export function parseDraft(entry: LiftSet, draft: SetDraft): LiftSet | string {
  const kg = decimal(draft.kg)
  const reps = decimal(draft.reps)
  const rpe = draft.rpe.trim() ? decimal(draft.rpe) : undefined
  if (!Number.isFinite(kg) || kg < 0 || kg > 9999) return 'Unesi kilažu od 0 do 9.999 kg.'
  if (!Number.isInteger(reps) || reps < 1 || reps > 9999) return 'Unesi cijeli broj ponavljanja od 1 do 9.999.'
  if (rpe != null && !(rpe >= 1 && rpe <= 10)) return 'Unesi RPE od 1 do 10 ili ostavi prazno.'
  return { ...entry, kg, reps, rpe }
}
