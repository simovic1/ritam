import items from './catalog.json'
import type {Data, Equipment, Exercise} from './model'

export const muscles=['Prsa','Ramena','Biceps','Triceps','Podlaktice','Trbuh','Kosi trbušni','Kvadricepsi','Primicači','Listovi','Trapez','Gornja leđa','Široki leđni','Donja leđa','Gluteusi','Stražnja loža'] as const
export type Muscle=typeof muscles[number]
export const movements=['Potisak','Povlačenje','Čučanj','Pregib u kuku','Iskorak','Izolacija','Stabilizacija','Rotacija'] as const
export type Movement=typeof movements[number]
export const equipment:Equipment[]=['šipka','bučice','sprava','vlastita težina','ostalo']

export interface LibraryItem {
  id:string
  name:string
  en:string
  aliases:string[]
  equipment:Equipment
  muscle?:Muscle
  secondary:Muscle[]
  movement?:Movement
  source?:string
  attribution?:string
  license?:string
}
export const catalog=items as LibraryItem[]
export const localItems=new Map(catalog.map(i=>[i.id,i]))
export const normalize=(text:string)=>text.toLocaleLowerCase('hr').normalize('NFD')
  .replace(/\p{M}/gu,'').replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ').trim()
const exact=(s:string)=>s.toLocaleLowerCase('hr').trim().replace(/\s+/g,' ')
const oldKey=(s:string,e:Equipment)=>normalize(s)+'|'+e

// The original names and English equivalents outrank search aliases. A collision
// is not evidence that two historical exercises were the same movement.
const names=new Map<string,string|null>()
const aliases=new Map<string,string|null>()
function index(map:Map<string,string|null>,s:string,item:LibraryItem){
  const k=oldKey(s,item.equipment)
  map.set(k,map.has(k)&&map.get(k)!==item.id?null:item.id)
}
for(const item of catalog){
  index(names,item.name,item)
  index(names,item.en,item)
  item.aliases.forEach(s=>index(aliases,s,item))
}
type Reference=Pick<Exercise,'name'|'equipment'|'catalogId'>
export function libraryId(e:Reference){
  if(e.catalogId)return e.catalogId
  const k=oldKey(e.name,e.equipment)
  const known=names.has(k)?names.get(k):aliases.get(k)
  return known??'legacy:'+exact(e.name)+'|'+e.equipment
}
export const itemKey=(i:LibraryItem)=>i.id+'|'+i.equipment

const terms: Record<Muscle,string>={
 'Prsa':'chest pectoral pecs grudi','Ramena':'shoulders delts deltoids','Biceps':'biceps ruke arms','Triceps':'triceps ruke arms',
 'Podlaktice':'forearms grip hvat ruke','Trbuh':'abs core abdomen','Kosi trbušni':'obliques core abs trbuh',
 'Kvadricepsi':'quads quadriceps prednja loža noge legs','Primicači':'adductors unutarnja bedra noge legs',
 'Listovi':'calves calf noge legs','Trapez':'traps trapezius leđa back','Gornja leđa':'upper back rhomboids',
 'Široki leđni':'latissimus lats leđa back','Donja leđa':'lower back erectors',
 'Gluteusi':'glutes gluteus stražnjica noge legs','Stražnja loža':'hamstrings zadnja loža noge legs'
}
const gearTerms:Record<Equipment,string>={'šipka':'barbell bb','bučice':'dumbbell dumbbells db','vlastita težina':'bodyweight bez opreme','sprava':'machine mašina','ostalo':''}
const motion:Record<Movement,string>={'Potisak':'push press','Povlačenje':'pull','Čučanj':'squat','Pregib u kuku':'hip hinge','Iskorak':'lunge','Izolacija':'isolation','Stabilizacija':'stability','Rotacija':'rotation'}
export function searchTerms(item:LibraryItem){
  const base=localItems.get(item.id)
  return normalize([item.name,item.en,...item.aliases,base?.name,base?.en,...(base?.aliases??[]),
    item.equipment,gearTerms[item.equipment],item.movement,item.movement&&motion[item.movement],
    item.muscle,item.muscle&&terms[item.muscle]].filter(Boolean).join(' '))
}
// Fold everyday search variants here, never when identifying old records.
const searchVariants=new Map(Object.entries({
  cucnjevi:'cucanj',cucnjeva:'cucanj',squats:'squat',deadlifts:'deadlift',
  pushup:'push up',pushups:'push up',pullup:'pull up',pullups:'pull up',chinups:'chin up',
  benchpress:'bench press',sklekovi:'sklek',zgibovi:'zgib',ledja:'leda',ledjni:'ledni',
  girja:'kettlebell',girje:'kettlebell',guma:'band',gume:'band',bucica:'bucice',
  sipkom:'sipka',bucicama:'bucice',sprave:'sprava'
}))
const wholeWord=new Set(['bb','db','kb','dl','lat','rdl','ohp'])
const searchIndex=new WeakMap<LibraryItem,{fields:string[];match:string}>()
export function rankQuery(query:string){
  const raw=normalize(query)
  if(!raw)return ()=>0
  const words=raw.split(' ').map(word=>searchVariants.get(word)??word)
  const q=words.join(' ')
  const tokens=words.map(word=>wholeWord.has(word)?' '+word+' ':word)
  return (item:LibraryItem)=>{
    let indexed=searchIndex.get(item)
    if(!indexed){
      indexed={fields:[item.name,item.en,...item.aliases].map(normalize),match:' '+searchTerms(item)+' '}
      searchIndex.set(item,indexed)
    }
    const {fields,match}=indexed
    if(fields.includes(raw)||fields.includes(q))return 4
    if(!tokens.every(token=>match.includes(token)))return -1
    if(fields.some(t=>t.startsWith(q)))return 3
    return fields.some(s=>s.includes(q))?2:1
  }
}
export const rank=(item:LibraryItem,query:string)=>rankQuery(query)(item)
export function relatedItems(data:Data){
  const map=new Map(localItems)
  data.library.forEach(i=>map.set(i.id,i))
  function read(e:Exercise){
    const id=libraryId(e)
    if(map.has(id))return
    const muscle=muscles.find(m=>normalize(m)===normalize(e.muscle??''))
    map.set(id,{id,name:e.name,en:'',equipment:e.equipment,aliases:[],muscle,secondary:[]})
  }
  for(const period of data.periods)for(const template of period.templates)template.exercises.forEach(read)
  for(const s of data.sessions)s.lifts.forEach(read)
  for(const c of data.changes)c.template.exercises.forEach(read)
  return map
}
export function updateItem(data:Data,item:LibraryItem):Data {
  return {...data,library:[...data.library.filter(x=>x.id!==item.id),item]}
}
export function toggleFavorite(data:Data,item:LibraryItem):Data{
  const adding=!data.favorites.includes(item.id)
  // Even an old user exercise referenced by a single workout remains usable
  // if that workout is subsequently deleted.
  const next=adding&&!localItems.has(item.id)&&!data.library.some(i=>i.id===item.id)?updateItem(data,item):data
  return {...next,favorites:adding?[...data.favorites,item.id]:data.favorites.filter(id=>id!==item.id)}
}
