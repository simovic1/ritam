import { describe, expect, it } from 'vitest'
import { emptyData, volume, type Exercise } from './model'
import { blank, newExercise, prior, startSession } from './planLogic'
import {
  addWarmup, changeEntry, confirmEntry, draftOf, makeLift, nextLift, parseDraft, pending, plateLoad, prepareLift, previousSet,
  remainingSeconds, reorder, replaceLift, sessionEnd, skipOpenSets,
} from './workoutLogic'

const squat: Exercise = { ...newExercise('Čučanj', 'šipka'), kg: 80, rpe: 8, min: 5, max: 8, rest: 90 }
const press = newExercise('Potisak s klupe', 'šipka')
function session(...exercises: Exercise[]) {
  return startSession({ ...blank(), exercises }, exercises, '2026-02-20', 'Cijeli')
}

describe('Utezi po strani', () => {
  it('raspoređuje veće ploče bliže sredini šipke', () => {
    const { pairs } = emptyData().settings
    expect(plateLoad(112.5, 20, pairs).plates).toEqual([25, 20, 1.25])
    expect(plateLoad(112.5, 20, { ...pairs, 25: 0 }).plates).toEqual([20, 20, 5, 1.25])
    expect(plateLoad(75, 15, pairs).plates).toEqual([25, 5])
  })
  it('poštuje broj parova kad najveća ploča nije dio rješenja', () => {
    const pairs = { 25: 1, 20: 2 }
    expect(plateLoad(100, 20, pairs)).toEqual({ plates: [20, 20], lower: 70, upper: 110 })
    expect(plateLoad(80, 20, pairs)).toEqual({ plates: null, lower: 70, upper: 100 })
    expect(plateLoad(160, 20, pairs)).toEqual({ plates: null, lower: 150 })
  })
  it('razlikuje praznu šipku i neizvedivu kilažu', () => {
    expect(plateLoad(15, 15, {})).toEqual({ plates: [] })
    expect(plateLoad(0, 15, {})).toEqual({ plates: null, upper: 15 })
    expect(plateLoad(82, 20, emptyData().settings.pairs)).toEqual({ plates: null, lower: 80, upper: 82.5 })
  })
  it('ispituje sve kombinacije kad je broj parova ograničen', () => {
    const stock = { 25: 1, 20: 2, 15: 1, 5: 5, '1.25': 1 }
    const sums = new Map<number, number>([[15, 0]])
    for (const [weight, count] of Object.entries(stock)) {
      for (let i = 0; i < count; i++) {
        for (const [n, used] of [...sums]) {
          const total = n + Number(weight) * 2
          sums.set(total, Math.min(used + 1, sums.get(total) ?? Infinity))
        }
      }
    }
    const sorted = [...sums.keys()].sort((a, b) => a - b)
    for (let n = 0; n < 240; n += 1.25) {
      const match = plateLoad(n, 15, stock)
      expect(match.plates?.length).toBe(sums.get(n))
      expect(match.lower).toBe(sorted.findLast(v => v < n))
      expect(match.upper).toBe(sorted.find(v => v > n))
    }
  })
})

describe('Dnevnik serija', () => {
  it('razdvaja predložak, zagrijavanje i radne serije, svaka ima svoj ID', () => {
    const exercise = { ...squat, warmup: 2 }
    const lift = makeLift(exercise)
    expect(lift.id).not.toBe(exercise.id)
    expect(new Set(lift.entries.map(e => e.id)).size).toBe(5)
    expect(lift.entries.map(e => e.warmup)).toEqual([true, true, false, false, false])
    expect(lift.entries.every(e => !e.done && e.rpe == null)).toBe(true)
    const s = session(exercise)
    const warmup = confirmEntry(s, { ...s.lifts[0].entries[0], kg: 25, reps: 12, rpe: 3 }, true, 0)
    expect(warmup.lifts[0].entries[1].kg).toBe(0)
    expect(volume(warmup)).toBe(0)
    const work = confirmEntry(warmup, { ...s.lifts[0].entries[1], kg: 45, reps: 8, rpe: 4 }, true, 0)
    expect(work.lifts[0].entries[2].kg).toBe(80)
  })
  it('prihvaća zarez i točku te ostavlja RPE praznim', () => {
    const first = makeLift(squat).entries[0]
    const draft = draftOf(first)
    expect(draft.rpe).toBe('')
    expect(parseDraft(first, { ...draft, kg: '82,5' })).toEqual({ ...first, kg: 82.5 })
    expect(parseDraft(first, { ...draft, kg: '82.5', rpe: '8,5' })).toEqual({ ...first, kg: 82.5, rpe: 8.5 })
    for (const invalid of [{ kg: '' }, { kg: '-1' }, { kg: 'NaN' }, { reps: '1.5' }, { reps: '0' }, { rpe: '0' }, { rpe: '11' }])
      expect(typeof parseDraft(first, { ...draft, ...invalid })).toBe('string')
  })
  it('predlaže odrađene kg i ponavljanja samo za iduću neizmijenjenu radnu seriju', () => {
    const s = session(squat)
    const [first, second, third] = s.lifts[0].entries
    const saved = { ...first, kg: 82.5, reps: 7, rpe: 7 }
    const result = confirmEntry(s, saved, true, 10)
    expect(result.lifts[0].entries[1]).toEqual({ ...second, kg: 82.5, reps: 7 })
    expect(result.lifts[0].entries[2]).toEqual(third)
    expect(result.plan.exercises[0]).toEqual(squat)
    expect(result.lifts[0].kg).toBe(80)
    expect(result.lifts[0].entries[1].rpe).toBeUndefined()
    const edited = changeEntry(s, { ...second, kg: 90, reps: 3 })
    expect(confirmEntry(edited, saved, true).lifts[0].entries[1]).toEqual(edited.lifts[0].entries[1])
    const restored = changeEntry(s, { ...second, touched: true })
    expect(confirmEntry(restored, saved, true).lifts[0].entries[1]).toEqual({ ...second, touched: true })
    expect(s.lifts[0].entries[1].kg).toBe(80)
  })
  it('dvostruka potvrda iste serije ne mijenja rezultat ni vrijeme odmora', () => {
    const s = session(squat)
    const entry = s.lifts[0].entries[0]
    const result = confirmEntry(s, entry, true, 1000)
    expect(confirmEntry(result, entry, true, 1300)).toBe(result)
    expect(result.restUntil).toBe(91000)
    expect(remainingSeconds(result.restUntil!, 50000)).toBe(41)
    expect(remainingSeconds(result.restUntil!, 91001)).toBe(0)
    expect(confirmEntry(s, entry, false).restUntil).toBeUndefined()
    const final = session({ ...squat, sets: 1 })
    expect(confirmEntry(final, final.lifts[0].entries[0], true).restUntil).toBeUndefined()
  })
  it('preslikava kilograme i ponavljanja iste radne serije, nikad status ili RPE',()=>{
    const data=emptyData(),active=session(squat)
    const past={...session({...squat,warmup:1}),date:'2026-02-18',endedAt:850}
    past.lifts[0].entries.forEach((s,i)=>Object.assign(s,{kg:[20,75,80,85][i],reps:7-i,done:true,rpe:9}))
    data.sessions=[past]
    const lift=prepareLift(data,active,active.lifts[0])
    expect(lift.entries.map(e=>[e.kg,e.reps])).toEqual([[75,6],[80,5],[85,4]])
    expect(lift.entries.every(e=>!e.done&&e.rpe==null)).toBe(true)
    const confirmed=confirmEntry({...active,lifts:[lift]},{...lift.entries[0],kg:100},false)
    expect(confirmed.lifts[0].entries[1].kg).toBe(80)
    expect(previousSet(data.sessions,active,lift,false,1)?.entry.kg).toBe(80)
    expect(previousSet(data.sessions,active,lift,false,3)).toBeUndefined()
    expect(prepareLift(data,active,active.lifts[0],true)).toEqual(active.lifts[0])
    const heavier={...active.plan,exercises:[{...squat,kg:90}]}
    expect(prepareLift(data,active,active.lifts[0],false,heavier)).toEqual(active.lifts[0])
    const offered=prepareLift(data,active,active.lifts[0],false,undefined,[{kg:77.5,reps:5},{kg:72.5,reps:5}])
    expect(offered.entries.map(e=>e.kg)).toEqual([77.5,72.5,72.5])
  })
  it('ne pomiče preskočene serije i ne prepisuje ručno uređen unos',()=>{
    const data=emptyData(),active=session(squat)
    const past={...session(squat),date:'2026-02-18',endedAt:850}
    past.lifts[0].entries.forEach((s,i)=>Object.assign(s,{kg:100+i*5,done:i!==1,skipped:i===1}))
    data.sessions=[past]
    const [lift]=active.lifts
    Object.assign(lift.entries[0],{touched:true,kg:92.5})
    expect(prepareLift(data,active,lift).entries.map(e=>e.kg)).toEqual([92.5,80,110])
    expect(previousSet(data.sessions,active,lift,false,1)).toBeUndefined()
  })
  it('dodaje zagrijavanja ispred radnih serija i koristi postavljenu masu šipke',()=>{
    const active=session(squat)
    const lift=addWarmup(addWarmup(active.lifts[0],15),15)
    expect(lift.warmup).toBe(2)
    expect(lift.entries.map(e=>e.kg)).toEqual([15,15,80,80,80])
    expect(lift.entries.slice(2)).toEqual(active.lifts[0].entries)
    expect(volume(confirmEntry({...active,lifts:[lift]},lift.entries[0],false))).toBe(0)
    expect(active.lifts[0].warmup).toBe(0)
  })
  it('prenosi prošlo zagrijavanje ispod radne kilaže i skraćuje odmor nakon njega',()=>{
    const data=emptyData(),e={...squat,warmup:2},active=session(e)
    const past={...session(e),date:'2026-02-18',endedAt:850}
    past.lifts[0].entries.forEach((s,i)=>Object.assign(s,{kg:[40,60,80,80,80][i],reps:[8,4,5,5,5][i],done:true}))
    data.sessions=[past]
    const lift=prepareLift(data,active,active.lifts[0])
    expect(lift.entries.slice(0,2).map(r=>[r.kg,r.reps,r.done])).toEqual([[40,8,false],[60,4,false]])
    const light={...e,kg:50},easy=session(light)
    expect(prepareLift(data,easy,easy.lifts[0],true).entries.slice(0,2).map(r=>r.kg)).toEqual([40,20])
    const plain=session(squat)
    expect(addWarmup(plain.lifts[0],20,past.lifts[0].entries[1]).entries[0]).toMatchObject({kg:60,reps:4,done:false})
    const s={...active,lifts:[lift]}
    expect(confirmEntry(s,lift.entries[0],true,0).restUntil).toBe(60000)
    expect(confirmEntry(s,lift.entries[2],true,0).restUntil).toBe(90000)
  })
  it('uređivanje i poništavanje izravno mijenjaju volumen', () => {
    const s = session(squat)
    const e = s.lifts[0].entries[0]
    const saved = confirmEntry(s, e, false)
    expect(volume(saved)).toBe(400)
    expect(volume(changeEntry(saved, { ...e, done: true, kg: 82.5, reps: 6 }))).toBe(495)
    expect(volume(changeEntry(saved, e))).toBe(0)
  })
  it('zadržava aktivnu vježbu pri premještanju i čuva već odrađene serije pri zamjeni', () => {
    const s = session(squat, press)
    const moved = reorder(s, 1, -1)
    expect(moved.current).toBe(1)
    expect(moved.lifts[1].id).toBe(s.lifts[0].id)
    expect(nextLift(moved)).toBe(0)
    const replacement = replaceLift(s, press)
    expect(replacement.lifts).toHaveLength(2)
    expect(replacement.lifts[0].name).toBe(press.name)
    const partial = confirmEntry(s, s.lifts[0].entries[0], false)
    const kept = replaceLift(partial, press)
    expect(kept.lifts).toHaveLength(3)
    expect(kept.current).toBe(1)
    expect(kept.lifts[0].entries.some(pending)).toBe(false)
    expect(volume(kept)).toBe(400)
    expect(skipOpenSets(partial.lifts[0]).entries[0].done).toBe(true)
    expect(kept.plan.exercises[0].name).toBe(squat.name)
  })
  it('odabire zadnju usporedivu seriju po datumu i vrsti opreme', () => {
    const active = session(squat)
    const past = session(squat)
    const prior = { ...confirmEntry(past, past.lifts[0].entries[0], false), date: '2026-02-15', endedAt: 900 }
    const wrong = session({ ...squat, equipment: 'sprava' })
    const other = { ...confirmEntry(wrong, wrong.lifts[0].entries[0], false), date: '2026-02-18', endedAt: 900 }
    const list = [other, { ...prior, date: '2026-02-24' }, prior, { ...prior, date: '2026-02-19', endedAt: undefined }]
    expect(previousSet(list, active, active.lifts[0], false)?.date).toBe(prior.date)
    expect(previousSet(list, active, active.lifts[0], true)).toBeUndefined()
  })
  it('zaboravljeni trening završava sa zadnjom potvrđenom serijom', () => {
    const open = { ...session(squat), startedAt: 0 }
    const done = confirmEntry(open, open.lifts[0].entries[0], true, 600000)
    expect(sessionEnd(done, 1200000)).toBe(1200000)
    expect(sessionEnd(done, 26 * 3600000)).toBe(600000)
    expect(sessionEnd(open, 5000000)).toBe(5000000)
  })
  it('nalazi zadnji rezultat u nesortiranoj povijesti s više treninga istoga dana', () => {
    const active = { ...session(squat), startedAt: 900 }
    const past = { ...session(squat, squat), startedAt: 300, endedAt: 500 }
    const older = { ...session(squat), startedAt: 100, endedAt: 200 }
    const future = { ...session(squat), startedAt: 950, endedAt: 990 }
    const empty = { ...session(squat), startedAt: 600, endedAt: 700 }
    for (const s of [past, older, future]) s.lifts[0].entries[0].done = true
    past.lifts[1].entries[0].done = true
    const sessions = [past, future, active, empty, older]
    expect(previousSet(sessions, active, active.lifts[0], false)?.entry).toBe(past.lifts[1].entries[0])
    expect(prior({ ...emptyData(), sessions }, active, active.lifts[0])?.session).toBe(past)
  })
})
