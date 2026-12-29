import {memo,useMemo} from 'react'
import {Footprints, Pencil, Plus} from 'lucide-react'
import {fmt,weekday,niceDate,type Measurement} from './model'
import {stepWeek} from './steps'
import './steps.css'

export const StepChart=memo(function StepChart({rows,end,today,onEdit}:{
  rows:Measurement[];end:string;today:string;onEdit:(date:string,focus:'steps')=>void
}){
  const week=useMemo(()=>stepWeek(rows,end),[rows,end])
  const current=week.days[6].value
  return <section className="card step-card" aria-label="Koraci u zadnjih sedam dana">
    <div className="between wrap">
      <h2 className="row"><Footprints size={20}/>Koraci</h2>
      <button className="btn" onClick={()=>onEdit(end,'steps')}>{current==null?<Plus/>:<Pencil/>}
        {current==null?'Upiši korake':'Uredi korake'}</button>
    </div>
    <div className="step-body">
      <div className="step-number">
        <span className="muted">{end===today?'Danas':niceDate(end)}</span>
        <strong>{current==null?'—':fmt(current,0)}</strong>
        <span>{week.average==null?'Dodirni dan za unos':<>Prosjek <b>{fmt(week.average,0)}</b> · {week.count}/7 dana</>}</span>
      </div>
      <div className="step-week">
        {week.days.map(({date,value})=>{
          const label=niceDate(date)+' · '+(value==null?'bez unosa':fmt(value,0)+' koraka')
          return <button key={date} title={label} aria-label={'Koraci · '+label}
            className={date===end?'step-selected':''} onClick={()=>onEdit(date,'steps')}>
            <span className="step-track">{value!=null&&<span style={{height:(week.peak?100*value/week.peak:0)+'%'}}/>}</span>
            <b>{['Pon','Uto','Sri','Čet','Pet','Sub','Ned'][weekday(date)-1]}</b>
            <small>{value==null?'–':fmt(value,0)}</small>
          </button>
        })}
      </div>
    </div>
  </section>
})
