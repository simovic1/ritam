import {useLayoutEffect,useRef,useState} from 'react'
import {Check,History,Trash2} from 'lucide-react'
import {at,fmt,mealKinds,uid,type Data,type Meal,type MealKind} from './model'
import {putMeal,readNutrient,recentMeals,removeMeal} from './nutrition'
import {Modal} from './Modal'

type Props={data:Data;onChange:(data:Data,msg?:string)=>void;onClose:()=>void}
export type MealRequest={date:string;kind?:MealKind;meal?:Meal}
const decimal=(n?:number)=>n===undefined?'':String(n).replace('.',',')

function Amounts({kcal,protein,setKcal,setProtein,goals=false}:{
  kcal:string;protein:string;setKcal:(s:string)=>void;setProtein:(s:string)=>void;goals?:boolean
}){
  const k=readNutrient(kcal,'kcal'),p=readNutrient(protein,'g')
  const badK=!!kcal.trim()&&(k===undefined||(goals&&!k))
  const badP=!!protein.trim()&&(p===undefined||(goals&&!p))
  return <div className="fields food-amounts">
    <label className="field">{goals?'Cilj kalorija (kcal)':'Kalorije (kcal)'}
      <input inputMode="numeric" value={kcal} required={!goals} aria-invalid={badK}
        placeholder={goals?'Bez cilja':'Upiši kcal'} autoComplete="off" onChange={e=>setKcal(e.target.value)}/>
      {badK&&<small className="error">Cijeli broj od {goals?1:0} do 99.999.</small>}
    </label>
    <label className="field">{goals?'Cilj proteina (g)':'Proteini (g)'}
      <input inputMode="decimal" value={protein} aria-invalid={badP} autoComplete="off"
        placeholder={goals?'Bez cilja':'Po želji'} onChange={e=>setProtein(e.target.value)}/>
      {badP&&<small className="error">Od {goals?'0,1':'0'} do 9.999 g, najviše jedna decimala.</small>}
    </label>
  </div>
}

export function FoodGoals({data,onChange,onClose}:Props){
  const [kcal,setKcal]=useState(decimal(data.settings.kcalGoal))
  const [protein,setProtein]=useState(decimal(data.settings.proteinGoal))
  const kcalGoal=readNutrient(kcal,'kcal'),proteinGoal=readNutrient(protein,'g')
  const invalid=!!((kcal.trim()&&!kcalGoal)||(protein.trim()&&!proteinGoal))
  return <Modal title="Dnevni ciljevi prehrane" onClose={onClose}>
    <form className="stack" onSubmit={event=>{
      event.preventDefault()
      if(invalid)return
      onChange({...data,settings:{...data.settings,kcalGoal,proteinGoal}})
      onClose()
    }}>
      <p className="muted">Oba su cilja izborna. Za uklanjanje cilja ostavi polje prazno. Promjena vrijedi za prikaz svih dana.</p>
      <Amounts goals {...{kcal,setKcal,protein,setProtein}}/>
      <button className="btn primary big" type="submit" disabled={invalid}><Check/>Spremi ciljeve</button>
    </form>
  </Modal>
}

export function MealEditor({data,onChange,onClose,date,kind:initial,meal}:Props&MealRequest){
  const day=data.nutrition.find(d=>d.id===date)
  const next=mealKinds.slice(0,3).find(k=>!day?.meals.some(m=>m.kind===k))??'Međuobrok'
  const [kind,pick]=useState<MealKind>(meal?.kind??initial??next)
  const [name,setName]=useState(meal?.name??'')
  const [kcal,setKcal]=useState(decimal(meal?.kcal))
  const [protein,setProtein]=useState(decimal(meal?.protein))
  const [id]=useState(()=>meal?.id??uid())
  const [repeat,showRepeat]=useState(false)
  const [recent]=useState(()=>meal?[]:recentMeals(data.nutrition,date))
  const form=useRef<HTMLFormElement>(null)
  const k=readNutrient(kcal,'kcal'),p=readNutrient(protein,'g')
  const valid=k!==undefined&&(!protein.trim()||p!==undefined)
  const focus=()=>form.current?.querySelector('input')?.select()
  useLayoutEffect(()=>{focus()},[])
  const fullDate=at(date).toLocaleDateString('hr-HR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
  return <Modal title={meal?'Uredi obrok':'Dodaj obrok'} onClose={onClose}>
    <form ref={form} className="stack" onSubmit={event=>{
      event.preventDefault()
      if(!valid)return
      const updated=putMeal(data,date,{id,kind,kcal:k,name:name.trim()||undefined,protein:p})
      if(updated!==data)onChange(updated,day?.complete?'Unos dana je ponovno otvoren':undefined)
      onClose()
    }}>
      <div className="between wrap">
        <time className="food-date-text muted" dateTime={date}>{fullDate}</time>
        {!!recent.length&&<button type="button" className="food-repeat" aria-expanded={repeat} onClick={()=>showRepeat(!repeat)}><History size={16}/>Ponovi obrok</button>}
      </div>
      {repeat&&<div className="food-recent">{recent.map(m=><button type="button" key={m.id} className="list-item" onClick={()=>{
        pick(m.kind);setName(m.name??'');setKcal(decimal(m.kcal));setProtein(decimal(m.protein));showRepeat(false);focus()
      }}><span>{m.name||m.kind}{m.name&&<small>{m.kind}</small>}</span><b>{fmt(m.kcal)} kcal</b></button>)}</div>}
      <div className="food-kinds" role="group" aria-label="Vrsta obroka">
        {mealKinds.map(value=><button type="button" key={value} aria-pressed={kind===value} onClick={()=>{pick(value);focus()}}>{value}</button>)}
      </div>
      <Amounts {...{kcal,setKcal,protein,setProtein}}/>
      <label className="field">Naziv obroka<input maxLength={80} placeholder="Po želji, npr. omlet s povrćem" value={name} onChange={e=>setName(e.target.value)}/></label>
      <button className="btn primary big" type="submit" disabled={!valid}><Check/>Spremi obrok</button>
      {meal&&<button className="btn danger" type="button" onClick={()=>{
        onChange(removeMeal(data,date,meal.id),'Obrok uklonjen');onClose()
      }}><Trash2/>Ukloni obrok</button>}
    </form>
  </Modal>
}
