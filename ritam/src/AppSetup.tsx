import {useEffect,useState} from 'react'
import {ArrowDownToLine,CheckCircle2,CloudOff,Info,RefreshCw,ShieldCheck,Smartphone} from 'lucide-react'
import type {AppInstall} from './useAppInstall'

export const offlineLabel={
  ready:'Spremno za rad bez mreže',
  checking:'Provjeravam rad bez mreže…',
  unsupported:'Rad bez mreže nije dostupan',
  missing:'Nedostaju datoteke za rad bez mreže'
}

export function AppSetup({app,busy}:{app:AppInstall;busy:boolean}){
  const [tips,showTips]=useState(false)
  const [persistence,setPersistence]=useState<'unknown'|'available'|'granted'|'denied'>('unknown')
  const ready=app.offline==='ready'
  useEffect(()=>{
    const storage=navigator.storage
    if(typeof storage?.persist==='function'&&typeof storage.persisted==='function'){
      void storage.persisted().then(yes=>setPersistence(yes?'granted':'available')).catch(()=>{})
    }
  },[])
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
  const android=/Android/.test(navigator.userAgent)
  const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
  const manual=!app.installed&&(!app.canPrompt||tips)
  return <section className="card stack setup-card">
    <div className="row">
      <img width="48" height="48" src="./ritam.svg" alt=""/>
      <div><h2>Ritam na uređaju</h2>
        <span className="muted">{app.installed?'Instalirana aplikacija':'Otvoreno u pregledniku'}</span>
      </div>
    </div>
    {app.updateAvailable&&<div className="inset stack">
      <b>Nova verzija je spremna</b>
      <p className="muted">Ažuriranje će ponovno otvoriti aplikaciju. Spremljeni podaci ostaju na uređaju.</p>
      <button className="btn primary" disabled={busy||app.updating} onClick={app.applyUpdate}>
        <RefreshCw/>{app.updating?'Ažuriram…':'Primijeni ažuriranje'}
      </button>
      {app.failed&&<p className="error">Zatvori sve prozore Ritma i ponovno otvori aplikaciju.</p>}
    </div>}
    <div className="setup-check">
      <div className="row" role="status" data-offline={app.offline}>
        {ready?<CheckCircle2 size={20}/>:<CloudOff size={20}/>}
        <strong>{offlineLabel[app.offline]}</strong>
      </div>
      {app.offline!=='unsupported'&&<button className="icon" disabled={app.updating||app.offline==='checking'}
        aria-label="Provjeri dostupnost i ažuriranja" title="Provjeri dostupnost i ažuriranja" onClick={app.check}><RefreshCw/></button>}
    </div>
    {app.offline==='missing'&&<p className="muted">Spoji se na internet i ponovi provjeru kružnom strelicom. Ako je dostupna nova verzija, prvo je primijeni.</p>}
    {app.offline==='unsupported'&&<p className="muted">Za instalaciju otvori objavljenu HTTPS adresu u Safariju ili Chromeu.</p>}
    {app.canPrompt&&!app.installed&&<button className="btn primary" onClick={async()=>{if(!await app.install())showTips(true)}}>
      <ArrowDownToLine/>Instaliraj Ritam
    </button>}
    {manual&&<div className="setup-help">
      <b className="row"><Smartphone size={17}/>Dodaj na početni zaslon</b>
      {local&&<p>Ova adresa radi samo na računalu. Na mobitelu otvori HTTPS adresu s Rendera.</p>}
      {!android&&<p><b>iPhone i iPad</b> · U Safariju odaberi Dijeli → Dodaj na početni zaslon. Uključi otvaranje kao web-aplikacije i potvrdi dodavanje.</p>}
      {!apple&&<p><b>Android</b> · U Chromeu odaberi ⋮ → Instaliraj i izradi prečac → Instaliraj. Na nekim uređajima potraži Dodaj na početni zaslon.</p>}
    </div>}
    <p className="muted setup-note"><Info size={16}/>{app.installed?
      'Prije treninga probaj ponovno otvoriti aplikaciju u zrakoplovnom načinu rada.':
      'Nakon instalacije pokreni Ritam s ikone dok imaš internet. Ovdje provjeri rad bez mreže pa tek onda uvezi kopiju dnevnika.'}</p>
    {persistence==='available'&&<button className="btn" onClick={async()=>{
      try{setPersistence(await navigator.storage.persist()?'granted':'denied')}catch{setPersistence('denied')}
    }}><ShieldCheck/>Zatraži trajnu pohranu</button>}
    {persistence==='granted'&&<p className="muted row"><ShieldCheck size={18}/>Trajna pohrana je uključena. Redovito izvezi i kopiju.</p>}
    {persistence==='denied'&&<p className="muted">Preglednik nije odobrio trajnu pohranu. Izvezi kopiju nakon treninga.</p>}
  </section>
}
