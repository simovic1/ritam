import {addDays,type Data,type FoodDay,type Meal} from './model'

export function totals(day?:FoodDay):{kcal:number|undefined;protein:number|undefined;partialProtein:boolean}{
  if(!day?.meals.length)return {kcal:undefined,protein:undefined,partialProtein:false}
  let kcal=0, tenths=0, known=0
  for(const meal of day.meals){
    kcal+=meal.kcal
    if(meal.protein!==undefined){
      tenths+=Math.round(meal.protein*10)
      known++
    }
  }
  return {kcal,protein:known?tenths/10:undefined,partialProtein:known>0&&known<day.meals.length}
}

function updateDay(data:Data,day:FoodDay):Data{
  return {...data,nutrition:data.nutrition.map(d=>d.id===day.id?day:d)}
}

export function putMeal(data:Data,date:string,meal:Meal):Data{
  const day=data.nutrition.find(d=>d.id===date)
  if(!day)return {...data,nutrition:[...data.nutrition,{id:date,meals:[meal],complete:false}]}
  const old=day.meals.find(m=>m.id===meal.id)
  if(old&&old.kind===meal.kind&&old.name===meal.name&&old.kcal===meal.kcal&&old.protein===meal.protein)return data
  const meals=old?day.meals.map(m=>m===old?meal:m):[...day.meals,meal]
  return updateDay(data,{id:date,meals,complete:false})
}

export function removeMeal(data:Data,date:string,id:string):Data{
  const day=data.nutrition.find(d=>d.id===date)
  if(!day)return data
  const meals=day.meals.filter(m=>m.id!==id)
  if(meals.length===day.meals.length)return data
  if(!meals.length)return {...data,nutrition:data.nutrition.filter(d=>d!==day)}
  return updateDay(data,{id:date,meals,complete:false})
}

export function markComplete(data:Data,date:string,complete:boolean):Data{
  const day=data.nutrition.find(d=>d.id===date)
  if(!day?.meals.length||day.complete===complete)return data
  return updateDay(data,{...day,complete})
}

// Each selectable window covers seven local calendar dates, ending on or before today.
export function foodWeek(nutrition:FoodDay[],date:string,today:string){
  const offset=Math.max(0,Math.floor((Date.parse(today)-Date.parse(date))/(7*86400000)))
  const end=addDays(today,-offset*7)
  const index=new Map(nutrition.map(d=>[d.id,d]))
  const days=Array.from({length:7},(_,i)=>{
    const id=addDays(end,i-6), day=index.get(id)
    return {id,kcal:totals(day).kcal,complete:!!day?.complete}
  })
  const complete=days.flatMap(day=>day.complete&&day.kcal!==undefined?[day.kcal]:[])
  return {days,count:complete.length,average:complete.length?Math.round(complete.reduce((a,b)=>a+b,0)/complete.length):undefined}
}

export function recentMeals(nutrition:FoodDay[],date:string){
  const seen=new Set<string>(), result:Meal[]=[]
  const days=nutrition.filter(day=>day.id<=date).sort((a,b)=>b.id.localeCompare(a.id))
  for(const day of days)for(const meal of day.meals.slice().reverse()){
    const key=JSON.stringify([meal.kind,meal.name?.trim().toLowerCase(),meal.kcal,meal.protein])
    if(seen.has(key))continue
    result.push(meal)
    if(result.length===6)return result
    seen.add(key)
  }
  return result
}

export function readNutrient(raw:string,unit:'kcal'|'g'){
  const text=raw.trim().replace(',','.')
  if(!(unit==='kcal'?/^\d+$/:/^\d+(\.\d)?$/).test(text))return
  const n=Number(text)
  if(n<=(unit==='kcal'?99999:9999))return n
}
