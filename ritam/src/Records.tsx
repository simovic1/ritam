import { useState } from 'react'
import { Check,ChevronDown,Trash2,Pencil,Repeat2 } from 'lucide-react'
import { amount,fmt,setText,niceDate,iso,uid,volume,type Measurement,type Session,type Data,type Lift,type LiftSet,type Equipment } from './model'
import { placePast,prior,work } from './planLogic'
import {Num} from './Plan'
import {Modal} from './Modal'
import {equipment} from './ExercisePicker'
import {estimate} from './analytics'
import {readSteps} from './steps'

type Change={onChange:(next:Data,undo?:string)=>void;onClose:()=>void;data:Data}
const fields=[
  ['mass','Masa (kg)',0.01,1000],['sleep','San (h)',0,24],['pulse','Puls (otk./min)',1,300],
  ['waist','Struk (cm)',0.01,500],['wakes','Buđenja',0,100],['pain','Bol (0–10)',0,10]
] as const
const flags=[['ongoing','Bol traje'],['rested','Naspavanost'],['illness','Bolest']] as const
export function MeasurementDialog({data,date,focus,onChange,onClose}:Change&{date:string;focus?:'waist'|'mass'|'steps'}){
  const original=data.measurements.find(m=>m.date===date)
  const [m,patch]=useState<Measurement>(()=>original??{date,id:uid()})
  const conflict=data.measurements.some(o=>o.date===m.date&&o.id!==m.id)
  const [stepInput,setStepInput]=useState(String(original?.steps??''))
  const steps=readSteps(stepInput)
  const invalid=Number.isNaN(steps)
  const hasData=steps!=null||[...fields,...flags].some(([key])=>m[key]!=null)
  function inputs(start:number,end:number){
    return <div className="fields three">{fields.slice(start,end).map(([k,label,min,max])=>
      <Num key={k} optional label={label} value={m[k]} min={min} max={max} integer={k==='wakes'||k==='pulse'} onValue={n=>patch({...m,[k]:isNaN(n)?undefined:n})}/>)}</div>
  }
  return <Modal title={focus==='steps'?'Dnevni koraci':'Dnevni unos'} onClose={onClose}><div className="stack">
    <label className="field">Datum<input type="date" value={m.date} max={iso()} onChange={e=>patch({...m,date:e.target.value})}/></label>
    {conflict&&<p className="error">Za taj datum već postoji unos. Otvori ga u dnevniku za ispravak.</p>}
    <label className="field">Koraci<input type="text" inputMode="numeric" placeholder="npr. 8500" value={stepInput}
      autoFocus={focus==='steps'} onFocus={e=>e.target.select()} aria-invalid={invalid}
      onChange={e=>setStepInput(e.target.value)}/></label>
    {invalid&&<small className="error" role="alert">Upiši cijeli broj od 0 do 999.999.</small>}
    {inputs(0,3)}
    <details className="exercise-editor" open={focus==='waist'||undefined}>
      <summary>Struk i oporavak<ChevronDown/></summary>
      <div className="stack">{inputs(3,6)}
        {flags.map(([k,label])=><div key={k} className="between wrap"><span>{label}</span>
          <div className="seg">{[undefined,true,false].map((v,i)=><button key={i} aria-pressed={m[k]===v} onClick={()=>patch({...m,[k]:v})}>{['—','Da','Ne'][i]}</button>)}</div>
        </div>)}
      </div>
    </details>
    <p className="muted">Dovoljna je jedna vrijednost. Brisanjem broja uklanjaš samo tu mjeru.</p>
    <button className="btn primary big" disabled={invalid||conflict||!m.date||m.date>iso()||!hasData} onClick={()=>{
      onChange({...data,measurements:[...data.measurements.filter(o=>o.id!==m.id),{...m,steps}]});onClose()
    }}><Check/>Spremi mjerenje</button>
    {original&&<button className="btn danger" onClick={()=>{onChange({...data,measurements:data.measurements.filter(o=>o!==original)},'Mjerenje uklonjeno');onClose()}}><Trash2/>Ukloni dnevni unos</button>}
  </div></Modal>
}
export function StepGoal({data,onChange,onClose}:Change){
  const [input,setInput]=useState(String(data.settings.stepGoal??''))
  const goal=readSteps(input)
  const invalid=goal===0||Number.isNaN(goal)
  return <Modal title="Dnevni cilj koraka" onClose={onClose}>
    <form className="stack" onSubmit={e=>{
      e.preventDefault()
      if(invalid)return
      onChange({...data,settings:{...data.settings,stepGoal:goal}});onClose()
    }}>
      <label className="field">Cilj koraka<input type="text" inputMode="numeric" autoFocus autoComplete="off" placeholder="npr. 10000" value={input}
        onFocus={e=>e.target.select()} aria-invalid={invalid} onChange={e=>setInput(e.target.value)}/></label>
      {invalid&&<small className="error" role="alert">Upiši cijeli broj od 1 do 999.999.</small>}
      <p className="muted">Cilj vrijedi za prikaz svih dana. Za uklanjanje cilja ostavi polje prazno.</p>
      <button className="btn primary big" type="submit" disabled={invalid}><Check/>Spremi cilj</button>
    </form>
  </Modal>
}
export function comparison(data:Data,s:Session){
  for(const l of s.lifts){
    const prev=prior(data,s,l)
    if(!prev||!work(l).length)continue
    const a=work(l),b=work(prev.match)
    const best=(set:LiftSet[])=>Math.max(...set.map(x=>estimate(x.kg,x.reps)??0))
    let diff=''
    if(a.length===b.length&&a.every((x,i)=>x.kg===b[i].kg)){
      const sum=(set:LiftSet[])=>set.reduce((r,x)=>r+x.reps,0)
      const delta=sum(a)-sum(b)
      if(l.unit)diff=(a.some(x=>x.kg)?'Ista kilaža, ':'')+(delta?(delta>0?'+':'−')+amount(Math.abs(delta),l.unit)+' ukupno':'isti rezultat')
      else diff=delta?'Ista kilaža, '+(delta>0?'+':'')+delta+' pon.':'Ista kilaža i broj ponavljanja'
    }else if(!l.unit&&best(a)&&best(b)){
      const delta=best(a)-best(b)
      diff='Procjena 1RM '+(delta>0?'+':'')+fmt(delta,1)+' kg'
    }
    if(diff)return l.name+' · '+diff+' u odnosu na '+niceDate(prev.session.date)
  }
}
export function RecordDialog({data,id,draft,onClose,onChange,onRepeat}:Change&{id?:string;draft?:Session;onRepeat?:(s:Session)=>void}){
  const original=draft??data.sessions.find(o=>o.id===id)!
  const [s,set]=useState(()=>structuredClone(original))
  const [edit,setEdit]=useState(!!draft)
  const patch=(p:Partial<Session>)=>set({...s,...p})
  const lift=(l:Lift,p:Partial<Lift>)=>patch({lifts:s.lifts.map(a=>a===l?{...l,...p}:a)})
  const entry=(l:Lift,r:LiftSet,p:Partial<LiftSet>)=>lift(l,{entries:l.entries.map(a=>a===r?{...r,...p}:a)})
  const count=s.lifts.reduce((n,l)=>n+work(l).length,0)
  const text=comparison(data,s)
  const strength=s.plan.kind==='snaga'
  return <Modal title={draft?'Upiši prošli trening':edit?'Uredi zapis':'Sažetak treninga'} onClose={onClose}>
    <div className="stack">
      <div className="between"><div><h3>{s.plan.name}</h3><span className="muted">{niceDate(s.date)} · {s.variant}</span></div>
        {!edit&&<button className="btn" onClick={()=>setEdit(true)}><Pencil/>Uredi</button>}</div>
      {draft&&strength&&<p className="muted">Predložene su planirane vrijednosti. Ispravi ih prema odrađenom i isključi serije koje nisi napravio.</p>}
      {edit?<><label className="field">Datum<input type="date" value={s.date} max={iso()} onChange={e=>patch({date:e.target.value})}/></label>
        <div className="fields"><Num label="Trajanje (min)" optional value={s.minutes} max={10080} onValue={n=>patch({minutes:isNaN(n)?undefined:n})}/>
          <Num label="Ukupni napor" optional value={s.effort} min={1} max={10} onValue={n=>patch({effort:n||undefined})}/></div>
        <label className="field">Bilješka<textarea value={s.note??''} onChange={e=>patch({note:e.target.value})}/></label></>:<>
        <div className="summary-stats">
          <div><small>Trajanje</small><b>{s.minutes!=null?fmt(s.minutes)+' min':'—'}</b></div>
          {strength&&<><div><small>Radne serije</small><b>{s.source&&!s.lifts.length?"—":count}</b></div><div><small>Volumen</small><b>{s.source&&!s.lifts.length?"—":fmt(volume(s))+" kg"}</b></div></>}
        </div>
        {text&&<p className="highlight">{text}</p>}
        {s.effort!=null&&<div>Napor treninga · {s.effort}/10</div>}
        {s.note&&<p className="note">{s.note}</p>}
        {s.plan.after&&<p className="muted">{s.plan.after}</p>}
      </>}
      {s.lifts.map(l=><div className="stack" key={l.id}>
        <div><h3>{l.name}</h3>{edit?<label className="field">Oprema<select value={l.equipment} onChange={e=>{
          const gear=e.target.value as Equipment
          const saved=original.lifts.find(old=>old.id===l.id)
          lift(l,{equipment:gear,catalogId:saved?.equipment===gear?saved.catalogId:undefined})
        }}>{equipment.map(k=><option key={k}>{k}</option>)}</select></label>:<small className="muted">{l.equipment}{l.equipment==='bučice'?' · po ruci':''}</small>}</div>
        {l.entries.map((r,i)=>{
          const label=r.warmup?'Zagrijavanje '+(i+1):(i+1-l.warmup)+'. serija'
          return edit?<div key={r.id} className="stack inset">
            <label className="row"><input type="checkbox" checked={r.done} onChange={e=>entry(l,r,{done:e.target.checked,skipped:!e.target.checked})}/>{label} · odrađeno</label>
            {r.done&&<div className="fields three">
              <Num label={l.equipment==='bučice'?'kg po ruci':'Kilaža (kg)'} value={r.kg} onValue={kg=>entry(l,r,{kg})}/>
              <Num label={l.unit==='m'?'Metri':l.unit==='s'?'Vrijeme (s)':'Ponavljanja'} min={1} max={l.unit?9999:2000} integer value={r.reps} onValue={reps=>entry(l,r,{reps})}/>
              <Num label="RPE" optional min={1} max={10} value={r.rpe} onValue={n=>entry(l,r,{rpe:n||undefined})}/>
            </div>}
          </div>:<div key={r.id} className="between"><span className="muted">{label}</span><b>{r.done?(l.unit?setText(r.kg,r.reps,l.unit):fmt(r.kg)+' kg × '+r.reps)+(r.rpe?' · RPE '+fmt(r.rpe):''):'Neodrađeno'}</b></div>
        })}
      </div>)}
      {s.source&&<small className="muted">Izvor · {s.source}</small>}
      {!edit&&onRepeat&&(!strength||count>0)&&<button className="btn" onClick={()=>onRepeat(s)}><Repeat2/>Ponovi trening danas</button>}
      {edit&&<><button className="btn primary big" disabled={!s.date||s.date>iso()||s.lifts.some(l=>l.entries.some(r=>r.done&&!r.reps))||(!!draft&&strength&&!count)} onClick={()=>{
        if(draft)onChange({...data,sessions:[...data.sessions,placePast(data,s)]},'Trening dodan')
        else onChange({...data,sessions:data.sessions.map(o=>o===original?s:o)})
        onClose()
      }}><Check/>{draft?'Spremi trening':'Spremi izmjene'}</button>
        {!draft&&<button className="btn danger" onClick={()=>{onChange({...data,sessions:data.sessions.filter(o=>o!==original)},'Trening uklonjen');onClose()}}><Trash2/>Ukloni trening</button>}</>}
    </div>
  </Modal>
}
