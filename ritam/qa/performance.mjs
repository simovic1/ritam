import {strict as assert} from 'node:assert'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {chromium,devices} from 'playwright-core'

// A loopback server and a fresh context per run keep synthetic records isolated.
// Use the same script against a second build by setting QA_PERF_ROOT to its project directory.
const cwd=process.env.QA_PERF_ROOT||process.cwd()
const count=Number(process.env.QA_RUNS||5)
const throttle=Number(process.env.QA_CPU||1)
const days=Number(process.env.QA_DAYS||1095)
const port=process.env.QA_PORT||'4196'
const host='http://127.0.0.1:'+port+'/'
const exercises=JSON.parse(await readFile(new URL('../src/catalog.json',import.meta.url),'utf8')).slice(0,6)
assert.ok(Number.isInteger(count)&&count>0&&Number.isInteger(days)&&days>0&&throttle>=1)
const server=spawn(process.execPath,['serve.mjs'],{cwd,windowsHide:true,env:{...process.env,PORT:port}})

async function seed({days,exercises}){
  const sessions=[],measurements=[],nutrition=[]
  const settings={theme:'auto',bar:20,step:2.5,rest:true,pairs:{25:2,20:4,15:1,10:1,5:1,'2.5':1,'1.25':1}}
  const now=new Date()
  const day=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12)
  const dateOf=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
  const id=()=>crypto.randomUUID()
  const plan={id:id(),name:'Trening A',label:'A',kind:'snaga',days:[1,3,5,6],
    exercises:exercises.map(({name,equipment,id:catalogId})=>({
      id:id(),name,catalogId,equipment,sets:4,min:6,max:8,kg:80,rest:90,warmup:0
    }))}
  for(let i=days;i>=0;i--){
    const d=new Date(day)
    d.setDate(day.getDate()-i)
    const date=dateOf(d)
    if(i){
      measurements.push({id:id(),date,mass:80+i%5/10,waist:86,sleep:7,pulse:60})
      nutrition.push({id:date,complete:true,meals:['Doručak','Ručak','Večera'].map((kind,j)=>({
        id:id(),kind,name:i===days&&j===0?'Stari doručak':'Obrok '+j,kcal:525+j*30,protein:32
      }))})
    }
    if(i&&!plan.days.includes(d.getDay()))continue
    const startedAt=i?+d:+now-60000
    const lifts=plan.exercises.map(e=>({...e,entries:Array.from({length:4},()=>({
      id:id(),kg:e.kg,reps:6,warmup:false,done:!!i
    }))}))
    sessions.push({id:id(),date,startedAt,timezone:'Europe/Zagreb',current:0,variant:'Cijeli',plan:structuredClone(plan),lifts,
      ...i?{endedAt:startedAt+3600000,minutes:60}:{}})
  }
  const data={version:1,library:[],favorites:[],periods:[],changes:[],sessions,measurements,nutrition,settings}
  const db=await new Promise((ok,fail)=>{
    const req=indexedDB.open('ritam-local')
    req.onsuccess=()=>ok(req.result)
    req.onerror=()=>fail(req.error)
  })
  const created=+now-days*86400000
  const tx=db.transaction('profiles','readwrite')
  tx.objectStore('profiles').put({data,revision:1,clock:{created,updated:+now,fields:{},deleted:{}}},'personal')
  await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)})
  db.close()
  return {days,workouts:sessions.length-1,sets:(sessions.length-1)*24,meals:days*3,measurements:days,bytes:new Blob([JSON.stringify(data)]).size}
}

async function sample(browser){
  const context=await browser.newContext({...devices['Pixel 7'],locale:'hr-HR',timezoneId:'Europe/Zagreb',deviceScaleFactor:1})
  const page=await context.newPage()
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',req=>{if(!req.url().startsWith(host))errors.push(req.url())})
  if(throttle!==1){
    const cdp=await context.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:throttle})
  }
  await page.addInitScript(()=>{
    // Exclude Playwright's own waiting time from the measurements.
    window.afterPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(()=>resolve(performance.now()),0)))
    const observer=new MutationObserver(()=>{
      if(document.querySelector('.home-lift')){
        observer.disconnect()
        window.homeReady=window.afterPaint()
      }
    })
    observer.observe(document,{subtree:true,childList:true})
  })
  async function load(){
    await page.goto(host,{waitUntil:'domcontentloaded'})
    await page.locator('.home-lift').waitFor()
    return page.evaluate(()=>window.homeReady)
  }
  async function action(selector,value,save=false){
    return page.evaluate(async({selector,value,save})=>{
      const el=document.querySelector(selector)
      if(!el||el.disabled)throw Error('Missing or disabled '+selector)
      const footer=document.querySelector('footer')
      // The footer leaving "Spremam…" means the IndexedDB transaction finished.
      const saved=save&&new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('Spremanje nije dovršeno')),15000)
        const observer=new MutationObserver(changes=>{
          if(!footer.textContent.includes('Spremam')&&changes.some(c=>c.oldValue?.includes('Spremam'))){
            clearTimeout(timeout)
            observer.disconnect()
            resolve(performance.now())
          }
        })
        observer.observe(footer,{subtree:true,characterData:true,characterDataOldValue:true})
      })
      const start=performance.now()
      if(value===null)el.click()
      else{
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value)
        el.dispatchEvent(new Event('input',{bubbles:true}))
      }
      const painted=await window.afterPaint()
      const done=save?await saved:null
      if(document.querySelector('.banner'))throw Error(document.querySelector('.banner').innerText)
      return [painted-start,done===null?null:done-start]
    },{selector,value:value??null,save})
  }
  const nav=async page=>(await action('nav button[data-page="'+page+'"]'))[0]
  try{
    const times={coldEmpty:await load()}
    await page.evaluate(async()=>{await navigator.serviceWorker.ready;await document.fonts.ready})
    const stats=await page.evaluate(seed,{days,exercises})
    times.openDiary=await load()
    await page.locator('.rt-action').waitFor()
    ;[times.adjustPaint,times.adjustSaved]=await action('[aria-label="Povećaj broj ponavljanja"]',null,true)
    ;[times.confirmPaint,times.confirmSaved]=await action('.rt-action',null,true)
    assert.match(await page.locator('.rt-latest').textContent(),/× 7/)
    times.progress=await nav('Napredak')
    times.nutrition=await nav('Prehrana')
    times.library=await nav('Vježbe')
    ;[times.findExercise]=await action('[aria-label="Pretraži vježbe"]','squat')
    assert.match(await page.locator('.lib-info').first().textContent(),/Čučanj/)
    times.history=await nav('Povijest')
    stats.historyRows=await page.locator('.rp-history .rp-log').count()
    ;[times.findHistory]=await action('[aria-label="Pretraži povijest"]','Stari doručak')
    assert.equal(await page.locator('.rp-history .rp-log').count(),1)
    times.reopen=await load()
    assert.match(await page.locator('.rt-latest').textContent(),/× 7/)
    assert.deepEqual(errors,[])
    return {stats,times}
  }finally{await context.close()}
}

let browser
try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Port nije slobodan.')})])
  browser=await chromium.launch({channel:'chrome',headless:true})
  const runs=[]
  for(let i=0;i<count;i++)runs.push(await sample(browser))
  const medianMs={},maxMs={}
  for(const name in runs[0].times){
    const data=runs.map(run=>run.times[name]).sort((a,b)=>a-b)
    const i=Math.floor(count/2)
    medianMs[name]=Math.round(count%2?data[i]:(data[i-1]+data[i])/2)
    maxMs[name]=Math.round(data.at(-1))
  }
  console.log(JSON.stringify({chrome:browser.version(),count,throttle,stats:runs[0].stats,medianMs,maxMs},null,2))
}finally{
  await browser?.close()
  server.kill()
}
