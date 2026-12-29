import {describe,it,expect} from 'vitest'
import {emptyData,uid,addDays,monday} from './model'
import {blank,copyPeriod,editCount,newExercise,slots,moveSlot,pastSession,periodAt,placePast,startSession,variantExercises,repeatTemplate} from './planLogic'
import {proposeLift} from './workoutLogic'

function sample(){
  const data=emptyData()
  const t=blank()
  t.days=[1,3]
  t.exercises=[{...newExercise('Čučanj','šipka'),short:2,quick:1,kg:80},{...newExercise('Sklek','vlastita težina'),short:0}]
  data.periods.push({id:uid(),templates:[t],start:'2026-03-23',name:'A'})
  return {data,t}
}
describe('Plan',()=>{
  it('čuva donju granicu i skraćene varijante pri unosu višeznamenkastog broja',()=>{
    const {t}=sample()
    const initial=t.exercises[0]
    const reps={...initial,...editCount(initial,'max',1),...editCount(initial,'max',12)}
    const sets={...initial,...editCount(initial,'sets',1),...editCount(initial,'sets',12)}
    expect(reps).toMatchObject({min:5,max:12})
    expect(sets).toMatchObject({sets:12,short:2,quick:1})
    expect(editCount(initial,'max',3)).toEqual({min:3,max:3})
    expect(editCount(initial,'min',12)).toEqual({min:12,max:12})
    expect(editCount(initial,'sets',1)).toEqual({sets:1,short:1,quick:1})
    expect(editCount(t.exercises[1],'sets',2)).toEqual({sets:2,short:0,quick:undefined})
  })
  it('pomiče samo jedno pojavljivanje i ne udvostručuje ga',()=>{
    const {data}=sample()
    const slot=slots(data,'2026-03-25')[0]
    const first=moveSlot(data,slot,'2026-03-26')
    const second=moveSlot(first,slots(first,'2026-03-26')[0],'2026-03-27')
    expect(slots(second,'2026-03-25')).toHaveLength(0)
    expect(slots(second,'2026-03-26')).toHaveLength(0)
    expect(slots(second,'2026-03-27')).toHaveLength(1)
    expect(slots(second,'2026-04-01')).toHaveLength(1)
    const skipped=moveSlot(second,slot)
    expect(slots(skipped,slot.from)[0].skipped).toBe(true)
    expect(moveSlot(skipped,slot,slot.from)).toEqual(data)
  })
  it('čuva povijest i daje nove ID-eve kopijama',()=>{
    const {data,t}=sample(), previous=data.periods[0]
    const a=startSession(t,t.exercises,previous.start,'Cijeli')
    const next=copyPeriod(previous,'2026-03-30')
    data.periods.push(next)
    t.exercises[0].kg=90
    expect(periodAt(data,'2026-03-22')).toBeUndefined()
    expect(periodAt(data,'2026-03-29')).toBe(previous)
    expect(periodAt(data,'2026-03-30')).toBe(next)
    expect(next.templates[0].id).not.toBe(t.id)
    expect(next.templates[0].exercises[0].kg).toBe(80)
    expect(a.plan.exercises[0].kg).toBe(80)
    expect(a.lifts[0].entries[0].kg).toBe(80)
  })
  it('premješteni termin prati izvorni plan i nestaje s obrisanim treningom',()=>{
    const {data}=sample()
    const period=data.periods[0]
    const next=copyPeriod(period,'2026-03-26')
    const moved=moveSlot(data,slots(data,'2026-03-25')[0],'2026-03-27')
    const scheduled=slots({...moved,periods:[next,period]},'2026-03-27')
    expect(scheduled).toHaveLength(1)
    expect(scheduled[0].from).toBe('2026-03-25')
    expect(slots({...moved,periods:[{...period,templates:[]}]},'2026-03-27')).toEqual([])
    expect(slots({...moved,periods:[next]},'2026-03-27')).toEqual([])
    expect(slots(moved,'2026-03-27')).toEqual(scheduled)
  })
  it('nudi povećanje po seriji tek kad sve dosegnu gornju granicu i nikad manje od plana',()=>{
    const e={...newExercise('Čučanj','šipka'),kg:20,sets:2,min:5,max:8}
    const template={...blank('Noge'),exercises:[e]}
    const now={id:'',date:'2026-03-05',startedAt:Infinity}
    const after=(sets:[number,number][],x=e)=>{
      const data=emptyData(),s=startSession({...template,exercises:[x]},[x],'2026-03-01','Cijeli')
      s.endedAt=s.startedAt+1
      s.lifts[0].entries=sets.map(([kg,reps],i)=>({id:String(i),kg,reps,done:true,warmup:false}))
      data.sessions=[s]
      return data
    }
    const propose=(data:ReturnType<typeof after>,x=e,plan=template)=>proposeLift(data,now,x,{...plan,exercises:[x]})
    expect(propose(emptyData())).toBeUndefined()
    const drop=propose(after([[80,8],[75,7]]))
    expect(drop?.carried).toEqual([{kg:80,reps:8},{kg:75,reps:7}])
    expect(drop?.offer).toBeUndefined()
    expect(propose(after([[80,8],[75,8]]))).toMatchObject({raised:true,offer:[{kg:82.5,reps:5},{kg:77.5,reps:5}]})
    expect(propose(after([[60,8]]))?.offer).toBeUndefined()
    expect(proposeLift(after([[60,8],[60,8]]),{...now,date:'2026-02-20'},e)).toBeUndefined()
    // A new planned weight wins, up or down.
    for(const kg of [40,85])expect(propose(after([[60,8],[60,8]]),{...e,kg})).toBeUndefined()
    const coarse=after([[60,8],[60,8]]);coarse.settings.pairs={20:2,5:1}
    expect(propose(coarse)?.offer?.[0].kg).toBe(70)
    coarse.settings.pairs={20:1}
    expect(propose(coarse)?.offer).toBeUndefined()
    const db={...e,equipment:'bučice' as const}
    expect(propose(after([[20,8],[20,8]],db),db)?.offer?.[0].kg).toBe(21.25)
    const body={...e,kg:0,equipment:'vlastita težina' as const}
    expect(propose(after([[0,8],[0,8]],body),body)?.offer).toBeUndefined()
    // An unrelated workout with other goals keeps its plan, but can take the last weight.
    const other=propose(after([[60,7],[60,6]]),{...e,min:10,max:12},{...blank('Gornji'),id:uid()})
    expect(other).toMatchObject({carried:undefined,raised:false,offer:[{kg:60,reps:10},{kg:60,reps:10}]})
  })
  it('kopirano razdoblje i novi raspon ponavljanja zadržavaju zadnju kilažu',()=>{
    const {data,t}=sample()
    const [squat]=t.exercises
    const s=startSession(t,[squat],'2026-03-25','Cijeli')
    s.endedAt=s.startedAt+1
    s.lifts[0].entries.forEach((r,i)=>Object.assign(r,{done:true,kg:90-i*5,reps:7}))
    data.sessions=[s]
    const [copy]=copyPeriod(data.periods[0],'2026-04-20').templates
    const now={id:'',date:'2026-04-22',startedAt:Infinity}
    expect(copy.id).not.toBe(t.id)
    expect(proposeLift(data,now,copy.exercises[0],copy)?.carried).toEqual([90,85,80].map(kg=>({kg,reps:7})))
    const wider={...squat,min:8,max:12}
    expect(proposeLift(data,now,wider,{...t,exercises:[wider]})?.carried).toEqual([90,85,80].map(kg=>({kg,reps:8})))
  })
  it('prošli trening sprema kao završen zapis nakon ostalih iz istog dana',()=>{
    const e={...newExercise('Čučanj','šipka'),warmup:1,sets:2}
    const draft=pastSession(startSession({...blank(),exercises:[e]},[e],'2026-03-01','Cijeli'))
    expect(draft.lifts[0].entries.map(r=>r.done)).toEqual([false,true,true])
    expect(draft.lifts[0].entries.every(r=>r.rpe===undefined)).toBe(true)
    const first=placePast(emptyData(),{...draft,minutes:45})
    expect(first.endedAt!-first.startedAt).toBe(45*60000)
    expect(new Date(first.startedAt).getDate()).toBe(1)
    expect(placePast({...emptyData(),sessions:[first]},draft).startedAt).toBe(first.startedAt+1)
  })
  it('primjenjuje varijante samo na odabranu sesiju',()=>{
    const {t}=sample()
    expect(variantExercises(t,'Skraćeni').map(x=>x.sets)).toEqual([2])
    expect(variantExercises(t,'10 min').map(x=>x.sets)).toEqual([1,3])
    expect(variantExercises(t,'Cijeli').map(x=>x.sets)).toEqual([3,3])
  })
  it('računa datume kroz promjenu sata i granicu godine',()=>{
    expect(addDays('2026-03-29',1)).toBe('2026-03-30')
    expect(monday('2026-01-01')).toBe('2025-12-29')
  })
  it('ponovljeni trening predlaže stvarno opterećenje bez potvrda i starog RPE-a',()=>{
    const {t}=sample()
    const s=startSession(t,t.exercises,'2026-03-25','Cijeli')
    Object.assign(s.lifts[0].entries[0],{kg:82.5,reps:7,done:true,rpe:9})
    const repeated=repeatTemplate(s)
    const other=startSession(repeated,repeated.exercises,'2026-03-27','Cijeli')
    expect(other.lifts).toHaveLength(1)
    expect(other.lifts[0].entries).toHaveLength(1)
    expect(other.lifts[0].entries[0]).toMatchObject({kg:82.5,reps:7,done:false})
    expect(other.lifts[0].entries[0].rpe).toBeUndefined()
    expect(s.lifts[0].entries[0].done).toBe(true)
    expect(t.exercises[0].kg).toBe(80)
  })
})
