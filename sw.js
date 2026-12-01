/* Verify the complete, self-contained release before taking control. */
const BUILD="__BUILD_ID__";
const HTML_SHA="__HTML_SHA__";
const CACHE="ronda-shell-"+BUILD;
const root=new URL("./",self.location.href);
const index=new URL("./index.html",root).href;
const assets=["./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./icons/maskable-512.png","./icons/icon.svg",
 "./assets/table-night.webp?v="+BUILD,"./assets/barlow-condensed-800.woff2?v="+BUILD].map(p=>new URL(p,root).href);
async function checkedShell(){
 const response=await fetch(new Request(index+"?build="+BUILD,{cache:"no-store"}));
 if(!response.ok||!response.headers.get("content-type")?.includes("text/html"))throw Error("Shell not available");
 const bytes=await response.clone().arrayBuffer();
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
 if(digest!==HTML_SHA)throw Error("CDN returned a different build");
 return response;
}
self.addEventListener("install",event=>event.waitUntil((async()=>{
 const shell=await checkedShell();
 const cache=await caches.open(CACHE);
 try{await cache.addAll(assets.map(url=>new Request(url,{cache:"reload"})));await cache.put(index,shell)}
 catch(e){await caches.delete(CACHE);throw e}
})()));
self.addEventListener("message",event=>{if(event.data?.type==="GET_BUILD")event.ports[0]?.postMessage({build:BUILD,sha256:HTML_SHA});if(event.data?.type==="ACTIVATE_UPDATE"&&(!event.data.build||event.data.build===BUILD))event.waitUntil(self.skipWaiting())});
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=="GET"||u.origin!==root.origin||!u.pathname.startsWith(root.pathname)||req.headers.has("authorization"))return;
 const nav=req.mode==="navigate"&&(u.pathname===root.pathname||u.pathname===new URL(index).pathname);
 if(!nav&&!assets.includes(u.href))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE),key=nav?index:u.href;
  const stored=await cache.match(key);if(stored)return stored;
  try{return nav?await checkedShell():await fetch(req)}catch{return new Response("No se pudo cargar esta versión. Vuelve a abrir el juego con conexión.",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}})}
 })());
});

self.addEventListener("notificationclick",event=>{event.notification.close();const section=["shop","update"].includes(event.notification.data?.section)?event.notification.data.section:"missions";event.waitUntil((async()=>{const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});const client=windows.find(c=>c.url.startsWith(root.href));if(client){await client.focus();client.postMessage({type:"RondaDailyOpen",section});return}const url=new URL("./",root);url.searchParams.set("progress",section);await self.clients.openWindow(url.href)})())});

self.addEventListener("push",event=>event.waitUntil((async()=>{
 let d={};try{d=event.data?.json()||{}}catch{}
 let title="La Última Ronda",body="Tienes novedades en el juego.",section="missions",tag="ronda-daily";
 if(d.kind==="update"&&typeof d.version==="string"&&/^\d+(\.\d+){1,3}$/.test(d.version)){
  title+=" · Nueva actualización";body="Ya está disponible la versión "+d.version+"."+(d.daily?" También se han renovado las misiones y ofertas.":"")+(Number.isInteger(d.rewardCount)&&d.rewardCount>0?" Tienes recompensas pendientes.":"");section="update";tag="ronda-release";
 }else if(d.kind==="reward"){title+=" · Recompensas por recoger";body="Tienes misiones completadas con recompensas pendientes."+(d.daily?" También se han renovado las ofertas y misiones diarias.":"");section="missions";tag="ronda-reward"}
 else if(d.kind==="daily"){body="Han llegado nuevas misiones y ofertas del día.";section="shop"}
 else if(d.kind==="test"){title+=" · Prueba";body="¡Las notificaciones push están funcionando en este dispositivo!";section="update";tag="ronda-push-test"}
 await self.registration.showNotification(title,{body,icon:new URL("./icons/icon-192.png",root).href,tag,data:{section}});
})()));
