import {describe,it,expect} from 'vitest'
import {emptyData,uid,addDays,monday} from './model'
import {blank,copyPeriod,newExercise,slots,moveSlot,periodAt,startSession,variantExercises,repeatTemplate} from './planLogic'

function sample(){
  const data=emptyData()
  const t=blank()
  t.days=[1,3]
  t.exercises=[{...newExercise('Čučanj','šipka'),short:2,quick:1,kg:80},{...newExercise('Sklek','vlastita težina'),short:0}]
  data.periods.push({id:uid(),templates:[t],start:'2026-03-23',name:'A'})
  return {data,t}
}
describe('Plan',()=>{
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
