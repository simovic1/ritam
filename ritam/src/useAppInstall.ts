import {useEffect,useRef,useState} from 'react'

type Prompt=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>}
type Offline='checking'|'ready'|'missing'|'unsupported'
const standalone=()=>matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator&{standalone?:boolean}).standalone===true

// A registration alone doesn't tell us whether the files survived device cleanup.
function checkFiles(worker:ServiceWorker,repair:boolean){
  return new Promise<boolean>((resolve)=>{
    const channel=new MessageChannel()
    function done(ok:boolean){
      clearTimeout(timer)
      channel.port1.close()
      resolve(ok)
    }
    const timer=setTimeout(()=>done(false),repair?18000:5000)
    channel.port1.onmessage=event=>done(event.data?.ready===true)
    try{worker.postMessage({type:'CHECK_OFFLINE',repair},[channel.port2])}
    catch{done(false)}
  })
}

export function useAppInstall(){
  const [installed,setInstalled]=useState(standalone)
  const [prompt,setPrompt]=useState<Prompt>()
  const [offline,setOffline]=useState<Offline>('checking')
  const [waiting,setWaiting]=useState<ServiceWorker>()
  const [checks,increment]=useState(0)
  const [updating,setUpdating]=useState(false)
  const [failed,setFailed]=useState(false)
  const reload=useRef(false)

  useEffect(()=>{
    function offer(e:Event){e.preventDefault();setPrompt(e as Prompt)}
    function finish(){setPrompt(undefined);setInstalled(true)}
    window.addEventListener('beforeinstallprompt',offer)
    window.addEventListener('appinstalled',finish)
    return ()=>{
      window.removeEventListener('beforeinstallprompt',offer)
      window.removeEventListener('appinstalled',finish)
    }
  },[])
  useEffect(()=>{
    if(!import.meta.env.PROD||!window.isSecureContext||!('serviceWorker' in navigator)){
      setOffline('unsupported')
      return
    }
    const sw=navigator.serviceWorker
    const listeners=new AbortController()
    const {signal}=listeners
    const timeout=setTimeout(()=>{if(!signal.aborted)setOffline(s=>s==='checking'?'missing':s)},22000)
    let reg:ServiceWorkerRegistration|undefined
    const verify=async()=>{
      if(signal.aborted||!sw.controller)return
      const worker=sw.controller
      const ok=await checkFiles(worker,checks>0&&!reg?.waiting)
      if(!signal.aborted&&worker===sw.controller)setOffline(ok?'ready':'missing')
    }
    function changed(){
      if(reload.current){window.location.reload();return}
      setWaiting(undefined)
      void verify()
    }
    function watchUpdate(){
      if(!reg||signal.aborted)return
      setWaiting(reg.waiting??undefined)
      const pending=reg.installing
      pending?.addEventListener('statechange',()=>{
        if(pending.state==='installed'&&sw.controller)setWaiting(pending)
        if(pending.state==='redundant'&&!sw.controller)setOffline('missing')
      },{signal})
    }
    async function setup(){
      try{
        reg=await sw.register('./sw.js',{updateViaCache:'none'})
        if(signal.aborted)return
        watchUpdate()
        reg.addEventListener('updatefound',watchUpdate,{signal})
        if(checks&&navigator.onLine)await reg.update().catch(()=>{})
      }catch{
        if(!sw.controller&&!signal.aborted)setOffline('missing')
      }
      await verify()
    }
    sw.addEventListener('controllerchange',changed,{signal})
    void setup()
    return ()=>{clearTimeout(timeout);listeners.abort()}
  },[checks])
  useEffect(()=>{
    if(!updating)return
    const timer=setTimeout(()=>{reload.current=false;setUpdating(false);setFailed(true)},10000)
    return ()=>clearTimeout(timer)
  },[updating])
  function check(){
    setOffline('checking')
    setFailed(false)
    increment(n=>n+1)
  }
  async function install(){
    if(!prompt)return false
    setPrompt(undefined)
    try{
      await prompt.prompt()
      return (await prompt.userChoice).outcome==='accepted'
    }catch{return false}
  }
  function applyUpdate(){
    if(!waiting||updating)return
    setUpdating(true)
    reload.current=true
    try{waiting.postMessage({type:'APPLY_UPDATE'})}
    catch{reload.current=false;setUpdating(false);setFailed(true)}
  }
  return {installed,canPrompt:!!prompt,install,offline,check,updateAvailable:!!waiting,applyUpdate,updating,failed}
}

export type AppInstall=ReturnType<typeof useAppInstall>
