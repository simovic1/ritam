import { z } from 'zod'
import {muscles,movements,localItems,libraryId} from './catalog'
import { emptyData, mealKinds, type Data, type Equipment, type Lift, type LiftSet, type Measurement, type Profile, type Session, type Template } from './model'

// Standalone installs use a restrictive content security policy.
z.config({jitless:true})
const id = z.string().min(1)
const count = z.number().int().nonnegative()
const kg = z.number().nonnegative()
const goal = z.number().positive().optional()
const note = z.string().optional()
const rpe = z.number().min(1).max(10).optional()
const date = z.iso.date()
const distinct = <T>(items:T[], key:(item:T)=>unknown) => new Set(items.map(key)).size === items.length
const uniqueIds = <T extends {id:string}>(items:T[]) => distinct(items,item=>item.id)
const equipment = z.enum(['šipka','bučice','sprava','vlastita težina','ostalo'])
const dayNumbers = z.array(z.number().int().min(1).max(7)).refine(days=>new Set(days).size===days.length)

const exercise = z.strictObject({
  id, catalogId:id.optional(), name:z.string(), equipment, unit:z.enum(['m','s']).optional(), sets:count, min:count, max:count, kg, rpe,
  rest:count, warmup:count, short:count.optional(), quick:count.optional(),
  note, muscle:note, main:z.boolean().optional(), superset:note,
})
const template = z.strictObject({
  id, name:z.string(), label:z.string(), kind:z.enum(['snaga','kardio','BJJ','šetnja']),
  days:dayNumbers, exercises:z.array(exercise).refine(uniqueIds), before:note, after:note, instructions:note,
})
const period = z.strictObject({id, name:z.string(), start:date, templates:z.array(template).refine(uniqueIds)})
const periods = z.array(period).refine(uniqueIds).refine(rows=>distinct(rows,row=>row.start))
const entry = z.strictObject({id,kg,reps:count,rpe,warmup:z.boolean(),done:z.boolean(),skipped:z.boolean().optional(),touched:z.boolean().optional()})
  .refine(e=>!e.done || (e.reps>0&&!e.skipped))
const lift = exercise.extend({entries:z.array(entry).refine(uniqueIds)})
const session = z.strictObject({
  id, date, startedAt:count, timezone:z.string(), endedAt:count.optional(),
  minutes:z.number().nonnegative().optional(), effort:rpe, note, variant:z.enum(['Cijeli','Skraćeni','10 min']),
  plan:template, scheduled:note, lifts:z.array(lift).refine(uniqueIds), current:count, restUntil:count.optional(), activeAt:count.optional(), source:note,
}).refine(s=>s.endedAt!==undefined||s.plan.kind!=='snaga'||s.current<s.lifts.length)
const measurement = z.strictObject({
  steps:count.max(999999).optional(),
  id, date, mass:goal, waist:goal, sleep:z.number().min(0).max(24).optional(),
  pulse:goal, wakes:count.optional(), pain:z.number().min(0).max(10).optional(),
  ongoing:z.boolean().optional(), rested:z.boolean().optional(), illness:z.boolean().optional(), source:note,
})
const kcal = count.max(99999)
const protein = z.number().nonnegative().max(9999).refine(n=>Number.isInteger(n*10))
const meal = z.strictObject({
  id, kind:z.enum(mealKinds), name:z.string().max(80).optional(), kcal, protein:protein.optional(),
})
const foodDay = z.strictObject({
  id:date, meals:z.array(meal).min(1).refine(uniqueIds), complete:z.boolean(),
})
const change = z.strictObject({id,templateId:id,from:date,to:date.optional(),template})
export const plateSizes = [25,20,15,10,5,2.5,1.25]
const settings = z.strictObject({
  theme:z.enum(['auto','light','dark']), bar:z.number().positive(), step:z.number().positive(),
  pairs:z.record(z.string().refine(key=>plateSizes.some(p=>String(p)===key)),count.max(99)),
  rest:z.boolean(), restSignal:z.boolean().optional(), awake:z.boolean().optional(), massGoal:goal, waistGoal:goal,
  stepGoal:count.positive().max(999999).optional(), kcalGoal:kcal.positive().optional(), proteinGoal:protein.positive().optional(),
})
const item=z.strictObject({
  id,name:z.string().trim().min(1),en:z.string(),aliases:z.array(z.string()),equipment,
  muscle:z.enum(muscles).optional(),secondary:z.array(z.enum(muscles)),movement:z.enum(movements).optional(),unit:z.enum(['reps','m','s']).optional(),
  source:z.string().regex(/^https:\/\/wger\.de\/api\/v2\/exerciseinfo\/\d+\/$/).optional(),attribution:note,license:note
}).refine(row=>!localItems.has(row.id)||localItems.get(row.id)?.equipment===row.equipment)
const library=z.array(item).refine(uniqueIds)
const schema = z.strictObject({
  version:z.literal(1), periods, settings,
  library:library.default([]), favorites:z.array(id).refine(ids=>new Set(ids).size===ids.length).default([]),
  sessions:z.array(session).refine(uniqueIds).refine(rows=>rows.filter(r=>r.endedAt===undefined).length<=1),
  measurements:z.array(measurement).refine(uniqueIds).refine(rows=>distinct(rows,r=>r.date)),
  nutrition:z.array(foodDay).refine(uniqueIds).default([]),
  changes:z.array(change).refine(uniqueIds),
})

// Field paths use stable entity IDs. A new object's timestamp applies to all its
// descendants until a more specific field is edited.
const timestamps = z.record(z.string().startsWith('/'),count)
const clockSchema = z.strictObject({created:count, updated:count, fields:timestamps, deleted:timestamps})
export type Clock = z.infer<typeof clockSchema>
const backupSchema = z.strictObject({
  format:z.literal('Ritam'), version:z.literal(1), profile:z.enum(['personal','demo']),
  exportedAt:z.iso.datetime(), data:schema, clock:clockSchema,
})
const restored = new WeakMap<Data, Clock>()
export const restoredClock = (data:Data) => restored.get(data)

const object = (o:unknown):o is Record<string,unknown> => !!o && typeof o==='object' && !Array.isArray(o)
export function validateData(raw:unknown):Data {
  // Early snapshots predate one-off schedule changes and the rest timer setting.
  if(object(raw) && raw.version===0 && object(raw.settings)){
    raw={...raw,version:1,changes:raw.changes??[],settings:{...emptyData().settings,...raw.settings}}
  }
  const parsed=schema.safeParse(raw)
  if(!parsed.success){
    const path=parsed.error.issues[0]?.path?.join('.') || 'format'
    throw new Error('Zapis nije valjan ('+path+'). Podaci su ostali nepromijenjeni.')
  }
  return parsed.data
}
// App data is immutable. Rows shared with an already validated diary only need
// the list-wide checks, so saving one set doesn't re-read years of history.
export function validateChanges(data:Data,valid?:Data):Data {
  if(!valid) return validateData(data)
  const changed=<T extends object>(rows:T[],known:T[])=>{
    if(rows===known)return []
    const old=new Set(known)
    return rows.filter(row=>!old.has(row))
  }
  const sessions=changed(data.sessions,valid.sessions)
  const measurements=changed(data.measurements,valid.measurements)
  const nutrition=changed(data.nutrition,valid.nutrition)
  const parsed=validateData({...data,sessions,measurements,nutrition})
  const fail=(path:string)=>{throw new Error('Zapis nije valjan ('+path+'). Podaci su ostali nepromijenjeni.')}
  if(data.sessions!==valid.sessions&&(!uniqueIds(data.sessions)||data.sessions.filter(s=>s.endedAt===undefined).length>1))fail('sessions')
  if(data.measurements!==valid.measurements&&(!uniqueIds(data.measurements)||!distinct(data.measurements,m=>m.date)))fail('measurements')
  if(data.nutrition!==valid.nutrition&&!uniqueIds(data.nutrition))fail('nutrition')
  const merge=<T extends object>(rows:T[],fresh:T[],clean:T[])=>{
    if(!fresh.length)return rows
    const replaced=new Map(fresh.map((row,i)=>[row,clean[i]]))
    return rows.map(row=>replaced.get(row)??row)
  }
  return {...parsed,sessions:merge(data.sessions,sessions,parsed.sessions),
    measurements:merge(data.measurements,measurements,parsed.measurements),
    nutrition:merge(data.nutrition,nutrition,parsed.nutrition)}
}
export function validateClock(raw:unknown):Clock {
  const result=clockSchema.safeParse(raw)
  if(!result.success) throw new Error('Nedostaju podaci o vremenu izmjena.')
  return result.data
}
export function serializeBackup(data:Data,profile:Profile,clock:Clock){
  return JSON.stringify({format:'Ritam',version:1,profile,exportedAt:new Date().toISOString(),
    data:validateData(data),clock:validateClock(clock)},null,2)
}
export function serializePlan(data:Data){
  const ids=new Set(data.periods.flatMap(p=>p.templates.flatMap(t=>t.exercises.map(libraryId))))
  return JSON.stringify({periods:periods.parse(data.periods),library:library.parse(data.library.filter(i=>ids.has(i.id)))},null,2)
}

export interface Preview {
  mode:'restore'|'legacy'|'plan'
  data:Data
  added:number
  updated:number
  duplicates:number
  ignored:number
  removed:number
  warnings:string[]
}
function preview(mode:Preview['mode'],data:Data):Preview {
  return {mode,data,added:0,updated:0,duplicates:0,ignored:0,removed:0,warnings:[]}
}
function compare<T extends {id:string}>(before:T[],after:T[],out:Preview){
  const byId=new Map(before.map(row=>[row.id,row]))
  for(const row of after){
    const old=byId.get(row.id)
    if(!old) out.added++
    else if(JSON.stringify(old)===JSON.stringify(row)) out.duplicates++
    else out.updated++
    byId.delete(row.id)
  }
  out.removed+=byId.size
}
function restore(raw:unknown,current:Data,profile:Profile):Preview {
  const parsed=backupSchema.safeParse(raw)
  if(!parsed.success) throw new Error('Kopija je oštećena, nepotpuna ili ima nepodržanu verziju.')
  if(parsed.data.profile!==profile) throw new Error(parsed.data.profile==='demo'
    ? 'Ova kopija pripada primjeru. Otvori primjer za njezin uvoz.'
    : 'Za povrat osobne kopije prijeđi na osobni dnevnik.')
  const baseline=validateData(current)
  const {data,clock}=parsed.data
  const out=preview('restore',data)
  compare(baseline.periods,data.periods,out)
  compare(baseline.changes,data.changes,out)
  compare(baseline.sessions,data.sessions,out)
  compare(baseline.measurements,data.measurements,out)
  compare(baseline.nutrition,data.nutrition,out)
  compare(baseline.library,data.library,out)
  if(JSON.stringify(baseline.favorites)!==JSON.stringify(data.favorites))out.updated++
  if(JSON.stringify(baseline.settings)!==JSON.stringify(data.settings)) out.updated++
  if(baseline.sessions.some(s=>!s.endedAt)) out.warnings.push('Kopija će zamijeniti i trenutačni trening u tijeku.')
  restored.set(data,clock)
  return out
}
function importPlan(raw:unknown,current:Data):Preview {
  const result=periods.safeParse(object(raw)&&'periods' in raw ? raw.periods : Array.isArray(raw)?raw:[raw])
  if(!result.success || !result.data.length) throw new Error('Za plan odaberi JSON s razdobljima i predlošcima iz Ritma.')
  const defs=library.safeParse(object(raw)&&'library' in raw?raw.library:[])
  if(!defs.success)throw new Error('Provjeri podatke o vježbama u planu.')
  const out=preview('plan',{...current,periods:[...current.periods],library:[...current.library]})
  for(const p of result.data){
    if(current.periods.some(old=>old.id===p.id||old.start===p.start)){
      out.duplicates++
      out.warnings.push('Preskočeno razdoblje s istim identifikatorom ili datumom početka ('+p.start+').')
    }else{
      out.data.periods.push(p)
      const ids=new Set(p.templates.flatMap(t=>t.exercises.map(libraryId)))
      for(const row of defs.data)if(ids.has(row.id)&&!out.data.library.some(i=>i.id===row.id))out.data.library.push(row)
      out.added++
    }
  }
  return out
}
const text=(value:unknown)=>typeof value==='string'?value.trim():''
function number(value:unknown){
  if(typeof value==='number' && Number.isFinite(value)) return value
  const s=text(value)
  return /^\d+(?:[.,]\d+)?$/.test(s)?Number(s.replace(',','.')):undefined
}
function readSet(raw:unknown,warmup:boolean,id:string):LiftSet|undefined {
  let weight:number|undefined,reps:number|undefined,effort:number|undefined
  if(object(raw)){
    weight=number(raw.kg??raw.kilaza_kg??raw.tezina_kg??raw.opterecenje_kg)
    reps=number(raw.ponavljanja??raw.reps??raw.broj_ponavljanja)
    effort=number(raw.rpe??raw.RPE)
  }else if(typeof raw==='string'){
    const match=raw.match(/^\s*(\d+(?:[.,]\d+)?)\s*kg\s*[x×]\s*(\d+)\s*(?:@\s*(\d+(?:[.,]\d+)?))?\s*$/i)
    if(match){ weight=number(match[1]); reps=number(match[2]); effort=number(match[3]) }
  }
  if(weight===undefined||weight<0||!reps||!Number.isInteger(reps)||reps<1) return
  return {id,kg:weight,reps,warmup,done:true,rpe:effort && effort>=1 && effort<=10 ? effort:undefined}
}
function readLifts(raw:Record<string,unknown>,out:Preview,base:string){
  const lifts:Lift[]=[]
  const items=Array.isArray(raw.vjezbe) ? [...raw.vjezbe] : []
  if(!items.length && object(raw.cucanj)) items.push({...raw.cucanj,vjezba:'Čučanj'})
  for(const [index,item] of items.entries()){
    if(!object(item)||!text(item.vjezba??item.naziv)){out.ignored++; continue}
    const id=base+'-v'+index
    const entries:LiftSet[]=[]
    for(const key of ['pripremne_serije','radne_serije']){
      const sets=item[key]
      if(!Array.isArray(sets)) continue
      for(const row of sets){
        const set=readSet(row,key==='pripremne_serije',id+'-s'+entries.length)
        if(set) entries.push(set)
        else out.ignored++
      }
    }
    if(!entries.length){out.ignored++;continue}
    const work=entries.filter(s=>!s.warmup)
    const equipmentName:Equipment=equipment.safeParse(text(item.oprema).toLowerCase()).data??'ostalo'
    const sample=work[0]??entries[0]
    lifts.push({id,name:text(item.vjezba??item.naziv),equipment:equipmentName,sets:work.length,
      min:sample.reps,max:sample.reps,kg:sample.kg,rest:0,warmup:entries.length-work.length,entries})
  }
  return lifts
}
function readSession(raw:Record<string,unknown>,day:string,name:string,out:Preview,source:string){
  const start=text(raw.pocetak_hevy).match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  const time=start&&Number(start[1])<24&&Number(start[2])<60 ? start[1].padStart(2,'0')+':'+start[2] : ''
  const startedAt=new Date(day+'T'+(time||'00:00')+':00').getTime()
  const key=name.toLocaleLowerCase('hr').replace(/\s+/g,' ')
  const id='uvoz-'+day+'-'+key+'-'+time
  if(out.data.sessions.some(s=>s.id===id || (s.date===day && s.plan.name.trim().toLocaleLowerCase('hr')===key
    && (!time || !s.id.startsWith('uvoz-') || s.id.endsWith('-'))))){
    out.duplicates++
    out.warnings.push(day+' · '+name+' već postoji. Preskočen je mogući duplikat.')
    return
  }
  const lifts=readLifts(raw,out,id)
  const archived=number(raw.trajanje_hevy_min)
  const minutes=number(raw.ukupno_trajanje_min)??archived
  const notes=[text(raw.napomena),text(raw.dojam_nakon_treninga),text(raw.napomena_trajanje)]
  if(!time) notes.push(text(raw.pocetak_hevy)?'Početak iz izvornog zapisa '+text(raw.pocetak_hevy)+'.':'Vrijeme početka nije zabilježeno.')
  if(minutes===undefined) notes.push('Trajanje nije zabilježeno.')
  if(archived!==undefined && minutes!==archived) notes.push('Trajanje iz Hevyja '+archived+' min.')
  if(!lifts.length){
    notes.push('Nema pojedinačnih serija za izračun snage i volumena.')
    out.warnings.push(day+' · '+name+' ima samo sažetak. Neće se dodati točke na graf snage.')
  }
  const volume=number(raw.volumen_radnih_serija_kg??raw.volumen_radnih_serija_kg_po_hevyju)
  if(volume!==undefined) notes.push('Volumen iz izvornog zapisa '+volume+' kg.')
  const plan:Template={id:id+'-plan',name,label:name,kind:z.enum(['snaga','kardio','BJJ','šetnja']).safeParse(raw.vrsta).data??'snaga',
    days:[],exercises:lifts.map(({entries:_,...e})=>e)}
  const record:Session={id,source,date:day,startedAt,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,
    endedAt:startedAt+(minutes??0)*60000,minutes,effort:number(raw.napor_cijelog_treninga_1_10),note:notes.filter(Boolean).join(' '),
    variant:'Cijeli',plan,lifts,current:0}
  out.data.sessions.push(record)
  out.added++
}
function legacy(raw:unknown,current:Data):Preview {
  const out=preview('legacy',{...current,sessions:[...current.sessions],measurements:[...current.measurements]})
  const rows=Array.isArray(raw)?raw:[raw]
  for(const item of rows){
    if(!object(item)||!date.safeParse(item.datum).success||item.treninzi!==undefined||item.treninzi_odradeni!==undefined){
      out.ignored++;continue
    }
    const day=text(item.datum),name=text(item.trening)
    const source=text(item.izvor)||'Stariji dnevnik'
    const m:Measurement={date:day,id:'uvoz-'+day,source,mass:number(item.jutarnja_masa_kg??item.masa_kg),
      sleep:number(item.san_sati),pulse:number(item.puls_u_mirovanju),waist:number(item.struk_cm)}
    const steps=number(item.koraci??item.dnevni_koraci)
    if(steps!==undefined)m.steps=steps
    if([m.mass,m.sleep,m.pulse,m.waist,m.steps].some(x=>x!==undefined)){
      if(out.data.measurements.some(measure=>measure.date===day||measure.id===m.id)) out.duplicates++
      else {out.data.measurements.push(m);out.added++}
    }else if(!name) out.ignored++
    if(name) readSession(item,day,name,out,source)
  }
  if(!out.added&&!out.duplicates) throw new Error('Nema prepoznatih dnevnih zapisa. Uvezi trening ili mjerenje s datumom, bez tjednih osvrta.')
  if(out.ignored) out.warnings.push('Nepotpune serije, tjedni osvrti i nepoznati zapisi ostaju izvan uvoza.')
  if(out.data.sessions.slice(current.sessions.length).some(s=>s.lifts.some(l=>l.equipment==='ostalo'))){
    out.warnings.push('Oprema bez prepoznatog naziva vodi se kao „ostalo”. Provjeri uvezene vježbe u povijesti.')
  }
  out.data=validateData(out.data)
  return out
}
export function inspectFile(contents:string,current:Data,profile:Profile,mode:Preview['mode']):Preview {
  let raw:unknown
  try {raw=JSON.parse(contents.replace(/^\uFEFF/,''))}
  catch {throw new Error('Datoteka nije ispravan JSON. Postojeći podaci su sačuvani.')}
  if(mode==='restore') return restore(raw,current,profile)
  if(object(raw)&&raw.format==='Ritam') throw new Error('Ovo je sigurnosna kopija. Odaberi „Vrati kopiju”.')
  if(mode==='plan') return importPlan(raw,current)
  return legacy(raw,current)
}
