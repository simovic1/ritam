import {addDays,type Measurement} from './model'

// A recorded zero is different from a day without a measurement.
export function stepWeek(rows:Measurement[],end:string,goal?:number){
  const first=addDays(end,-6)
  const values=new Map<string,number>()
  for(const row of rows)if(row.date>=first&&row.date<=end&&row.steps!=null)values.set(row.date,row.steps)
  const days=Array.from({length:7},(_,i)=>{
    const date=addDays(first,i)
    return {date,value:values.get(date)}
  })
  let sum=0,peak=0,reached=0
  for(const n of values.values()){sum+=n;peak=Math.max(peak,n);if(goal&&n>=goal)reached++}
  return {days,peak,reached,scale:Math.max(peak,goal??0),count:values.size,sum,average:values.size?Math.round(sum/values.size):undefined}
}

export function readSteps(input:string){
  const text=input.trim()
  if(!text)return undefined
  if(!/^(?:\d{1,6}|\d{1,3}[.\s]\d{3})$/.test(text))return NaN
  return Number(text.replace(/[.\s]/g,''))
}
