/* La Última Ronda — static shell only. Never cache account, API or POST traffic. */
const CACHE="ronda-shell-7.0.0";
const urls=["./","./index.html","./social.js","./theme.css","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./icons/maskable-512.png","./icons/icon.svg"];
const root=new URL("./",self.location.href);
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(urls))));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("ronda-shell-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=="GET"||u.origin!==root.origin||!u.pathname.startsWith(root.pathname)||req.headers.has("authorization")||u.pathname.startsWith(root.pathname+"api/"))return;
 const nav=req.mode==="navigate",known=urls.some(p=>new URL(p,root).pathname===u.pathname);
 if(!nav&&!known)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  try{const response=await fetch(req);if(response.ok&&response.type==="basic")await cache.put(nav?new URL("./index.html",root).href:new URL(u.pathname,root).href,response.clone());return response}
  catch{const stored=await cache.match(nav?new URL("./index.html",root).href:new URL(u.pathname,root).href);return stored||new Response("Sin conexión",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}})}
 })());
});
