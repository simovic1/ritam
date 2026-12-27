import {describe,it,expect} from 'vitest'
import {emptyData,uid,addDays,monday} from './model'
import {blank,copyPeriod,editCount,newExercise,slots,moveSlot,pastSession,periodAt,placePast,startSession,suggestLoad,variantExercises,repeatTemplate} from './planLogic'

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
  it('predlaže zadnju kilažu, a korak više tek kad sve serije dosegnu gornju granicu',()=>{
    const e={...newExercise('Čučanj','šipka'),kg:20,sets:2,min:5,max:8}
    const after=(reps:number[],kg=60,x=e)=>{
      const data=emptyData(),s=startSession({...blank(),exercises:[x]},[x],'2026-03-01','Cijeli')
      s.endedAt=s.startedAt+1
      s.lifts[0].entries=reps.map((n,i)=>({id:String(i),kg,reps:n,done:true,warmup:false}))
      data.sessions=[s]
      return data
    }
    expect(suggestLoad(emptyData(),'2026-03-05',e)).toBeUndefined()
    expect(suggestLoad(after([8,7]),'2026-03-05',e)).toMatchObject({kg:60,raised:false})
    expect(suggestLoad(after([8,8]),'2026-03-05',e)).toMatchObject({kg:62.5,raised:true})
    expect(suggestLoad(after([8]),'2026-03-05',e)).toMatchObject({kg:60,raised:false})
    expect(suggestLoad(after([8,8]),'2026-02-20',e)).toBeUndefined()
    const coarse=after([8,8]);coarse.settings.pairs={20:2,5:1}
    expect(suggestLoad(coarse,'2026-03-05',e)).toMatchObject({kg:70,raised:true})
    const db={...e,equipment:'bučice' as const}
    expect(suggestLoad(after([8,8],20,db),'2026-03-05',db)).toMatchObject({kg:21.25})
    const body={...e,equipment:'vlastita težina' as const}
    expect(suggestLoad(after([8,8],0,body),'2026-03-05',body)).toBeUndefined()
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
