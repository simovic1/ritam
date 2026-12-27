import { describe, expect, it } from 'vitest'
import { emptyData, volume } from './model'
import { example } from './demo'
import { inspectFile, serializeBackup, serializePlan, validateData } from './backup'

const clock={created:1,updated:1,fields:{},deleted:{}}
const old={
  datum:'2025-02-02',trening:'Trening B',ukupno_trajanje_min:46,trajanje_hevy_min:38,
  jutarnja_masa_kg:'79,6',pocetak_hevy:'07:30',napor_cijelog_treninga_1_10:7,
  izvor:'izmišljeni zapis',vjezbe:[{
    vjezba:'Čučanj',oprema:'šipka',pripremne_serije:[{kg:20,ponavljanja:8}],
    radne_serije:[{kg:'67,5',ponavljanja:5,rpe:6},'70 kg × 5',{kg:100}],
  }],
}

describe('provjera i uvoz',()=>{
  it('dovršava nadogradnju prethodne strukture bez gubitka postavki',()=>{
    const before={version:0,periods:[],sessions:[],measurements:[],settings:{bar:15}}
    const after=validateData(before)
    expect(after).toEqual({...emptyData(),settings:{...emptyData().settings,bar:15}})
    expect(before.version).toBe(0)
  })
  it('odbija neispravne, nepotpune i pomiješane kopije',()=>{
    const current=emptyData()
    const copy=JSON.parse(serializeBackup(current,'personal',clock))
    const inspect=(file:string)=>inspectFile(file,current,'personal','restore')
    expect(()=>inspect('{')).toThrow()
    expect(()=>inspect(JSON.stringify({...copy,data:{...current,measurements:[{}]}}))).toThrow()
    expect(()=>inspect(JSON.stringify({...copy,version:2}))).toThrow()
    expect(()=>inspect(JSON.stringify({...copy,profile:'demo'}))).toThrow()
    expect(()=>inspect(JSON.stringify({...copy,data:{...current,access_token:'example'}}))).toThrow()
    expect(current).toEqual(emptyData())
  })
  it('prepoznaje zasebne skupine serija i dvije vrste trajanja, uz decimalni zarez',()=>{
    const raw=JSON.stringify([old,{datum:'2025-02-02',treninzi:[old]}])
    const current=emptyData()
    const result=inspectFile(raw,current,'personal','legacy')
    const row=result.data.sessions[0]
    expect(result.added).toBe(2)
    expect(result.ignored).toBe(2)
    expect(result.data.measurements[0].mass).toBe(79.6)
    expect(row.minutes).toBe(46)
    expect(row.note).toContain('38 min')
    expect(row.effort).toBe(7)
    expect(row.lifts[0].entries).toHaveLength(3)
    expect(row.lifts[0].entries[0].warmup).toBe(true)
    expect(row.lifts[0].entries[2].rpe).toBeUndefined()
    expect(volume(row)).toBe(687.5)
    expect(row.source).toBe(old.izvor)
    expect(current.sessions).toHaveLength(0)
    const duplicate=inspectFile(raw,result.data,'personal','legacy')
    expect(duplicate.duplicates).toBe(2)
    expect(duplicate.data).toEqual(result.data)
  })
  it('ne izmišlja serije iz ukupnog volumena ili nepotpunog sažetka',()=>{
    const file=JSON.stringify({datum:'2025-03-01',trening:'A',volumen_radnih_serija_kg:1275})
    const result=inspectFile(file,emptyData(),'personal','legacy')
    expect(result.data.sessions[0].lifts).toHaveLength(0)
    expect(result.data.sessions[0].note).toContain('1275 kg')
    expect(result.warnings.length).toBeGreaterThan(0)
  })
  it('uvoz plana ne zamjenjuje razdoblje istog početka',()=>{
    const period={id:'a',start:'2025-02-03',name:'Zima',templates:[]}
    const first=inspectFile(JSON.stringify({periods:[period]}),emptyData(),'personal','plan')
    const next=inspectFile(JSON.stringify({...period,id:'b'}),first.data,'personal','plan')
    expect(next.duplicates).toBe(1)
    expect(next.data.periods).toEqual([period])
  })
  it('prenosi 90 dana primjera i zaseban plan bez rezultata',()=>{
    const data=example('2025-03-30')
    const copy=serializeBackup(data,'demo',clock)
    const restored=inspectFile(copy,emptyData(),'demo','restore').data
    expect(restored).toEqual(data)
    const planOnly=inspectFile(serializePlan(data),emptyData(),'personal','plan').data
    expect(planOnly.periods).toEqual(data.periods)
    expect(planOnly.measurements).toEqual([])
    expect(planOnly.sessions).toEqual([])
  })
})
