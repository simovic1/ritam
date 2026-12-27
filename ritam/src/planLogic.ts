import {uid,weekday,exerciseKey,type Data,type Template,type Exercise,type Equipment,type Period,type Variant,type Session} from './model'
import {makeLift} from './workoutLogic'

export const blank = (name='Trening A'):Template=>({id:uid(),label:'A',kind:'snaga',name,days:[],exercises:[]})
export function newExercise(name:string,equipment:Equipment):Exercise {
  return {id:uid(),name,equipment,kg:equipment==='šipka'?20:0,rest:90,warmup:0,min:5,max:8,sets:3}
}
export const periodAt=(data:Data,date:string)=>data.periods.filter(p=>p.start<=date).sort((a,b)=>b.start.localeCompare(a.start))[0] as Period|undefined
export interface Slot { key:string; from:string; date:string; template:Template; skipped:boolean; session?:Session }
export function slots(data:Data,date:string):Slot[]{
  const todays=periodAt(data,date)?.templates.filter(t=>t.days.includes(weekday(date)))??[]
  const items:Slot[]=[]
  function append(t:Template,from:string,skipped=false){
    const key=t.id+'@'+from
    items.push({key,from,date,template:t,skipped,session:data.sessions.find(s=>s.scheduled===key)})
  }
  for(const t of todays)if(!data.changes.some(c=>c.from===date&&c.templateId===t.id))append(t,date)
  for(const c of data.changes)if(c.to===date||(!c.to&&c.from===date))append(c.template,c.from,!c.to)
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
export function prior(data:Data,s:Session,e:Exercise){
  const before=data.sessions.filter(o=>o.id!==s.id&&o.endedAt&&(o.date<s.date||o.date===s.date&&o.startedAt<s.startedAt))
    .sort((a,b)=>b.date.localeCompare(a.date)||b.startedAt-a.startedAt)
  for(const session of before){
    const match=session.lifts.find(l=>exerciseKey(l)===exerciseKey(e)&&work(l).length)
    if(match)return {session,match}
  }
}
export function work(l:Session['lifts'][number]){return l.entries.filter(r=>r.done&&!r.warmup)}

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
