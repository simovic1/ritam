import { useId, useRef, useLayoutEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { createPortal } from 'react-dom'

export function Modal({title,onClose,children}:{title:string,onClose:()=>void,children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null)
  const label=useId()
  useLayoutEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return createPortal(<dialog ref={ref} aria-labelledby={label} onCancel={e=>{e.preventDefault();onClose()}}>
    <div className="dialog-head between"><h2 id={label}>{title}</h2><button className="icon" type="button" onClick={onClose} aria-label="Zatvori"><X/></button></div>
    <div className="dialog-body">{children}</div>
  </dialog>,document.body)
}
