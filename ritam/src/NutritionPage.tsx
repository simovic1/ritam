import {useState,type CSSProperties} from 'react'
import {Apple,ArrowRight,CalendarDays,ChevronLeft,ChevronRight,Flame,Moon,Pencil,Plus,Sun,Sunrise,Target,Utensils} from 'lucide-react'
import {addDays,at,fmt,mealKinds,niceDate,weekday,type Data,type FoodDay,type Preferences} from './model'
import {foodWeek,markComplete,totals} from './nutrition'
import {FoodGoals,type MealRequest} from './MealEditor'
import './nutrition.css'

const kinds={
  Doručak:{icon:Sunrise,color:'#ff6935'},Ručak:{icon:Sun,color:'#ffb440'},
  Večera:{icon:Moon,color:'#9988f9'},Međuobrok:{icon:Apple,color:'#4cc9b3'},Ostalo:{icon:Utensils,color:'#66afff'}
}
const dayNames=['Pon','Uto','Sri','Čet','Pet','Sub','Ned']
const mealCount=(n:number)=>n+(n%10===1&&n%100!==11?' obrok':' obroka')
type Commit=(data:Data,msg?:string)=>void
type OpenMeal=(request:MealRequest)=>void

export function MealShortcut({data,date,onMeal,onOpen}:{data:Data;date:string;onMeal:OpenMeal;onOpen:()=>void}){
  const day=data.nutrition.find(d=>d.id===date)
  const {kcal,protein,partialProtein}=totals(day)
  const goal=data.settings.kcalGoal
  return <section className="card food-quick">
    <button className="food-link" onClick={onOpen}>
      <span className="food-plate"><Utensils size={21}/></span>
      <span><strong>Prehrana <ArrowRight size={16}/></strong>
        <small>{day?mealCount(day.meals.length)+(day.complete?' · Potpun unos':''):'Bez unosa'} · {niceDate(date)}</small>
      </span>
      {kcal!==undefined&&<span className="food-quick-stats"><b>{fmt(kcal)}{goal?' / '+fmt(goal):''} kcal</b>
        {protein!==undefined&&<small>{partialProtein?'Najmanje ':''}{fmt(protein)} g proteina</small>}
      </span>}
    </button>
    <button className="btn" onClick={()=>onMeal({date})}><Plus/>Dodaj obrok</button>
  </section>
}

function Energy({day,settings,onGoals}:{day?:FoodDay;settings:Preferences;onGoals:()=>void}){
  const {kcal,protein,partialProtein}=totals(day)
  const {kcalGoal,proteinGoal}=settings
  const base=Math.max(kcalGoal??0,kcal??0,1)
  const portions=mealKinds.map(kind=>({kind,value:day?.meals.reduce((n,m)=>n+(m.kind===kind?m.kcal:0),0)??0})).filter(p=>p.value>0)
  const diff=kcalGoal!==undefined&&kcal!==undefined?kcalGoal-kcal:undefined
  const status=diff===undefined?day?mealCount(day.meals.length):'Još nema unosa':
    diff===0?'Cilj ostvaren':fmt(Math.abs(diff))+(diff>0?' kcal do cilja':' kcal iznad cilja')
  return <section className="food-energy" aria-label="Dnevni unos">
    <div className="between">
      <h2><Flame size={18}/>Dnevni unos</h2>
      <button className="food-target" onClick={onGoals}><Target size={16}/>{kcalGoal||proteinGoal?'Ciljevi':'Postavi cilj'}</button>
    </div>
    <div className="food-dial">
      <svg viewBox="0 0 240 240" aria-hidden="true">
        <circle cx="120" cy="120" r="115" pathLength="120" stroke="#61636a" strokeWidth="3" strokeDasharray=".22 .78"/>
        <circle cx="120" cy="120" r="100" stroke="#3b3d43" strokeWidth="15"/>
        {portions.map(({kind,value},i)=>{
          const len=100*value/base
          const start=100*portions.slice(0,i).reduce((n,p)=>n+p.value,0)/base
          const gap=portions.length>1?Math.min(.66,len*.15):0
          return <circle key={kind} cx="120" cy="120" r="100" transform="rotate(-90 120 120)" pathLength="100"
            stroke={kinds[kind].color} strokeWidth="15" strokeDasharray={(len-gap)+' 100'} strokeDashoffset={-start-gap/2}/>
        })}
      </svg>
      <div className="food-dial-text" aria-live="polite">
        <span>kcal</span>
        <b className="food-total" data-long={(kcal??0)>9999}>{kcal===undefined?'—':fmt(kcal)}</b>
        <small>{kcalGoal?'Cilj '+fmt(kcalGoal)+' kcal':'Ukupno'}</small>
      </div>
    </div>
    <div className="food-caption">{status}</div>
    <div className="food-protein">
      <div className="between wrap"><span>Proteini</span><strong>{partialProtein?'≥ ':''}{protein===undefined?'—':fmt(protein)}{proteinGoal?<small> / {fmt(proteinGoal)}</small>:null} g</strong></div>
      {proteinGoal&&<div className="food-protein-track"><i style={{width:Math.min(100,(protein??0)/proteinGoal*100)+'%'}}/></div>}
      {partialProtein&&<small>Za dio obroka nedostaju proteini.</small>}
    </div>
  </section>
}

function MealList({data,day,date,onMeal,onChange}:{data:Data;day?:FoodDay;date:string;onMeal:OpenMeal;onChange:Commit}){
  return <section className="card food-list" aria-label="Dnevni obroci">
    <div className="between">
      <h2>Obroci</h2>
      <button className="btn primary" onClick={()=>onMeal({date})}><Plus/>Dodaj obrok</button>
    </div>
    <div className="food-meals">
      {mealKinds.map(kind=>{
        const entries=day?.meals.filter(m=>m.kind===kind)??[]
        if(!entries.length&&(day?.complete||kind==='Ostalo'))return null
        const Icon=kinds[kind].icon
        return (entries.length?entries:[undefined]).map(meal=>
          <button key={meal?.id??kind} className={'food-row'+(meal?'':' food-blank')} onClick={()=>onMeal({date,kind,meal})}
            aria-label={meal?['Uredi',kind,meal.name,fmt(meal.kcal)+' kcal',meal.protein===undefined?'':fmt(meal.protein)+' g proteina'].filter(Boolean).join(' · '):'Dodaj · '+kind}
            style={{'--meal':kinds[kind].color} as CSSProperties}>
            <span className="food-plate"><Icon size={22}/></span>
            <span className="food-description"><b>{kind}</b>{meal?.name&&<small>{meal.name}</small>}</span>
            {meal&&<span className="food-figures"><b>{fmt(meal.kcal)} <span>kcal</span></b>
              {meal.protein!==undefined&&<small>{fmt(meal.protein)} g proteina</small>}
            </span>}
            {meal?<Pencil size={16}/>:<Plus size={19}/>}
          </button>)
      })}
    </div>
    {day?<div className="food-check">
      <label><input type="checkbox" checked={day.complete} onChange={e=>onChange(markComplete(data,date,e.target.checked))}/>Svi obroci su uneseni</label>
      <p className="muted">{day.complete?'Dan je uključen u prosjek. Izmjena obroka ponovno otvara dan.':'Označi kad završiš s unosom kako bi dan ušao u prosjek.'}</p>
    </div>:<p className="muted">Odaberi obrok i upiši kalorije. Možeš dodati više obroka iste vrste.</p>}
  </section>
}

type Dates={date:string;today:string;onDate:(date:string)=>void}
function FoodWeek({data,date,today,onDate}:Dates&{data:Data}){
  const {days,average,count}=foodWeek(data.nutrition,date,today)
  const goal=data.settings.kcalGoal
  const max=Math.max(1,goal??0,...days.map(d=>d.kcal??0))
  const end=days[6].id
  return <section className="card food-week">
    <div className="between wrap">
      <div>
        <h2>{end===today?'Zadnjih 7 dana':niceDate(days[0].id)+' – '+niceDate(end)}</h2>
        <p className="muted">Potpuni dani · {count} / 7</p>
      </div>
      <div className="food-average">
        <small>Prosjek potpunih dana</small>
        <b>{average===undefined?'—':fmt(average)} <span>kcal</span></b>
      </div>
    </div>
    <div className="food-bars">
      {days.map(d=><button key={d.id} aria-pressed={d.id===date} onClick={e=>{
        onDate(d.id)
        const nav=e.currentTarget.closest('.food')?.querySelector('.food-nav')
        if(nav&&nav.getBoundingClientRect().top<0)nav.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
      }}
        aria-label={niceDate(d.id)+' · '+(d.kcal===undefined?'Bez unosa':fmt(d.kcal)+' kcal · '+(d.complete?'Potpun unos':'Djelomičan unos'))}>
        <strong>{d.kcal===undefined?'—':fmt(d.kcal)}</strong>
        <span className="food-column">
          {d.kcal!==undefined&&<i className={d.complete?'full':'partial'} style={{height:(d.kcal/max*100)+'%'}}/>}
        </span>
        <span className="food-day">{dayNames[weekday(d.id)-1]} <b>{at(d.id).getDate()}.</b></span>
      </button>)}
      {!!goal&&<i className="food-line" style={{bottom:'calc(var(--day) + '+(goal/max)+' * var(--plot))'}}/>}
    </div>
    <div className="food-key">
      <span><i/>Potpun unos</span><span><i className="partial"/>Djelomičan unos</span>
      {!!goal&&<span><i className="goal"/>Cilj {fmt(goal)} kcal</span>}
    </div>
  </section>
}

export function Nutrition({data,date,today,onDate,onChange,onMeal,fillDemo}:Dates&{
  data:Data;onChange:Commit;onMeal:OpenMeal;fillDemo?:()=>void
}){
  const day=data.nutrition.find(d=>d.id===date)
  const [goals,showGoals]=useState(false)
  const fullDate=at(date).toLocaleDateString('hr-HR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
  return <div className="food">
    <div className="food-nav">
      <button className="icon" aria-label="Prethodni dan" onClick={()=>onDate(addDays(date,-1))}><ChevronLeft/></button>
      <label className="date-button row"><CalendarDays/><span>{fullDate}</span>
        <input aria-label="Datum prehrane" type="date" max={today} value={date}
          onChange={e=>{const v=e.target.value;if(v&&v<=today)onDate(v)}}/>
      </label>
      <button className="icon" disabled={date>=today} aria-label="Sljedeći dan" onClick={()=>onDate(addDays(date,1))}><ChevronRight/></button>
      {date!==today&&<button className="today-link" onClick={()=>onDate(today)}>Danas</button>}
    </div>
    {fillDemo&&<button className="btn" onClick={fillDemo}>Prikaži ogledne obroke</button>}
    <div className="food-panels">
      <Energy day={day} settings={data.settings} onGoals={()=>showGoals(true)}/>
      <MealList {...{data,day,date,onMeal,onChange}}/>
    </div>
    <FoodWeek {...{data,date,today,onDate}}/>
    {goals&&<FoodGoals data={data} onChange={onChange} onClose={()=>showGoals(false)}/>}
  </div>
}
