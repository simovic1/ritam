import {strict as assert} from 'node:assert'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {once} from 'node:events'
import {chromium,devices,webkit} from 'playwright-core'

// Exercise a second release without rewriting files being served to a real user.
const dist=new URL('../dist/',import.meta.url)
const types={'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2',
  '.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'}
let online=true,upgrade=false
const server=createServer(async(req,res)=>{
  if(!online){res.destroy();return}
  const path=new URL(req.url,'http://127.0.0.1').pathname
  if(path==='/index.html'){res.writeHead(301,{Location:'/'});res.end();return}
  const name=path==='/'?'index.html':path.slice(1)
  try{
    if(!/^(assets\/)?[a-zA-Z0-9._-]+$/.test(name)||!Object.hasOwn(types,extname(name)))throw Error()
    let content=await readFile(new URL(name,dist))
    if(name==='sw.js'&&upgrade)content=content.toString().replace(/ritam-[a-f0-9]{16}/,'ritam-0123456789abcdef')
    res.writeHead(200,{'Content-Type':types[extname(name)],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'self'; connect-src 'self' https://wger.de; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"})
    res.end(content)
  }catch{res.writeHead(404);res.end()}
})
const ios=process.env.QA_BROWSER==='webkit'
let context
try{
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const host='http://127.0.0.1:'+server.address().port+'/'
  const manifest=JSON.parse(await readFile(new URL('app.webmanifest',dist),'utf8'))
  assert.equal(manifest.display,'standalone')
  assert.equal(new URL(manifest.start_url,host).href,host)
  for(const [purpose,size] of [['any',192],['any',512],['maskable',512]]){
    const icon=manifest.icons.find(i=>i.purpose===purpose&&i.sizes===size+'x'+size)
    const file=await readFile(new URL(icon.src,dist))
    assert.equal(file.readUInt32BE(16),size)
    assert.equal(file.readUInt32BE(20),size)
  }
  context=await (ios?webkit:chromium).launchPersistentContext('',{
    ...devices[ios?'iPhone 14':'Pixel 7'],...(ios?{}:{channel:'chrome'}),
    locale:'hr-HR',timezoneId:'Europe/Zagreb',headless:true,deviceScaleFactor:1
  })
  const errors=[]
  let page
  async function open(path=''){
    page=await context.newPage()
    page.on('pageerror',err=>errors.push(err.message))
    page.setDefaultTimeout(7500)
    await page.goto(host+path,{waitUntil:'domcontentloaded'})
    await page.locator('.shell').waitFor()
    await page.evaluate(()=>document.fonts.ready)
  }
  const button=name=>page.getByRole('button',{name,exact:true})
  const nav=name=>page.locator('nav').getByText(name,{exact:true}).tap()
  const ready=()=>page.locator('[data-offline=ready]').waitFor()
  const saved=async()=>{
    await page.locator('footer').filter({hasNotText:'Spremam'}).waitFor()
    assert.equal(await page.locator('.banner').count(),0)
  }
  await open('#postavke')
  await ready()
  assert.ok(await page.evaluate(()=>!!navigator.serviceWorker.controller))
  if(ios){
    assert.match(await page.locator('.setup-card').innerText(),/Safariju/)
  }else{
    const cdp=await context.newCDPSession(page)
    await cdp.send('Page.enable')
    const manifest=await cdp.send('Page.getAppManifest')
    assert.deepEqual(manifest.errors,[])
    const status=await cdp.send('Page.getInstallabilityErrors')
    assert.deepEqual(status.installabilityErrors,[])
  }
  console.log(ios?'WebKit i prikaz uputa za iPhone prošli.':'Chrome nema prijavljenih pogrešaka instalacije.')
  const cache=await page.evaluate(async()=>{const name=(await caches.keys()).find(k=>k.startsWith('ritam-'))
    const c=await caches.open(name)
    return {name,removed:await c.delete(new URL('./ritam-180.png',location.href).href)}
  })
  assert.ok(cache.removed)
  await page.reload()
  await page.locator('[data-offline=missing]').waitFor()
  await button('Provjeri dostupnost i ažuriranja').tap()
  await ready()
  await nav('Danas')
  await button('Započni trening').tap()
  await button('Dodaj vježbu').tap()
  await page.locator('.lib-info').first().tap()
  await button('Kreni').tap()
  await page.locator('.rt-action').waitFor()
  for(const [width,height,top,bottom] of [[320,568,20,0],[375,667,0,0],[390,844,47,34],[430,932,59,34]]){
    await page.setViewportSize({width,height})
    await page.evaluate(({top,bottom})=>{
      const style=document.documentElement.style
      style.setProperty('--safe-top',top+'px')
      style.setProperty('--safe-bottom',bottom+'px')
      window.scrollTo(0,0)
    },{top,bottom})
    await page.waitForTimeout(140)
    const {overlap,visible,overflow}=await page.evaluate(()=>{
      const button=document.querySelector('.rt-action'),rect=button.getBoundingClientRect()
      const dock=document.querySelector('.side').getBoundingClientRect()
      return {overlap:rect.bottom-dock.top,visible:button.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)),overflow:document.documentElement.scrollWidth-innerWidth}
    })
    assert.ok(visible&&overlap<=1&&overflow<=1,JSON.stringify({width,height,overlap,visible,overflow}))
  }
  await page.getByLabel('Kilaža (kg)',{exact:true}).fill('52,5')
  await button('Dodaj zagrijavanje').tap()
  await button('Potvrdi zagrijavanje').tap()
  await saved()
  assert.equal(await page.getByLabel('Kilaža (kg)',{exact:true}).inputValue(),'52,5')
  assert.match(await page.locator('.rt-lines').innerText(),/Volumen 0 kg/)
  await button('Potvrdi seriju').tap()
  await saved()
  await button('Postavke').tap()
  await ready()
  upgrade=true
  await button('Provjeri dostupnost i ažuriranja').tap()
  await button('Primijeni ažuriranje').waitFor({timeout:15000})
  const reload=page.waitForEvent('load',{timeout:15000})
  await button('Primijeni ažuriranje').tap()
  await reload
  await ready()
  const keys=await page.evaluate(()=>caches.keys())
  assert.ok(keys.includes('ritam-0123456789abcdef')&&!keys.includes(cache.name))
  await page.close()
  // No host responses, even for requests made outside Playwright's page context.
  online=false
  await context.setOffline(true)
  await open()
  assert.match(await page.locator('.rt-lines').innerText(),/Serija 2 od 3/)
  assert.match(await page.locator('.rt-latest').innerText(),/52,5 kg/)
  await nav('Prehrana')
  await button('Dodaj obrok').tap()
  await page.getByLabel('Kalorije (kcal)').fill('375')
  await button('Spremi obrok').tap()
  await saved()
  await page.reload()
  assert.equal(await page.locator('.food-total').innerText(),'375')
  await nav('Napredak')
  await button('Upiši korake').tap()
  await page.getByLabel('Koraci',{exact:true}).fill('8500')
  await button('Spremi mjerenje').tap()
  await saved()
  await page.reload()
  assert.equal(await page.locator('.step-number strong').innerText().then(s=>s.replace(/\D/g,'')),'8500')
  await nav('Vježbe')
  assert.match(await page.locator('.lib-filters strong').innerText(),/200/)
  assert.deepEqual(errors,[])
  console.log('Provjera i obnova datoteka, mali zasloni, nadogradnja, otvaranje bez mreže, zagrijavanje, serija, obrok, koraci i katalog prošli.')
}finally{
  await context?.close()
  server.closeAllConnections()
  server.close()
}
