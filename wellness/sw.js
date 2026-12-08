const RELEASE = '1.2.1';
const CACHE = 'wellness-v12-mobile-media';
const scripts = ['config','hybrid','account','features','workout-log','workout-films','avatar-picker','passkeys','design','app'];
const shell = ['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png',
  ...scripts.map(name => `./${name}.js?v=${RELEASE}`)];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(shell.map(url => new Request(new URL(url,self.location.href),{cache:'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== CACHE && key.startsWith('wellness-')).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  const navigation = request.mode === 'navigate';
  const photo = url.pathname.startsWith(new URL('./recipe-photos/',self.location.href).pathname);
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request,navigation ? {cache:'no-cache'} : {});
      if (photo && response.ok && response.headers.get('content-type')?.startsWith('image/')) {
        await cache.put(request,response.clone()).catch(()=>{});
      }
      return response;
    } catch {
      const saved = await cache.match(request);
      if (saved) return saved;
      if (navigation) return await cache.match('./index.html') || Response.error();
      return Response.error();
    }
  })());
});
