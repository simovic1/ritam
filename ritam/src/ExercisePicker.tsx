import type {Data,Exercise} from './model'
import {Modal} from './Modal'
import {Library} from './Library'

export {equipment} from './catalog'
export function ExercisePicker({data,onPick,onClose}:{data:Data;onPick:(e:Exercise)=>void;onClose:()=>void}){
  return <Modal title="Odaberi vježbu" onClose={onClose}>
    <Library data={data} pick={e=>{onPick(e);onClose()}}/>
  </Modal>
}
