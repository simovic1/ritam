import 'fake-indexeddb/auto'
import {describe,expect,it} from 'vitest'
import {emptyData,mealKinds,type Data,type FoodDay,type Meal} from './model'
import {foodWeek,markComplete,putMeal,readNutrient,recentMeals,removeMeal,totals} from './nutrition'
import {inspectFile,serializeBackup,serializePlan,validateData} from './backup'
import {createStorage} from './storage'

const date='2026-03-29'
const next='2026-03-30'
const breakfast:Meal={id:'a',kind:'Doručak',name:'Zob',kcal:340,protein:17.1}
const lunch:Meal={id:'b',kind:'Ručak',kcal:580}
const day:FoodDay={id:date,meals:[breakfast,lunch],complete:true}
const diary=():Data=>({...emptyData(),nutrition:[day]})
const file=(data:Data)=>serializeBackup(data,'personal',{created:1,updated:1,fields:{},deleted:{}})

describe('Dnevnik obroka',()=>{
  it('izračunava prosjek samo iz dovršenih dana i čuva prozor pri odabiru datuma',()=>{
    const data=[day,{...day,id:next,complete:false},{...day,id:'2026-03-26',meals:[lunch]},
      {...day,id:'2026-03-23',meals:[breakfast]}]
    const result=foodWeek(data,date,next)
    expect(result.average).toBe(750)
    expect(result.count).toBe(2)
    expect(result.days[0]).toEqual({id:'2026-03-24',kcal:undefined,complete:false})
    expect(result.days[6]).toEqual({id:next,kcal:920,complete:false})
    expect(foodWeek(data,next,next)).toEqual(result)
    expect(foodWeek(data,'2026-03-23',next).average).toBe(340)
    expect(foodWeek([],'2026-01-01','2026-01-01').average).toBeUndefined()
    expect(foodWeek([{...day,meals:[{...lunch,kcal:0}]}],date,date).average).toBe(0)
  })
  it('ne duplicira nedavne obroke i prihvaća decimalni zarez za proteine',()=>{
    const data=[day,{...day,id:next,meals:[{...lunch,id:'c'}, {...breakfast,id:'d',kcal:600}]}]
    expect(recentMeals(data,date)).toEqual([lunch,breakfast])
    expect(recentMeals(data,next).map(m=>m.id)).toEqual(['d','c','a'])
    expect(readNutrient(' 600 ','kcal')).toBe(600)
    expect(readNutrient('17,1','g')).toBe(17.1)
    expect(readNutrient('0','kcal')).toBe(0)
    for(const text of ['','0,1','1e2','-100','100000','12.3','  ','40kg'])expect(readNutrient(text,'kcal')).toBeUndefined()
    for(const text of ['-2','0,12','10000','20.'])expect(readNutrient(text,'g')).toBeUndefined()
  })
  it('razlikuje prazno polje, nulu i nepotpun zbroj proteina',()=>{
    expect(totals()).toEqual({kcal:undefined,protein:undefined,partialProtein:false})
    expect(totals({...day,meals:[]})).toEqual(totals())
    expect(totals({...day,meals:[lunch]})).toEqual({kcal:580,protein:undefined,partialProtein:false})
    expect(totals({...day,meals:[{...lunch,kcal:0,protein:0}]})).toEqual({kcal:0,protein:0,partialProtein:false})
    expect(totals(day)).toEqual({kcal:920,protein:17.1,partialProtein:true})
    expect(totals({...day,meals:[breakfast,{...lunch,protein:0.1}]}))
      .toEqual({kcal:920,protein:17.2,partialProtein:false})
  })

  it('dodaje i mijenja obrok na mjestu, a stvarna izmjena ponovno otvara dan',()=>{
    const empty=emptyData()
    const first=putMeal(empty,date,breakfast)
    const closed=markComplete(first,date,true)
    expect(putMeal(closed,date,{...breakfast})).toBe(closed)
    const second=putMeal(closed,date,lunch)
    expect(second.nutrition[0]).toEqual({...day,complete:false})
    const more=putMeal(markComplete(second,date,true),next,{...lunch,id:'c'})
    const changed=putMeal(more,date,{...breakfast,kcal:365})
    expect(changed.nutrition[0].meals).toEqual([{...breakfast,kcal:365},lunch])
    expect(changed.nutrition[0].complete).toBe(false)
    expect(changed.nutrition[1]).toBe(more.nutrition[1])
    expect(more.nutrition[0]).toEqual(day)
    expect(empty.nutrition).toEqual([])
  })

  it('briše dan sa zadnjim obrokom i ne izmišlja prazne potpune dane',()=>{
    const current=diary()
    expect(removeMeal(current,date,'missing')).toBe(current)
    expect(markComplete(current,next,true)).toBe(current)
    expect(markComplete(current,date,false).nutrition[0].complete).toBe(false)
    const fewer=removeMeal(current,date,breakfast.id)
    expect(fewer.nutrition).toEqual([{id:date,meals:[lunch],complete:false}])
    expect(removeMeal(fewer,date,lunch.id).nutrition).toEqual([])
  })
})

describe('Pohrana obroka i ciljeva',()=>{
  it('stariji v1 zapis i sigurnosnu kopiju otvara bez obroka i bez ciljeva',()=>{
    const old=JSON.parse(file(emptyData()))
    delete old.data.nutrition
    expect(validateData(old.data)).toEqual(emptyData())
    const result=inspectFile(JSON.stringify(old),diary(),'personal','restore')
    expect(result.removed).toBe(1)
    expect(result.data.nutrition).toEqual([])
    expect(result.data.settings.kcalGoal).toBeUndefined()
    expect(result.data.settings.proteinGoal).toBeUndefined()
  })

  it('broji nove, iste i izmijenjene dane, a u plan ne uključuje prehranu',()=>{
    const data=diary()
    data.periods=[{id:'p',name:'A',start:date,templates:[]}]
    const before={...data,nutrition:[]}
    const copy=file(data)
    expect(inspectFile(copy,before,'personal','restore').added).toBe(1)
    expect(inspectFile(copy,data,'personal','restore').duplicates).toBe(2)
    expect(inspectFile(copy,markComplete(data,date,false),'personal','restore').updated).toBe(1)
    data.settings.kcalGoal=2180
    data.settings.proteinGoal=110.5
    const restored=inspectFile(file(data),emptyData(),'personal','restore')
    expect(restored.data).toEqual(data)
    const plan=serializePlan(data)
    expect(JSON.parse(plan)).toEqual({periods:data.periods,library:[]})
    expect(inspectFile(plan,emptyData(),'personal','plan').data.nutrition).toEqual([])
  })

  it('provjerava duplikate, datume, vrste obroka, granice i preciznost',()=>{
    const data=diary()
    const bad=(food:unknown)=>expect(()=>validateData({...data,nutrition:[food]})).toThrow()
    expect(()=>validateData({...data,nutrition:[day,day]})).toThrow()
    bad({...day,id:'2026-02-29'})
    bad({...day,meals:[lunch,lunch]})
    bad({...day,meals:[]})
    for(const patch of [{id:''},{kind:'Doručci'},{name:'a'.repeat(81)},{kcal:-1},{kcal:1.2},{kcal:100000},
      {protein:-1},{protein:0.01},{protein:9999.1}]){
      bad({...day,meals:[{...lunch,...patch}]})
    }
    for(const settings of [{kcalGoal:0},{kcalGoal:100000},{kcalGoal:1.2},{proteinGoal:0},{proteinGoal:0.01},{proteinGoal:10000}]){
      expect(()=>validateData({...data,settings:{...data.settings,...settings}})).toThrow()
    }
    const meals=mealKinds.map((kind,i)=>({kind,name:'a'.repeat(80),id:String(i),kcal:i?99999:0,protein:i?9999:0}))
    const max={...data,nutrition:[{...day,meals}],settings:{...data.settings,kcalGoal:99999,proteinGoal:9999}}
    expect(validateData(max)).toEqual(max)
  })

  it('ponovno otvara IndexedDB, odvaja primjer i prati izmjene i brisanja po ID-u obroka',async()=>{
    const name=crypto.randomUUID(),store=createStorage(name)
    const data=diary()
    await store.save('personal',data)
    const changed=removeMeal(putMeal(data,date,{...breakfast,protein:20.8}),date,lunch.id)
    await store.save('personal',changed)
    const second=createStorage(name)
    expect(await second.load('personal')).toEqual(changed)
    expect(await second.load('demo')).toBeNull()
    const copy=JSON.parse(await second.exportFile('personal',changed))
    expect(copy.clock.fields['/nutrition/'+date+'/meals/a/protein']).toBeGreaterThan(0)
    expect(copy.clock.deleted['/nutrition/'+date+'/meals/b']).toBeGreaterThan(0)
    await expect(second.save('personal',{...data,nutrition:[day,day]})).rejects.toThrow()
    expect(await second.load('personal')).toEqual(changed)
  })
})
