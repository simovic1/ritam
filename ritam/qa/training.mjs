import {chromium,devices} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {spawn} from 'node:child_process'
import {once} from 'node:events'

// Synthetic records only. Every scenario has its own temporary browser profile.
const port=process.env.QA_PORT||'4198'
const host='http://127.0.0.1:'+port+'/'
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
  const results=await Promise.allSettled([past(),suggestion(),signal(),forgotten()])
  clearTimeout(watchdog)
  for(const [i,r] of results.entries())if(r.status==='rejected')console.error(['past','suggestion','signal','forgotten'][i],r.reason)
  assert.ok(results.every(r=>r.status==='fulfilled'))
  assert.deepEqual(errors,[])
  console.log('Prošli trening, prijedlog kilaže, signal odmora, upaljen zaslon i zaboravljeni trening prošli.')
}finally{
  await browser?.close()
  server.kill()
}
