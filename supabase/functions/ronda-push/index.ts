// Web Push service: only verified accounts can manage their own subscriptions.
import webpush from "npm:web-push@3.6.7";
const origin="https://papimatcoding.github.io";
const app=origin+"/paga-la-cuenta/";
const url=Deno.env.get("SUPABASE_URL")!;
const secret=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const publishable=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}").default||Deno.env.get("SUPABASE_ANON_KEY");
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"apikey, authorization, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const enc=encodeURIComponent;
const now=()=>new Date().toISOString();
const day=()=>now().slice(0,10);
async function db(path:string,method="GET",body:unknown=null,prefer=""){
 const r=await fetch(url+"/rest/v1/"+path,{method,headers:{apikey:secret,...(secret.startsWith("eyJ")?{Authorization:"Bearer "+secret}:{}),"Content-Type":"application/json",...(prefer?{Prefer:prefer}:{})},...(body===null?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("DB_"+r.status);
 const t=await r.text();return t?JSON.parse(t):null;
}
async function config(){
 let c=(await db("ronda_push_config?id=eq.true&select=*"))[0];
 if(!c)throw Error("NO_CONFIG");
 if(!c.public_key){
  const k=webpush.generateVAPIDKeys();
  await db("ronda_push_config?id=eq.true&public_key=is.null","PATCH",{public_key:k.publicKey,private_key:k.privateKey});
  c=(await db("ronda_push_config?id=eq.true&select=*"))[0];
 }
 return c;
}
async function user(req:Request){
 const a=req.headers.get("authorization")||"";
 if(!/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(a))return null;
 const r=await fetch(url+"/auth/v1/user",{headers:{apikey:publishable,Authorization:a},signal:AbortSignal.timeout(10000)});
 if(!r.ok)return null;
 const u=await r.json();return u.email_confirmed_at&&/^[0-9a-f-]{36}$/.test(u.id||"")?u.id:null;
}
function endpointOK(value:unknown){
 if(typeof value!=="string"||value.length>2048)return false;
 try{const u=new URL(value);const h=u.hostname;
 return u.protocol==="https:"&&!u.port&&!u.username&&!u.password&&!u.hash&&(h==="fcm.googleapis.com"||h==="android.googleapis.com"||h==="push.services.mozilla.com"||h.endsWith(".push.services.mozilla.com")||h==="web.push.apple.com"||h.endsWith(".push.apple.com")||h.endsWith(".notify.windows.com"))&&u.pathname.length>10;
 }catch{return false}
}
const buildOK=(x:unknown)=>typeof x==="string"&&/^[a-f0-9]{16}$/.test(x);
async function release(){
 try{const r=await fetch(app+"release.json?t="+Date.now(),{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});if(!r.ok)return null;const d=await r.json();return buildOK(d.build)&&typeof d.version==="string"&&/^\d+(\.\d+){1,3}$/.test(d.version)?d:null}catch{return null}
}
async function send(c:any,d:any,payload:any){
 return webpush.sendNotification({endpoint:d.endpoint,keys:{p256dh:d.p256dh,auth:d.auth_key}},JSON.stringify(payload),{vapidDetails:{subject:app,publicKey:c.public_key,privateKey:c.private_key},TTL:3600,timeout:6000,urgency:"normal"});
}
const byEndpoint=(d:any)=>"ronda_push_devices?endpoint=eq."+enc(d.endpoint)+"&user_id=eq."+d.user_id;
async function sweep(c:any){
 const rel=await release(),today=day(),due=now();
 const filter=rel?"&or=(last_day.neq."+today+",last_build.neq."+rel.build+")":"&last_day=neq."+today;
 const devices=await db("ronda_push_devices?next_attempt=lte."+enc(due)+filter+"&order=next_attempt.asc&limit=40");
 let sent=0,expired=0,failed=0;
 for(let i=0;i<devices.length;i+=8)await Promise.all(devices.slice(i,i+8).map(async(d:any)=>{
  const updated=rel&&d.last_build!==rel.build,daily=d.last_day!==today;
  const payload=updated?{kind:"update",version:rel.version,build:rel.build,daily}:{kind:"daily"};
  try{await send(c,d,payload);await db(byEndpoint(d),"PATCH",{last_day:today,...(rel?{last_build:rel.build}:{}),updated_at:now(),next_attempt:now()});sent++}
  catch(e:any){if([404,410].includes(e?.statusCode)){await db(byEndpoint(d),"DELETE");expired++}else{await db(byEndpoint(d),"PATCH",{next_attempt:new Date(Date.now()+3600000).toISOString()});failed++}}
 }));
 return {ok:true,sent,expired,failed};
}
Deno.serve(async req=>{
 if(req.headers.get("origin")&&req.headers.get("origin")!==origin)return reply({error:"ORIGIN"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"METHOD"},405);
 try{
  const raw=await req.text();if(raw.length>12000)return reply({error:"SIZE"},413);const b=JSON.parse(raw);
  if(b.action==="sweep"){
   // Do not generate keys for unauthenticated callers; verify private scheduler token first.
   const c=(await db("ronda_push_config?id=eq.true&select=*"))[0];
   if(!c||!req.headers.get("x-ronda-cron")||req.headers.get("x-ronda-cron")!==c.cron_token)return reply({error:"AUTH"},401);
   return reply(await sweep(c.public_key?c:await config()));
  }
  const uid=await user(req);if(!uid)return reply({error:"AUTH"},401);
  if(b.action==="key")return reply({publicKey:(await config()).public_key});
  const ep=b.endpoint??b.subscription?.endpoint;
  if(!endpointOK(ep))return reply({error:"ENDPOINT"},400);
  const own="ronda_push_devices?endpoint=eq."+enc(ep)+"&user_id=eq."+uid;
  if(b.action==="unsubscribe"){await db(own,"DELETE");return reply({ok:true})}
  if(b.action==="subscribe"){
   const s=b.subscription,k=s?.keys;
   if(!/^[A-Za-z0-9_-]{87}$/.test(k?.p256dh||"")||! /^[A-Za-z0-9_-]{22}$/.test(k?.auth||"")||!buildOK(b.build))return reply({error:"KEYS"},400);
   const existing=await db("ronda_push_devices?user_id=eq."+uid+"&select=endpoint&limit=11");
   if(existing.length>=10&&!existing.some((d:any)=>d.endpoint===ep))return reply({error:"DEVICE_LIMIT"},429);
   await config();
   const same=(await db(own+"&select=endpoint"))[0];
   if(same)await db(own,"PATCH",{p256dh:k.p256dh,auth_key:k.auth,updated_at:now()});
   else await db("ronda_push_devices?on_conflict=endpoint","POST",{endpoint:ep,user_id:uid,p256dh:k.p256dh,auth_key:k.auth,last_day:day(),last_build:b.build,next_attempt:now(),updated_at:now()},"resolution=merge-duplicates");
   return reply({ok:true});
  }
  if(b.action==="test"){
   const d=(await db(own+"&select=*"))[0];if(!d)return reply({error:"NOT_SUBSCRIBED"},404);
   // Atomically reserve a test slot; concurrent requests cannot bypass the rate limit.
   const reserved=await db(own+"&last_test_at=lte."+enc(new Date(Date.now()-60000).toISOString()),"PATCH",{last_test_at:now()},"return=representation");
   if(!reserved?.length)return reply({error:"WAIT"},429);
   try{await send(await config(),d,{kind:"test"});return reply({ok:true})}
   catch(e:any){if([404,410].includes(e?.statusCode))await db(own,"DELETE");return reply({error:"DELIVERY"},502)}
  }
  return reply({error:"ACTION"},400);
 }catch(e){console.error("ronda-push",e instanceof Error?e.message:"ERROR");return reply({error:"SERVER"},503)}
});