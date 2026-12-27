const cacheName='twivlet-shell-6.7'
const assets=['/offline.html','/offline.js','/style.css','/theme.css','/polish.css','/nunito.woff2','/art.js','/play.js','/runner.js','/shared/pulse.js','/preferences.js','/shared/arcade.js','/favicon.png','/icon-192.png','/icon-512.png','/manifest.webmanifest']
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets))))
self.addEventListener('message',event=>{if(event.data==='activate')event.waitUntil(self.skipWaiting())})
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('twivlet-shell-')&&name!==cacheName)await caches.delete(name)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const {request}=event
  const url=new URL(request.url)
  if(request.method!=='GET'||url.origin!==self.location.origin)return
  if(request.mode==='navigate'&&url.pathname==='/'){
    event.respondWith(fetch(request).catch(()=>caches.match('/offline.html')))
  }else if(assets.includes(url.pathname)){
    event.respondWith(fetch(request).catch(()=>caches.match(url.pathname)))
  }
})
