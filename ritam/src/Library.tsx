import {createContext,memo,useContext,useMemo,useRef,useState} from 'react'
import {ArrowRight,ChartNoAxesCombined,ChevronDown,Clock3,Dumbbell,Globe,Info,ScanLine,Pencil,Play,Plus,Search,SlidersHorizontal,Star,Trophy,X} from 'lucide-react'
import {equipment,localItems,movements,muscles,toggleFavorite,updateItem,type LibraryItem,type Movement,type Muscle} from './catalog'
import {asExercise,filterRows,initialFilters,libraryRows,usageCount,type ExerciseRow,type Filters,type Scope} from './libraryLogic'
import {amount,exerciseKey,fmt,setText,niceDate,type Data,type Equipment,type Exercise,type Template} from './model'
import {blank,unitNames} from './planLogic'
import {makeLift,prepareLift} from './workoutLogic'
import {Anatomy,MuscleIcon} from './Anatomy'
import {Modal} from './Modal'
import {Credit,LibraryForm} from './LibraryForm'
import {RemoteExercise} from './RemoteExercise'
import './library.css'

export const LibraryCommit=createContext<(d:Data,message?:string)=>void>(()=>{throw Error('Dnevnik nije otvoren.')})
interface Props{
  data:Data
  pick?:(e:Exercise)=>void
  onStart?:(template:Template)=>void
  onActive?:()=>void
  onRecord?:(id:string)=>void
  onProgress?:(key:string)=>void
}
type Overlay={type:'remote'}|{type:'edit';draft:Partial<LibraryItem>;editing?:boolean}|
  {type:'detail'|'use';id:string}
const scopeNames:Scope[]=['Sve','Favoriti','Nedavno','Moje']
function Fav({row,toggle}:{row:ExerciseRow;toggle:()=>void}){
  return <button type="button" className="icon lib-fav" aria-label={(row.favorite?'Ukloni iz favorita · ':'Dodaj u favorite · ')+row.item.name+' · '+row.item.equipment} aria-pressed={row.favorite} onClick={toggle}>
    <Star size={20} fill={row.favorite?'currentColor':'none'}/>
  </button>
}
function Load({row}:{row:ExerciseRow}){
  if(!row.last)return null
  const {set:{kg,reps},unit}=row.last
  return <>{setText(kg,reps,unit)}{row.item.equipment==='bučice'?' po ruci':''}</>
}
const Sparkline=memo(function Sparkline({row,large=false}:{row:ExerciseRow;large?:boolean}){
  const weighted=row.history.some(h=>h.maxKg>0)
  const series=row.history.filter(h=>!weighted||h.maxKg>0)
  const values=series.map(h=>weighted?h.maxKg:h.maxReps)
  if(values.length<2)return null
  const lo=Math.min(...values),hi=Math.max(...values)
  const width=large?400:84,height=large?66:30
  const start=Date.parse(series[0].session.date),end=Date.parse(series.at(-1)!.session.date)
  const path=values.map((v,i)=>{
    const x=(end===start?i/(values.length-1):(Date.parse(series[i].session.date)-start)/(end-start))*(width-8)+4
    const y=hi===lo?height/2:height-4-(v-lo)/(hi-lo)*(height-8)
    return (i===0?'M':'L')+x+' '+y
  }).join(' ')
  return <svg className={large?'lib-spark large':'lib-spark'} viewBox={'0 0 '+width+' '+height} aria-hidden="true">
    <path d={path+' V'+height+' H4 Z'} fill="currentColor" opacity=".09"/>
    <path d={path} fill="none" stroke="currentColor" strokeWidth={large?2.5:1.75} strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
})
function UseExercise({data,exercise,onClose,onStart,onActive}:Props&{exercise:Exercise;onClose:()=>void}){
  const save=useContext(LibraryCommit)
  const active=data.sessions.find(s=>!s.endedAt)
  const plans=data.periods.slice().sort((a,b)=>b.start.localeCompare(a.start)).flatMap(p=>p.templates.filter(t=>t.kind==='snaga').map(t=>({p,t})))
  return <Modal title={exercise.name} onClose={onClose}><div className="stack">
    <p className="muted">{[exercise.equipment,exercise.muscle].filter(Boolean).join(' · ')}</p>
    {!active&&<button className="btn primary big" onClick={()=>{onClose();onStart?.({...blank('Slobodni trening'),exercises:[exercise]})}}><Play/>Započni trening</button>}
    {active?.plan.kind==='snaga'&&<button className="btn primary big" onClick={()=>{
      const updated={...active,lifts:[...active.lifts,prepareLift(data,active,makeLift(exercise))],current:active.lifts.length}
      save({...data,sessions:data.sessions.map(s=>s===active?updated:s)})
      onClose();onActive?.()
    }}><Plus/>Dodaj u trening u tijeku</button>}
    {active&&active.plan.kind!=='snaga'&&<p>Prvo završi aktivnost u tijeku prije novog treninga snage.</p>}
    {!!plans.length&&<div><h3>Dodaj u plan</h3>{plans.map(({p,t})=>
      <button key={p.id+t.id} className="list-item" onClick={()=>{
        save({...data,periods:data.periods.map(period=>period!==p?period:{...p,templates:p.templates.map(temp=>temp!==t?temp:{...t,exercises:[...t.exercises,exercise]})})},'Dodano u trening „'+t.name+'”.')
        onClose()
      }}><span>{t.name}<small>{p.name} · od {niceDate(p.start)} {p.start.slice(0,4)}.</small></span><Plus/></button>)}</div>}
    {!plans.length&&<p className="muted">Za tjedni raspored prvo dodaj trening snage na stranici Plan.</p>}
  </div></Modal>
}
function Detail({row,toggle,close,choose,edit,onRecord,onProgress,picking}:{row:ExerciseRow;toggle:()=>void;close:()=>void;choose:()=>void;edit:()=>void;picking:boolean}&Pick<Props,'onRecord'|'onProgress'>){
  const item=row.item, last=row.last
  const max=Math.max(0,...row.history.map(h=>h.maxKg))
  const unit=last?last.unit:item.unit==='reps'?undefined:item.unit
  const best=Math.max(0,...row.history.map(h=>h.best))
  return <Modal title="Detalji vježbe" onClose={close}><div className="stack">
    <div className="between">
      <div className="row">{item.muscle&&<MuscleIcon muscle={item.muscle}/>}<div><h2>{item.name}</h2><p className="muted" lang="en">{item.en}</p></div></div>
      <Fav row={row} toggle={toggle}/>
    </div>
    <div className="lib-metadata">
      <div><small>Oprema</small><b>{item.equipment}</b></div>
      <div><small>Pokret</small><b>{item.movement??'—'}</b></div>
      <div><small>Glavna skupina</small><b>{item.muscle??'—'}</b></div>
      <div><small>Unos</small><b>{unit?unitNames[unit]+' i '+(item.equipment==='bučice'?'kg po ruci':item.equipment==='vlastita težina'?'dodatni kg':'kg'):item.equipment==='bučice'?'kg po ruci':item.equipment==='vlastita težina'?'Ponavljanja i dodatni kg':'kg i ponavljanja'}</b></div>
    </div>
    {!!item.secondary.length&&<div><small className="muted">Pomoćne skupine</small><p>{item.secondary.join(' · ')}</p></div>}
    {!!item.aliases.length&&<details><summary>Drugi nazivi</summary><p className="muted">{item.aliases.join(' · ')}</p></details>}
    {last&&<section className="lib-record">
      <div className="between"><b className="row"><Trophy size={17}/>{max?'Najveća kilaža':unit==='m'?'Najveća udaljenost':unit==='s'?'Najduže vrijeme':'Najviše ponavljanja'}</b>
        <b>{max?fmt(max)+' kg':amount(Math.max(...row.history.map(h=>h.maxReps)),unit)}</b></div>
      <Sparkline row={row} large/>
      {best>0&&<div className="muted">Najbolja procjena 1RM · {fmt(best,1)} kg</div>}
      <div className="between wrap"><span>Prošli put · {niceDate(last.session.date)}</span><b><Load row={row}/></b></div>
      {(onProgress||onRecord)&&<div className="lib-record-actions">
        {onProgress&&<button className="btn" onClick={()=>{close();onProgress(exerciseKey({...item,catalogId:item.id,unit}))}}><ChartNoAxesCombined/>Napredak</button>}
        {onRecord&&<button className="btn" onClick={()=>{close();onRecord(last.session.id)}}>Zadnji zapis<ArrowRight/></button>}
      </div>}
    </section>}
    <Credit item={item}/>
    <div className="lib-action-row">
      <button className="btn" onClick={edit}><Pencil/>Uredi</button>
      <button className="btn primary" onClick={choose}><Plus/>{picking?'Dodaj vježbu':'Dodaj u trening'}</button>
    </div>
  </div></Modal>
}
export function Library({data,pick,onRecord,onProgress,onActive,onStart}:Props){
  const save=useContext(LibraryCommit)
  const [filters,setFilters]=useState(initialFilters)
  const [limit,more]=useState(24)
  const [openMap,showMap]=useState(!pick)
  const [overlay,open]=useState<Overlay>()
  const [preview,setPreview]=useState<Muscle>()
  const [showFilters,setShowFilters]=useState(false)
  const mapButton=useRef<HTMLButtonElement>(null)
  const mapPanel=useRef<HTMLElement>(null)
  const rows=useMemo(()=>libraryRows(data),[data])
  const shown=useMemo(()=>filterRows(rows,filters),[rows,filters])
  const {search,muscle,scope}=filters
  const selected=overlay&&'id' in overlay?rows.find(r=>r.item.id===overlay.id):undefined
  const numbers=[rows.length,rows.filter(r=>r.favorite).length,rows.filter(r=>r.last).length,rows.filter(r=>!localItems.has(r.item.id)).length]
  const hasFilters=!!(muscle||filters.movement||filters.equipment||search)
  function apply(change:Partial<Filters>){
    setFilters({...filters,...change});more(24);setPreview(undefined)
  }
  function toggle(row:ExerciseRow){save(toggleFavorite(data,row.item))}
  function reveal(node:HTMLElement|null,block:ScrollLogicalPosition='center'){
    requestAnimationFrame(()=>node?.scrollIntoView({block,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}))
  }
  function selectGroup(group?:Muscle){
    const next=group===muscle?undefined:group
    apply({muscle:next})
    if(next&&mapButton.current?.offsetWidth){
      if(!pick&&innerHeight>=800)reveal(mapPanel.current,'start')
      else reveal(mapButton.current)
    }else if(mapPanel.current?.parentElement&&mapPanel.current.parentElement.getBoundingClientRect().top < -40){
      reveal(mapPanel.current.parentElement,'start')
    }
  }
  function choose(row:ExerciseRow){
    if(pick){pick(asExercise(row,data.settings.bar));return}
    open({type:'use',id:row.item.id})
  }
  function create(){open({type:'edit',draft:{name:search.trim(),muscle,equipment:filters.equipment??'šipka',movement:filters.movement}})}
  const close=()=>open(undefined)
  const edited=overlay?.type==='edit'&&overlay.editing?rows.find(r=>r.item.id===overlay.draft.id)?.item:undefined
  const removable=edited&&data.library.some(i=>i.id===edited.id)&&(localItems.has(edited.id)||!usageCount(data,edited))
  const filterCount=Number(!!filters.equipment)+Number(!!filters.movement)
  return <div className={'lib'+(pick?' lib-picker':'')}>
    <div className="lib-toolbar">
      <div className="lib-search">
        <Search size={20}/>
        <input type="search" autoComplete="off" aria-label="Pretraži vježbe" placeholder="Čučanj ili squat…" value={search}
          onChange={e=>{apply({search:e.target.value});if(e.target.value)showMap(false)}}/>
        {search&&<button className="icon" aria-label="Očisti pretragu" onClick={()=>apply({search:''})}><X/></button>}
      </div>
      <button className="btn lib-new" onClick={create}><Plus/>Nova vježba</button>
      <button className="btn lib-web" onClick={()=>open({type:'remote'})}><Globe/>Pretraži wger</button>
    </div>
    <div className="lib-layout">
      <section ref={mapPanel} className={'lib-map'+(openMap?' lib-show':'')} aria-label="Anatomska karta">
        <div className="lib-map-head">
          <div className="lib-kicker">Anatomska karta</div>
          <h2>{muscle??'Mišićne skupine'}</h2>
          {muscle&&<button className="icon lib-clear-muscle" aria-label="Poništi odabir mišića" onClick={()=>selectGroup()}><X/></button>}
        </div>
        <Anatomy selected={muscle} preview={preview} onSelect={selectGroup}/>
        <div className="lib-map-foot">
          <label className="lib-dropdown">
            <select aria-label="Mišićna skupina" value={muscle??''} onChange={e=>selectGroup(e.target.value as Muscle||undefined)}>
              <option value="">Sve mišićne skupine</option>
              {muscles.map(m=><option key={m}>{m}</option>)}
            </select>
            <ChevronDown size={17}/>
          </label>
          {muscle?<label className="lib-switch"><input type="checkbox" checked={filters.secondary} onChange={e=>apply({secondary:e.target.checked})}/>Uključi pomoćne skupine</label>:
            <p>Dodirni mišić za odabir vježbi.</p>}
        </div>
      </section>
      <section className="lib-results card" aria-label="Biblioteka vježbi">
        <div className="lib-scopes">{scopeNames.map((s,i)=><button key={s} aria-pressed={s===scope}
          onClick={()=>{apply({scope:s});showMap(false)}}>{s}<small>{numbers[i]}</small></button>)}</div>
        <div className="lib-filters">
          <strong aria-live="polite">{shown.length} {shown.length%10===1&&shown.length%100!==11?'vježba':shown.length%10>=2&&shown.length%10<=4&&!(shown.length%100>=12&&shown.length%100<=14)?'vježbe':'vježbi'}</strong>
          <div className="lib-filter-buttons">
            <button type="button" ref={mapButton} aria-expanded={openMap} className="lib-toggle-map" onClick={()=>{
              showMap(!openMap)
              if(!openMap)reveal(mapPanel.current)
            }}><ScanLine size={17}/>Karta</button>
            <button type="button" className="lib-toggle-filters" aria-expanded={showFilters} onClick={()=>setShowFilters(!showFilters)}><SlidersHorizontal size={16}/>Filtri{filterCount?' · '+filterCount:''}</button>
          </div>
          <div className={'lib-selects'+(showFilters?' lib-show':'')}>
            <label className="lib-dropdown"><select aria-label="Filtriraj po opremi" value={filters.equipment??''} onChange={e=>apply({equipment:e.target.value as Equipment||undefined})}>
              <option value="">Sva oprema</option>{equipment.map(g=><option key={g}>{g}</option>)}
            </select><ChevronDown size={15}/></label>
            <label className="lib-dropdown"><select aria-label="Filtriraj po pokretu" value={filters.movement??''} onChange={e=>apply({movement:e.target.value as Movement||undefined})}>
              <option value="">Svi pokreti</option>{movements.map(m=><option key={m}>{m}</option>)}
            </select><ChevronDown size={15}/></label>
          </div>
        </div>
        {hasFilters&&<div className="lib-applied">
          {muscle&&<button onClick={()=>selectGroup()}>{muscle}<X size={14}/></button>}
          {filters.equipment&&<button onClick={()=>apply({equipment:undefined})}>{filters.equipment}<X size={14}/></button>}
          {filters.movement&&<button onClick={()=>apply({movement:undefined})}>{filters.movement}<X size={14}/></button>}
          <button onClick={()=>apply({...initialFilters,scope,muscle:undefined,equipment:undefined,movement:undefined})}>Očisti filtre</button>
        </div>}
        {shown.slice(0,limit).map(r=>{
          const i=r.item
          return <div key={i.id} className="lib-row" onMouseEnter={()=>setPreview(i.muscle)} onMouseLeave={()=>setPreview(undefined)}>
            <button type="button" className="lib-info list-item" onFocus={()=>setPreview(i.muscle)} onBlur={()=>setPreview(undefined)}
              onClick={()=>pick?choose(r):open({type:'detail',id:i.id})}>
              <span className="lib-thumbnail">{i.muscle?<MuscleIcon muscle={i.muscle}/>:<Dumbbell size={22}/>}</span>
              <span className="lib-description">
                <b>{i.name}</b>
                {i.en&&<span lang="en">{i.en}</span>}
                <small>{[i.muscle,i.equipment].filter(Boolean).join(' · ')}</small>
                {r.last&&<small className="lib-mobile-last">Prošli put · <Load row={r}/></small>}
              </span>
              {r.last&&<span className="lib-previous"><Sparkline row={r}/><small><Load row={r}/></small></span>}
            </button>
            <Fav row={r} toggle={()=>toggle(r)}/>
            {pick?<button className="icon lib-more" aria-label={'Detalji · '+i.name} onClick={()=>open({type:'detail',id:i.id})}><Info/></button>:
              <button className="icon lib-pick" aria-label={'Dodaj u trening · '+i.name+' · '+i.equipment} onClick={()=>choose(r)}><Plus/></button>}
          </div>
        })}
        {!shown.length&&<div className="lib-empty">
          {scope==='Favoriti'?<Star/>:scope==='Nedavno'?<Clock3/>:<Search/>}
          <h3>{hasFilters?'Nema rezultata':scope==='Favoriti'?'Još nema favorita':scope==='Nedavno'?'Još nema odrađenih vježbi':'Dodaj vlastitu vježbu'}</h3>
          <p>{hasFilters?'Promijeni pojam ili ukloni neki od filtara.':scope==='Favoriti'?'Zvjezdicom označi vježbe koje želiš brzo pronaći.':scope==='Nedavno'?'Ovdje se prikazuju vježbe iz završenih treninga.':'Spremi naziv i opremu za ponovnu upotrebu.'}</p>
          <button className="btn" onClick={()=>apply({...initialFilters,muscle:undefined,equipment:undefined,movement:undefined})}>Prikaži sve</button>
        </div>}
        {shown.length>limit&&<button className="btn lib-load" onClick={()=>more(limit+24)}>Prikaži još {Math.min(24,shown.length-limit)}<ChevronDown/></button>}
        <div className="lib-mobile-add"><button className="btn" onClick={()=>open({type:'remote'})}><Globe/>Pretraži wger</button></div>
      </section>
    </div>
    {selected&&overlay?.type==='detail'&&<Detail row={selected} toggle={()=>toggle(selected)} picking={!!pick} close={close} choose={()=>choose(selected)}
      onRecord={onRecord} onProgress={onProgress} edit={()=>open({type:'edit',draft:selected.item,editing:true})}/>}
    {selected&&overlay?.type==='use'&&<UseExercise data={data} exercise={asExercise(selected,data.settings.bar)}
      onClose={close} onActive={onActive} onStart={onStart}/>}
    {overlay?.type==='remote'&&<RemoteExercise onClose={close} onSelect={draft=>{
      if(rows.some(r=>r.item.id===draft.id)){open({type:'detail',id:draft.id!});return}
      open({type:'edit',draft})
    }}/>}
    {overlay?.type==='edit'&&<LibraryForm draft={overlay.draft} all={rows.map(r=>r.item)} editing={overlay.editing}
      onClose={close} onSave={item=>{
        save(updateItem(data,item))
        apply({...initialFilters,muscle:undefined,equipment:undefined,movement:undefined,search:item.name})
        showMap(false)
        open({type:'detail',id:item.id})
      }}
      onRemove={removable?()=>{
        save({...data,library:data.library.filter(i=>i.id!==edited.id),favorites:localItems.has(edited.id)?data.favorites:data.favorites.filter(id=>id!==edited.id)})
        close();apply({search:''})
      }:undefined}/>}
  </div>
}
