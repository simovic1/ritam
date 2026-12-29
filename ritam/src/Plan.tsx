import { useMemo,useRef,useState } from 'react'
import { ArrowDown,ArrowUp,ArrowLeftRight,CalendarPlus,Check,ChevronDown,Copy,Play,Plus,Trash2 } from 'lucide-react'
import { fmt,rangeText,setText,niceDate,uid,addDays,iso,monday,weekday,type Exercise,type Template,type Data,type Period,type Kind,type Variant,type Session,type Unit } from './model'
import { blank,copyPeriod,editCount,periodAt,startSession,unitFields,unitNames,variantExercises,type Slot } from './planLogic'
import { ExercisePicker } from './ExercisePicker'
import { Modal } from './Modal'
import { prepareLift,proposeLift,type Target } from './workoutLogic'

type AppData={data:Data;onChange:(d:Data)=>void}
export const days=['Pon','Uto','Sri','Čet','Pet','Sub','Ned']
const kinds:Kind[]=['snaga','kardio','BJJ','šetnja']
export function Num({label,value,min=0,max=2000,integer=false,optional=false,onValue}:{label:string;value?:number;min?:number;max?:number;integer?:boolean;optional?:boolean;onValue:(n:number)=>void}){
  const [draft,setDraft]=useState<string>()
  const parsed=draft?.trim().replace(',','.')
  const n=Number(parsed)
  const valid=!!parsed&&/^\d+(\.\d{1,2})?$/.test(parsed)&&n>=min&&n<=max&&(!integer||Number.isInteger(n))
  const error=draft!==undefined&&!valid&&!(optional&&!parsed)
  return <label className="field">{label}
    <input type="text" inputMode={integer?'numeric':'decimal'} value={draft??(value==null?'':fmt(value))} placeholder={optional?'—':undefined}
      aria-invalid={error} onFocus={e=>e.target.select()} onChange={e=>{
        const text=e.target.value.replace(',','.')
        setDraft(e.target.value)
        const num=Number(text)
        if(!text.trim()&&optional)onValue(NaN)
        else if(/^\d+(\.\d{1,2})?$/.test(text)&&num>=min&&num<=max&&(!integer||Number.isInteger(num)))onValue(num)
      }} onBlur={()=>setDraft(undefined)}/>
      {error&&<small className="error">Raspon {min}–{max}</small>}
  </label>
}
function ExerciseEditor({e,patch,replace,remove,move,first,last,simple=false}:{e:Exercise;patch:(p:Partial<Exercise>)=>void;replace:()=>void;remove:()=>void;move:(n:number)=>void;first:boolean;last:boolean;simple?:boolean}){
  // Typing "12" passes through "1". Clamp related counts against their
  // values at focus time so the first digit doesn't overwrite them.
  const initial=useRef(e)
  return <details className="exercise-editor">
    <summary><span>{e.name}<small>{e.sets} × {rangeText(e)} · {fmt(e.kg)} kg{e.equipment==='bučice'?' po ruci':''} · {e.equipment}</small></span><ChevronDown/></summary>
    <div className="stack">
      <button className="btn" onClick={replace}><ArrowLeftRight/>Zamijeni vježbu ili opremu</button>
      <label className="field">Mjeri se<select value={e.unit??'reps'} onChange={a=>patch(unitFields(a.target.value==='reps'?undefined:a.target.value as Unit))}>
        {Object.entries(unitNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
      <div className="fields three" onFocusCapture={()=>{initial.current=e}}>
        <Num label="Serije" value={e.sets} integer min={1} max={50} onValue={n=>patch(editCount(initial.current,'sets',n))}/>
        <Num label={e.unit?`Od (${e.unit})`:"Pon. od"} integer value={e.min} min={1} max={e.unit?9999:500} onValue={n=>patch(editCount(initial.current,'min',n))}/>
        <Num label={e.unit?`Do (${e.unit})`:"Pon. do"} integer value={e.max} min={1} max={e.unit?9999:500} onValue={n=>patch(editCount(initial.current,'max',n))}/>
        <Num label={e.equipment==='bučice'?'kg po ruci':'Kilaža (kg)'} value={e.kg} onValue={kg=>patch({kg})}/>
        <Num label="Ciljni RPE" value={e.rpe} optional min={1} max={10} onValue={rpe=>patch({rpe:rpe||undefined})}/>
        <Num label="Odmor (s)" value={e.rest} integer max={3600} onValue={rest=>patch({rest})}/>
        <Num label="Zagrijavanje" value={e.warmup} integer max={20} onValue={warmup=>patch({warmup})}/>
        {!simple&&<>
          <Num label="Skraćeni" optional value={e.short} integer max={e.sets} onValue={short=>patch({short:isNaN(short)?undefined:short})}/>
          <Num label="10 min" optional value={e.quick} integer max={e.sets} onValue={quick=>patch({quick:isNaN(quick)?undefined:quick})}/>
        </>}
      </div>
      {!simple&&<><small className="muted">Za kraće varijante upiši broj radnih serija. Nula izostavlja vježbu, prazno ostavlja izbor prije treninga.</small>
        <div className="fields"><label className="field">Mišićna skupina<input value={e.muscle??''} onChange={a=>patch({muscle:a.target.value})}/></label>
          <label className="field">Superserija<input placeholder="Oznaka grupe" value={e.superset??''} onChange={a=>patch({superset:a.target.value})}/></label></div>
        <label className="row"><input type="checkbox" checked={!!e.main} onChange={a=>patch({main:a.target.checked})}/>Glavno dizanje</label>
      </>}
      <label className="field">Napomena<input value={e.note??''} onChange={a=>patch({note:a.target.value})}/></label>
      <div className="between">
        <div className="row"><button className="icon" aria-label="Pomakni gore" disabled={first} onClick={()=>move(-1)}><ArrowUp/></button>
          <button className="icon" aria-label="Pomakni dolje" disabled={last} onClick={()=>move(1)}><ArrowDown/></button></div>
        <button className="btn danger" onClick={remove}><Trash2/>Ukloni</button>
      </div>
    </div>
  </details>
}
function ExerciseList({data,items,update,simple=false}:{data:Data;items:Exercise[];update:(items:Exercise[])=>void;simple?:boolean}){
  const [picker,setPicker]=useState<'add'|Exercise>()
  const [replaced,setReplaced]=useState<{before:Exercise;after:string}>()
  const [deleted,setDeleted]=useState<{e:Exercise;i:number}>()
  return <div className="stack">
    <div>{items.map((e,i)=><ExerciseEditor key={e.id} e={e} simple={simple} patch={p=>update(items.map(l=>l===e?{...l,...p}:l))}
      replace={()=>setPicker(e)}
      remove={()=>{setDeleted({e,i});update(items.filter(l=>l!==e))}}
      move={n=>{const es=[...items];es.splice(i,1);es.splice(i+n,0,e);update(es)}}
      first={!i} last={i===items.length-1}/>)}</div>
    {deleted&&<button className="btn" onClick={()=>{const es=[...items];es.splice(deleted.i,0,deleted.e);update(es);setDeleted(undefined)}}>Vrati · {deleted.e.name}</button>}
    {replaced&&items.some(e=>e.id===replaced.after)&&<button className="btn" onClick={()=>{
      update(items.map(e=>e.id===replaced.after?replaced.before:e));setReplaced(undefined)
    }}>Poništi zamjenu · {replaced.before.name}</button>}
    <button className="btn" onClick={()=>setPicker('add')}><Plus/>Dodaj vježbu</button>
    {picker&&<ExercisePicker data={data} onClose={()=>setPicker(undefined)} onPick={e=>{
      if(picker==='add'){update([...items,e]);return}
      setReplaced({before:picker,after:e.id})
      update(items.map(x=>x.id===picker.id?{...e,superset:x.superset}:x))
    }}/>}
  </div>
}

type Proposal=NonNullable<ReturnType<typeof proposeLift>>&{e:Exercise}
const targetText=(t:Target,unit?:Unit)=>unit?setText(t.kg,t.reps,unit):(t.kg?fmt(t.kg)+' × ':'')+t.reps+(t.kg?'':' pon.')
function Proposals({rows,apply}:{rows:Proposal[];apply:(rows:Proposal[])=>void}){
  const offers=rows.filter(r=>r.offer),carried=rows.filter(r=>r.carried?.slice(0,r.e.sets).some(Boolean))
  return <>
    {offers.length>0&&<section className="inset stack" aria-label="Prijedlog kilaže">
      <div className="between"><b>Prijedlog kilaže</b>
        {offers.length>1&&<button className="btn" onClick={()=>apply(offers)}>Primijeni sve</button>}</div>
      {offers.map(row=>{
        const {e,previous,raised,date}=row
        const label=[...new Set(row.offer!.slice(0,e.sets).map(o=>fmt(o.kg)))].join(' / ')+' kg'
        return <div className="between" key={e.id}>
          <span>{e.name}<br/><small className="muted">{niceDate(date)} · {previous.map(t=>targetText(t,e.unit)).join(', ')}{raised?' · gornja granica dosegnuta':''}</small></span>
          <button className="btn" style={{flex:'none',maxWidth:'50%'}} aria-label={'Primijeni '+label+' · '+e.name} onClick={()=>apply([row])}>{label}</button>
        </div>
      })}
    </section>}
    {carried.length>0&&<section className="inset stack" aria-label="Iz prošlog treninga">
      <b>Iz prošlog treninga</b>
      {carried.map(({e,carried})=><div key={e.id}>{e.name}<br/>
        <small className="muted">{Array.from({length:e.sets},(_,i)=>carried?.[i]?targetText(carried[i],e.unit):'po planu').join(', ')}</small></div>)}
    </section>}
  </>
}
export function Start({data,date,slot,onClose,onStart,initial,past=false}:{past?:boolean;data:Data;date:string;slot?:Slot;onClose:()=>void;onStart:(s:Session)=>void;initial?:Template}){
  const available=periodAt(data,date)?.templates??[]
  const [original,choose]=useState(()=>slot?.template??initial??blank('Slobodni trening'))
  const [variant,setVariant]=useState<Variant>('Cijeli')
  const [items,setItems]=useState(()=>variantExercises(original,'Cijeli'))
  const [custom,setCustom]=useState(!slot&&(!initial||!data.periods.some(p=>p.templates.some(t=>t.id===initial.id))))
  const strength=original.kind==='snaga'
  // A manual weight stays as entered. An accepted offer keeps a target per set.
  const [choices,setChoices]=useState<Record<string,Target[]|'manual'>>({})
  function change(t:Template,v:Variant){setChoices({});choose(t);setVariant(v);setItems(variantExercises(t,v))}
  function update(next:Exercise[]){
    const changed=next.filter(e=>{
      const old=items.find(i=>i.id===e.id)
      return old&&(e.kg!==old.kg||e.unit!==old.unit||(!!choices[e.id]&&(e.min!==old.min||e.max!==old.max)))
    })
    if(changed.length)setChoices({...choices,...Object.fromEntries(changed.map(e=>[e.id,'manual' as const]))})
    setItems(next)
  }
  function accept(rows:Proposal[]){
    const offers=new Map(rows.map(r=>[r.e.id,r.offer!]))
    setChoices({...choices,...Object.fromEntries(offers)})
    setItems(items.map(e=>({...e,kg:offers.get(e.id)?.[0].kg??e.kg})))
  }
  const proposals=useMemo(()=>past||!strength?[]:items.flatMap(e=>{
    const found=choices[e.id]?undefined:proposeLift(data,{id:'',date,startedAt:Infinity},e,custom?undefined:original)
    return found?[{...found,e}]:[]
  }),[data,date,items,choices,custom,original,past,strength])
  const snapshot=custom?{...original,exercises:strength?items:[],name:original.name.trim()||'Slobodni trening'}:original
  const excessive=strength&&items.some(e=>e.sets>50||e.warmup>20)
  function begin(){
    const session=startSession(snapshot,items,date,variant,slot?.key)
    if(!past)session.lifts=session.lifts.map((lift,i)=>{
      const choice=choices[items[i].id]
      return prepareLift(data,session,lift,choice==='manual',custom?undefined:original,Array.isArray(choice)?choice:undefined)
    })
    onStart(session)
  }
  return <Modal title={past?'Upiši prošli trening':'Započni trening'} onClose={onClose}><div className="stack">
    <span className="muted">{new Date(date+'T12:00:00').toLocaleDateString('hr',{weekday:'long',day:'numeric',month:'long'})}</span>
    {!slot&&available.length>0&&<label className="field">Iz plana<select value={custom?'':original.id} onChange={e=>{
      const t=available.find(t=>t.id===e.target.value);setCustom(!t);change(t??blank('Slobodni trening'),'Cijeli')
    }}><option value="">Slobodni trening</option>{available.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
    {custom?<div className="fields">
      <label className="field">Naziv<input maxLength={100} value={original.name} onChange={e=>choose({...original,name:e.target.value})}/></label>
      <label className="field">Vrsta<select value={original.kind} onChange={e=>choose({...original,kind:e.target.value as Kind})}>{kinds.map(k=><option key={k}>{k}</option>)}</select></label>
    </div>:<h3>{original.name}</h3>}
    {!custom&&strength&&<div className="seg">{(['Cijeli','Skraćeni','10 min'] as Variant[]).map(v=><button key={v} aria-pressed={variant===v} onClick={()=>{if(variant!==v)change(original,v)}}>{v}</button>)}</div>}
    {original.before&&<p>{original.before}</p>}
    {original.instructions&&<p className="muted">{original.instructions}</p>}
    {strength&&<><small className="muted">{items.length?'Dodirni vježbu za promjenu serija i opterećenja. Izmjene vrijede samo za ovaj trening.':'Odaberi vježbe za ovaj trening.'}</small>
      <Proposals rows={proposals} apply={accept}/>
      <ExerciseList simple data={data} items={items} update={update} key={original.id+variant}/>
      {excessive&&<p role="alert" className="error">Provjeri broj serija. Po vježbi možeš zadati do 50 radnih serija i 20 za zagrijavanje.</p>}
    </>}
    <button className="btn primary big" disabled={excessive||strength&&(!items.length||items.some(e=>!e.name.trim()))} onClick={begin}>{past?<><Check/>Upiši rezultate</>:<><Play/>Kreni</>}</button>
  </div></Modal>
}

export function Plan({data,onChange,onStart}:{onStart:(t:Template)=>void}&AppData){
  const [pid,setPid]=useState(()=>periodAt(data,iso())?.id??data.periods[0]?.id)
  const [edit,setEdit]=useState<string>()
  const [creation,setCreation]=useState<'new'|'copy'>()
  const [start,setStart]=useState(iso())
  const [label,setLabel]=useState('')
  const [undo,setUndo]=useState<{period:Period;template?:Template}>()
  const sorted=[...data.periods].sort((a,b)=>a.start.localeCompare(b.start))
  const p=sorted.find(p=>p.id===pid)??sorted[0]
  const t=p?.templates.find(t=>t.id===edit)
  const updatePeriods=(periods:Period[])=>onChange({...data,periods})
  const patchPeriod=(a:Partial<Period>)=>updatePeriods(data.periods.map(r=>r===p?{...p,...a}:r))
  const patch=(a:Partial<Template>)=>patchPeriod({templates:p.templates.map(k=>k===t?{...k,...a}:k)})
  function create(mode:'new'|'copy'){
    let d=data.periods.length?addDays(monday(iso()),7):iso()
    while(data.periods.some(p=>p.start===d)) d=addDays(d,7)
    setStart(d);setLabel(mode==='copy'?p.name+' · kopija':'Moj plan');setCreation(mode)
  }
  function addTemplate(){
    const tag=String.fromCharCode(65+p.templates.length%26)
    const next={...blank('Trening '+tag),label:tag,days:[weekday(p.start)]}
    patchPeriod({templates:[...p.templates,next]});setEdit(next.id)
  }
  function remove(template?:Template){
    setUndo({period:p,template})
    if(template)patchPeriod({templates:p.templates.filter(x=>x!==template)})
    else updatePeriods(data.periods.filter(x=>x!==p))
    setEdit(undefined)
  }
  function restore(){
    if(!undo)return
    if(undo.template&&p?.id===undo.period.id)patchPeriod({templates:[...p.templates,undo.template]})
    else if(!undo.template&&!data.periods.some(k=>k.start===undo.period.start)){updatePeriods([...data.periods,undo.period]);setPid(undo.period.id)}
    setUndo(undefined)
  }
  const next=sorted[sorted.indexOf(p)+1]
  return <div className="stack">
    <div className="between wrap">
      <button className="btn" onClick={()=>create('new')}><CalendarPlus/>Novo razdoblje</button>
      {p&&<button className="btn" onClick={()=>create('copy')}><Copy/>Kopiraj razdoblje</button>}
    </div>
    {undo&&(!undo.template||p?.id===undo.period.id)&&<button className="btn" onClick={restore}>Poništi brisanje · {undo.template?.name??undo.period.name}</button>}
    {!p?<div className="card stack"><h2>Počni s jednim tjednom</h2><p className="muted">U novom razdoblju dodaj treninge i odaberi dane kada se ponavljaju. Plan možeš uvesti i u Postavkama.</p></div>:
      <><div className="card stack">
        <div className="between wrap"><select className="fit" aria-label="Razdoblje" value={p.id} onChange={e=>setPid(e.target.value)}>{sorted.map(k=><option key={k.id} value={k.id}>{k.name} · {k.start}</option>)}</select>
        <button className="icon danger" aria-label="Ukloni razdoblje" onClick={()=>remove()}><Trash2/></button></div>
        <div className="fields"><label className="field">Naziv razdoblja<input value={p.name} onChange={e=>patchPeriod({name:e.target.value})} onBlur={()=>!p.name.trim()&&patchPeriod({name:'Moj plan'})}/></label>
          <label className="field">Početak<input type="date" value={p.start} onChange={e=>{if(e.target.value&&!data.periods.some(k=>k.start===e.target.value))patchPeriod({start:e.target.value})}}/></label></div>
        <p className="muted">{next?'Završava '+addDays(next.start,-1)+'.':'Vrijedi do početka sljedećeg razdoblja.'} Izmjene se spremaju odmah.</p>
        <div className="week plan-days">{days.map((d,i)=><div key={d}><small>{d}</small><b>{p.templates.filter(t=>t.days.includes(i+1)).map(t=>t.label||t.name[0]).join(' · ')||'–'}</b></div>)}</div>
      </div>
      <div className="between wrap"><h2>Treninzi</h2><button className="btn primary" onClick={addTemplate}><Plus/>Dodaj trening</button></div>
      {p.templates.map(k=><div className="card stack" key={k.id}>
        <div className="between"><div><h3>{k.name}</h3><small className="muted">{k.kind} · {k.days.map(d=>days[d-1]).join(', ')||'Bez termina'}</small></div>
          <button className="btn" onClick={()=>setEdit(k.id)}>Uredi</button></div>
        {k.kind==='snaga'&&k.exercises.map(e=><div className="between" key={e.id}><span>{e.name}</span><b>{e.sets} × {rangeText(e)} · {fmt(e.kg)} kg</b></div>)}
        <button className="btn" onClick={()=>onStart(k)}><Play/>Pokreni danas</button>
      </div>)}
      </>}
    {creation&&<Modal title={creation==='new'?'Novo razdoblje':'Kopiraj razdoblje'} onClose={()=>setCreation(undefined)}>
      <div className="stack"><label className="field">Naziv<input value={label} onChange={e=>setLabel(e.target.value)}/></label>
        <label className="field">Datum početka<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
        {data.periods.some(k=>k.start===start)&&<p className="error">Na taj datum već počinje drugo razdoblje.</p>}
        <button className="btn primary" disabled={!start||!label.trim()||data.periods.some(k=>k.start===start)} onClick={()=>{
          const period=creation==='copy'?copyPeriod(p,start):{id:uid(),templates:[],start,name:''}
          period.name=label.trim();setPid(period.id);updatePeriods([...data.periods,period]);setCreation(undefined);setUndo(undefined)
        }}>Spremi razdoblje</button>
      </div>
    </Modal>}
    {t&&<Modal title="Uredi trening" onClose={()=>setEdit(undefined)}><div className="stack">
      <div className="fields"><label className="field">Naziv treninga<input value={t.name} maxLength={100} onChange={e=>patch({name:e.target.value})} onBlur={()=>!t.name.trim()&&patch({name:'Trening'})}/></label>
        <label className="field">Oznaka<input maxLength={5} value={t.label} onChange={e=>patch({label:e.target.value})}/></label></div>
      <label className="field">Vrsta<select value={t.kind} onChange={e=>patch({kind:e.target.value as Kind})}>{kinds.map(k=><option key={k}>{k}</option>)}</select></label>
      <div className="week select-days">{days.map((d,i)=><button key={d} aria-pressed={t.days.includes(i+1)} onClick={()=>patch({days:t.days.includes(i+1)?t.days.filter(x=>x!==i+1):[...t.days,i+1].sort()})}>{d}</button>)}</div>
      {t.kind==='snaga'&&<ExerciseList data={data} items={t.exercises} update={exercises=>patch({exercises})}/>}
      <details className="exercise-editor"><summary>Upute i priprema<ChevronDown/></summary>
        <div className="stack">{(['before','after','instructions'] as const).map((field,i)=><label key={field} className="field">{['Prije treninga','Nakon treninga','Upute po tjednima'][i]}<textarea value={t[field]??''} onChange={e=>patch({[field]:e.target.value})}/></label>)}</div>
      </details>
      <div className="between"><button className="btn danger" onClick={()=>remove(t)}><Trash2/>Ukloni</button><button className="btn primary" onClick={()=>setEdit(undefined)}><Check/>Gotovo</button></div>
    </div></Modal>}
  </div>
}
