const C='mchpms-v15',SHELL=['./','index.html','config.js','css/style.css','js/api.js','js/app.js','js/pwa.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','assets/hospital-logo.png','assets/hospital-logo-transparent.png',
  'assets/backgrounds/magbenteh-community-hospital.jpg','assets/backgrounds/pharmacy-drugstore-01.jpg','assets/backgrounds/pharmacy-drugstore-02.jpg','assets/backgrounds/pharmacy-drugstore-03.jpg','assets/backgrounds/pharmacy-drugstore-04.jpg',
  'assets/backgrounds/pharmacy-drugstore-05.jpg','assets/backgrounds/pharmacy-drugstore-06.jpg','assets/backgrounds/pharmacy-drugstore-07.jpg','assets/backgrounds/pharmacy-drugstore-08.jpg','assets/backgrounds/pharmacy-drugstore-09.jpg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(fetch(r).then(x=>{const cp=x.clone();caches.open(C).then(c=>c.put(r,cp));return x}).catch(()=>caches.match(r)))});
