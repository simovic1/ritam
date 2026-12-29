import { openDB, type DBSchema } from 'idb'
import { restoredClock, serializeBackup, validateChanges, validateClock, validateData, type Clock } from './backup'
import { type Data, type Profile } from './model'

interface StoredData {
  revision:number
  data:Data
  clock:Clock
}
interface RitamDatabase extends DBSchema {
  profiles:{ key:Profile; value:StoredData }
}
const pathPart=(name:string)=>name.replaceAll('~','~0').replaceAll('/','~1')
const object=(value:unknown):value is Record<string,unknown>=>!!value && typeof value==='object' && !Array.isArray(value)
const records=(array:unknown[]):array is {id:string}[]=>array.every(x=>object(x) && typeof x.id==='string')

export function modifiedAt(clock:Clock,...path:string[]){
  let t=clock.created,key=''
  for(const part of path){
    key+='/'+pathPart(part)
    t=Math.max(t,clock.fields[key]??0)
  }
  return t
}

// Keep only differences from the initial clock. An array's order is tracked
// separately so moving a lift does not count as a change to any of its sets.
export function updateClock(previous:StoredData|undefined,data:Data,now=Date.now()):Clock {
  const imported=restoredClock(data)
  if(imported) return imported
  if(!previous) return {created:now,updated:now,fields:{},deleted:{}}
  const clock={...previous.clock,fields:{...previous.clock.fields},deleted:{...previous.clock.deleted}}
  const time=Math.max(now,clock.updated+1)
  const mark=(path:string,removed=false)=>{
    clock.updated=time
    clock.fields[path]=time
    if(removed) clock.deleted[path]=time
    else delete clock.deleted[path]
  }
  function diff(before:unknown,after:unknown,path:string){
    if(before===after) return
    if(Array.isArray(before)&&Array.isArray(after)){
      if(records(before)&&records(after)){
        const oldItems=new Map(before.map(row=>[row.id,row]))
        if(before.length!==after.length||before.some((row,i)=>row.id!==after[i].id)) mark(path+'/@order')
        for(const row of after){
          const itemPath=path+'/'+pathPart(row.id)
          diff(oldItems.get(row.id),row,itemPath)
          oldItems.delete(row.id)
        }
        for(const id of oldItems.keys()) mark(path+'/'+pathPart(id),true)
      }else if(before.length!==after.length||before.some((n,i)=>n!==after[i])) mark(path)
    }else if(object(before)&&object(after)){
      for(const field of new Set([...Object.keys(before),...Object.keys(after)])){
        diff(before[field],after[field],path+'/'+pathPart(field))
      }
    }else mark(path,after===undefined)
  }
  diff(previous.data,data,'')
  return clock
}

function decode(raw:unknown):StoredData|undefined {
  if(raw===undefined) return
  if(object(raw)&&'data' in raw){
    if(!Number.isSafeInteger(raw.revision)||Number(raw.revision)<0) throw new Error('Zapis nema valjanu oznaku verzije.')
    return {revision:Number(raw.revision),data:validateData(raw.data),clock:validateClock(raw.clock)}
  }
  const data=validateData(raw)
  return {revision:0,data,clock:updateClock(undefined,data)}
}
export class StaleDataError extends Error {
  constructor(){super('Dnevnik je izmijenjen u drugoj kartici. Ponovno otvori dnevnik prije spremanja.')}
}
// validateChanges and updateClock use reference identity. Once a revision has
// been checked, a nested edit must create a new record before it can be saved.
const locked=new WeakSet<object>()
function lockSnapshot(value:unknown){
  if(!value||typeof value!=='object'||locked.has(value))return
  locked.add(value)
  Object.freeze(value)
  for(const field of Object.values(value))lockSnapshot(field)
}
export function createStorage(name='ritam-local'){
  const channel=name+'-events'
  const tab=crypto.getRandomValues(new Uint32Array(4)).join('-')
  const revision:Partial<Record<Profile,number>>={}
  // The last loaded or saved state shares unchanged rows with the app's data.
  const known:Partial<Record<Profile,StoredData>>={}
  let tail=Promise.resolve()
  let queued:{profile:Profile;data:Data;task:Promise<void>}|undefined
  function serial<T>(work:()=>Promise<T>){
    queued=undefined
    const result=tail.then(work).catch((error:unknown)=>{
      if(error instanceof DOMException){
        if(error.name==='QuotaExceededError') throw new Error('Nema dovoljno prostora za spremanje. Izvezi kopiju i oslobodi prostor na uređaju.')
        throw new Error('Lokalna pohrana nije dostupna. Provjeri postavke preglednika.')
      }
      throw error
    })
    tail=result.then(()=>{},()=>{})
    return result
  }
  async function connect(){
    if(typeof indexedDB==='undefined') throw new Error('Ovaj preglednik ne podržava lokalnu pohranu dnevnika.')
    return openDB<RitamDatabase>(name,1,{upgrade(db){db.createObjectStore('profiles')}})
  }
  function broadcast(){
    // Revision checks are authoritative even if channel access is disabled.
    try {return typeof BroadcastChannel==='undefined'?undefined:new BroadcastChannel(channel)}
    catch {return undefined}
  }
  function load(profile:Profile){
    return serial(async()=>{
      const db=await connect()
      try{
        const row=decode(await db.get('profiles',profile))
        if(row)lockSnapshot(row.data)
        revision[profile]=row?.revision??0
        known[profile]=row
        return row?.data??null
      }finally{db.close()}
    })
  }
  function save(profile:Profile,data:Data){
    // Rapid taps replace a save that is still waiting. A restored copy keeps
    // its own save because its original timestamps must be written first.
    if(queued?.profile===profile&&!restoredClock(queued.data)&&!restoredClock(data)){
      queued.data=data
      return queued.task
    }
    const job={profile,data,task:Promise.resolve()}
    job.task=serial(async()=>{
      if(queued===job) queued=undefined
      const {data}=job
      const base=known[profile]
      const clean=validateChanges(data,base?.data)
      lockSnapshot(data)
      const db=await connect()
      try{
        // Both the revision check and the write run in one transaction. A
        // failing import, stale tab, or quota error cannot overwrite a profile.
        const tx=db.transaction('profiles','readwrite')
        const raw=await tx.store.get(profile)
        const current=object(raw)&&'data' in raw?raw.revision:0
        if(current!==(revision[profile]??0)) throw new StaleDataError()
        const prior=raw!==undefined&&base?.revision===current?base:decode(raw)
        const next=(prior?.revision??0)+1
        const clock=updateClock(prior,data)
        const put=tx.store.put({data:clean,clock,revision:next},profile)
        await Promise.all([put,tx.done])
        revision[profile]=next
        known[profile]={data,clock,revision:next}
      }finally{db.close()}
      const bc=broadcast()
      bc?.postMessage({profile,tab})
      bc?.close()
    })
    queued=job
    return job.task
  }
  function watch(profile:Profile,notify:()=>void){
    const bc=broadcast()
    if(!bc) return ()=>{}
    bc.onmessage=({data})=>{if(data?.profile===profile&&data.tab!==tab) notify()}
    return ()=>bc.close()
  }
  function exportFile(profile:Profile,data:Data){
    return serial(async()=>{
      const db=await connect()
      try{
        const prior=decode(await db.get('profiles',profile))
        return serializeBackup(data,profile,updateClock(prior,data))
      }finally{db.close()}
    })
  }
  return {load,save,watch,exportFile}
}
export const {load,save,watch,exportFile}=createStorage()
