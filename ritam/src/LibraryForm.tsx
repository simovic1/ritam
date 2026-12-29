import {useState} from 'react'
import {Check,Trash2} from 'lucide-react'
import {equipment,localItems,movements,muscles,type LibraryItem,type Movement,type Muscle} from './catalog'
import {type Equipment,uid} from './model'
import {Modal} from './Modal'
import {licenseUrl} from './wger'
import {duplicate} from './libraryLogic'
import {unitNames} from './planLogic'

export function Credit({item}:{item:Partial<LibraryItem>}){
  if(!item.source)return null
  return <small className="lib-credit">
    <a target="_blank" rel="noopener noreferrer" href={item.source}>Izvor i licenca · wger</a>
    {item.attribution&&item.attribution!=='wger'&&' · '+item.attribution}
    {item.license&&<> · <a target="_blank" rel="noopener noreferrer" href={licenseUrl(item.license)}>{item.license}</a></>}
    <br/>Nazivi i skupine prilagođeni su tvojoj biblioteci.
  </small>
}
interface Props {
  draft:Partial<LibraryItem>
  all:LibraryItem[]
  onSave:(item:LibraryItem)=>void
  onClose:()=>void
  onRemove?:()=>void
  editing?:boolean
}
export function LibraryForm({draft,all,onSave,onRemove,onClose,editing}:Props){
  const [values,set]=useState<Partial<LibraryItem>>(()=>({id:'mine-'+uid(),name:'',en:'',aliases:[],secondary:[],...draft}))
  const [aliases,setAliases]=useState(draft.aliases?.join(', ')??'')
  const [confirm,ask]=useState(false)
  const patch=(change:Partial<LibraryItem>)=>set({...values,...change})
  const gear=values.equipment
  const name=values.name?.trim()
  const item:LibraryItem|undefined=gear&&name?{
    ...values,id:values.id!,name,en:values.en?.trim()??'',equipment:gear,
    aliases:[...new Set([...aliases.split(/[,;]/),...(editing&&draft.name!==name?[draft.name!]:[])].map(a=>a.trim()).filter(a=>a&&a!==name))],
    secondary:values.secondary?.filter(s=>s!==values.muscle)??[]
  }:undefined
  const conflict=item?duplicate(all,item):undefined
  const builtin=!!draft.id&&localItems.has(draft.id)
  return <Modal title={editing?'Uredi vježbu':draft.source?'Uvezi vježbu':'Nova vježba'} onClose={onClose}>
    <form className="stack" onSubmit={e=>{e.preventDefault();if(item&&!conflict)onSave(item)}}>
      <label className="field">Naziv vježbe<input required placeholder="Npr. Potisak na spravi A" maxLength={100} value={values.name??''} onChange={e=>patch({name:e.target.value})}/></label>
      <label className="field">Engleski naziv<input lang="en" placeholder="Po želji" maxLength={110} value={values.en??''} onChange={e=>patch({en:e.target.value})}/></label>
      <label className="field">Drugi nazivi, odvojeni zarezom<input value={aliases} placeholder="Skraćenice i drugi nazivi" onChange={e=>setAliases(e.target.value)}/></label>
      <div className="fields"><label className="field">Oprema<select required value={gear??''} disabled={editing} onChange={e=>patch({equipment:e.target.value as Equipment})}>
        <option value="" disabled>Odaberi opremu</option>{equipment.map(g=><option key={g}>{g}</option>)}</select></label>
        <label className="field">Vrsta pokreta<select value={values.movement??''} onChange={e=>patch({movement:e.target.value as Movement||undefined})}>
          <option value="">Bez oznake</option>{movements.map(m=><option key={m}>{m}</option>)}</select></label></div>
      <label className="field">Mjeri se<select value={values.unit??'reps'} onChange={e=>patch({unit:e.target.value as LibraryItem['unit']})}>
        {Object.entries(unitNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
      <label className="field">Glavna mišićna skupina<select value={values.muscle??''} onChange={e=>patch({muscle:e.target.value as Muscle||undefined})}>
        <option value="">Bez oznake</option>{muscles.map(m=><option key={m}>{m}</option>)}</select></label>
      <details className="exercise-editor"><summary>Pomoćne skupine ({item?.secondary.length??0})</summary>
        <div className="lib-options">{muscles.filter(m=>m!==values.muscle).map(m=>{
          const selected=values.secondary?.includes(m)??false
          return <button key={m} type="button" aria-pressed={selected} onClick={()=>patch({secondary:selected?values.secondary?.filter(v=>v!==m):[...(values.secondary??[]),m]})}>{m}</button>})}</div>
      </details>
      <Credit item={values}/>
      {editing&&<p className="muted">Novi naziv vrijedi za buduće odabire. Dosadašnji treninzi čuvaju izvorni naziv i ostaju na istom grafu.</p>}
      {conflict&&<p role="alert" className="error">Vježba „{conflict.name}” s ovom opremom već postoji. Za novu varijantu upiši poseban naziv.</p>}
      <button className="btn primary big" type="submit" disabled={!item||!!conflict}><Check/>{editing?'Spremi izmjene':'Spremi u biblioteku'}</button>
      {onRemove&&<button type="button" className="btn danger" onClick={()=>confirm?onRemove():ask(true)}>
        <Trash2/>{confirm?'Potvrdi':builtin?'Vrati izvorni opis':'Ukloni iz biblioteke'}
      </button>}
    </form>
  </Modal>
}
