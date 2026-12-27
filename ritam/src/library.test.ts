import {describe,expect,it} from 'vitest'
import {catalog,equipment,libraryId,localItems,movements,muscles,normalize,rank,toggleFavorite,updateItem,type LibraryItem} from './catalog'
import {asExercise,duplicate,filterRows,initialFilters,libraryRows,usageCount} from './libraryLogic'
import {emptyData,exerciseKey,type Data} from './model'
import {blank,newExercise,prior,startSession} from './planLogic'
import {inspectFile,serializeBackup,serializePlan,validateData} from './backup'
import {strengthTrend} from './analytics'

const today='2026-01-15'
const bench=localItems.get('barbell-bench-press')!
const squat=localItems.get('barbell-back-squat')!
const custom:LibraryItem={...bench,id:'mine-123',name:'Moja klupa',en:'My bench',aliases:['Bench A']}
const originalRows=libraryRows(emptyData(),today)
const results=(search:string)=>filterRows(originalRows,{...initialFilters,search}).map(r=>r.item)
const asLift=(item:LibraryItem)=>asExercise({item,history:[],favorite:false},15)

describe('Lokalna biblioteka',()=>{
  it('sadrži 200 potpunih vježbi i pokriva sve dijelove karte, opremu i pokrete',()=>{
    expect(catalog).toHaveLength(200)
    expect(localItems.size).toBe(200)
    expect(originalRows).toHaveLength(200)
    expect(new Set(catalog.map(i=>i.muscle))).toEqual(new Set(muscles))
    expect(new Set(catalog.map(i=>i.movement))).toEqual(new Set(movements))
    expect(new Set(catalog.map(i=>i.equipment))).toEqual(new Set(equipment))
    expect(new Set(catalog.map(i=>normalize(i.name)+'|'+i.equipment)).size).toBe(200)
    for(const i of catalog){
      expect(i.id).toMatch(/^[a-z0-9-]+$/)
      expect(i.name.trim()&&i.en.trim()).toBeTruthy()
      expect(i.secondary).not.toContain(i.muscle)
      expect(new Set(i.secondary).size).toBe(i.secondary.length)
      for(const m of i.secondary)expect(muscles).toContain(m)
      for(const name of [i.name,i.en,...i.aliases]){
        expect(libraryId({name,equipment:i.equipment})).toBe(i.id)
        expect(rank(i,name)).toBe(4)
      }
    }
  })
  it('traži po dva jezika, kraticama, varijantama zapisa i padežima',()=>{
    for(const word of ['ČUČANJ','cucanj','squat','čučnjevi','squats','BB squat'])expect(results(word)[0]).toBe(squat)
    for(const word of ['potisak s klupe','bench press','benchpress','barbell bench press'])expect(results(word)[0]).toBe(bench)
    expect(results('rdl')[0].name).toBe('Rumunjsko mrtvo dizanje')
    expect(results('pushups')[0].name).toBe('Sklek')
    expect(results('pullups')[0].name).toBe('Zgib')
    expect(results('ledja')).toEqual(results('leđa'))
    expect(results('girja')).toHaveLength(4)
    expect(results('guma').length).toBeGreaterThan(1)
    expect(results('lat masina')[0].id).toBe('lat-pulldown')
    expect(results('lat masina').every(i=>i.muscle==='Široki leđni')).toBe(true)
    expect(results('bb').some(i=>i.equipment==='bučice')).toBe(false)
    expect(results('nepostojeća vježba')).toEqual([])
  })
  it('odvaja glavni mišić od pomoćnih i kombinira odabir s opremom i pokretom',()=>{
    const f={...initialFilters,muscle:'Triceps',movement:'Potisak',equipment:'šipka'} as const
    expect(filterRows(originalRows,f).map(r=>r.item)).not.toContain(bench)
    const both=filterRows(originalRows,{...f,secondary:true}).map(r=>r.item)
    expect(both).toContain(bench)
    expect(both.every(i=>i.equipment===f.equipment&&i.movement===f.movement)).toBe(true)
    for(const muscle of muscles)expect(filterRows(originalRows,{...initialFilters,muscle}).length).toBeGreaterThan(0)
  })
  it('prepoznaje duplikate i čuva odvojene varijante',()=>{
    expect(duplicate(catalog,{...custom,name:'Bench press'})).toBe(bench)
    expect(duplicate(catalog,custom)).toBeUndefined()
    expect(exerciseKey(asLift(bench))).toBe(exerciseKey(newExercise('Bench press','šipka')))
    expect(exerciseKey(asLift(bench))).not.toBe(exerciseKey(newExercise('Bench press','bučice')))
    expect(exerciseKey(newExercise('Moja klupa A','ostalo'))).not.toBe(exerciseKey(newExercise('Moja klupa B','ostalo')))
    expect(libraryId(newExercise('squats','šipka'))).not.toBe(squat.id)
  })
  it('uzima kilažu iz trenutačnog razdoblja i svakoj pojavi u planu dodjeljuje poseban ID',()=>{
    const data=emptyData()
    expect(asLift(squat).kg).toBe(15)
    data.periods=['2025-11-01','2026-01-01','2026-02-01'].map((start,index)=>({
      id:start,start,name:'Plan',templates:[{...blank(),exercises:[{...asLift(squat),kg:[45,50,55][index]}]}]
    }))
    const row=libraryRows(data,today).find(r=>r.item===squat)!
    expect(asExercise(row,15).kg).toBe(50)
    expect(asExercise(row,15).id).not.toBe(row.defaults?.id)
    expect(asExercise(row,15).catalogId).toBe(squat.id)
  })
})

describe('Povijest i spremanje',()=>{
  function history(){
    const data=emptyData()
    const old=newExercise('Bench press','šipka')
    const renamed={...bench,name:'Moj ravni potisak'}
    const serialized=updateItem(data,renamed)
    serialized.sessions=[old,asLift(renamed),asLift(renamed)].map((e,i)=>{
      const s=startSession({...blank(),exercises:[e]},[e],'2026-01-0'+(i+1),'Cijeli')
      if(i<2)s.endedAt=s.startedAt+1000
      const [warm,work]=s.lifts[0].entries
      Object.assign(warm,{kg:100,warmup:true,done:true})
      Object.assign(work,{kg:55+5*i,done:true})
      return s
    })
    return serialized
  }
  it('povezuje stare rezultate, čuva naziv iz zapisa i izostavlja zagrijavanje i trening u tijeku',()=>{
    const data=history()
    const [row,...other]=filterRows(libraryRows(data,today),{...initialFilters,scope:'Nedavno'})
    expect(other).toHaveLength(0)
    expect(row.item.name).toBe('Moj ravni potisak')
    expect(row.history.map(h=>h.maxKg)).toEqual([55,60])
    expect(row.history[0].session.lifts[0].name).toBe('Bench press')
    expect(rank(row.item,'Potisak s klupe')).toBeGreaterThan(0)
    const exercise=asExercise(row,20)
    expect(prior(data,data.sessions[2],exercise)?.session.id).toBe(data.sessions[1].id)
    expect(strengthTrend(data.sessions.slice(0,2),exerciseKey(exercise),'load').map(p=>p.value)).toEqual([55,60])
  })
  it('daje starim profilima prazne favorite i biblioteku izmjena te vraća osobnu kopiju',()=>{
    const {library,favorites,...before}=emptyData()
    expect(validateData(before)).toEqual(emptyData())
    const data=toggleFavorite(updateItem(history(),custom),custom)
    const file=serializeBackup(data,'personal',{created:1,updated:1,fields:{},deleted:{}})
    const saved=inspectFile(file,emptyData(),'personal','restore').data
    expect(saved.favorites).toEqual([custom.id])
    expect(saved.library).toEqual(data.library)
    expect(filterRows(libraryRows(saved,today),{...initialFilters,scope:'Favoriti'})[0].item).toEqual(custom)
    expect(toggleFavorite(saved,custom).favorites).toEqual([])
    expect(()=>inspectFile(file,emptyData(),'demo','restore')).toThrow()
    expect(()=>validateData({...saved,favorites:[custom.id,custom.id]})).toThrow()
    expect(()=>validateData({...saved,library:[{...custom,source:'https://example.com/'}]})).toThrow()
  })
  it('uz plan prenosi samo uključene definicije i ostavlja favorite na izvornom profilu',()=>{
    const data:Data=toggleFavorite(updateItem(updateItem(emptyData(),custom),bench),bench)
    data.periods=[{id:'p',name:'Razdoblje',start:today,templates:[{...blank(),exercises:[asLift(custom)]}]}]
    const loaded=inspectFile(serializePlan(data),emptyData(),'personal','plan').data
    expect(loaded.library).toEqual([custom])
    expect(loaded.favorites).toEqual([])
    expect(usageCount(loaded,custom)).toBe(1)
  })
})
