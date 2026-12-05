const CACHE='pdd40-v3'
const shell=['./','index.html','style.css','app.js','engine.js','storage.js','settings.js','vision.js','reminder.js','questions.json','visual.json','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png']
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE)
    try{
      await cache.addAll(shell)
      const banks=await Promise.all(['questions.json','visual.json'].map(async path=>(await cache.match(path)).json()))
      const scenes=[...new Set(banks.flat().map(q=>q.image).filter(path=>typeof path==='string'&&/^diagram-[a-z0-9_-]+\.svg$/i.test(path)))]
      await cache.addAll(scenes)
      await self.skipWaiting()
    }catch(error){
      await caches.delete(CACHE)
      throw error
    }
  })())
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys())if(name.startsWith('pdd40-')&&name!==CACHE)await caches.delete(name)
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  const request=event.request
  if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE)
    const cached=await cache.match(request)
    if(cached)return cached
    try{return await fetch(request)}
    catch(error){
      if(request.mode==='navigate')return cache.match('index.html')
      throw error
    }
  })())
})