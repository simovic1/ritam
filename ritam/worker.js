// Hosts can redirect /index.html to /. A navigation must receive a non-redirected response.
const paths=FILES.map(f=>new URL(f==='index.html'?'./':'./'+f,self.registration.scope).href)
const loadFiles=async(cache,urls)=>{
  await cache.addAll(urls.map(url=>new Request(url,{cache:'reload',redirect:'error'})))
}
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>loadFiles(cache,paths)))
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()) if(/^ritam-[a-f0-9]{16}$/.test(key)&&key!==CACHE) await caches.delete(key)
    await self.clients.claim()
  })())
})
self.addEventListener('message',event=>{
  if(event.data?.type==='APPLY_UPDATE'){
    event.waitUntil(self.skipWaiting())
    return
  }
  const port=event.ports[0]
  if(event.data?.type!=='CHECK_OFFLINE'||!port)return
  event.waitUntil((async()=>{
    try {
      const cache=await caches.open(CACHE)
      const saved=new Set((await cache.keys()).map(request=>request.url))
      const missing=paths.filter(url=>!saved.has(url))
      if(missing.length&&event.data.repair)await loadFiles(cache,missing)
      port.postMessage({ready:!missing.length||!!event.data.repair})
    }catch{port.postMessage({ready:false})}
  })())
})
self.addEventListener('fetch',event=>{
  const request = event.request
  if(request.method!=='GET'||!request.url.startsWith(self.registration.scope))return
  const key=request.mode==='navigate'?self.registration.scope:request
  event.respondWith(caches.open(CACHE).then(async c=>(await c.match(key))||fetch(request)))
})
