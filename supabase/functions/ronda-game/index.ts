
import {createRoom, transition, snapshot} from "./room-engine.js";
const origin="https://papimatcoding.github.io";
const url=Deno.env.get("SUPABASE_URL");
const secrets=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
const secret=secrets.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const legacy=secret?.startsWith("eyJ");
const dbHeaders={apikey:secret,...(legacy?{Authorization:"Bearer "+secret}:{}),"Content-Type":"application/json"};
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"apikey, authorization, content-type, x-ronda-guest","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
function reply(body,status=200){return new Response(JSON.stringify(body),{status,headers})}
function fault(code){throw new Error(code)}
async function db(path,method="GET",body=null,prefer=null){
 const r=await fetch(url+"/rest/v1/"+path,{method,headers:{...dbHeaders,...(prefer?{Prefer:prefer}:{})},...(body===null?{}:{body:JSON.stringify(body)})});
 if(!r.ok){console.error("database status",r.status);fault("DATABASE_ERROR")}
 const t=await r.text();return t?JSON.parse(t):null;
}
// Resolve cosmetic IDs from authenticated server-owned records, never from client commands.
async function resolveBacks(room){
 for(const m of room.members)m.back="back_classic";
 const users=room.members.map(m=>String(m.userId||"")).filter(u=>/^acct:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(u)).map(u=>u.slice(5));
 if(!users.length)return;
 try{
  const query="user_id=in.("+users.join(",")+")";
  const [loadouts,inventory]=await Promise.all([db("ronda_loadout?"+query+"&kind=eq.back&select=user_id,item_id"),db("ronda_inventory?"+query+"&select=user_id,item_id")]);
  for(const m of room.members){
   if(m.bot)continue;
   const uid=String(m.userId||"").slice(5);
   const item=loadouts.find(x=>x.user_id===uid)?.item_id;
   m.back=/^back_(indigo|sakura|koi|dragon)$/.test(item||"")&&inventory.some(x=>x.user_id===uid&&x.item_id===item)?item:"back_classic";
  }
 }catch(e){console.warn("cosmetic lookup unavailable");}
}
async function guestId(token){
 if(!/^[a-f0-9]{64}$/.test(token||""))fault("AUTH_REQUIRED");
 const bytes=new TextEncoder().encode(token);
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
}
function randomCode(){return Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>"ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n%32]).join("")}
async function load(code){const rows=await db("ronda_rooms?code=eq."+code+"&select=state,version,updated_at");if(!rows.length||Date.now()-Date.parse(rows[0].updated_at)>86400000)fault("ROOM_NOT_FOUND");return rows[0]}
const errors={AUTH_UNAVAILABLE:503,AUTH_REQUIRED:401,NOT_MEMBER:403,HOST_ONLY:403,ROOM_NOT_FOUND:404,STALE_ROOM:409,STALE_GAME:409,TIME_EXPIRED:409,BOT_NOT_DUE:409,ROOM_CLOSED:409,ROOM_UNAVAILABLE:409,ROOM_LIMIT:429,NEED_PLAYERS:409,INVALID_ACTION:400,INVALID_REACTION:400,REACTION_ALREADY_SENT:409,GAME_ACTIVE:409,UNKNOWN_COMMAND:400,BAD_CODE:400,BAD_REQUEST:400,DATABASE_ERROR:503};
const publishable=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}").default||Deno.env.get("SUPABASE_ANON_KEY");
async function accountId(req){
 const auth=req.headers.get("authorization");
 if(!auth)return null;
 if(!publishable||!/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(auth))fault("AUTH_REQUIRED");
 let res;try{res=await fetch(url+"/auth/v1/user",{headers:{apikey:publishable,Authorization:auth}})}catch{fault("AUTH_UNAVAILABLE")}
 if(res.status>=500||res.status===429)fault("AUTH_UNAVAILABLE");
 if(!res.ok)fault("AUTH_REQUIRED");
 const user=await res.json();
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(user?.id||"")||!user.email_confirmed_at)fault("AUTH_REQUIRED");
 return user.id;
}
Deno.serve(async req=>{
 if(req.headers.get("origin")&&req.headers.get("origin")!==origin)return reply({error:"ORIGIN_NOT_ALLOWED"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"METHOD_NOT_ALLOWED"},405);
 try{
  if(!secret||!url)fault("DATABASE_ERROR");
  const account=await accountId(req);
  const text=await req.text();if(text.length>10000)fault("BAD_REQUEST");
  let b;try{b=JSON.parse(text)}catch{fault("BAD_REQUEST")}
  if(!b||typeof b!=="object"||Array.isArray(b))fault("BAD_REQUEST");
  if(b.type==="social"){
   if(!account)fault("AUTH_REQUIRED");
   if(!b.command||typeof b.command!=="object"||Array.isArray(b.command))fault("BAD_REQUEST");
   const result=await db("rpc/ronda_social","POST",{p_user:account,p_command:b.command});
   return reply(result);
  }
  const user=account?"acct:"+account:await guestId(req.headers.get("x-ronda-guest"));
  if(b.type==="create"){
   for(let i=0;i<3;i++){const code=randomCode(),r=createRoom(user,code,b.name,Date.now(),b.config);
    await resolveBacks(r);
    if(await db("rpc/ronda_create_room","POST",{p_code:code,p_owner:user,p_state:r}))return reply(snapshot(r,user))}
   fault("ROOM_LIMIT");
  }
  const code=String(b.code||"");if(!/^[A-Z2-9]{8}$/.test(code))fault("BAD_CODE");
  const row=await load(code),r=row.state;
  if(r.version!==row.version)fault("DATABASE_ERROR");
  if(b.type==="get"){
   if(r.closed)fault("ROOM_CLOSED");
   const ss=snapshot(r,user);
   if(b.version===r.version)return reply({protocol:3,unchanged:true,version:r.version,botDue:r.botDue,turnDue:r.turnDue??null,turnSeconds:r.turnSeconds||30,botSpeed:r.botSpeed||2200,serverNow:Date.now()});
   return reply(ss);
  }
  if(b.type==="join"){
   if(r.closed)fault("ROOM_CLOSED");
   if(r.members.some(p=>!p.bot&&!p.left&&p.userId===user))return reply(snapshot(r,user));
   b.version=r.version;
  }
  const next=transition(r,user,b);
  if(["join","start","rematch","return_lobby"].includes(b.type))await resolveBacks(next);
  const updated=await db("ronda_rooms?code=eq."+code+"&version=eq."+r.version,"PATCH",{state:next,version:next.version,updated_at:new Date().toISOString()},"return=representation");
  if(!updated?.length)fault("STALE_ROOM");
  if(b.type==="leave"||b.type==="close")return reply({left:true});
  return reply(snapshot(next,user));
 }catch(e){let code=String(e?.message||"");if(!Object.hasOwn(errors,code)){console.error("unexpected room error",e?.name);code="DATABASE_ERROR"}return reply({error:code},errors[code]);}
});
