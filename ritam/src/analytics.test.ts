import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { History, Progress } from './Progress'
import {
  byDay, completed, dayNumber, estimate, massTrend, percentage, rangeStart, scaleTicks,
  strengthTrend, waistTrend,
} from './analytics'
import { addDays, emptyData, exerciseKey, type LiftSet, type Measurement, type Session } from './model'
import { blank, newExercise, startSession } from './planLogic'

const today = '2024-04-03'
const e = newExercise('Test', 'šipka')
const key = exerciseKey(e)
const series = (kg: number, reps: number, flags: Partial<LiftSet> = {}): LiftSet => ({
  id: crypto.randomUUID(), kg, reps, done: true, warmup: false, ...flags,
})
function workout(offset: number, sets: LiftSet[], time = 1): Session {
  const s = startSession(blank(), [e], addDays(today, offset), 'Cijeli')
  s.startedAt = time
  s.endedAt = time + 1
  s.lifts[0].entries = sets
  return s
}
function reading(offset: number, value: number): Measurement {
  return {id: crypto.randomUUID(), date: addDays(today, offset), mass: value, waist: value}
}

describe('Rezultati treninga', () => {
  it('uses the single as performed and Epley only between 2 and 10 repetitions', () => {
    expect(estimate(90, 1)).toBe(90)
    expect(estimate(90, 2)).toBeCloseTo(96)
    expect(estimate(90, 10)).toBeCloseTo(120)
    for (const n of [0, -2, 1.5, 11]) expect(estimate(90, n)).toBeUndefined()
    expect(estimate(0, 5)).toBeUndefined()
    expect(estimate(NaN, 5)).toBeUndefined()
  })

  it('selects the exact source set and excludes unfinished, warm-up, skipped and unloaded sets', () => {
    const best = series(60, 9)
    const s = workout(0, [series(100, 1, {warmup: true}), series(100, 2, {done: false}),
      series(110, 3, {skipped: true}), series(0, 4), series(72, 1), series(50, 11), best])
    expect(strengthTrend([s], key, 'estimate')[0]).toMatchObject({set: best, value: 78})
    expect(strengthTrend([s], key, 'load')[0].value).toBe(72)
    expect(strengthTrend([s], key, 'volume')[0]).toMatchObject({count: 3, value: 1162})
    expect(strengthTrend([workout(0, [series(0, 5)])], key, 'volume')).toEqual([])
  })

  it('tracks the highest unloaded reps separately from additional weight', () => {
    const bodyweight=series(0,12)
    const a=workout(-1,[series(0,10),series(0,20,{warmup:true}),series(0,15,{done:false}),series(5,13),bodyweight])
    const b=workout(0,[series(0,14)])
    const points=strengthTrend([a,b],key,'reps')
    expect(points[0]).toMatchObject({value:12,set:bodyweight,count:2})
    expect(points[1]).toMatchObject({value:14,record:true})
    expect(strengthTrend([a,b],key,'load').map(p=>p.value)).toEqual([5])
  })

  it('groups matching work in one workout but keeps different machines and exercise names separate', () => {
    const s = workout(0, [series(10, 4)])
    const other = workout(0, [series(12, 4)]).lifts[0]
    s.lifts.push({...other, name: ' TEST '}, {...other, equipment: 'sprava'}, {...other, name: 'Test B'})
    expect(strengthTrend([s], key, 'volume').map(p => p.value)).toEqual([88])
  })

  it('counts completed sessions independently of active days and in chronological order', () => {
    const a = workout(-1, [series(30, 2)], 3)
    const b = workout(-1, [series(31, 2)], 7)
    const c = workout(0, [])
    const history = completed([c, b, {...c, endedAt: undefined}, a, workout(1, [])], today)
    expect(history).toEqual([a, b, c])
    expect(byDay(history).size).toBe(2)
    expect(byDay(history).get(a.date)).toEqual([a, b])
  })

  it('recomputes records following a correction, excluding ties and the first result', () => {
    const sessions = [80, 90, 90, 85].map((kg, i) => workout(i - 3, [series(kg, 1)]))
    const flags = () => strengthTrend(sessions, key, 'estimate').map(p => p.record)
    expect(flags()).toEqual([false, true, false, false])
    sessions[0].lifts[0].entries[0].kg = 95
    expect(flags()).toEqual([false, false, false, false])
    expect(percentage(0, 92)).toBeUndefined()
    expect(percentage(80, 90)).toBe(12.5)
  })
})

describe('Mjerenja i kalendar', () => {
  it('requires four different dates in seven calendar days even with duplicates and out-of-order imports', () => {
    const rows = [reading(-7, 101), reading(-4, 79), reading(0, 82), reading(-4, 80), reading(-1, 84)]
    expect(massTrend(rows, today).today).toEqual({average: undefined, missing: 1})
    const result = massTrend([...rows, reading(-6, 74), reading(1, 50)], today)
    expect(result.today).toEqual({average: 80, missing: 0})
    expect(result.points.at(-1)?.average).toBe(80)
    expect(result.points).toHaveLength(5)
  })

  it('allows a valid average after the last weigh-in without inventing a raw weight', () => {
    const input = [-6, -5, -4, -3].map(d => reading(d, 80))
    const result = massTrend(input, today)
    expect(result.line).toHaveLength(4)
    expect(result.points.at(-1)?.date).toBe(addDays(today, -3))
    expect(result.line.at(-1)).toEqual({date: today, value: 80})
    expect(massTrend(input, addDays(today, 1)).today.average).toBeUndefined()
  })

  it('shows the last waist measurement of each Monday-based week', () => {
    const rows = [reading(-3, 83), reading(-2, 82), reading(-4, 90), reading(0, 81), reading(1, 95)]
    expect(waistTrend(rows, today).map(p => p.value)).toEqual([83, 81])
  })

  it('counts inclusive ranges and local calendar days through leap days and DST', () => {
    expect(dayNumber(today) - dayNumber('2024-03-30')).toBe(4)
    expect(rangeStart('30', '2024-03-29')).toBe('2024-02-29')
    expect(rangeStart('90', today)).toBe('2024-01-05')
    expect(rangeStart('year', today)).toBe('2024-01-01')
    expect(rangeStart('all', today, '2022-01-01')).toBe('2022-01-01')
  })

  it('keeps graph axes bounded for one value and for high volumes', () => {
    expect(scaleTicks([], 1)).toEqual([])
    expect(scaleTicks([85], 2.5)).toEqual([82.5, 85, 87.5])
    expect(scaleTicks([9,18],1,true).every(Number.isInteger)).toBe(true)
    const ticks = scaleTicks([30, 4000000], 2.5)
    expect(ticks.at(-1)).toBeGreaterThan(4000000)
    expect(ticks.length).toBeLessThan(8)
  })
})

describe('Prikaz zapisa', () => {
  const props = () => ({today, data: emptyData(), onMeasure() {}, onRecord() {}, onStepGoal() {}})
  it('displays the first entry without a fictitious comparison', () => {
    const p = props()
    expect(renderToStaticMarkup(createElement(Progress, p))).toContain('Upiši masu')
    p.data.measurements.push(reading(0, 67.5))
    const html = renderToStaticMarkup(createElement(Progress, p))
    expect(html).toContain('67,5')
    expect(html).toContain('Još 3 vaganja')
    expect(html).not.toContain('rp-chip')
  })

  it('links results to the source even with multiple sessions on the same day', () => {
    const p = props()
    p.data.sessions.push(workout(0, [series(40, 4)]), workout(0, [series(50, 5)], 7))
    const html = renderToStaticMarkup(createElement(Progress, p))
    expect(html).toContain('2 treninga · 1 aktivan dan')
    expect(html).toContain('50 kg × 5')
    expect(html).toContain('58,3')
    expect(html).not.toMatch(/NaN|undefined|Infinity/)
    const archive = renderToStaticMarkup(createElement(History, p))
    expect(archive).toContain('250 kg')
    expect(archive).toContain('160 kg')
  })
})
