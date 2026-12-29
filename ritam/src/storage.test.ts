import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { emptyData, type Data } from './model'
import { inspectFile } from './backup'
import { createStorage, StaleDataError, updateClock, modifiedAt } from './storage'

const journal=():Data=>({
  ...emptyData(),
  measurements:[{id:'m1',date:'2025-01-03',mass:80,waist:91},{id:'m2',date:'2025-01-04',mass:79.4}],
  sessions:[{
    id:'s1',date:'2025-01-03',startedAt:1735916400000,timezone:'Europe/Zagreb',current:0,
    variant:'Cijeli',restUntil:1735916500000,
    plan:{id:'t1',name:'Trening A',label:'A',kind:'snaga',exercises:[],days:[5]},
    lifts:[{id:'l1',name:'Čučanj',equipment:'šipka',sets:2,min:5,max:7,kg:80,warmup:0,rest:90,
      entries:[{id:'e1',done:true,kg:82.5,reps:5,warmup:false},{id:'e2',done:false,kg:80,reps:5,warmup:false}]}],
  }],
})

describe('lokalna pohrana',()=>{
  it('ne dopušta naknadnu promjenu već provjerene serije bez novog zapisa',async()=>{
    const store=createStorage(crypto.randomUUID())
    await store.save('personal',journal())
    const saved=(await store.load('personal'))!
    const entry=saved.sessions[0].lifts[0].entries[0]
    expect(()=>{entry.reps=-1}).toThrow(TypeError)
    await store.save('personal',{...saved,measurements:[{id:'m3',date:'2025-01-05',steps:0}]})
    const after=(await store.load('personal'))!
    expect(after.sessions[0].lifts[0].entries[0].reps).toBe(5)
    expect(after.measurements[0].steps).toBe(0)
  })
  it('ponovno otvara aktivnu sesiju i odmor, odvojeno od primjera',async()=>{
    const name=crypto.randomUUID(),store=createStorage(name)
    const data=journal()
    expect(await store.load('personal')).toBeNull()
    await store.save('personal',data)
    expect(await store.load('demo')).toBeNull()
    await store.save('demo',emptyData())
    const next=createStorage(name)
    expect(await next.load('personal')).toEqual(data)
    expect(await next.load('demo')).toEqual(emptyData())
  })
  it('serijalizira brze unose i odbija zastarjelu karticu',async()=>{
    const name=crypto.randomUUID(),a=createStorage(name),b=createStorage(name)
    await b.load('personal')
    const final=journal()
    await Promise.all([a.save('personal',emptyData()),a.save('personal',final)])
    await expect(b.save('personal',emptyData())).rejects.toBeInstanceOf(StaleDataError)
    expect(await b.load('personal')).toEqual(final)
    await b.save('personal',emptyData())
    expect(await a.load('personal')).toEqual(emptyData())
  })
  it('spaja brze izmjene i sprema zadnje stanje bez ponovne provjere starih zapisa',async()=>{
    const name=crypto.randomUUID(),store=createStorage(name)
    await store.save('personal',journal())
    let data=(await store.load('personal'))!
    const saves:Promise<void>[]=[]
    for(let mass=81;mass<=90;mass++){
      data={...data,measurements:data.measurements.map(m=>m.id==='m2'?{...m,mass}:m)}
      saves.push(store.save('personal',data))
    }
    expect(new Set(saves).size).toBe(1)
    await Promise.all(saves)
    expect(await createStorage(name).load('personal')).toEqual(data)
    const copy=JSON.parse(await store.exportFile('personal',data))
    expect(Object.keys(copy.clock.fields)).toEqual(['/measurements/m2/mass'])
  })
  it('kod djelomične provjere i dalje odbija neispravne i dvostruke zapise',async()=>{
    const store=createStorage(crypto.randomUUID()),data=journal()
    await store.save('personal',data)
    const [m]=data.measurements,[s]=data.sessions
    for(const bad of [
      {...data,measurements:[...data.measurements,{...m,id:'m3'}]},
      {...data,measurements:[...data.measurements,m]},
      {...data,measurements:[{...m,mass:-1},data.measurements[1]]},
      {...data,sessions:[s,{...s,id:'s2'}]},
      {...data,sessions:[{...s,current:4}]},
    ])await expect(store.save('personal',bad)).rejects.toThrow('nije valjan')
    expect(await store.load('personal')).toEqual(data)
  })
  it('ne dira postojeće podatke nakon pogreške pri spremanju',async()=>{
    const store=createStorage(crypto.randomUUID())
    const original=journal()
    await store.save('personal',original)
    const bad=journal()
    bad.measurements[0].date='2025-02-31'
    await expect(store.save('personal',bad)).rejects.toThrow()
    expect(await store.load('personal')).toEqual(original)
  })
  it('vremena ovise o ID-u, a pomicanje ne mijenja podatak o seriji',()=>{
    const original=journal()
    const t0=updateClock(undefined,original,100)
    const changed=journal()
    changed.sessions[0].lifts[0].entries[0].reps=6
    changed.measurements[0].mass=79.6
    changed.measurements.reverse()
    const t1=updateClock({data:original,clock:t0,revision:1},changed,200)
    expect(t1.fields).toEqual({
      '/sessions/s1/lifts/l1/entries/e1/reps':200,
      '/measurements/m1/mass':200,'/measurements/@order':200,
    })
    const later=structuredClone(changed)
    later.measurements.shift()
    const t2=updateClock({data:changed,clock:t1,revision:2},later,300)
    expect(t2.deleted['/measurements/m2']).toBe(300)
    expect(t2.fields['/measurements/m1/mass']).toBe(200)
    expect(modifiedAt(t2,'measurements','m1','mass')).toBe(200)
    expect(modifiedAt(t2,'measurements','m1','waist')).toBe(100)
    const t3=updateClock({data:later,clock:t2,revision:3},changed,400)
    expect(t3.deleted['/measurements/m2']).toBeUndefined()
    expect(modifiedAt(t3,'measurements','m2','mass')).toBe(400)
    expect(t0.fields).toEqual({})
  })
  it('vraća kopiju s izvornim vremenima izmjena i nacrtom',async()=>{
    const a=createStorage(crypto.randomUUID()), b=createStorage(crypto.randomUUID())
    const data=journal()
    await a.save('personal',emptyData())
    await a.save('personal',data)
    const saved=await a.exportFile('personal',data)
    const preview=inspectFile(saved,emptyData(),'personal','restore')
    await b.save('personal',preview.data)
    expect(await b.load('personal')).toEqual(data)
    const copy=JSON.parse(await b.exportFile('personal',data))
    expect(copy.clock).toEqual(JSON.parse(saved).clock)
    const repeated=inspectFile(saved,data,'personal','restore')
    expect(repeated.duplicates).toBe(3)
    expect(repeated.added).toBe(0)
    expect(repeated.data).toEqual(data)
  })
})
