import { createRoot } from 'react-dom/client'
import { useState,useEffect,useRef,useCallback } from 'react'
import '@fontsource-variable/archivo/wght.css'
import '@fontsource-variable/archivo/wght-italic.css'
import './base.css'
import { Activity,CalendarDays,ChartNoAxesCombined,Check,ChevronLeft,ChevronRight,ClipboardList,CloudOff,Dumbbell,History as HistoryIcon,Moon,Plus,Scale,Settings2,Sun,X,ArrowRight,CalendarClock,Play,Timer,CalendarCheck2,Undo2 } from 'lucide-react'
import { load,save,watch,StaleDataError } from './storage'
import { iso,at,addDays,monday,niceDate,emptyData,fmt,volume,type Profile,type Data,type Session,type Template } from './model'
import { example,sampleMeals } from './demo'
import { Workout } from './Workout'
import { Barbell } from './Barbell'
import { plateLoad } from './workoutLogic'
import { Progress, History } from './Progress'
import { Plan, Start, days } from './Plan'
import { moveSlot,pastSession,slots,periodAt,repeatTemplate,type Slot } from './planLogic'
import { Settings } from './Settings'
import { MeasurementDialog,RecordDialog,StepGoal,comparison } from './Records'
import { Modal } from './Modal'
import { Library, LibraryCommit } from './Library'
import { BookOpen,Utensils,Smartphone } from 'lucide-react'
import { useAppInstall } from './useAppInstall'
import { useAwake,useRestSignal } from './useWorkoutDevice'
import { offlineLabel } from './AppSetup'
import { MealShortcut,Nutrition } from './NutritionPage'
import { MealEditor,type MealRequest } from './MealEditor'
import { StepChart } from './StepChart'
import './shell.css'

const pages=['Danas','Napredak','Povijest','Plan','Vježbe','Prehrana','Postavke'] as const
const icons=[Dumbbell,ChartNoAxesCombined,HistoryIcon,ClipboardList,BookOpen,Utensils,Settings2]
type Page=typeof pages[number]
const hashes:Record<Page,string>={Danas:'',Napredak:'#napredak',Povijest:'#povijest',Plan:'#plan',Vježbe:'#vjezbe',Prehrana:'#prehrana',Postavke:'#postavke'}
const hashFor=(page:Page)=>hashes[page]
type Dialog={type:'record';id:string}|{type:'past';session:Session}|{type:'measure';date:string;focus?:'mass'|'waist'|'steps'}|{type:'start';date:string;slot?:Slot;initial?:Template}|{type:'move';slot:Slot}|{type:'stepGoal'}|({type:'meal'}&MealRequest)
const profile:Profile=new URLSearchParams(location.search).has('primjer')?'demo':'personal'
function Brand(){
  return <div className="brand"><svg viewBox="0 0 42 32" width="36" height="28" aria-hidden="true"><path fill="currentColor" d="M1 30 11 2h8L9 30zm11 0L22 2h8L20 30zm11 0L33 2h8L31 30z"/></svg>RITAM</div>
}
function MoveDialog({slot,onClose,onMove}:{slot:Slot;onClose:()=>void;onMove:(d?:string)=>void}){
  const [to,setTo]=useState(slot.date)
  return <Modal title={slot.template.name} onClose={onClose}><div className="stack">
    <p className="muted">Izmjena vrijedi samo za termin {niceDate(slot.from)}</p>
    <label className="field">Premjesti na<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
    <button className="btn primary" disabled={!to||to===slot.date} onClick={()=>onMove(to)}>Premjesti trening</button>
    {!slot.skipped&&<button className="btn" onClick={()=>onMove()}>Preskoči termin</button>}
    {(slot.skipped||slot.from!==slot.date)&&<button className="btn" onClick={()=>onMove(slot.from)}>Vrati izvorni termin</button>}
  </div></Modal>
}
function App(){
  const [data,setData]=useState<Data>()
  const [fault,setFault]=useState('')
  const [stale,setStale]=useState(false)
  const [saving,setSaving]=useState(false)
  const pending=useRef<Promise<void>>(Promise.resolve())
  const [page,setPage]=useState<Page>(()=>pages.find(p=>hashFor(p)===location.hash)??'Danas')
  const [mealDate,setMealDate]=useState<string>()
  const [chartKey,setChartKey]=useState<string>()
  const [today,setToday]=useState(iso)
  const [date,setDate]=useState(iso)
  const [dialog,open]=useState<Dialog>()
  const measure=useCallback((day:string,focus?:'mass'|'waist'|'steps')=>open({type:'measure',date:day,focus}),[])
  const stepGoal=useCallback(()=>open({type:'stepGoal'}),[])
  const [expanded,expand]=useState(false)
  const [undo,setUndo]=useState<{data:Data;msg:string}>()
  const [dark,setDark]=useState(()=>matchMedia('(prefers-color-scheme: dark)').matches)
  const app=useAppInstall()
  const lastDay=useRef(today)
  const active=data?.sessions.find(s=>!s.endedAt)
  useRestSignal(!!active,!!data?.settings.rest&&data.settings.restSignal!==false,active?.restUntil)
  useAwake(!!active&&!!data?.settings.awake)
  const isDark=data?.settings.theme==='auto'?dark:data?.settings.theme==='dark'
  useEffect(()=>{
    if(today===lastDay.current)return
    if(date===lastDay.current&&!active&&!dialog)setDate(today)
    lastDay.current=today
  },[today,date,active,dialog])
  useEffect(()=>{
    document.documentElement.dataset.theme=isDark?'dark':'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',isDark?'#121315':'#f0f1ee')
  },[isDark])
  useEffect(()=>{
    const check=()=>setToday(iso())
    const handle=setInterval(check,30000)
    document.addEventListener('visibilitychange',check)
    const media=matchMedia('(prefers-color-scheme: dark)')
    const sync=()=>setDark(media.matches);media.addEventListener('change',sync)
    const stop=watch(profile,()=>setStale(true))
    load(profile).then(async stored=>{
      const d=stored??(profile==='demo'?example(iso()):emptyData())
      if(!stored&&profile==='demo')await save(profile,d)
      setData(d)
      setDate(d.sessions.find(s=>!s.endedAt)?.date??iso())
    }).catch(err=>setFault(err.message))
    return ()=>{stop();clearInterval(handle);document.removeEventListener('visibilitychange',check);media.removeEventListener('change',sync)}
  },[])
  useEffect(()=>{
    if(!saving&&!fault)return
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)
  },[saving,fault])
  function commit(next:Data,msg?:string){
    if(stale)return
    setUndo(msg&&data?{msg,data}:undefined)
    setData(next);setSaving(true)
    const task=save(profile,next);pending.current=task
    task.then(()=>{if(task===pending.current){setSaving(false);setFault('')}}).catch(e=>{
      if(e instanceof StaleDataError)setStale(true)
      if(task===pending.current){setSaving(false);setFault(e.message)}
    })
  }
  function navigate(p:Page,selectedExercise?:string){
    setChartKey(selectedExercise)
    if(location.hash!==hashFor(p))history.replaceState(null,'',location.pathname+location.search+hashFor(p))
    if(p==='Prehrana')setMealDate(undefined)
    setPage(p);open(undefined);window.scrollTo(0,0)
    if(p==='Danas')setDate(active?.date??today)
  }
  if(!data)return <div className="loading"><Brand/>{fault?<><p role="alert">{fault}</p><button className="btn" onClick={()=>location.reload()}>Pokušaj ponovno</button></>:<span>Otvaram dnevnik…</span>}</div>
  const d=data
  const demo=profile==='demo'
  const here=page==='Danas'
  const firstDay=monday(date)
  const week=here?Array.from({length:7},(_,i)=>addDays(firstDay,i)):[]
  const weekPlan=week.flatMap(day=>slots(d,day))
  const weekSessions=here?d.sessions.filter(s=>s.endedAt&&week.includes(s.date)):[]
  const weekDone=weekSessions.length
  const daySessions=weekSessions.filter(s=>s.date===date).sort((a,b)=>a.startedAt-b.startedAt)
  const last=daySessions.at(-1)
  const session=active?.date===date?active:undefined
  const schedule=weekPlan.filter(slot=>slot.date===date&&!slot.session)
  const slot=schedule.find(item=>!item.skipped)
  const planned=slot?.template
  const move=(slot:Slot)=>open({type:'move',slot})
  const close=()=>open(undefined)
  const record=(id:string)=>open({type:'record',id})
  const meal=(request:MealRequest)=>open({type:'meal',...request})
  const chooseMealDay=(day:string)=>setMealDate(day===today?undefined:day)
  const showFood=(day:string)=>{navigate('Prehrana');chooseMealDay(day)}
  const current=here?d.measurements.find(m=>m.date===date):undefined
  const latest=(field:'mass'|'waist')=>d.measurements.reduce<typeof current>((best,m)=>
    m.date<=date&&m[field]!=null&&(!best||m.date>best.date)?m:best,undefined)
  const exercise=session?.lifts[session.current]??planned?.exercises[0]??last?.lifts[0]
  const loggedKg=!planned&&last?.lifts[0]?.entries.findLast(e=>e.done&&!e.warmup)?.kg
  const kg=typeof loggedKg==='number'?loggedKg:exercise?.kg
  const bar=here&&!session&&exercise?.equipment==='šipka'&&kg!=null?plateLoad(kg,d.settings.bar,d.settings.pairs).plates:[25,20,1.25]
  const comparisonText=last&&!slot&&!session?comparison(d,last):undefined
  const kind=planned?.kind??last?.plan.kind
  const homeTitle=planned?.name??last?.plan.name??(periodAt(d,date)?'Dan odmora':d.sessions.length?'Novi trening':'Prvi trening')
  const start=(slot?:Slot,initial?:Template)=>{
    if(active){navigate('Danas');return}
    open({type:'start',date:initial?today:date,slot,initial})
  }
  const jumpDate=(value:string)=>{if(value)setDate(value)}
  const isFuture=date>today
  const chartProps={data:d,today,onRecord:record,onMeasure:measure,onStepGoal:stepGoal}
  const when=at(date).toLocaleDateString('hr-HR',{weekday:'long',day:'numeric',month:'long',year:date.slice(0,4)!==today.slice(0,4)?'numeric':undefined})
  // Daily entries lead the page. A workout in progress stays on top until it ends.
  const dayCards=here&&<div className="home-day">
    <section className="card quick">
      <div className="between wrap">
        <div><h2>Dnevni unos</h2>{current?.mass&&current.sleep!=null&&current.pulse&&<small className="muted">{fmt(current.mass)} kg · {fmt(current.sleep)} h sna · {current.pulse} otk./min</small>}</div>
        <button className="btn" disabled={isFuture} onClick={()=>measure(date)}><Scale/>{current?'Uredi mjerenja':'Upiši mjerenja'}</button>
      </div>
      <div className="quick-stats">
        {(['mass','waist'] as const).map(field=>{const reading=latest(field);return <button key={field} disabled={isFuture} onClick={()=>measure(date,field)}>
          <span>{field==='mass'?'Masa':'Struk'}</span><b>{reading?fmt(reading[field]!)+' '+(field==='mass'?'kg':'cm'):'—'}</b><small>{reading?niceDate(reading.date):'Bez mjerenja'}</small>
        </button>})}
        <button onClick={()=>navigate('Povijest')}><span>Treninzi</span><b>{weekDone}{weekPlan.length?' / '+weekPlan.length:''}</b><small>Ovaj tjedan</small></button>
      </div>
    </section>
    {!isFuture&&<MealShortcut data={d} date={date} onMeal={meal} onOpen={()=>showFood(date)}/>}
    {!isFuture&&<StepChart rows={d.measurements} end={date} today={today} onEdit={measure} goal={d.settings.stepGoal} onGoal={stepGoal}/>}
  </div>
  return <LibraryCommit.Provider value={commit}><div className="shell">
    <aside className="side">
      <Brand/>
      <nav aria-label="Glavni izbornik">
        {pages.map((p,i)=>{const Icon=icons[i];return <button key={p} data-page={p} className={p===page?'selected':''} aria-current={p===page?'page':undefined} onClick={()=>navigate(p)}><Icon/><span>{p}</span></button>})}
      </nav>
      <button className="side-info" onClick={()=>navigate('Postavke')}><CloudOff size={17}/><span>{app.updateAvailable?'Nova verzija':app.offline==='ready'?'Dostupno offline':'Lokalni dnevnik'}</span></button>
    </aside>
    <main>
      <header className="top between">
        <div className="head-title row"><Brand/><h1>{page}</h1>{here&&<span className="date-caption">{when}</span>}</div>
        <div className="row tools">
          {demo&&<><span className="demo-badge">Primjer</span>
            <button className="profile" disabled={saving||!!fault} onClick={()=>location.assign('./'+hashFor(page))}><ArrowRight/>Moj dnevnik</button></>}
          <button className="icon" aria-label={isDark?'Svijetla tema':'Tamna tema'} onClick={()=>commit({...d,settings:{...d.settings,theme:isDark?'light':'dark'}})}>{isDark?<Sun/>:<Moon/>}</button>
          <button className="icon mobile-settings" aria-label="Postavke" aria-current={page==='Postavke'?'page':undefined} onClick={()=>navigate('Postavke')}><Settings2/></button>
        </div>
      </header>
      {!here&&<h1 className="mobile-title">{page}</h1>}
      {fault&&!stale&&<div className="banner" role="alert">{fault}<button className="btn" onClick={()=>commit(d)}>Ponovi spremanje</button></div>}
      {stale&&<Modal title="Dnevnik je izmijenjen" onClose={()=>location.reload()}><div className="stack"><p>Druga kartica spremila je promjene. Ponovno učitaj dnevnik kako bi se prikazali zadnji podaci.</p><button className="btn" onClick={()=>location.reload()}>Učitaj promjene</button></div></Modal>}
      {active&&(!here||!session)&&<button className="resume between" onClick={()=>navigate('Danas')}><span className="row"><Timer/>{active.plan.name}</span><b>Nastavi trening →</b></button>}
      {here&&<>
        {!active&&!demo&&(app.updateAvailable||app.offline==='missing'||(!app.installed&&!d.sessions.length))&&
          <button className="setup-link between" onClick={()=>navigate('Postavke')}>
            <span className="row"><Smartphone size={17}/>{app.updateAvailable?'Dostupna je nova verzija':app.offline==='missing'?'Provjeri rad bez mreže':'Instaliraj Ritam na mobitel'}</span>
            <ChevronRight size={17}/>
          </button>}
        <div className={'week-controls'+(session?' during':'')+(expanded?' expanded':'')}>
          <div className="between">
            {session&&<button className="expand-week" aria-expanded={expanded} onClick={()=>expand(!expanded)}><CalendarDays/>{expanded?'Sakrij tjedan':'Tjedan'}</button>}
            <label className="date-button row"><CalendarDays/><span>{when}</span><input aria-label="Odaberi datum" type="date" value={date} onChange={e=>jumpDate(e.target.value)}/></label>
            <div className="row">
              {date!==today&&<button className="today-link" onClick={()=>jumpDate(today)}>Danas</button>}
              <button className="icon" aria-label="Prethodni tjedan" onClick={()=>jumpDate(addDays(date,-7))}><ChevronLeft/></button>
              <button className="icon" aria-label="Sljedeći tjedan" onClick={()=>jumpDate(addDays(date,7))}><ChevronRight/></button>
            </div>
          </div>
          <div className="week date-strip">
            {week.map((day,i)=>{
              const complete=weekSessions.some(s=>s.date===day)
              const planned=weekPlan.filter(o=>o.date===day)
              const state=active?.date===day?'U tijeku':complete?'Završeno':planned.some(o=>!o.skipped)?'Planirano':planned.length?'Preskočeno':periodAt(d,day)?'Odmor':'Bez zapisa'
              return <button key={day} aria-label={days[i]+' '+niceDate(day)+' · '+state} aria-pressed={day===date} onClick={()=>jumpDate(day)} className={day===today?'is-today':''}>
                <span>{days[i]}</span><b>{at(day).getDate()}</b><i data-state={state}>{state==='Završeno'?<Check/>:state==='Preskočeno'?<X/>:state==='Odmor'?'–':state==='U tijeku'?<Activity/>:state==='Planirano'?planned.find(o=>!o.skipped)?.template.label||'•':''}</i>
              </button>
            })}
          </div>
        </div>
        {!session&&dayCards}
        <div className="home-layout">
          <div className="home-lift">
            {session?<Workout key={session.id} data={d} session={session} onCancel={()=>commit({...d,sessions:d.sessions.filter(s=>s!==session)},'Trening uklonjen')}
              onChange={updated=>{commit({...d,sessions:d.sessions.map(s=>s===session?updated:s)});if(updated.endedAt)window.scrollTo(0,0)}}/>:
            <section className="intro">
              <div className="intro-label row">{last&&!slot?<CalendarCheck2/>:<Dumbbell/>}{planned?'U planu':last?'Završeno':niceDate(date)}</div>
              <h2>{homeTitle}</h2>
              <div className="intro-art">{kind&&kind!=='snaga'?<Activity className="intro-symbol"/>:exercise&&exercise.equipment!=='šipka'?<Dumbbell className="intro-symbol"/>:<Barbell plates={bar??[]}/>}</div>
              {planned?<p>{planned.kind==='snaga'?(planned.exercises.map(e=>e.name).join(' · ')||'Odaberi vježbe prije početka.'):planned.kind}</p>:
                last?<><div className="between"><b>{last.minutes!=null?fmt(last.minutes)+' min':niceDate(last.date)}</b>{last.lifts.length>0&&<b>{fmt(volume(last))} kg · volumen</b>}</div>
                  {comparisonText&&<p>{comparisonText}</p>}</>:
                  <p>{!d.periods.length&&!d.sessions.length?'Odaberi vježbe i upiši prvu seriju. Trening možeš složiti i u Planu.':'Unesi mjerenje ili zabilježi dodatnu aktivnost.'}</p>}
              {last&&!slot?<button className="btn primary big" onClick={()=>record(last.id)}>Pogledaj sažetak<ArrowRight/></button>:isFuture?
                <button className="btn primary big" onClick={()=>navigate('Plan')}><CalendarDays/>Otvori plan</button>:
                <button className="btn primary big" onClick={()=>start(slot)}><Play/>{active?'Nastavi trening':planned?(date<today?'Upiši odrađeni trening':'Kreni'):date<today?'Dodaj prošli trening':'Započni trening'}</button>}
            </section>}
            {(schedule.length>0||daySessions.length>0)&&<div className="card daily-list">
              {schedule.map(item=><div key={item.key} className="between">
                <button disabled={item.skipped||isFuture||!!active} onClick={()=>start(item)}>{item.template.name}<small>{item.skipped?'Preskočeno':item.from!==date?'Premješteno s '+niceDate(item.from):'U planu'}</small></button>
                <button className="icon" aria-label={'Promijeni termin '+item.template.name} onClick={()=>move(item)}><CalendarClock/></button>
              </div>)}
              {daySessions.map(s=><button key={s.id} className="list-item" onClick={()=>record(s.id)}><span>{s.plan.name}<small>Završeno{ s.minutes?' · '+s.minutes+' min':''}</small></span><ChevronRight/></button>)}
              {!isFuture&&!active&&<button className="btn" onClick={()=>start()}><Plus/>Dodaj trening</button>}
            </div>}
          </div>
          <div className="home-progress"><Progress compact {...chartProps} exercise={exercise}/></div>
        </div>
        {session&&dayCards}
      </>}
      {page==='Plan'&&<Plan data={d} onChange={commit} onStart={t=>start(slots(d,today).find(s=>s.template.id===t.id&&!s.skipped&&!s.session),t)}/>}
      {page==='Postavke'&&<Settings data={d} onChange={commit} profile={profile} app={app} saving={saving||!!fault||stale}/>}
      {page==='Vježbe'&&<Library data={d} onStart={t=>start(undefined,t)} onActive={()=>navigate('Danas')} onRecord={record} onProgress={key=>navigate('Napredak',key)}/>}
      {page==='Napredak'&&<Progress {...chartProps} fromLibrary={chartKey}/>}
      {page==='Povijest'&&<History {...chartProps} onFood={showFood}/>}
      {page==='Prehrana'&&<Nutrition data={d} today={today} date={mealDate??today} onDate={chooseMealDay} onChange={commit} onMeal={meal}
        fillDemo={demo&&!d.nutrition.length?()=>{setMealDate(undefined);commit({...d,nutrition:sampleMeals(today)},'Ogledni obroci dodani')}:undefined}/>}
      <footer>{demo?'Izmišljeni podaci · Odvojeno od osobnog dnevnika':fault?'Provjeri spremanje':saving?'Spremam…':'Podaci su samo na ovom uređaju'}
        {page!=='Postavke'&&<button className="mobile-offline" onClick={()=>navigate('Postavke')}>{app.updateAvailable?'Dostupna je nova verzija':offlineLabel[app.offline]}</button>}
      </footer>
    </main>
    {dialog?.type==='meal'&&<MealEditor {...dialog} data={d} onChange={commit} onClose={close}/>}
    {dialog?.type==='move'&&<MoveDialog slot={dialog.slot} onClose={close} onMove={to=>{
      commit(moveSlot(d,dialog.slot,to),to?'Termin premješten':'Termin preskočen');if(to)setDate(to);close()
    }}/>}
    {dialog?.type==='start'&&<Start data={d} date={dialog.date} slot={dialog.slot} initial={dialog.initial} past={dialog.date<today} onClose={close} onStart={s=>{
      if(s.date<today){open({type:'past',session:pastSession(s)});return}
      commit({...d,sessions:[...d.sessions,s]});navigate('Danas');setDate(s.date)
    }}/>}
    {dialog?.type==='record'&&<RecordDialog data={d} id={dialog.id} onClose={close} onChange={commit} onRepeat={active?undefined:s=>start(undefined,repeatTemplate(s))}/>}
    {dialog?.type==='past'&&<RecordDialog data={d} draft={dialog.session} onClose={close} onChange={commit}/>}
    {dialog?.type==='measure'&&<MeasurementDialog data={d} date={dialog.date} focus={dialog.focus} onClose={close} onChange={commit}/>}
    {dialog?.type==='stepGoal'&&<StepGoal data={d} onClose={close} onChange={commit}/>}
    {undo&&<div className="snack row" role="status">{undo.msg}<button onClick={()=>commit(undo.data)} className="row"><Undo2/>Poništi</button><button className="icon" aria-label="Zatvori obavijest" onClick={()=>setUndo(undefined)}><X/></button></div>}
  </div></LibraryCommit.Provider>
}

createRoot(document.getElementById('root')!).render(<App/>)
