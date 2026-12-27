import {useEffect} from 'react'

let audio:AudioContext|undefined
// Browsers only allow sound after a tap, so the context is prepared on earlier ones.
export function armSignal(){
  try{
    audio??=new AudioContext()
    if(audio.state!=='running')void audio.resume().catch(()=>{})
  }catch{/* Vibration and the on-screen message still work. */}
}
export function playSignal(){
  try{navigator.vibrate?.([250,120,250])}catch{/* Unsupported. */}
  if(audio?.state!=='running')return
  for(const offset of [0,.28]){
    const start=audio.currentTime+offset
    const tone=audio.createOscillator(),gain=audio.createGain()
    tone.frequency.value=880
    gain.gain.setValueAtTime(.0001,start)
    gain.gain.exponentialRampToValueAtTime(.35,start+.02)
    gain.gain.exponentialRampToValueAtTime(.0001,start+.2)
    tone.connect(gain).connect(audio.destination)
    tone.start(start)
    tone.stop(start+.22)
  }
}

// Mounted at the app root so rest also ends audibly while another page is open.
export function useRestSignal(training:boolean,enabled:boolean,until?:number){
  useEffect(()=>{
    if(!training||!enabled)return
    document.addEventListener('click',armSignal,true)
    return ()=>document.removeEventListener('click',armSignal,true)
  },[training,enabled])
  useEffect(()=>{
    if(!training||!enabled||until===undefined||until<=Date.now())return
    const timer=setTimeout(()=>{
      // A suspended phone can wake much later. An old signal would be misleading.
      if(Date.now()-until<5000)playSignal()
    },until-Date.now())
    return ()=>clearTimeout(timer)
  },[training,enabled,until])
}

export const canStayAwake=()=>'wakeLock' in navigator
export function useAwake(enabled:boolean){
  useEffect(()=>{
    if(!enabled||!canStayAwake())return
    let stopped=false,lock:WakeLockSentinel|undefined
    async function request(){
      if(stopped||document.visibilityState!=='visible'||(lock&&!lock.released))return
      try{
        const next=await navigator.wakeLock.request('screen')
        if(stopped||(lock&&!lock.released))void next.release()
        else lock=next
      }catch{/* Low battery can refuse the lock. */}
    }
    // The browser releases the lock whenever the page is hidden.
    void request()
    document.addEventListener('visibilitychange',request)
    return ()=>{
      stopped=true
      document.removeEventListener('visibilitychange',request)
      void lock?.release().catch(()=>{})
    }
  },[enabled])
}
