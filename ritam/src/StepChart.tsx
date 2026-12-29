import {memo,useMemo,type CSSProperties} from 'react'
import {Footprints, Pencil, Plus, Target} from 'lucide-react'
import {fmt,weekday,niceDate,type Measurement} from './model'
import {stepWeek} from './steps'
import './steps.css'

export const StepChart=memo(function StepChart({rows,end,today,onEdit,goal,onGoal}:{
  rows:Measurement[];end:string;today:string;onEdit:(date:string,focus:'steps')=>void;goal?:number;onGoal:()=>void
}){
  const week=useMemo(()=>stepWeek(rows,end,goal),[rows,end,goal])
  const current=week.days[6].value
  return <section className="card step-card" aria-label="Koraci u zadnjih sedam dana">
    <div className="between wrap">
      <h2 className="row"><Footprints size={20}/>Koraci</h2>
      <div className="row">
        <button className="btn" aria-label={goal?'Uredi cilj koraka':undefined} onClick={onGoal}><Target/>{goal?fmt(goal,0):'Postavi cilj'}</button>
        <button className="btn" onClick={()=>onEdit(end,'steps')}>{current==null?<Plus/>:<Pencil/>}
          {current==null?'Upiši korake':'Uredi korake'}</button>
      </div>
    </div>
    <div className="step-body">
      <div className="step-number">
        <span className="muted">{end===today?'Danas':niceDate(end)}</span>
        <strong>{current==null?'—':fmt(current,0)}</strong>
        <span>{week.average==null?'Dodirni dan za unos':<>Prosjek <b>{fmt(week.average,0)}</b> · {week.count}/7 dana</>}</span>
      </div>
      <div className={'step-week'+(goal?' step-has-goal':'')}>
        {!!goal&&<span className="step-goal" aria-hidden="true" style={{'--goal':1-goal/week.scale} as CSSProperties}/>}
        {week.days.map(({date,value})=>{
          const label=niceDate(date)+' · '+(value==null?'bez unosa':fmt(value,0)+' koraka')+(goal&&value!=null&&value>=goal?' · cilj ostvaren':'')
          return <button key={date} title={label} aria-label={'Koraci · '+label}
            className={(date===end?'step-selected':'')+(goal&&value!=null&&value>=goal?' step-reached':'')} onClick={()=>onEdit(date,'steps')}>
            <span className="step-track">{value!=null&&<span style={{height:(week.scale?100*value/week.scale:0)+'%'}}/>}</span>
            <b>{['Pon','Uto','Sri','Čet','Pet','Sub','Ned'][weekday(date)-1]}</b>
            <small>{value==null?'–':fmt(value,0)}</small>
          </button>
        })}
      </div>
    </div>
    {!!goal&&<p className="step-result">Cilj ostvaren <b>{week.reached}/7 dana</b></p>}
  </section>
})
