import {describe,expect,it} from 'vitest'
import {strengthTrend} from './analytics'
import {serializeBackup,inspectFile,validateData} from './backup'
import {asExercise,libraryRows} from './libraryLogic'
import {amount,emptyData,exerciseKey,rangeText,setText,volume,type Data,type Exercise,type Session} from './model'
import {blank,newExercise,repeatTemplate,startSession,unitFields} from './planLogic'
import {comparison} from './Records'
import {stepWeek} from './steps'
import {draftOf,parseDraft,proposeLift} from './workoutLogic'

const plank:Exercise={...newExercise('Plank','vlastita težina'),...unitFields('s')}
const carry:Exercise={...newExercise('Farmerov hod','bučice'),...unitFields('m'),kg:24}
function workout(e:Exercise,date:string,reps:number,kg=e.kg):Session{
  const s=startSession({...blank(),exercises:[e]},[e],date,'Cijeli')
  s.startedAt=Date.parse(date+'T10:00:00Z');s.endedAt=s.startedAt+1000
  s.lifts[0].entries.forEach(x=>{x.done=true;x.reps=reps;x.kg=kg})
  return s
}
const diary=(...sessions:Session[]):Data=>({...emptyData(),sessions})

describe('vježbe na metre i vrijeme',()=>{
  it('prikazuje jedinicu uz rezultat',()=>{
    expect([amount(45,'s'),amount(90,'s'),amount(30,'m'),amount(8)]).toEqual(['45 s','1:30 min','30 m','8 pon.'])
    expect(setText(24,30,'m')).toBe('24 kg × 30 m')
    expect(setText(80,5)).toBe('80 kg × 5')
    expect(rangeText(plank)).toBe('30–60 s')
  })
  it('ne ulazi u volumen ni procjenu 1RM i ima zaseban graf',()=>{
    const data=diary(workout(carry,'2026-01-01',10),workout(carry,'2026-01-03',30))
    const key=exerciseKey(carry)
    expect(volume(data.sessions[0])).toBe(0)
    expect(strengthTrend(data.sessions,key,'estimate')).toEqual([])
    expect(strengthTrend(data.sessions,key,'volume')).toEqual([])
    expect(strengthTrend(data.sessions,key,'reps').map(p=>[p.value,p.unit,p.record])).toEqual([[10,'m',false],[30,'m',true]])
    expect(strengthTrend(data.sessions,exerciseKey({...carry,unit:undefined}),'load')).toEqual([])
    expect(libraryRows(data,'2026-02-01').find(r=>r.last)).toMatchObject({last:{unit:'m',best:0,maxReps:30}})
  })
  it('prenosi samo rezultat u istoj jedinici',()=>{
    const data=diary(workout(plank,'2026-01-01',50))
    const now={id:'',date:'2026-01-05',startedAt:Infinity}
    expect(proposeLift(data,now,plank)?.carried?.[0]).toEqual({kg:0,reps:50})
    expect(proposeLift(data,now,{...plank,...unitFields('m')})).toBeUndefined()
    expect(proposeLift(data,now,{...plank,...unitFields()})).toBeUndefined()
    expect(repeatTemplate(data.sessions[0]).exercises[0]).toMatchObject({unit:'s',min:50})
  })
  it('uspoređuje s prošlim treningom',()=>{
    const data=diary(workout(plank,'2026-01-01',40),workout(plank,'2026-01-03',50))
    expect(comparison(data,data.sessions[1])).toContain('Plank · +30 s ukupno')
    const same=diary(workout(carry,'2026-01-01',30),workout(carry,'2026-01-03',30))
    expect(comparison(same,same.sessions[1])).toContain('Ista kilaža, isti rezultat')
  })
  it('jedinica iz biblioteke vrijedi za novi odabir',()=>{
    const item={id:'mine-1',name:'Plank',en:'',aliases:[],secondary:[],equipment:'vlastita težina' as const,unit:'s' as const}
    const old={...newExercise('Plank','vlastita težina'),catalogId:'mine-1',sets:4}
    const data={...diary(workout(old,'2026-01-01',10)),library:[item]}
    expect(asExercise(libraryRows(data,'2026-02-01').find(r=>r.item.id==='mine-1')!,20)).toMatchObject({unit:'s',min:30,max:60,sets:4})
  })
  it('odbija neispravan unos i čuva se u kopiji',()=>{
    const data=diary(workout(plank,'2026-01-01',50))
    const set=data.sessions[0].lifts[0].entries[0]
    expect(parseDraft(set,{...draftOf(set),reps:'0'},'s')).toContain('sekundi')
    data.settings.stepGoal=10000
    const file=serializeBackup(data,'personal',{created:1,updated:1,fields:{},deleted:{}})
    const back=inspectFile(file,emptyData(),'personal','restore').data
    expect(back.sessions[0].lifts[0].unit).toBe('s')
    expect(back.settings.stepGoal).toBe(10000)
    for(const stepGoal of [0,1.5,1000000])expect(()=>validateData({...emptyData(),settings:{...emptyData().settings,stepGoal}})).toThrow()
  })
})
it('broji dane s ostvarenim ciljem koraka i crtu drži unutar grafa',()=>{
  const rows=[9999,10000,12000,0].map((steps,i)=>({id:String(i),date:'2026-01-0'+(i+1),steps}))
  expect(stepWeek(rows,'2026-01-07',10000)).toMatchObject({reached:2,scale:12000})
  expect(stepWeek(rows,'2026-01-07',20000)).toMatchObject({reached:0,scale:20000})
  expect(stepWeek(rows,'2026-01-07')).toMatchObject({reached:0,scale:12000})
})
