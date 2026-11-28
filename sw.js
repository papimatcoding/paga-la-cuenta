/* Versioned, atomic app shell. API calls are never intercepted. */
const BUILD="__BUILD_ID__";
const CACHE="ronda-shell-"+BUILD;
const root=new URL("./",self.location.href);
const index=new URL("./index.html",root).href;
const urls=["./index.html","./social.js?v="+BUILD,"./theme.css?v="+BUILD,"./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./icons/maskable-512.png","./icons/icon.svg"].map(p=>new URL(p,root).href);
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(urls.map(url=>new Request(url,{cache:"reload"}))))));
self.addEventListener("message",event=>{if(event.data?.type==="ACTIVATE_UPDATE")event.waitUntil(self.skipWaiting())});
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("ronda-shell-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=="GET"||u.origin!==root.origin||!u.pathname.startsWith(root.pathname)||req.headers.has("authorization"))return;
 const nav=req.mode==="navigate"&&(u.pathname===root.pathname||u.pathname===new URL(index).pathname);
 if(!nav&&!urls.includes(u.href))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE),key=nav?index:u.href;
  const stored=await cache.match(key);if(stored)return stored;
  try{return await fetch(req)}catch{return new Response("Sin conexión",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}})}
 })());
});
