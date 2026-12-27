import {at,uid,weekday,exerciseKey,type Data,type Template,type Exercise,type Equipment,type Period,type Variant,type Session} from './model'
import {makeLift,plateLoad,previousMatch} from './workoutLogic'

export const blank = (name='Trening A'):Template=>({id:uid(),label:'A',kind:'snaga',name,days:[],exercises:[]})
export function newExercise(name:string,equipment:Equipment):Exercise {
  return {id:uid(),name,equipment,kg:equipment==='šipka'?20:0,rest:90,warmup:0,min:5,max:8,sets:3}
}
export function editCount(initial:Exercise,field:'sets'|'min'|'max',value:number):Partial<Exercise>{
  if(field==='min')return {min:value,max:Math.max(value,initial.max)}
  if(field==='max')return {max:value,min:Math.min(value,initial.min)}
  const limit=(n?:number)=>n===undefined?undefined:Math.min(value,n)
  return {sets:value,short:limit(initial.short),quick:limit(initial.quick)}
}
export function periodAt(data:Data,date:string){
  let latest:Period|undefined
  for(const period of data.periods)if(period.start<=date&&(!latest||latest.start<period.start))latest=period
  return latest
}
export interface Slot { key:string; from:string; date:string; template:Template; skipped:boolean; session?:Session }
export function slots(data:Data,date:string):Slot[]{
  const todays=periodAt(data,date)?.templates.filter(t=>t.days.includes(weekday(date)))??[]
  const items:Slot[]=[]
  function append(t:Template,from:string,skipped=false){
    const key=t.id+'@'+from
    items.push({key,from,date,template:t,skipped,session:data.sessions.find(s=>s.scheduled===key)})
  }
  for(const t of todays)if(!data.changes.some(c=>c.from===date&&c.templateId===t.id))append(t,date)
  for(const c of data.changes){
    if((c.to??c.from)!==date)continue
    // A moved occurrence can cross a plan boundary, but must still have a
    // source. Keeping the snapshot lets undo restore its original details.
    if(periodAt(data,c.from)?.templates.some(t=>t.id===c.templateId))append(c.template,c.from,!c.to)
  }
  return items
}
export function moveSlot(data:Data,slot:Slot,to?:string):Data{
  const {template,from}=slot
  const prev=data.changes.find(c=>c.templateId===template.id&&c.from===from)
  const changes=data.changes.filter(c=>c!==prev)
  if(to!==from)changes.push({id:prev?.id??uid(),templateId:template.id,from,to,template:structuredClone(template)})
  return {...data,changes}
}
export function copyPeriod(p:Period,start:string):Period{
  return {id:uid(),name:p.name+' · kopija',start,templates:p.templates.map(t=>({...structuredClone(t),id:uid(),exercises:t.exercises.map(e=>({...e,id:uid()}))}))}
}
export function variantExercises(t:Template,variant:Variant){
  return t.exercises.map(e=>({...e,sets:variant==='Cijeli'?e.sets:variant==='Skraćeni'?e.short??e.sets:e.quick??e.sets})).filter(e=>e.sets)
}
export function startSession(t:Template,selected:Exercise[],date:string,variant:Variant,scheduled?:string):Session{
  return {id:uid(),date,startedAt:Date.now(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,plan:structuredClone(t),variant,
    scheduled,lifts:t.kind==='snaga'?selected.map(makeLift):[],current:0}
}
export function prior(data:Data,s:Pick<Session,'id'|'date'|'startedAt'>,e:Exercise){
  const key=exerciseKey(e)
  return previousMatch(data.sessions,s,session=>session.lifts.find(l=>
    l.equipment===e.equipment&&exerciseKey(l)===key&&l.entries.some(set=>set.done&&!set.warmup)))
}
export function work(l:Session['lifts'][number]){return l.entries.filter(r=>r.done&&!r.warmup)}

// Offer the last working weight, or one step more once every planned set
// reached the top of its rep range. The plan itself never changes.
export function suggestLoad(data:Data,date:string,e:Exercise){
  const found=prior(data,{id:'',date,startedAt:Infinity},e)
  if(!found)return
  const {bar,pairs,step}=data.settings
  const sets=work(found.match),last=sets.at(-1)!.kg
  if(!(last>0))return
  const raise=sets.length>=e.sets&&sets.every(s=>s.kg>=last&&s.reps>=e.max)
  let kg=raise?Number((last+(e.equipment==='bučice'?step/2:step)).toFixed(3)):last
  if(e.equipment==='šipka'){
    const load=plateLoad(kg,bar,pairs)
    if(!load.plates){
      const nearest=raise?load.upper??load.lower:load.lower
      if(nearest===undefined)return
      kg=nearest
    }
  }
  return {kg,raised:kg>last,date:found.session.date,sets}
}

// A past workout is entered as a finished record. Planned work sets start as
// done for quick correction, warm-ups and effort need the user's own answer.
export function pastSession(s:Session):Session{
  return {...s,endedAt:s.startedAt,lifts:s.lifts.map(l=>({...l,
    entries:l.entries.map(r=>r.warmup?{...r,skipped:true}:{...r,done:true})}))}
}
export function placePast(data:Data,s:Session,now=Date.now()):Session{
  const day=data.sessions.filter(o=>o.date===s.date).map(o=>o.startedAt+1)
  const startedAt=Math.max(Math.min(at(s.date).getTime(),now),...day)
  return {...s,startedAt,endedAt:startedAt+Math.round((s.minutes??0)*60000)}
}

// Build a new proposal from the performed work, leaving both history and the
// scheduled template intact. An old rating never becomes a new result.
export function repeatTemplate(source:Session):Template{
  return {...source.plan,id:uid(),days:[],exercises:source.lifts.flatMap(l=>{
    const sets=work(l)
    if(!sets.length)return []
    const {entries,...fields}=l
    const last=sets.at(-1)!
    return [{...fields,id:uid(),sets:sets.length,kg:last.kg,min:last.reps,max:Math.max(last.reps,l.max),
      warmup:entries.filter(e=>e.done&&e.warmup).length,short:undefined,quick:undefined}]
  })}
}
