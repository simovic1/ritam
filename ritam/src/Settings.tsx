import { useState, useRef } from 'react'
import { Check, CloudOff, Download, FileUp, Bell, Laptop, Minus, Moon, Plus, Sun, Timer, Upload } from 'lucide-react'
import { type Data, fmt, iso, type Preferences, type Profile } from './model'
import { inspectFile, plateSizes, serializePlan, type Preview } from './backup'
import { exportFile } from './storage'
import { Modal } from './Modal'
import { FoodGoals } from './MealEditor'
import { StepGoal } from './Records'
import { armSignal,canStayAwake,playSignal } from './useWorkoutDevice'
import { AppSetup } from './AppSetup'
import type {AppInstall} from './useAppInstall'
import './settings.css'

type Props={data:Data;onChange:(next:Data)=>void;profile:Profile;app:AppInstall;saving:boolean}
const themes=[
  {label:'Uređaj',name:'auto',Icon:Laptop},
  {label:'Svijetla',name:'light',Icon:Sun},
  {label:'Tamna',name:'dark',Icon:Moon},
] as const
const textNumber=(n?:number)=>n===undefined?'':String(n).replace('.',',')
const names={bar:'Masa šipke (kg)',step:'Korak (kg)',massGoal:'Masa (kg)',waistGoal:'Struk (cm)'}
const fileLabels={restore:'Vrati kopiju',plan:'Uvezi plan',legacy:'Uvezi stari dnevnik'}
const fills=['#cf303b','#326dda','#ecb42a','#259b6c','#e4e6ed','#54565c','#bec0c8']

function DecimalField({field,value,onChange}:{field:keyof typeof names;value?:number;onChange:(value:number|undefined)=>void}){
  const [draft,setDraft]=useState<string>()
  const [message,setMessage]=useState('')
  const isGoal=field==='massGoal'||field==='waistGoal'
  function edit(raw:string){
    setDraft(raw)
    setMessage('')
    if(isGoal&&!raw.trim()){onChange(undefined);return}
    const n=Number(raw.replace(',','.'))
    if(/^\d+([.,]\d{1,3})?$/.test(raw.trim())&&n>0&&n<=9999) onChange(n)
    else setMessage('Unesi broj od 0,001 do 9.999.')
  }
  return <label className={'field pref-number '+field}>
    {names[field]}
    <input inputMode="decimal" value={draft??textNumber(value)} placeholder={isGoal?'Bez cilja':undefined}
      onChange={event=>edit(event.target.value)} aria-invalid={Boolean(message)}
      onKeyDown={event=>{if(event.key==='Enter'||event.key==='Escape')event.currentTarget.blur()}}
      onBlur={()=>{setDraft(undefined);setMessage('')}}/>
    {message && draft && !/[.,]$/.test(draft)&&<small role="alert">{message}</small>}
  </label>
}

export function Settings({data,onChange,profile,app,saving}:Props){
  const {settings}=data
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [backupAction,setBackupAction]=useState(true)
  const [pending,setPending]=useState<{preview:Preview;original:Data;filename:string}>()
  const [goals,showGoals]=useState<'food'|'steps'>()
  const [busy,setBusy]=useState(false)
  const chooser=useRef<HTMLInputElement>(null)
  const mode=useRef<Preview['mode']>('restore')
  const update=(patch:Partial<Preferences>)=>onChange({...data,settings:{...settings,...patch}})
  const changePairs=(size:number,n:number)=>update({pairs:{...settings.pairs,[size]:n}})
  const fields=(keys:(keyof typeof names)[])=>keys.map(field=><DecimalField key={field} field={field} value={settings[field]}
    onChange={value=>update({[field]:value})}/>)

  async function download(planOnly=false){
    setBusy(true)
    setBackupAction(!planOnly)
    setNotice('')
    setError('')
    try{
      const contents=planOnly?serializePlan(data):await exportFile(profile,data)
      const url=URL.createObjectURL(new Blob([contents],{type:'application/json'}))
      const a=document.createElement('a')
      a.href=url
      a.download='ritam-'+(profile==='demo'?'primjer-':'')+iso()+(planOnly?'-plan.json':'-kopija.json')
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(()=>URL.revokeObjectURL(url),30_000)
      setNotice(planOnly?'Plan je pripremljen za preuzimanje.':'Kopija je pripremljena za preuzimanje.')
    }catch{setError('Izvoz nije uspio. Provjeri lokalnu pohranu pa pokušaj ponovo.')}
    finally{setBusy(false)}
  }
  function choose(kind:Preview['mode']){
    setError('');setNotice('')
    setBackupAction(kind==='restore')
    mode.current=kind
    chooser.current?.click()
  }
  async function inspect(file:File){
    setBusy(true)
    try{
      const preview=inspectFile(await file.text(),data,profile,mode.current)
      setPending({preview,original:data,filename:file.name})
    }catch(e){setError(e instanceof Error?e.message:'Datoteka se ne može pročitati.')}
    finally{setBusy(false)}
  }
  function apply(){
    if(!pending||pending.original!==data)return
    onChange(pending.preview.data)
    setPending(undefined)
    setNotice('Uvoz je potvrđen.')
  }
  const p=pending?.preview
  const feedback=<>{error&&<p role="alert" className="pref-error">{error}</p>}{notice&&!saving&&<p className="muted" role="status">{notice}</p>}</>
  return <div className="pref-grid">
    <div className="stack">
      <AppSetup app={app} busy={busy||saving}/>
      <section className="card stack">
        <h2>Izgled</h2>
        <div className="pref-appear" role="group" aria-label="Tema">
          {themes.map(({label,name,Icon})=><button key={name} onClick={()=>update({theme:name})}
            aria-pressed={name===settings.theme}><Icon size={18}/>{label}</button>)}
        </div>
      </section>
      <section className="card stack">
        <h2>Ciljevi</h2>
        <div className="pref-fields">{fields(['massGoal','waistGoal'])}</div>
        <p className="muted">Cilj će se pojaviti na grafu. Izbriši vrijednost za uklanjanje cilja.</p>
        <button className="btn" onClick={()=>showGoals('steps')}>Dnevni cilj koraka{settings.stepGoal?' · '+fmt(settings.stepGoal,0):''}</button>
        <button className="btn" onClick={()=>showGoals('food')}>Dnevni ciljevi prehrane</button>
        {goals==='steps'&&<StepGoal data={data} onChange={onChange} onClose={()=>showGoals(undefined)}/>}
        {goals==='food'&&<FoodGoals data={data} onChange={onChange} onClose={()=>showGoals(undefined)}/>}
      </section>
      <section className="card stack">
        <h2>Pohrana i kopije</h2>
        <div className="pref-local"><CloudOff size={20}/><span><b>{profile==='demo'?'Primjer s izmišljenim podacima':'Samo na ovom uređaju'}</b>
          <small>{profile==='demo'?'Osobni dnevnik je odvojen od primjera.':'Brisanje podataka preglednika uklanja dnevnik. Redovito spremi kopiju.'}</small></span></div>
        <button className="btn primary" disabled={busy} onClick={()=>download()}><Download size={18}/>Izvezi kopiju</button>
        <button className="btn" disabled={busy} onClick={()=>choose('restore')}><Upload size={18}/>{fileLabels.restore}</button>
        <p className="muted">Kopija uključuje mjerenja, obroke, ciljeve, otvoreni trening, vlastite vježbe i favorite. Čuvaj je na privatnom mjestu.</p>
        <input hidden ref={chooser} type="file" accept=".json,application/json" aria-label="JSON datoteka"
          onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void inspect(file)}}/>
        {!pending&&backupAction&&feedback}
      </section>
    </div>
    <div className="stack">
      <section className="card stack">
        <h2>Oprema i odmor</h2>
        <div className="pref-fields">{fields(['bar','step'])}</div>
        <button className="pref-timer" role="switch" aria-checked={settings.rest} onClick={()=>update({rest:!settings.rest})}>
          <Timer size={20}/>Odmor nakon serije<span aria-hidden="true"/>
        </button>
        {settings.rest&&<button className="pref-timer" role="switch" aria-checked={settings.restSignal!==false} onClick={()=>{
          const on=settings.restSignal===false
          update({restSignal:on})
          if(on){armSignal();setTimeout(playSignal,150)}
        }}>
          <Bell size={20}/>Zvuk i vibracija za kraj odmora<span aria-hidden="true"/>
        </button>}
        {canStayAwake()&&<button className="pref-timer" role="switch" aria-checked={!!settings.awake} onClick={()=>update({awake:!settings.awake})}>
          <Sun size={20}/>Zaslon upaljen tijekom treninga<span aria-hidden="true"/>
        </button>}
        <p className="muted">Signal radi dok je Ritam otvoren na zaslonu. Vibracija nije dostupna na iPhoneu.</p>
        <div><h3>Dostupni parovi ploča</h3>
          <p className="muted">Jedan par znači jednu ploču na svakoj strani šipke. Za nedostupnu veličinu postavi nulu.</p></div>
        <div>{plateSizes.map((size,index)=>{
          const n=settings.pairs[size]??0
          const label=fmt(size)+' kg'
          return <div className="pref-plate" key={size}>
            <span className="row"><i style={{background:fills[index]}}/>{label}</span>
            <div className="row">
              <button className="icon" aria-label={'Smanji broj parova od '+label} disabled={!n} onClick={()=>changePairs(size,n-1)}><Minus size={17}/></button>
              <strong aria-label={'Broj parova od '+label}>{n}</strong>
              <button className="icon" aria-label={'Povećaj broj parova od '+label} disabled={n>=99} onClick={()=>changePairs(size,n+1)}><Plus size={17}/></button>
            </div>
          </div>
        })}</div>
      </section>
      <section className="card stack">
        <h2>Plan i stariji zapisi</h2>
        <p className="muted">Dodaj plan iz Ritma ili starije JSON zapise s datumima. Prije potvrde pregledaj što će se dodati.</p>
        <div className="pref-import">{(['plan','legacy'] as const).map(kind=><button key={kind} className="btn" disabled={busy}
          onClick={()=>choose(kind)}><FileUp size={18}/>{fileLabels[kind]}</button>)}</div>
        {data.periods.length>0&&<button className="btn" disabled={busy} onClick={()=>download(true)}><Download size={18}/>Izvezi samo plan</button>}
        {!pending&&!backupAction&&feedback}
      </section>
    </div>
    {pending&&p&&<Modal title={fileLabels[p.mode]} onClose={()=>setPending(undefined)}>
      <div className="stack">
        <div className="pref-filename">{pending.filename}</div>
        <dl className="pref-preview">{([
          ['Novi zapisi',p.added],['Izmijenjeni',p.updated],['Mogući duplikati',p.duplicates],
          ['Neprepoznati',p.ignored],['Za uklanjanje',p.removed],
        ] as const).map(([label,count])=><div key={label} className="between"><dt>{label}</dt><dd>{count}</dd></div>)}</dl>
        {p.mode==='restore'?<>
          <p><b>Povrat zamjenjuje cijeli dnevnik i postavke.</b> Zapisi kojih nema u odabranoj kopiji bit će uklonjeni.</p>
          <button className="btn" disabled={busy} onClick={()=>download()}><Download size={18}/>Spremi trenutnu kopiju</button>
        </>:<p className="muted">Postojeći zapisi ostaju nepromijenjeni. Mogući duplikati se preskaču.</p>}
        {p.warnings.map((warning,i)=><p key={i} className="pref-warning">{warning}</p>)}
        {pending.original!==data&&<p role="alert" className="pref-error">Dnevnik se u međuvremenu promijenio. Ponovno odaberi datoteku.</p>}
        {feedback}
        <div className="pref-import">
          <button className="btn" onClick={()=>setPending(undefined)}>Odustani</button>
          <button className="btn primary" disabled={busy||pending.original!==data||(p.mode!=='restore'&&!p.added)}
            onClick={apply}><Check size={18}/>{p.mode==='restore'?'Zamijeni dnevnik':'Potvrdi uvoz'}</button>
        </div>
      </div>
    </Modal>}
  </div>
}
