import { addDays, emptyData, uid, weekday,type Template,type Session, type FoodDay } from './model'
import { blank,newExercise,startSession } from './planLogic'
import {libraryId} from './catalog'

/** Synthetic examples are only written to the demonstration database. */
export function example(today:string){
  const data=emptyData()
  data.settings.stepGoal=8000
  data.settings.kcalGoal=2350
  data.settings.proteinGoal=140
  data.nutrition=sampleMeals(today)
  data.favorites=['Čučanj','Potisak s klupe','Mrtvo dizanje'].map(name=>libraryId({name,equipment:'šipka'}))
  const squat={...newExercise('Čučanj','šipka'),kg:112.5,min:6,max:8,rpe:8,rest:90,main:true}
  const gym={...blank(),days:[weekday(today),weekday(addDays(today,-5))],exercises:[squat]}
  const walk={...blank('Šetnja'),kind:'šetnja' as const,label:'Š',days:[weekday(addDays(today,-3))]}
  data.periods.push({id:uid(),name:'Snaga',start:addDays(today,-89),templates:[gym,walk]})
  let ix=0
  for(let i=-89;i<=0;i++){
    const date=addDays(today,i)
    function add(plan:Template,kg=0,reps=0){
      const session:Session=startSession(plan,plan.exercises,date,'Cijeli',plan.id+'@'+date)
      session.startedAt=i===0?Date.now()-840000:new Date(date+'T15:00:00').getTime()
      if(i!==0){session.endedAt=session.startedAt+1800000;session.minutes=30;session.effort=6}
      if(session.lifts.length){
        session.lifts[0].kg=kg
        session.lifts[0].entries.forEach((s,j)=>{
          s.done=i!==0||j<2
          s.kg=kg-(j<2?5:0);s.reps=reps;s.rpe=s.done?7:undefined
        })
      }
      data.sessions.push(session)
    }
    if(gym.days.includes(weekday(date))&& ![-19,-14].includes(i)){
      const kg=i===0?112.5:i===-5?110:85+2.5*Math.floor(ix/2.1)
      add(gym,kg,i===0?6:i===-5?5:[6,5,7,5,6,6,8][ix%7]);ix++
    }
    if((walk.days.includes(weekday(date))&&![-80,-59,-45,-38,-10].includes(i))||[-86,-81,-69,-57,-43,-32,-23,-9].includes(i))add(walk)
    if(i<0&&(i%8!==0||i%7===-5)){
      data.measurements.push({id:uid(),date,
        steps:Math.round(8400+2300*Math.sin(i*1.6)+1200*Math.cos(i*.9)),
        mass:i%8!==0?+(82.4-.047*i+Math.cos(i*.37)*.35+Math.sin(i*1.72)*.43).toFixed(1):undefined,
        waist:i%7===-5?+(88.3-.052*i+Math.sin(i*.27)*.42).toFixed(1):undefined})
    }
  }
  return data
}

export function sampleMeals(today:string): FoodDay[]{
  return Array.from({length:14},(_,i)=>({
    id:addDays(today,i-13), complete:i<13,
    meals:[
      {id:uid(),kind:'Doručak' as const,name:'Zobena kaša s borovnicama',kcal:475,protein:28},
      {id:uid(),kind:'Ručak' as const,name:'Piletina s rižom i povrćem',kcal:720,protein:54},
      {id:uid(),kind:'Međuobrok' as const,name:'Grčki jogurt i bademi',kcal:310,protein:21},
      ...(i===13?[]:[{id:uid(),kind:'Večera' as const,name:'Tjestenina s tunom',kcal:[650,840,570,910,690,780,615][i%7],protein:39}])
    ]
  }))
}
