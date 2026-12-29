import {estimate,working} from './analytics'
import {libraryId,localItems,normalize,rankQuery,relatedItems,type LibraryItem,type Movement,type Muscle} from './catalog'
import {iso,uid,type Data,type Equipment,type Exercise,type LiftSet,type Session,type Unit} from './model'
import {newExercise,periodAt,unitFields} from './planLogic'

type Usage = {
  session:Session
  set:LiftSet
  unit?:Unit
  best:number
  maxKg:number
  maxReps:number
}
export type ExerciseRow={
  item:LibraryItem
  history:Usage[]
  defaults?:Exercise
  last?:Usage
  favorite:boolean
}
export type Scope='Sve'|'Favoriti'|'Nedavno'|'Moje'
export interface Filters{
  scope:Scope
  search:string
  muscle?:Muscle
  secondary:boolean
  equipment?:Equipment
  movement?:Movement
}
export const initialFilters:Filters={scope:'Sve',search:'',secondary:false}
export function libraryRows(data:Data,today=iso()):ExerciseRow[]{
  const map=relatedItems(data)
  const favs=new Set(data.favorites)
  const rows=new Map<string,ExerciseRow>()
  for(const [id,item] of map)rows.set(id,{item,history:[],favorite:favs.has(id)})
  const sessions=data.sessions.filter(s=>s.endedAt!=null&&s.date<=today).sort((a,b)=>a.date.localeCompare(b.date)||a.startedAt-b.startedAt)
  for(const session of sessions){
    for(const lift of session.lifts){
      const row=rows.get(libraryId(lift))
      if(!row||row.item.equipment!==lift.equipment)continue
      for(const set of lift.entries){
        if(!working(set))continue
        let entry=row.last
        if(!entry||entry.session!==session||entry.unit!==lift.unit){
          entry={session,set,unit:lift.unit,best:0,maxKg:0,maxReps:0}
          row.history.push(entry)
          row.last=entry
        }
        entry.set=set
        entry.best=Math.max(entry.best,lift.unit?0:estimate(set.kg,set.reps)??0)
        entry.maxKg=Math.max(entry.maxKg,set.kg)
        entry.maxReps=Math.max(entry.maxReps,set.reps)
      }
    }
  }
  for(const row of rows.values()){
    const last=row.last
    if(!last)continue
    if(row.history.some(h=>h.unit!==last.unit))row.history=row.history.filter(h=>h.unit===last.unit)
    const source=last.session.lifts.findLast(l=>l.entries.includes(last.set))
    if(source){
      const {entries,...definition}=source
      row.defaults={...definition,kg:last.set.kg}
    }
  }
  for(const t of periodAt(data,today)?.templates??[])for(const e of t.exercises){
    const row=rows.get(libraryId(e))
    if(row&&row.item.equipment===e.equipment)row.defaults=e
  }
  return [...rows.values()]
}

export function asExercise(row:ExerciseRow,bar:number):Exercise{
  const {item,defaults}=row
  let base=defaults??newExercise(item.name,item.equipment)
  // A unit chosen in the library replaces the one from an older plan or workout.
  const unit=item.unit==='reps'?undefined:item.unit
  if(item.unit&&unit!==base.unit)base={...base,...unitFields(unit)}
  return {...base,sets:Math.min(50,base.sets),warmup:Math.min(20,base.warmup),id:uid(),catalogId:item.id,name:item.name,equipment:item.equipment,muscle:item.muscle??base.muscle,
    kg:!defaults&&item.equipment==='šipka'?bar:base.kg}
}
export function filterRows(rows:ExerciseRow[],f:Filters){
  const scoreOf=rankQuery(f.search)
  return rows.flatMap(row=>{
    const i=row.item
    if(f.scope==='Favoriti'&&!row.favorite||f.scope==='Nedavno'&&!row.last||
       f.scope==='Moje'&&localItems.has(i.id)||
       f.equipment&&i.equipment!==f.equipment||f.movement&&i.movement!==f.movement||
       f.muscle&&i.muscle!==f.muscle&&!(f.secondary&&i.secondary.includes(f.muscle)))return []
    const score=scoreOf(i)
    return score===-1?[]:[{row,score}]
  }).sort((a,b)=>{
    if(a.score!==b.score)return b.score-a.score
    if(f.scope==='Nedavno'){
      const x=a.row.last!.session,y=b.row.last!.session
      return y.date.localeCompare(x.date)||y.startedAt-x.startedAt
    }
    if(f.muscle&&f.secondary)return Number(b.row.item.muscle===f.muscle)-Number(a.row.item.muscle===f.muscle)
    return 0
  }).map(a=>a.row)
}

export function duplicate(items:LibraryItem[],draft:LibraryItem){
  const key=normalize(draft.name)
  return items.find(i=>i.id!==draft.id&&i.equipment===draft.equipment&&
    (normalize(i.name)===key||normalize(i.en)===key||i.id===libraryId({name:draft.name,equipment:draft.equipment})))
}
export function usageCount(data:Data,item:LibraryItem){
  return [...data.periods.flatMap(p=>p.templates.flatMap(t=>t.exercises)),
    ...data.sessions.flatMap(s=>[...s.lifts,...s.plan.exercises]),
    ...data.changes.flatMap(c=>c.template.exercises)].filter(e=>libraryId(e)===item.id).length
}
