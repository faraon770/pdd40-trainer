const CACHE='pdd40-v5'
const shell=['scene-data.js','player3d.js','models3d.js','road3d.js','vendor/three.module.min.js','vendor/three.core.min.js','archive.json','animated.json','./','index.html','style.css','app.js','engine.js','storage.js','settings.js','vision.js','analytics.js','session-upgrade.js','illustrations.json','reminder.js','questions.json','visual.json','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png']
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE)
    try{
      await cache.addAll(shell)
      const banks=await Promise.all(['questions.json','visual.json','animated.json','archive.json'].map(async path=>(await cache.match(path)).json()))
      const illustrations=await (await cache.match("illustrations.json")).json()
      const scenes=[...new Set([...banks.flat().map(q=>q.image),...Object.values(illustrations)].filter(path=>typeof path==='string'&&/^scenes\/[a-z0-9_-]+\.(?:svg|webp)$/i.test(path)))]
      await cache.addAll(scenes.concat(["diagram-closed-rail.svg", "diagram-green-left.svg", "diagram-merge-together.svg", "diagram-obstacle-flat.svg", "diagram-obstacle-hill.svg", "diagram-officer-front.svg", "diagram-officer-overrides.svg", "diagram-officer-side.svg", "diagram-posted-limit.svg", "diagram-queue-at-green.svg", "diagram-rail-queue.svg", "diagram-rail-stop-line.svg", "diagram-red-at-line.svg", "diagram-red-right-section.svg", "diagram-right-priority.svg", "diagram-stop-empty.svg", "diagram-supp-green-pedestrian.svg", "diagram-supp-parking-scope.svg", "diagram-supp-return-overtake.svg", "diagram-supp-reversible-cross.svg", "diagram-supp-scope-end.svg", "diagram-supp-temporary-speed.svg", "diagram-supp-traffic-island.svg", "diagram-supp-yellow-parking.svg", "diagram-tram-left.svg", "diagram-turn-on-equal.svg", "diagram-yield-empty.svg"]))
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