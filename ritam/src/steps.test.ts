import {it,expect,describe} from 'vitest'
import {readSteps,stepWeek} from './steps'
import {emptyData} from './model'
import {inspectFile,serializeBackup,validateData} from './backup'

describe('dnevni koraci',()=>{
  it('razlikuje prazno i nulu, prihvaća hrvatski zapis tisućica',()=>{
    expect(readSteps('')).toBeUndefined()
    expect(readSteps('0')).toBe(0)
    for(const text of ['12345','12.345','12 345'])expect(readSteps(text)).toBe(12345)
    for(const text of ['5,5','-1','1.2','1000000','abc'])expect(readSteps(text)).toBeNaN()
  })
  it('računa prosjek samo iz dana s unosom i obuhvaća prijelaz godine',()=>{
    const rows=['2026-12-25','2026-12-26','2026-12-27','2027-01-01','2027-01-02'].map((date,i)=>({
      id:date,date,steps:[5000,0,undefined,8000,2000][i]}))
    const result=stepWeek(rows,'2027-01-01')
    expect(result.days.map(d=>d.value)).toEqual([0,undefined,undefined,undefined,undefined,undefined,8000])
    expect(result).toMatchObject({sum:8000,peak:8000,average:4000,count:2})
    expect(stepWeek([],'2027-01-01').average).toBeUndefined()
  })
  it('čuva ostala mjerenja i nulu u kopiji, čita i stari format te odbija neispravne vrijednosti',()=>{
    const data=emptyData()
    const base={date:'2025-01-01',mass:80,id:'m'}
    data.measurements=[{...base,steps:0}]
    const backup=serializeBackup(data,'personal',{created:1,updated:1,fields:{},deleted:{}})
    expect(inspectFile(backup,emptyData(),'personal','restore').data).toEqual(data)
    for(const steps of [-10,2.1,1000000])expect(()=>validateData({...data,measurements:[{...base,steps}]})).toThrow()
    const raw=JSON.stringify({datum:'2025-01-01',koraci:1234})
    expect(inspectFile(raw,emptyData(),'personal','legacy').data.measurements[0].steps).toBe(1234)
  })
})
