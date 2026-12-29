import {chromium,devices} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir} from 'node:fs/promises'

// Synthetic records only. Every scenario has its own temporary browser profile.
const port=process.env.QA_PORT||'4198'
const host='http://127.0.0.1:'+port+'/'
await mkdir('qa/shots',{recursive:true})
const server=spawn(process.execPath,['serve.mjs'],{windowsHide:true,env:{...process.env,PORT:port}})
const errors=[]
let browser
async function open(){
  const context=await browser.newContext({...devices['Pixel 7'],viewport:{width:320,height:740},locale:'hr-HR',timezoneId:'Europe/Zagreb',deviceScaleFactor:1})
  const page=await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
  await page.addInitScript(()=>{
    window.signals=[];window.tones=0;window.locks=0
    Object.defineProperty(navigator,'vibrate',{value:p=>{window.signals.push(p);return true}})
    const start=OscillatorNode.prototype.start
    OscillatorNode.prototype.start=function(...a){window.tones++;return start.apply(this,a)}
    Object.defineProperty(navigator,'wakeLock',{value:{request:async()=>{
      window.locks++
      return {released:false,async release(){if(!this.released){this.released=true;window.locks--}}}
    }}})
  })
  await page.goto(host)
  await page.locator('.home-lift').waitFor()
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  return {page,click,
    nav:name=>page.locator('nav button[data-page="'+name+'"]').click(),
    saved:async()=>{await page.locator('footer').filter({hasNotText:'Spremam'}).waitFor();assert.equal(await page.locator('.banner').count(),0)},
    add:async()=>{await click('Dodaj vježbu');await page.locator('.lib-picker .lib-info').first().click()},
    fits:async()=>assert.ok(await page.evaluate(()=>{const d=document.querySelector('dialog[open]')??document.documentElement;return d.scrollWidth<=d.clientWidth}),'vodoravno prelijevanje'),
    stored:()=>page.evaluate(()=>new Promise((ok,fail)=>{
      const r=indexedDB.open('ritam-local');r.onerror=()=>fail(r.error)
      r.onsuccess=()=>{const g=r.result.transaction('profiles').objectStore('profiles').get('personal');g.onsuccess=()=>{r.result.close();ok(g.result?.data)}}
    }))}
}
async function past(){
  const {page,click,saved,add,fits,stored}=await open()
  const date=await page.evaluate(()=>{const d=new Date();d.setDate(d.getDate()-3);return new Intl.DateTimeFormat('sv').format(d)})
  await page.getByLabel('Odaberi datum').fill(date)
  await click('Dodaj prošli trening');await add()
  await click('Upiši rezultate')
  const dialog=page.locator('dialog[open]')
  assert.equal(await page.locator('.rt-workout').count(),0)
  await fits()
  await dialog.getByLabel('Trajanje (min)').fill('50')
  await dialog.getByLabel('Kilaža (kg)').first().fill('60')
  await dialog.getByRole('checkbox').last().uncheck()
  await page.screenshot({path:'qa/shots/prosli-trening.png'})
  assert.equal((await stored())?.sessions?.length??0,0)
  await click('Spremi trening');await saved()
  const [s]=(await stored()).sessions
  assert.deepEqual([s.date,s.minutes,s.endedAt-s.startedAt,s.lifts[0].entries.map(e=>e.done)],[date,50,3000000,[true,true,false]])
  await click('Poništi');await saved()
  assert.equal((await stored()).sessions.length,0)
}
async function suggestion(){
  const {page,click,nav,saved,add,fits,stored}=await open()
  await nav('Plan')
  await click('Novo razdoblje');await click('Spremi razdoblje');await click('Dodaj trening');await add();await click('Gotovo')
  await click('Pokreni danas')
  assert.equal(await page.getByLabel('Prijedlog kilaže').count(),0)
  await click('Kreni')
  await page.getByLabel('Kilaža (kg)').fill('60');await page.getByLabel('Ponavljanja',{exact:true}).fill('8')
  for(let i=0;i<3;i++){await page.locator('.rt-action:enabled').click();await page.waitForTimeout(550)}
  await page.locator('.rt-action').click()
  await page.locator('dialog').getByRole('button',{name:'Završi trening'}).click();await saved()
  await nav('Plan');await click('Pokreni danas')
  await fits();await page.screenshot({path:'qa/shots/prijedlog-kilaze.png'})
  await page.getByRole('button',{name:/^Primijeni 62,5 kg/}).click()
  assert.equal(await page.getByLabel('Prijedlog kilaže').count(),0)
  await click('Kreni');await saved()
  assert.equal(await page.getByLabel('Kilaža (kg)').inputValue(),'62,5')
  assert.equal((await stored()).periods[0].templates[0].exercises[0].kg,20)
}
async function workingSets(){
  const {page,click,add,saved,stored,fits,nav}=await open()
  await page.evaluate(async()=>{await navigator.serviceWorker.ready})
  const yesterday=await page.evaluate(()=>{const d=new Date();d.setDate(d.getDate()-1);return new Intl.DateTimeFormat('sv').format(d)})
  await page.getByLabel('Odaberi datum').fill(yesterday)
  await click('Dodaj prošli trening');await add();await click('Upiši rezultate')
  const dialog=page.locator('dialog[open]')
  for(let i=0;i<3;i++){
    await dialog.getByLabel('Kilaža (kg)').nth(i).fill(String(80-i*5))
    await dialog.getByLabel('Ponavljanja',{exact:true}).nth(i).fill(String(8-i))
    await dialog.getByLabel('RPE',{exact:true}).nth(i).fill('8')
  }
  await click('Spremi trening');await saved()
  await nav('Danas');await click('Započni trening');await add();await click('Kreni');await saved()
  const current=async(kg,reps)=>{
    assert.equal(await page.getByLabel('Kilaža (kg)',{exact:true}).inputValue(),String(kg))
    assert.equal(await page.getByLabel('Ponavljanja',{exact:true}).inputValue(),String(reps))
    assert.equal(await page.getByLabel('RPE',{exact:true}).inputValue(),'')
  }
  await current(80,8)
  await click('Dodaj zagrijavanje');await saved();await fits()
  assert.equal(await page.getByLabel('Kilaža (kg)',{exact:true}).inputValue(),'20')
  await click('Dodaj zagrijavanje');await click('Serije')
  await click('Ukloni zagrijavanje 2')
  await page.screenshot({path:'qa/shots/zagrijavanje.png'})
  await click('Potvrdi zagrijavanje');await saved()
  assert.match(await page.locator('.rt-lines').innerText(),/Volumen 0 kg/)
  await current(80,8)
  await page.getByLabel('Kilaža (kg)',{exact:true}).fill('82,5')
  await click('Potvrdi seriju');await saved()
  await current(75,7)
  await page.context().setOffline(true);await page.reload()
  await current(75,7)
  await page.getByLabel('Ponavljanja',{exact:true}).fill('9');await saved()
  await page.reload();await current(75,9)
  await click('Potvrdi seriju');await saved();await current(70,6)
  const session=(await stored()).sessions.at(-1)
  assert.deepEqual(session.lifts[0].entries.map(s=>[s.warmup,s.done,s.kg]),[[true,true,20],[false,true,82.5],[false,true,75],[false,false,70]])
  assert.equal(session.plan.exercises[0].warmup,0)
}
async function copiedPlan(){
  const {page,click,nav,saved,add,fits,stored}=await open()
  const kg=page.getByLabel('Kilaža (kg)',{exact:true}),reps=page.getByLabel('Ponavljanja',{exact:true})
  await nav('Plan')
  await click('Novo razdoblje');await click('Spremi razdoblje');await click('Dodaj trening');await add();await click('Gotovo')
  await click('Pokreni danas');await click('Kreni')
  await click('Dodaj zagrijavanje');await kg.fill('40');await reps.fill('8');await click('Potvrdi zagrijavanje');await saved()
  assert.match(await page.getByRole('timer').innerText(),/^Odmor (1:00|0:5\d)$/)
  for(const weight of ['60','57,5','55']){
    await page.locator('.rt-action:enabled').waitFor()
    await kg.fill(weight);await reps.fill('8');await click('Potvrdi seriju');await page.waitForTimeout(550)
  }
  await page.locator('.rt-action').click()
  await page.locator('dialog button[type=submit]').click();await saved()
  await nav('Plan');await click('Kopiraj razdoblje');await click('Spremi razdoblje')
  await click('Pokreni danas')
  assert.match(await page.getByLabel('Iz prošlog treninga').innerText(),/60 × 8, 57,5 × 8, 55 × 8/)
  await fits();await page.screenshot({path:'qa/shots/povecanje-po-seriji.png'})
  await page.getByRole('button',{name:/^Primijeni 62,5 \/ 60 \/ 57,5 kg/}).click()
  assert.equal(await page.getByLabel('Iz prošlog treninga').count(),0)
  await click('Kreni');await saved()
  assert.equal(await kg.inputValue(),'62,5')
  await click('Dodaj zagrijavanje');await saved()
  assert.deepEqual([await kg.inputValue(),await reps.inputValue()],['40','8'])
  const {sessions}=await stored()
  assert.deepEqual(sessions.at(-1).lifts[0].entries.map(e=>[e.kg,e.reps,e.done]),[[40,8,false],[62.5,5,false],[60,5,false],[57.5,5,false]])
}
async function steps(){
  const {page,click,nav,saved,fits,stored}=await open()
  const chart=page.locator('.step-card')
  const field=page.getByLabel('Koraci',{exact:true})
  await click('Upiši korake')
  await field.fill('-3')
  assert.ok(await page.getByRole('button',{name:'Spremi mjerenje'}).isDisabled())
  await field.fill('12.000')
  await page.getByLabel('Masa (kg)').fill('79,9')
  await click('Spremi mjerenje');await saved()
  await chart.locator('.step-week button').nth(5).click()
  await field.fill('0');await click('Spremi mjerenje');await saved()
  await page.context().setOffline(true)
  await page.reload()
  await chart.waitFor()
  assert.deepEqual((await stored()).measurements.map(m=>m.steps),[12000,0])
  assert.match(await chart.innerText(),/Prosjek 6\.?000 · 2\/7 dana/)
  await chart.screenshot({path:'qa/shots/koraci.png'})
  await nav('Napredak');await chart.waitFor();await fits()
  await nav('Povijest')
  await page.getByLabel('Pretraži povijest').fill('koraci')
  assert.equal(await page.locator('.rp-log').count(),2)
  await page.locator('.rp-log').first().click()
  await field.fill('');await click('Spremi mjerenje');await saved()
  const today=(await stored()).measurements.find(m=>m.mass)
  assert.equal(today.steps,undefined);assert.equal(today.mass,79.9)
}
async function signal(){
  const {page,click,nav,saved,add,fits}=await open()
  await click('Postavke')
  const lock=page.getByRole('switch',{name:/Zaslon upaljen/}),sound=page.getByRole('switch',{name:/Zvuk i vibracija/})
  await lock.click();await fits();await saved()
  assert.equal(await page.evaluate(()=>window.locks),0)
  await nav('Danas');await click('Započni trening');await add()
  await page.locator('dialog summary').click();await page.getByLabel('Odmor (s)').fill('2')
  await click('Kreni')
  await page.waitForFunction(()=>window.locks===1)
  await page.locator('.rt-action').click()
  await nav('Prehrana')
  assert.equal(await page.evaluate(()=>window.signals.length),0)
  await page.waitForFunction(()=>window.signals.length===1&&window.tones===2)
  await click('Postavke');await sound.click();await saved()
  await nav('Danas');await page.locator('.rt-action:enabled').click();await page.waitForTimeout(2600)
  assert.equal(await page.evaluate(()=>window.signals.length),1)
  await click('Završi trening');await page.locator('dialog button[type=submit]').click();await saved()
  await page.waitForFunction(()=>window.locks===0)
}
async function forgotten(){
  const {page,click,saved,add,stored}=await open()
  await click('Započni trening');await add();await click('Kreni')
  await page.locator('.rt-action').click();await saved()
  const shift=(hours,logged)=>page.evaluate(({hours,logged})=>new Promise(ok=>{
    const r=indexedDB.open('ritam-local')
    r.onsuccess=()=>{
      const tx=r.result.transaction('profiles','readwrite'),store=tx.objectStore('profiles'),g=store.get('personal')
      g.onsuccess=()=>{
        const row=g.result,s=row.data.sessions[0]
        s.startedAt=Date.now()-hours*3600000
        if(logged)s.activeAt=s.startedAt+40*60000
        else delete s.activeAt
        store.put(row,'personal')
      }
      tx.oncomplete=()=>{r.result.close();ok()}
    }
  }),{hours,logged})
  const minutes=page.getByLabel('Trajanje (min)')
  await shift(26,false);await page.reload();await click('Završi trening')
  assert.equal(await minutes.inputValue(),'')
  await shift(26,true);await page.reload();await click('Završi trening')
  assert.equal(await minutes.inputValue(),'40')
  await page.locator('dialog button[type=submit]').click();await saved()
  const [s]=(await stored()).sessions
  assert.deepEqual([s.minutes,s.endedAt-s.startedAt],[40,2400000])
}
try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Port nije slobodan.')})])
  browser=await chromium.launch({channel:process.env.QA_BROWSER||'chrome',headless:true})
  // A page.evaluate has no timeout of its own. Closing the browser fails it.
  const watchdog=setTimeout(()=>{console.error('Test traje predugo.');void browser.close()},45000)
  const cases={past,suggestion,signal,forgotten,workingSets,copiedPlan,steps}
  const results=await Promise.allSettled(Object.values(cases).map(run=>run()))
  clearTimeout(watchdog)
  for(const [i,r] of results.entries())if(r.status==='rejected')console.error(Object.keys(cases)[i],r.reason)
  assert.ok(results.every(r=>r.status==='fulfilled'))
  assert.deepEqual(errors,[])
  console.log('Prošli trening, prijedlozi po seriji, zagrijavanje, koraci, signal odmora, upaljen zaslon i zaboravljeni trening prošli.')
}finally{
  await browser?.close()
  server.kill()
}
