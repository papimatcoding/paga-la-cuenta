/* Social UI + authentication. No service credentials in the client. */
(() => {
"use strict";
const $=id=>document.getElementById(id);
const base=CLOUD_URL.split("/functions/")[0]+"/auth/v1";
const storage="rondaAuth7";
let session=null, data=null, refreshWork=null, busy=false, activeTab="profile", installEvent=null, currentPage="play", requestedTab="profile", overviewBusy=false, socialRevision=0, inviteFlow=false;const sentInvites=new Map();let progressData=null,progressUser=null,progressBusy=false,progressPage="route",rankMode="weekly",progressLoadedAt=0,dailyClockOffset=0,dailyRefreshAt=0;
try{session=JSON.parse(localStorage.getItem(storage)||"null")}catch{}
function save(s){session=s; if(s)localStorage.setItem(storage,JSON.stringify(s));else localStorage.removeItem(storage)}
function tokenRecord(d){return {access_token:d.access_token,refresh_token:d.refresh_token,expires_at:Number(d.expires_at)||Math.floor(Date.now()/1000)+(Number(d.expires_in)||3600),user_id:d.user?.id||session?.user_id||null}}
function showMessage(t=""){ $("socialMessage").textContent=t }
function errorText(e){const codes={AUTH_REQUIRED:"Inicia sesión con un correo confirmado.",AUTH_UNAVAILABLE:"El servicio de cuentas no está disponible.",BAD_PROFILE:"Revisa el nombre y el usuario (3–18 letras, números o guion bajo).",HANDLE_TAKEN:"Ese nombre de usuario ya existe.",PROFILE_REQUIRED:"Crea primero tu perfil.",FRIEND_LIMIT:"Has alcanzado el límite de amigos.",BAD_TARGET:"No se ha encontrado ese perfil.",NOT_FRIENDS:"Solo puedes invitar a amigos confirmados.",ROOM_UNAVAILABLE:"La mesa ya no está disponible.",UNKNOWN_COMMAND:"El servidor social todavía no está publicado.",DATABASE_ERROR:"No se ha podido completar la operación.",BAD_REQUEST:"La solicitud ya no está disponible.",invalid_credentials:"Correo o contraseña incorrectos.",email_not_confirmed:"Confirma tu correo antes de iniciar sesión.",over_email_send_rate_limit:"Demasiados correos enviados. Inténtalo más tarde.",weak_password:"Elige una contraseña más fuerte."};return codes[e.message]||"No se pudo completar la operación. Comprueba tu conexión e inténtalo de nuevo."}
async function auth(path,body,access,method="POST"){const r=await fetch(base+path,{method,headers:{apikey:CLOUD_KEY,"Content-Type":"application/json",...(access?{Authorization:"Bearer "+access}:{})},...(body===null?{}:{body:JSON.stringify(body)})});let d={};try{d=await r.json()}catch{}if(!r.ok)throw Error(d.error_code||d.code||d.error||"AUTH_REQUIRED");return d}
async function tokenFor(id=null){
 if(!session||!session.refresh_token||(id&&session.user_id!==id))throw Error("AUTH_REQUIRED");
 if(session.expires_at>Math.floor(Date.now()/1000)+75&&session.access_token)return session.access_token;
 if(!refreshWork)refreshWork=(async()=>{let old=session;try{let fresh=await auth("/token?grant_type=refresh_token",{refresh_token:old.refresh_token});if(session!==old)throw Error("AUTH_REQUIRED");save(tokenRecord(fresh));return session.access_token}catch(e){if(session===old&&["refresh_token_not_found","refresh_token_already_used","AUTH_REQUIRED","invalid_grant"].includes(e.message)){save(null);data=null;render()}throw e}finally{refreshWork=null}})();
 return refreshWork;
}
async function request(command){let token=await tokenFor();let r=await fetch(CLOUD_URL,{method:"POST",headers:{apikey:CLOUD_KEY,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({type:"social",command})});let d;try{d=await r.json()}catch{throw Error("AUTH_UNAVAILABLE")}if(!r.ok||d.error)throw Error(d.error||"AUTH_UNAVAILABLE");return d}
function identity(){return data?.profile?.user_id&&data.profile.user_id===session?.user_id?session.user_id:null}
function accountLabel(){return identity()?data.profile.display_name:"Invitado"}
window.RondaSocial={identity,tokenFor,accountLabel,refresh:async()=>{await refresh(false);await loadProgress(true)}};
function row(parent,tag,text,cls){let n=document.createElement(tag);if(cls)n.className=cls;n.textContent=text;parent.append(n);return n}
function button(parent,label,fn,cls="alt"){let b=row(parent,"button",label,cls);b.type="button";b.onclick=fn;return b}
function avatar(type){let span=document.createElement("span");span.className="social-avatar";const cards={sake:{t:"vino"},ramen:{t:"tapa",cat:"carne",name:"Ramen de cerdo"},nigiri:{t:"tapa",cat:"pescado",name:"Nigiri"},maki:{t:"tapa",cat:"pescado",name:"Maki"},tarta:{t:"tarta"},cafe:{t:"cafe"},premium:{t:"premium"},tofu:{t:"tapa",cat:"vegetal",name:"Tofu"}};span.innerHTML=art(cards[type]||cards.sake);return span}
function showPerson(parent,p,label){let r=document.createElement("div");r.className="social-person";r.append(avatar(p.avatar));let c=document.createElement("div");c.className="social-person-text";row(c,"b",p.display_name||p.sender||"Comensal");row(c,"small",label||("@"+p.handle));r.append(c);let actions=document.createElement("div");actions.className="social-person-actions";r.append(actions);parent.append(r);return actions}
const friendViews=[...document.querySelectorAll("[data-friend-view]")];
let friendsKey="",searchProfile=null,searchRevision=0;
function showFriendView(view){
 for(const control of friendViews){
  const selected=control.dataset.friendView===view;
  control.setAttribute("aria-pressed",String(selected));
  $(control.getAttribute("aria-controls")).classList.toggle("hidden",!selected);
 }
}
function renderFriends(){
 const all=data?.friends||[],invites=data?.invites||[];
 const friends=all.filter(f=>f.status==="accepted");
 const incoming=all.filter(f=>f.status==="pending"&&f.incoming);
 const sent=all.filter(f=>f.status==="pending"&&!f.incoming);
 const query=$("friendFilter").value.trim().toLocaleLowerCase("es").replace(/^@/,"");
 const invited=new Set(friends.filter(f=>sentInvites.get(room+"|"+f.user_id)>Date.now()).map(f=>f.user_id));
 const key=JSON.stringify([identity(),all,invites,query,room,cloudAccount,!!v,roster.length>=8,inviteFlow,[...invited]]);
 if(key===friendsKey)return;
 friendsKey=key;
 $("friendTotal").textContent=String(friends.length);
 const pending=incoming.length+invites.length;
 $("friendPending").textContent=pending?String(pending):"";
 $("friendInbox").setAttribute("aria-label",pending?"Bandeja, "+pending+" pendientes":"Bandeja");
 const focused=document.activeElement?.dataset.friendAction;
 const lists=["friendsList","invitesList","incomingRequests","sentRequests"].map($);
 for(const list of lists)list.replaceChildren();
 const [friendList,inviteList,incomingList,sentList]=lists;
 const action=(parent,id,label,fn,style)=>{
  const control=button(parent,label,fn,style);
  control.dataset.friendAction=id+"-"+label;
  return control;
 };
 const shown=friends.filter(f=>[f.handle,f.display_name].some(value=>value.toLocaleLowerCase("es").includes(query)));
 shown.sort((a,b)=>Number(!!b.online)-Number(!!a.online)||a.display_name.localeCompare(b.display_name,"es"));
 for(const friend of shown){
  const actions=showPerson(friendList,friend,"@"+friend.handle+(friend.online?" · Activo recientemente":""));
  if(!v&&(!cloud||cloudAccount===identity())){
   const waiting=cloud&&invited.has(friend.user_id);
   const control=action(actions,friend.user_id,waiting?"Enviada ✓":cloud?"Invitar":"Jugar juntos",()=>inviteFriend(friend),"");
   control.disabled=!!waiting||inviteFlow||!!cloud&&roster.length>=8;
  }
  action(actions,friend.user_id,"Quitar",()=>{
   if(confirm("¿Quitar de tus amigos a "+friend.display_name+"?"))command({type:"remove",target:friend.user_id});
  });
 }
 if(!friends.length){
  row(friendList,"p","Añade a alguien por su usuario para invitarle a jugar.","social-empty");
  button(friendList,"Añadir amigos",()=>{showFriendView("add");$("friendHandle").focus()},"");
 }else if(!shown.length)row(friendList,"p","Ningún amigo coincide con ese nombre o usuario.","social-empty");
 for(const invite of invites){
  const actions=showPerson(inviteList,{display_name:invite.sender,avatar:"sake"},"Mesa "+invite.room);
  action(actions,invite.id,"Entrar",async()=>{
   if(cloud||v){showMessage("Sal de tu partida actual antes de entrar a otra.");return}
   showPage("play");$("code").value=invite.room;await enterCloud("join",invite.room);
   if(cloud&&room===invite.room)await command({type:"dismiss",id:invite.id},false);
  },"");
  action(actions,invite.id,"Ignorar",()=>command({type:"dismiss",id:invite.id}));
 }
 for(const friend of incoming){
  const actions=showPerson(incomingList,friend);
  action(actions,friend.user_id,"Aceptar",()=>command({type:"accept",target:friend.user_id}),"");
  action(actions,friend.user_id,"Rechazar",()=>command({type:"remove",target:friend.user_id}));
 }
 for(const friend of sent)action(showPerson(sentList,friend),friend.user_id,"Cancelar",()=>command({type:"remove",target:friend.user_id}));
 for(const [list,message] of [[inviteList,"Sin invitaciones pendientes."],[incomingList,"Sin solicitudes recibidas."],[sentList,"Sin solicitudes enviadas."]]){
  if(!list.children.length)row(list,"p",message,"social-empty");
 }
 if(focused){
  const next=lists.flatMap(list=>[...list.querySelectorAll("[data-friend-action]")]).find(control=>control.dataset.friendAction===focused&&!control.disabled);
  (next||friendViews.find(control=>control.getAttribute("aria-pressed")==="true"))?.focus({preventScroll:true});
 }
}
function renderSearchResult(){
 const box=$("searchResult");
 if(!searchProfile){box.replaceChildren();return}
 const target=searchProfile.user_id;
 const relationship=data?.friends?.find(friend=>friend.user_id===target);
 const self=target===identity(),accepted=relationship?.status==="accepted",canAccept=relationship?.status==="pending"&&relationship.incoming;
 const label=self?"Tu perfil":accepted?"Ya sois amigos":canAccept?"Aceptar solicitud":relationship?"Solicitud enviada":"Añadir amigo";
 if(box.dataset.target===target&&box.querySelector("button")?.textContent===label)return;
 const focused=box.contains(document.activeElement);
 box.dataset.target=target;
 box.replaceChildren();
 const control=button(showPerson(box,searchProfile),label,async()=>{
  control.disabled=true;
  const ok=await command({type:canAccept?"accept":"request",target});
  if(!ok||box.contains(control))control.disabled=false;
 },"");
 control.disabled=self||accepted||!!relationship&&!canAccept;
 if(focused)(control.disabled?$("friendSearch"):control).focus({preventScroll:true});
}
function resetFriendSearch(){
 searchRevision++;
 searchProfile=null;
 $("friendSearchStatus").textContent="";
 $("friendSearch").disabled=false;
 renderSearchResult();
}
function unlocked(st){return [{title:"Primera ronda",desc:"Completa una partida online.",done:st.games>=1},{title:"Cuenta saldada",desc:"Gana tu primera partida.",done:st.wins>=1},{title:"Cliente habitual",desc:"Completa 10 partidas.",done:st.games>=10},{title:"Mecenas",desc:"Juega 10 propinas.",done:st.tips>=10},{title:"Menú de lujo",desc:"Usa 10 Premium.",done:st.premiums>=10},{title:"Chef del caos",desc:"Quema 10 platos.",done:st.burns>=10}]}
function render(){
 refreshPush();
 let p=data?.profile,logged=!!session,ready=!!identity(),n=data?.friends?.filter(x=>x.incoming&&x.status==="pending").length||0,inv=data?.invites?.length||0;
 $("socialEntryName").textContent=ready?p.display_name:"Tu perfil";
 $("socialEntrySub").textContent=ready?"@"+p.handle+" · Nivel "+(1+Math.floor((data.stats?.xp||0)/250)):"Cuenta opcional · juega como invitado";
 $("socialEntryAvatar").replaceChildren(avatar(p?.avatar));$("passportIdentity").classList.toggle("hidden",!ready);$("passportAvatar").replaceChildren(avatar(ready?p.avatar:undefined));$("passportName").textContent=ready?p.display_name:"";$("passportHandle").textContent=ready?"@"+p.handle:"";
 $("socialCount").textContent=n+inv?String(n+inv):"";$("socialCount").classList.toggle("hidden",n+inv===0);$("navSocialCount").textContent=String(n+inv);$("navSocialCount").classList.toggle("hidden",n+inv===0);
 $("socialAuth").classList.toggle("hidden",logged||currentPage==="progress");
 $("socialBody").classList.toggle("hidden",!logged);
 $("socialLogout").classList.toggle("hidden",!logged);
 $("socialTabs").classList.add("hidden");
 $("profileRequired").classList.toggle("hidden",!logged||ready);
 activeTab=currentPage==="progress"?"progress":ready&&["profile","friends"].includes(currentPage)?currentPage:"profile";$("profileExtras").classList.toggle("hidden",currentPage!=="profile");const gate=$("socialGate");gate.classList.toggle("hidden",ready||currentPage!=="friends");gate.textContent=currentPage==="friends"?"Inicia sesión y crea tu perfil para añadir amigos y recibir invitaciones.":"Crea una cuenta para guardar tus logros y tu progreso.";
 for(let tab of ["profile","friends","progress"]){$("tab-"+tab).setAttribute("aria-selected",String(activeTab===tab));$("pane-"+tab).classList.toggle("hidden",activeTab!==tab)}
 if(p&&document.activeElement!==$("profileHandle")&&document.activeElement!==$("profileName")&&document.activeElement!==$("profileAvatar")){if(!$("profileForm").dataset.edited){$("profileHandle").value=p.handle;$("profileName").value=p.display_name;$("profileAvatar").value=p.avatar}}
 if(!p&&!$("profileForm").dataset.edited)$("profileName").value=$("name").value||"";renderAvatarPicker();
 if(ready&&!cloud&&!v&&!$("name").matches(":focus"))$("name").value=p.display_name;
 if(ready)renderSearchResult();
 else if(searchProfile||$("friendSearch").disabled)resetFriendSearch();
 let st=data?.stats||{games:0,wins:0,xp:0,tips:0,premiums:0,burns:0},level=1+Math.floor(st.xp/250);
 $("progressLevel").textContent="Nivel "+level;$("progressXp").textContent=st.xp+" XP · "+(st.xp%250)+"/250 para el siguiente";$("progressBar").value=st.xp%250;
 let stats=$("progressStats");stats.replaceChildren();for(let [label,val] of [["Partidas",st.games],["Victorias",st.wins],["% victoria",st.games?Math.round(st.wins/st.games*100)+"%":"—"],["Mejor saldo",st.best==null?"—":money(Number(st.best))]]){let el=document.createElement("div");row(el,"strong",String(val));row(el,"small",label);stats.append(el)}
 let achievements=$("achievementList");achievements.replaceChildren();for(let x of unlocked(st)){let el=document.createElement("div");el.className="achievement"+(x.done?" earned":"");row(el,"span",x.done?"✓":"·","achievement-icon");let text=document.createElement("div");row(text,"b",x.title);row(text,"small",x.desc);el.append(text);achievements.append(el)}
 let recent=$("socialRecent");recent.replaceChildren();for(let g of data?.recent||[]){let el=document.createElement("div");row(el,"b",g.won?(g.tied?"Victoria compartida":"Victoria"):"Derrota");row(el,"small",new Date(g.finished_at).toLocaleDateString("es-ES")+" · "+g.rounds+" rondas");row(el,"strong",money(Number(g.balance)));recent.append(el)}if(!recent.children.length)row(recent,"p","Aquí aparecerán tus partidas online completadas.","social-empty");
 updateResume();roomChanged();renderProgress();if(identity()&&progressUser!==identity()&&!progressBusy)loadProgress();
}
async function refresh(announce=true){if(!session||busy||overviewBusy)return;overviewBusy=true;let revision=socialRevision,uid=session.user_id;try{let result=await request({type:"overview"});if(revision!==socialRevision||!session||session.user_id!==uid)return;data=result;if(result.profile?.user_id&&!session.user_id){session.user_id=result.profile.user_id;save(session)}render();if(announce)showMessage("")}catch(e){if(revision===socialRevision&&announce)showMessage(errorText(e));}finally{overviewBusy=false}}
async function command(c,announce=true){
 if(busy)return false;
 busy=true;socialRevision++;
 try{
  data=await request(c);
  if(c.type==="profile")$("profileForm").dataset.edited="";
  render();
  if(announce)showMessage({invite:"Invitación enviada.",request:"Solicitud enviada.",accept:"Solicitud aceptada.",remove:"Lista de amigos actualizada.",dismiss:"Invitación descartada."}[c.type]||"");
  return true;
 }catch(e){showMessage(errorText(e));return false}
 finally{busy=false}
}
const pageTitles={profile:["Pasaporte","Tu identidad y tus preferencias."],friends:["Amigos","Comparte mesa con tus compañeros."],progress:["Mi viaje","Cada partida te acerca al siguiente destino."]};
function showPage(page){
 if(!["play","cards","profile","friends","progress"].includes(page))page="play";
 if(v&&!$("game").classList.contains("hidden"))return;
 currentPage=page;const social=!!pageTitles[page];
 $("lobby").classList.toggle("hidden",page!=="play");$("libraryScreen").classList.toggle("hidden",page!=="cards");$("socialDialog").classList.toggle("hidden",!social);
 $("appNav").classList.remove("hidden");
 for(const b of $("appNav").querySelectorAll("[data-page]")){if(b.dataset.page===page)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")}
 if(social){requestedTab=page;$("socialTitle").textContent=pageTitles[page][0];$("socialSubtitle").textContent=pageTitles[page][1];showMessage("");render();refresh(false);if(page==="progress")loadProgress(true)}
 document.querySelector("main").scrollTop=0;window.scrollTo(0,0);
}
function showGame(){if($("inviteDialog").open)$("inviteDialog").close();roomChanged();$("libraryScreen").classList.add("hidden");$("socialDialog").classList.add("hidden");$("appNav").classList.add("hidden");currentPage="play"}
function openSocial(){showPage("profile")}
let inviteListKey="",inviteDialogRoom="";
function roomChanged(){
 const available=cloud&&!v&&!!room;
 const direct=available&&!!identity()&&cloudAccount===identity();
 $("inviteFriends").disabled=!available||roster.length>=8;
 $("roomInviteHint").textContent=direct?"Invita a un amigo de tu lista o comparte el enlace.":available?"Como invitado puedes compartir el enlace. Para usar tu lista de amigos, inicia sesión antes de crear la mesa.":"";
 $("friendRoomBanner").classList.toggle("hidden",!available);
 if(identity())renderFriends();
 $("friendRoomCode").textContent=available?room:"";if($("inviteDialog").open){if(!available||room!==inviteDialogRoom)$("inviteDialog").close();else renderInviteSheet()}
}
async function inviteFriend(friend){
 if(inviteFlow||busy||!identity()||v)return;
 if(cloud&&(!room||cloudAccount!==identity())){showMessage("Crea una sala con tu cuenta antes de invitar.");return}
 inviteFlow=true;let destination=room;if($("inviteDialog").open)renderInviteSheet();
 try{
  if(!cloud){showPage("play");await enterCloud("create");if(!cloud||!room||v||cloudAccount!==identity()){showMessage("No se pudo crear la sala.");return}destination=room}
  if(roster.length>=8){showMessage("La mesa está llena.");$("roomInviteStatus").textContent="La mesa está llena.";return}
  const ok=await command({type:"invite",target:friend.user_id,room:destination});
  if(ok){sentInvites.set(destination+"|"+friend.user_id,Date.now()+60000);$("roomInviteStatus").textContent="Invitación enviada a "+friend.display_name+".";showMessage("Invitación enviada a "+friend.display_name+".");$("inviteFeedback").textContent="Invitación enviada a "+friend.display_name+"."}
  else{$("roomInviteStatus").textContent=$("socialMessage").textContent||"No se pudo enviar la invitación. Inténtalo de nuevo.";$("inviteFeedback").textContent=$("roomInviteStatus").textContent}
 }finally{inviteFlow=false;render()}
}
function renderInviteSheet(){
 const direct=!!identity()&&cloudAccount===identity(),full=roster.length>=8;
 $("inviteRoomLabel").textContent="Sala "+room+" · "+roster.length+"/8 comensales";
 $("inviteAccountHint").classList.toggle("hidden",direct);
 $("inviteAccountHint").textContent="Comparte el enlace de esta mesa. Para invitar desde tu lista de amigos, inicia sesión antes de crear una sala.";
 $("inviteFriendSection").classList.toggle("hidden",!direct);
 if(!direct)return;
 let q=$("inviteFilter").value.trim().toLocaleLowerCase("es");
 let friends=(data?.friends||[]).filter(f=>f.status==="accepted").sort((a,b)=>Number(b.online)-Number(a.online)||a.display_name.localeCompare(b.display_name,"es"));
 let key=JSON.stringify([room,full,inviteFlow,q,friends.map(f=>[f.user_id,f.display_name,f.handle,f.avatar,f.online,sentInvites.get(room+"|"+f.user_id)>Date.now()])]);
 if(key===inviteListKey)return;inviteListKey=key;
 let list=$("inviteFriendList"),focused=document.activeElement?.dataset?.inviteTarget;list.replaceChildren();
 let filtered=friends.filter(f=>!q||(f.display_name+" "+f.handle).toLocaleLowerCase("es").includes(q));
 if(!friends.length){row(list,"p","Todavía no tienes amigos añadidos. Puedes compartir el enlace con cualquier persona.","social-empty");return}
 if(!filtered.length){row(list,"p","No hay amigos que coincidan con la búsqueda.","social-empty");return}
 for(let f of filtered){
  let actions=showPerson(list,f,"@"+f.handle+" · "+(f.online?"Activo recientemente":"Sin actividad reciente"));
  let sent=sentInvites.get(room+"|"+f.user_id)>Date.now();
  let b=button(actions,sent?"Enviada ✓":full?"Mesa llena":"Invitar",()=>inviteFriend(f),"");
  b.disabled=!!sent||full||inviteFlow;b.dataset.inviteTarget=f.user_id;
  if(focused===f.user_id&&!b.disabled)b.focus({preventScroll:true});
 }
}
$("inviteFriends").onclick=()=>{if(!cloud||v||!room)return;inviteDialogRoom=room;inviteListKey="";$("inviteFilter").value="";$("inviteFeedback").textContent="";renderInviteSheet();$("inviteDialog").showModal();refresh(false)};
$("inviteFilter").oninput=renderInviteSheet;
$("inviteClose").onclick=()=>$("inviteDialog").close();
$("inviteDialog").addEventListener("close",()=>{inviteDialogRoom="";inviteListKey="";if(cloud&&!v&&!$("waiting").classList.contains("hidden"))$("inviteFriends").focus({preventScroll:true})});
$("inviteCopy").onclick=async()=>{if(!cloud||v||room!==inviteDialogRoom)return;try{await navigator.clipboard.writeText(inviteURL());$("inviteFeedback").textContent="Enlace copiado."}catch{prompt("Copia este enlace",inviteURL())}};
$("inviteShare").onclick=()=>{if(cloud&&!v&&room===inviteDialogRoom)$("shareRoom").click()};
$("backToRoom").onclick=()=>showPage("play");
window.RondaApp={showPage,showGame,roomChanged};
for(const b of $("appNav").querySelectorAll("[data-page]"))b.onclick=()=>showPage(b.dataset.page);
$("socialEntry").onclick=openSocial;$("socialOpen").onclick=openSocial;
for(let tab of ["profile","friends","progress"])$("tab-"+tab).onclick=()=>showPage(tab);
function renderAvatarPicker(){let root=$("profileAvatarPreview"),select=$("profileAvatar");if(!root.children.length){for(const opt of select.options){let b=document.createElement("button");b.type="button";b.className="avatar-choice";b.dataset.avatar=opt.value;b.setAttribute("aria-label",opt.textContent);b.append(avatar(opt.value));let label=document.createElement("small");label.textContent=opt.textContent;b.append(label);b.onclick=()=>{select.value=opt.value;$("profileForm").dataset.edited="1";renderAvatarPicker()};root.append(b)}}for(const b of root.children)b.setAttribute("aria-pressed",String(b.dataset.avatar===select.value))}
$("profileAvatar").onchange=renderAvatarPicker;$("profileSettings").onclick=()=>$("feedbackSettings").click();$("profileInstall").onclick=()=>$("installButton").click();
$("profileForm").oninput=()=>$("profileForm").dataset.edited="1";
$("profileForm").onsubmit=e=>{e.preventDefault();command({type:"profile",handle:$("profileHandle").value,name:$("profileName").value,avatar:$("profileAvatar").value})};
for(const control of friendViews)control.onclick=()=>showFriendView(control.dataset.friendView);
$("friendFilter").oninput=renderFriends;
$("friendHandle").oninput=resetFriendSearch;
$("friendForm").onsubmit=async event=>{
 event.preventDefault();
 const user=identity();
 if(!user)return;
 resetFriendSearch();
 const revision=searchRevision;
 const handle=$("friendHandle").value.trim().replace(/^@/,"").toLowerCase();
 $("friendSearch").disabled=true;
 $("friendSearchStatus").textContent="Buscando…";
 try{
  const result=await request({type:"search",handle});
  if(revision!==searchRevision||user!==identity())return;
  searchProfile=result.profile||null;
  $("friendSearchStatus").textContent=searchProfile?"Perfil encontrado.":"No encontramos ese usuario. Comprueba el nombre e inténtalo de nuevo.";
  renderSearchResult();
 }catch(e){
  if(revision===searchRevision&&user===identity())$("friendSearchStatus").textContent=errorText(e);
 }finally{
  if(revision===searchRevision)$("friendSearch").disabled=false;
 }
};
$("socialAuthForm").onsubmit=async e=>{e.preventDefault();if(busy||cloud||v){showMessage("Sal de la sala antes de cambiar de identidad.");return}let mode=e.submitter?.value||"login",email=$("authEmail").value.trim(),password=$("authPassword").value;busy=true;$("authPassword").value="";try{if(mode==="signup"){let redirect=new URL("./",location.href).href;let d=await auth("/signup?redirect_to="+encodeURIComponent(redirect),{email,password});if(!d.access_token){showMessage("Revisa tu correo y confirma la cuenta. Después vuelve aquí e inicia sesión.");return}save(tokenRecord(d))}else save(tokenRecord(await auth("/token?grant_type=password",{email,password})));data=null;try{data=await request({type:"overview"});showMessage(data.profile?"Sesión iniciada.":"Elige tu nombre, usuario y avatar.")}catch(ex){showMessage(errorText(ex))}render()}catch(ex){showMessage(errorText(ex))}finally{busy=false}};
$("socialLogout").onclick=async()=>{if(cloud||v){showMessage("Sal de la sala antes de cerrar sesión.");return}if(busy||pushWork)return;busy=true;try{if(pushSupported()&&storageGet("rondaPushOwner"))try{await disablePush()}catch{}await auth("/logout",null,await tokenFor())}catch{}finally{save(null);data=null;activeTab="profile";$("profileForm").reset();$("profileForm").dataset.edited="";render();showMessage("Sesión cerrada.");busy=false}};
$("authRecover").onclick=async()=>{let email=$("authEmail").value.trim();if(!email||!$("authEmail").checkValidity()){showMessage("Escribe tu correo primero.");return}if(busy)return;busy=true;try{await auth("/recover?redirect_to="+encodeURIComponent(new URL("./",location.href).href),{email});showMessage("Si la cuenta existe, recibirás un correo de recuperación.")}catch(e){showMessage(errorText(e))}finally{busy=false}};
$("passwordResetForm").onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;try{await auth("/user",{password:$("newPassword").value},await tokenFor(),"PUT");$("passwordResetForm").reset();$("passwordResetForm").classList.add("hidden");showMessage("Contraseña actualizada.");}catch(ex){showMessage(errorText(ex))}finally{busy=false}};
async function recoverFromLink(){const fragment=new URLSearchParams(location.hash.slice(1));if(!fragment.has("access_token")||!fragment.has("refresh_token"))return;const t=fragment.get("access_token"),r=fragment.get("refresh_token"),type=fragment.get("type");history.replaceState(null,"",location.pathname+location.search);try{const u=await auth("/user",null,t,"GET");if(!u?.id)return;save({access_token:t,refresh_token:r,expires_at:Math.floor(Date.now()/1000)+(Number(fragment.get("expires_in"))||3600),user_id:u.id});data=null;render();openSocial();if(type==="recovery")$("passwordResetForm").classList.remove("hidden")}catch{showMessage("El enlace ha caducado. Inicia sesión de nuevo.")}}
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvent=e;$("installButton").textContent="Instalar el juego"});
function installed(){return matchMedia("(display-mode: standalone)").matches||navigator.standalone===true}
function updateInstall(){if(installed()){$("installButton").classList.add("hidden");$("installEntry").classList.add("hidden");$("profileInstall").classList.add("hidden")}}
$("installButton").onclick=async()=>{if(installEvent){try{await installEvent.prompt();await installEvent.userChoice}finally{installEvent=null}return}$("installDialog").showModal()};
$("installClose").onclick=()=>$("installDialog").close();window.addEventListener("appinstalled",updateInstall);updateInstall();

const rarityNames=["Básico","Común","Raro","Épico","Legendario","Extraordinario"],rarityMarks=["○","□","◇","⬡","♜","✦"];
const kindNames={frame:"Marco",back:"Reverso",title:"Título"};
const progressKeys=["route","summary","missions","collection","shop","league","restaurants"];
const restaurants=[{name:"Izakaya",culture:"Japón",level:1,mark:"酒",live:true},{name:"La Taberna",culture:"España",level:5,mark:"ES"},{name:"La Trattoria",culture:"Italia",level:12,mark:"IT"},{name:"El Kebab",culture:"Turquía",level:20,mark:"TR"}];
function equipped(kind){return progressData?.cosmetics?.find(c=>c.kind===kind&&c.equipped)}
function progressStatus(t){$("progressLoadStatus").textContent=t||""}
function progressError(e){return ({MISSION_INCOMPLETE:"Todavía no has completado esta misión.",BAD_ITEM:"Ese cosmético no existe.",ALREADY_OWNED:"Ya tienes este cosmético.",ITEM_LOCKED:"Todavía no puedes desbloquearlo.",NOT_ENOUGH_COINS:"No tienes suficientes fichas.",PACK_EMPTY:"Ya tienes todos los cosméticos de los sobres.",OFFER_EXPIRED:"Esta oferta ya no está disponible. Actualiza la tienda."})[e.message]||errorText(e)}
function selectProgress(key){if(!progressKeys.includes(key))return;progressPage=key;for(const b of $("progressNav").querySelectorAll("[data-progress-page]"))b.setAttribute("aria-pressed",String(b.dataset.progressPage===key));for(const p of progressKeys)$("progressSection-"+p).classList.toggle("hidden",p!==key);if(key==="missions"||key==="shop"){markDailySeen();refreshDailyNotices()}if(!progressData&&identity())loadProgress(true)}
async function loadProgress(force=false,cmd={}){
 const uid=identity();if(!uid||progressBusy)return false;
 if(!force&&progressUser===uid&&Date.now()-progressLoadedAt<20000)return true;
 progressBusy=true;
 if(cmd.action)progressStatus("Guardando…");else if(!progressData)progressStatus("Cargando tu progreso…");
 try{
  let d=await request({type:"progression",...cmd});
  if(identity()!==uid)return false;
  if(!Array.isArray(d.cosmetics)||!Array.isArray(d.missions)||!Number.isFinite(Number(d.balance)))throw Error("AUTH_UNAVAILABLE");
  progressData=d;progressUser=uid;progressLoadedAt=Date.now();dailyClockOffset=Date.parse(d.server_now||"")-Date.now();if(!Number.isFinite(dailyClockOffset))dailyClockOffset=0;progressStatus(d.notice||"");refreshDailyNotices();
  return true;
 }catch(e){if(identity()===uid)progressStatus(progressError(e));return false}
 finally{progressBusy=false;renderProgress()}
}
function progressAction(action,id,extra={}){return loadProgress(true,{action,id,...extra})}
function progressButton(parent,label,fn,disabled=false,cls=""){let b=button(parent,label,fn,cls);b.disabled=disabled||progressBusy;return b}
function cosmeticPreview(c){let el=document.createElement("div");el.className="cosmetic-preview";el.dataset.kind=c.kind;el.dataset.item=c.id;if(c.kind==="frame"){let av=avatar(data?.profile?.avatar||"sake");av.dataset.cosmeticFrame=c.id;el.append(av)}else if(c.kind==="back"){let back=row(el,"span","酒","sample-back");back.dataset.cosmeticBack=c.id}else row(el,"span",c.name,"sample-title");return el}
function makeCosmetic(c,shop=false){
 const el=document.createElement("article");el.className="cosmetic-card";el.dataset.rarity=String(c.rarity);
 el.append(cosmeticPreview(c));
 row(el,"small",rarityMarks[c.rarity]+" "+rarityNames[c.rarity]+" · "+kindNames[c.kind],"rarity-label");
 row(el,"b",c.name,"cosmetic-name");
 let detail=c.owned?(c.equipped?"Equipado":"En tu colección"):c.unlock_type==="shop"?c.price+" fichas":c.unlock_type==="level"?"Nivel "+c.requirement:c.unlock_type==="mastery"?"Maestría "+c.requirement:c.requirement+" victorias";
 row(el,"small",detail,"cosmetic-detail");
 if(c.owned)progressButton(el,c.equipped?"Equipado ✓":"Equipar",()=>progressAction("equip",c.id),c.equipped,"alt");
 else if(shop&&c.unlock_type==="shop")progressButton(el,"Comprar",()=>{if(confirm("¿Comprar "+c.name+" por "+c.price+" fichas?"))progressAction("buy",c.id)},Number(progressData.balance)<c.price);
 else row(el,"span","Bloqueado","cosmetic-lock");
 return el
}
function drawRankings(){
 const d=progressData;if(!d)return;const list=$("rankingList");list.replaceChildren();let rows=d[rankMode]||[];
 $("rankWeekly").setAttribute("aria-pressed",String(rankMode==="weekly"));$("rankGlobal").setAttribute("aria-pressed",String(rankMode==="global"));
 if(!rows.length){row(list,"p","Todavía no hay resultados. ¡La clasificación empieza con la primera partida!","social-empty");return}
 for(const p of rows){
  let el=document.createElement("div");el.className="ranking-row"+(p.self?" ranking-self":"");row(el,"strong","#"+p.rank,"rank-number");el.append(avatar(p.avatar));let info=document.createElement("div");info.className="ranking-name";row(info,"b",p.name+(p.self?" · tú":""));row(info,"small",p.games+" partidas · "+p.wins+" victorias");el.append(info);row(el,"strong",p.points+" pts","rank-points");list.append(el)
 }
}
const routeIcons={izakaya:'<path d="M7 16h50l-5 8H12z" fill="#be6050"/><path d="M12 25h40v29H12z" fill="#ebd5a4"/><path d="M28 34h11v20H28z" fill="#344c3a"/><path d="M17 29v15m7-15v15m19-15v15m6-15v15" stroke="#996f4d" stroke-width="2"/><path d="M9 15h46M18 10h28" stroke="#e9ce93" stroke-width="3"/><circle cx="49" cy="31" r="5" fill="#b65043"/>',taberna:'<rect x="11" y="21" width="42" height="33" rx="2" fill="#e1c09a"/><path d="M8 21h48L50 12H14z" fill="#ad5948"/><path d="M16 21v9m8-9v9m8-9v9m8-9v9m8-9v9" stroke="#f4e3ba" stroke-width="4"/><path d="M28 34h13v20H28z" fill="#426353"/><path d="M15 35h9v10h-9zM44 35h6v10h-6z" fill="#b77b50"/><path d="M13 50h12m18 0h8" stroke="#786a56" stroke-width="2"/>',trattoria:'<rect x="11" y="23" width="42" height="31" rx="2" fill="#d9b891"/><path d="M8 22h48l-4-10H12z" fill="#e8d7b4"/><path d="M9 23h46v7H9z" fill="#9b5145"/><path d="M15 14v15m11-15v15m12-15v15m11-15v15" stroke="#50785b" stroke-width="4"/><path d="M28 35h12v19H28z" fill="#6a4934"/><path d="M15 35h9v10h-9zm29 0h6v10h-6z" fill="#f3e5b7"/><path d="M29 9h6" stroke="#e3c88a" stroke-width="3"/>',kebab:'<rect x="11" y="25" width="42" height="29" rx="2" fill="#cfa77c"/><path d="M8 25h48l-5-12H13z" fill="#b46046"/><path d="M14 26h36v7H14z" fill="#e9d4a0"/><path d="M18 37h15v17H18z" fill="#263e35"/><path d="M39 37h10v13H39z" fill="#eee2b8"/><path d="M44 37v13m-4-9h8m-8 4h8" stroke="#b37c4a" stroke-width="1.5"/><path d="M14 12h36" stroke="#d7bb78" stroke-width="2"/>'};
function routeIcon(key){let el=document.createElement("span");el.className="route-stop-art";el.innerHTML='<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="2" y="2" width="60" height="60" rx="10" fill="#274b3d" stroke="#c6a96a"/>'+routeIcons[key]+'</svg>';return el}
const routeStops={1:{key:"izakaya",name:"Izakaya",country:"Japón",detail:"Tu primer restaurante · sushi, ramen y sake",live:true},5:{key:"taberna",name:"La Taberna",country:"España",detail:"Tapas, raciones y sobremesa"},12:{key:"trattoria",name:"La Trattoria",country:"Italia",detail:"Pasta, pizzas y combinaciones"},20:{key:"kebab",name:"El Kebab",country:"Turquía",detail:"Dürüm, mezze y suplementos"}};
function routeLevelReward(l){return l===1?null:l===3?{name:"Cliente habitual",id:"title_regular",rarity:1}:l===30?{name:"Sello extraordinario",id:"frame_celestial",rarity:5}:null}
let lastJourneyKey="";
function renderJourney(){
 const d=progressData,verified=!!d&&!!identity(),level=verified?Number(d.level):1,xp=verified?Number(d.xp):0;
 $("journeyLevel").textContent=verified?"Nivel "+level:"Nivel 1 · vista previa";
 $("journeyXP").textContent=verified?(xp%250)+" / 250 XP":"250 XP por nivel";
 $("journeyBar").value=verified?xp%250:0;
 const nextMap=Object.keys(routeStops).map(Number).find(n=>n>level);
 $("journeyNext").textContent=nextMap?"Próxima parada: "+routeStops[nextMap].name+" · nivel "+nextMap:"¡Has alcanzado todos los hitos anunciados!";
 $("homeRouteNext").textContent=verified?"Nivel "+level+" · "+(nextMap?"Próximo: "+routeStops[nextMap].name:"Todos los hitos alcanzados"):"Explora las recompensas y próximos restaurantes";
 const key=[verified,level].join("|");if(key===lastJourneyKey)return;lastJourneyKey=key;
 const root=$("journeyRoute");root.replaceChildren();
 const max=Math.max(30,Math.min(100,level+5));
 for(let l=1;l<=max;l++){
  const stop=routeStops[l],reward=routeLevelReward(l),reached=verified&&l<=level,preview=l===1&&!verified,current=l===level,next=l===level+1;
  let el=document.createElement("article");el.id="journey-stop-"+l;el.className="journey-stop"+(stop?" map-stop":"")+(reached?" reached":"")+(current?" current":"")+(next?" next":"");
  let marker=document.createElement("div");marker.className="journey-marker";row(marker,"span",String(l),"journey-number");if(reached)row(marker,"span","✓","journey-tick");el.append(marker);
  let card=document.createElement("div");card.className="journey-reward";let top=document.createElement("div");top.className="journey-reward-top";row(top,"small","NIVEL "+l,"eyebrow");row(top,"small",current?(verified?"Tu nivel":"Inicio"):reached?"Alcanzado":next?"Siguiente":"Bloqueado","journey-state");card.append(top);
  if(stop){let map=document.createElement("div");map.className="journey-map";map.append(routeIcon(stop.key));let info=document.createElement("div");row(info,"small",stop.country,"journey-country");row(info,"b",stop.name);row(info,"small",stop.detail);row(info,"small",stop.live?"Disponible":reached?"Requisito alcanzado · Próximamente":"Próximamente","journey-map-state");map.append(info);card.append(map)}
  if(l>1){let coins=document.createElement("div");coins.className="journey-coin";row(coins,"span","◉","journey-coin-mark");row(coins,"b","+30 fichas");row(coins,"small",reached?"Abonadas automáticamente":"Al subir de nivel");card.append(coins)}
  if(l===1){row(card,"small","Marco de madera · Sello del Izakaya · Comensal","journey-starter")}
  if(reward){let item=document.createElement("div");item.className="journey-item";item.dataset.rarity=String(reward.rarity);row(item,"span",rarityMarks[reward.rarity],"journey-item-mark");let body=document.createElement("div");row(body,"b",reward.name);row(body,"small",rarityNames[reward.rarity]+(reached?" · Desbloqueado":" · Cosmético"));item.append(body);card.append(item)}
  el.append(card);root.append(el)
 }
 $("journeyEnd").textContent="La ruta es permanente. Añadiremos nuevas paradas y recompensas con los siguientes restaurantes.";
}
function renderProgress(){
 const uid=identity();if(progressUser!==uid){progressData=null;progressUser=null;progressLoadedAt=0}
 const d=progressData;refreshDailyNotices();updateDailyCountdown();const guest=$("progressGuest");guest.classList.toggle("hidden",!!d);$("progressGuestTitle").textContent=identity()?"Tu progreso se está sincronizando":session?"Completa tu perfil":"Tu viaje empieza aquí";$("progressGuestText").textContent=identity()?"Puedes consultar la ruta mientras cargamos tu nivel.":"Explora las recompensas. Necesitas una cuenta y perfil para ganar XP y fichas."; $("progressSignIn").classList.toggle("hidden",!!identity());renderJourney();
 $("homeCoins").classList.toggle("hidden",!d);
 $("progressWallet").classList.toggle("hidden",!d);
 $("equippedTitle").classList.toggle("hidden",!d);
 const frame=equipped("frame"),back=equipped("back"),title=equipped("title");
 let homeAvatar=$("socialEntryAvatar").querySelector(".social-avatar");
 for(const av of [homeAvatar,$("passportAvatar").querySelector(".social-avatar")])if(av){if(frame)av.dataset.cosmeticFrame=frame.id;else delete av.dataset.cosmeticFrame} $("passportTitle").textContent=d?(title?.name||"Comensal")+" · Nivel "+d.level:"";
 if(back)document.body.dataset.cosmeticBack=back.id;else delete document.body.dataset.cosmeticBack;
 if(!d){for(const id of ["missionList","collectionGrid","shopGrid","packOffer","leagueHero","rankingList","restaurantList"]){$(id).replaceChildren();row($(id),"p",identity()?"Cargando…":"Inicia sesión para consultar este apartado.","social-empty")}return}
 $("homeCoinValue").textContent=d.balance;$("progressCoins").textContent=d.balance;
 $("walletLevel").textContent="Nivel "+d.level;$("walletMastery").textContent="Izakaya · Maestría "+d.mastery.level;
 $("equippedTitle").textContent=title?.name||"Comensal";
 const missionList=$("missionList");missionList.replaceChildren();
 for(const m of d.missions){
  let el=document.createElement("article");el.className="mission-card";let main=document.createElement("div");main.className="mission-copy";row(main,"small",m.period,"mission-period");row(main,"b",m.name);const detail=missionDescription(m);if(detail)row(main,"small",detail,"mission-description");let meter=document.createElement("progress");meter.max=m.target;meter.value=Math.min(m.target,m.current);meter.setAttribute("aria-label",m.name);main.append(meter);row(main,"small",Math.min(m.target,m.current)+"/"+m.target+" · +"+m.reward+" fichas");el.append(main);progressButton(el,m.claimed?"Recogida ✓":"Recoger",()=>progressAction("claim",m.id),m.claimed||m.current<m.target,m.claimed?"alt":"");missionList.append(el)
 }
 $("collectionGrid").replaceChildren(...d.cosmetics.map(c=>makeCosmetic(c,false)));
 const offers=Array.isArray(d.shop_ids)?d.shop_ids.map(id=>d.cosmetics.find(c=>c.id===id)).filter(Boolean):d.cosmetics.filter(c=>c.unlock_type==="shop");$("shopGrid").replaceChildren(...offers.map(c=>makeCosmetic(c,true)));if(!offers.length)row($("shopGrid"),"p","No hay ofertas disponibles.","social-empty");
 const pack=$("packOffer");pack.replaceChildren();let info=document.createElement("div");row(info,"small","SOBRE DE LA CASA","eyebrow");row(info,"b","Un cosmético sin duplicados");
 row(info,"small",d.pack_count?"120 fichas · "+d.pack_count+" cosméticos disponibles":"Colección de sobres completa");
 if(d.pack_count){let odds=d.cosmetics.filter(c=>c.unlock_type==="shop"&&!c.owned).reduce((a,c)=>(a[c.rarity]=(a[c.rarity]||0)+1,a),{});row(info,"small","Probabilidades actuales: "+Object.entries(odds).map(([k,n])=>rarityNames[k]+" "+(100*n/d.pack_count).toFixed(1)+"%").join(" · ")+". Selección uniforme.");}
 pack.append(info);progressButton(pack,"Abrir · 120",()=>{if(confirm("¿Abrir un sobre por 120 fichas? Recibirás un cosmético aleatorio no repetido; también puedes comprar directamente."))progressAction("pack",null,{request_id:crypto.randomUUID()})},!d.pack_count||Number(d.balance)<120);
 const league=$("leagueHero");league.replaceChildren();row(league,"small","PUESTO ESTA SEMANA","eyebrow");row(league,"strong",d.weekly_rank?"#"+d.weekly_rank:"Sin clasificar");row(league,"b",d.weekly_points+" puntos · histórico "+(d.global_rank?"#"+d.global_rank:"—"));row(league,"small","Termina el "+new Date(d.week_ends).toLocaleString("es-ES",{dateStyle:"medium",timeStyle:"short"}));drawRankings();
 const maps=$("restaurantList");maps.replaceChildren();for(const r of restaurants){let el=document.createElement("article");el.className="restaurant-card"+(r.live?" live":"");row(el,"span",r.mark,"restaurant-mark");let body=document.createElement("div");row(body,"small",r.culture);row(body,"b",r.name);if(r.live){row(body,"small","Disponible · Maestría "+d.mastery.level);let meter=document.createElement("progress");meter.max=100;meter.value=d.mastery.xp%100;body.append(meter);row(body,"small",d.mastery.xp%100+"/100 XP de maestría")}else row(body,"small",(d.level>=r.level?"Nivel alcanzado":"Se desbloqueará en nivel "+r.level)+" · Próximamente");el.append(body);maps.append(el)}
}
for(const b of $("progressNav").querySelectorAll("[data-progress-page]"))b.onclick=()=>selectProgress(b.dataset.progressPage);
$("homeRoute").onclick=()=>{showPage("progress");selectProgress("route")};$("progressSignIn").onclick=()=>showPage("profile");$("journeyJump").onclick=()=>document.getElementById("journey-stop-"+(progressData?.level||1))?.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
$("rankWeekly").onclick=()=>{rankMode="weekly";drawRankings()};$("rankGlobal").onclick=()=>{rankMode="global";drawRankings()};


// Daily live content. The server decides the date, missions and available offers.
function missionDescription(m){
 const id=String(m.id).split(":")[0];
 return ({daily:"Completa 1 partida online válida.",daily_cards:"Juega 15 cartas en partidas válidas.",daily_tips:"Juega 2 propinas.",daily_premium:"Utiliza 2 cartas Premium.",daily_burns:"Quema 2 platos.",daily_win:"Gana 1 partida.",weekly_games:"Completa 5 partidas esta semana.",weekly_wins:"Gana 2 partidas esta semana.",career_games:"Completa 10 partidas en total."})[id]||"";
}
function dailyKey(suffix){return "rondaDaily:"+String(identity()||"guest")+":"+suffix}
function storageGet(k){try{return localStorage.getItem(k)}catch{return null}}
function storagePut(k,v){try{localStorage.setItem(k,v)}catch{}}
function markDailySeen(){if(progressData?.day_key&&identity())storagePut(dailyKey("seen"),progressData.day_key)}
const pushURL=CLOUD_URL.replace(/\/ronda-game$/,"/ronda-push");
let pushReg=null,pushSub=null,pushKey=null,pushWork=false,pushCheck=false,pushMessage="",pushSetupError="";
const pushSupported=()=>window.isSecureContext&&"Notification" in window&&"serviceWorker" in navigator&&"PushManager" in window;
const pushEnabled=()=>!!(pushSub&&identity()&&storageGet("rondaPushOwner")===identity()&&Notification.permission==="granted");
async function pushCall(body){
 const token=await tokenFor();
 const r=await fetch(pushURL,{method:"POST",headers:{apikey:CLOUD_KEY,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});
 let d={};try{d=await r.json()}catch{}
 if(!r.ok||d.error)throw Error(d.error||"PUSH_UNAVAILABLE");return d;
}
function paintPush(){
 const b=$("pushToggle"),test=$("pushTest"),info=$("pushInfo"),supported=pushSupported(),enabled=supported&&pushEnabled();
 b.setAttribute("aria-pressed",String(enabled));b.textContent=enabled?"Desactivar notificaciones":"Activar notificaciones";
 b.disabled=!supported||pushWork||!identity()||!pushReg||(!enabled&&!pushKey)||Notification.permission==="denied";
 test.disabled=!enabled||pushWork;
 info.textContent=pushMessage||pushSetupError||(!supported?"Tu navegador no admite Web Push. En iPhone, instala el juego en la pantalla de inicio.":!identity()?"Inicia sesión con tu perfil para activar avisos en este dispositivo.":Notification.permission==="denied"?"Permiso bloqueado: revisa los ajustes del navegador.":enabled?"Avisos activos en este dispositivo, incluso con la app cerrada (según el sistema).":!pushReg?"Esperando a que se active el servicio de avisos. Prueba con conexión.":!pushKey?"Obteniendo la configuración de avisos…":"Recibe nuevas versiones, renovación diaria y recompensas pendientes, incluso con la app cerrada.");
}
async function refreshPush(){
 if(pushCheck||pushWork||!pushSupported()){paintPush();return}pushCheck=true;
 pushSetupError="";
 try{
  const reg=await navigator.serviceWorker.getRegistration();
  pushReg=reg?.active?.state==="activated"&&reg.pushManager?reg:null;
  pushSub=pushReg?await pushReg.pushManager.getSubscription():null;
  if(pushReg&&!pushSub)storagePut("rondaPushOwner","");
  if(identity()&&pushReg&&!pushKey){const d=await pushCall({action:"key"});if(!/^[A-Za-z0-9_-]{87}$/.test(d.publicKey||""))throw Error("KEY");pushKey=d.publicKey}
 }catch(e){pushSetupError=e.message==="AUTH"?"Vuelve a iniciar sesión con un correo confirmado.":"El servicio de avisos no responde. Comprueba la conexión y vuelve a abrir este panel."}
 finally{pushCheck=false;paintPush()}
}
function keyBytes(key){return Uint8Array.from(atob(key.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-key.length%4)%4)),c=>c.charCodeAt(0))}
async function disablePush(){
 const reg=pushReg||await navigator.serviceWorker.getRegistration();
 const sub=pushSub||await reg?.pushManager?.getSubscription();
 if(!sub){storagePut("rondaPushOwner","");pushSub=null;return}
 // Unsubscribe locally even when offline; the server removes invalid endpoints on the next send.
 const ep=sub.endpoint;const local=await sub.unsubscribe();
 if(!local&&await reg?.pushManager?.getSubscription())throw Error("UNSUBSCRIBE");
 pushSub=null;storagePut("rondaPushOwner","");
 if(session)try{await pushCall({action:"unsubscribe",endpoint:ep})}catch{}
}
async function togglePush(){
 if(pushWork||!pushReg||!identity())return;pushWork=true;pushMessage="";paintPush();
 try{
  if(pushEnabled()){await disablePush();pushMessage="Avisos con la app cerrada desactivados."}
  else{
   const uid=identity();
   if(Notification.permission!=="granted"&&await Notification.requestPermission()!=="granted")throw Error("PERMISSION");
   if(identity()!==uid)throw Error("AUTH");
   let sub=pushSub;
   if(sub&&storageGet("rondaPushOwner")&&storageGet("rondaPushOwner")!==uid){await disablePush();sub=null}
   if(!sub)sub=await pushReg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(pushKey)});
   try{if(identity()!==uid)throw Error("AUTH");await pushCall({action:"subscribe",subscription:sub.toJSON(),build:APP_BUILD});if(identity()!==uid)throw Error("AUTH")}
   catch(e){try{await sub.unsubscribe()}catch{}pushSub=null;storagePut("rondaPushOwner","");throw e}
   pushSub=sub;storagePut("rondaPushOwner",uid);pushMessage="Avisos activados. Ya puedes enviar una notificación de prueba.";
  }
 }catch(e){pushMessage=Notification.permission==="denied"?"Has bloqueado las notificaciones. Puedes cambiarlo en los ajustes del navegador.":e.message==="DEVICE_LIMIT"?"Has alcanzado el límite de diez dispositivos.":e.message==="PERMISSION"?"Permite las notificaciones para activar los avisos.":e.message==="AUTH"?"Inicia sesión con un correo confirmado.":e.message==="KEYS"||e.message==="ENDPOINT"?"El servicio rechazó la suscripción de este navegador.":e.name==="NotAllowedError"?"El navegador bloqueó la suscripción. Revisa sus permisos y si el juego está instalado.":"No se pudo registrar el dispositivo. Comprueba la conexión e inténtalo de nuevo."}
 finally{pushWork=false;paintPush()}
}
async function testPush(){
 if(!pushEnabled()||pushWork)return;pushWork=true;pushMessage="";paintPush();
 try{await pushCall({action:"test",endpoint:pushSub.endpoint});pushMessage="Prueba aceptada por el servicio push. Comprueba las notificaciones del dispositivo."}
 catch(e){if(e.message==="NOT_SUBSCRIBED"||e.message==="EXPIRED"){storagePut("rondaPushOwner","");pushMessage="La suscripción ha caducado. Vuelve a activarla."}else pushMessage=e.message==="WAIT"?"Espera un minuto entre pruebas.":"No se pudo enviar la prueba. Revisa la conexión y los permisos."}
 finally{pushWork=false;paintPush()}
}
$("pushToggle").onclick=togglePush;$("pushTest").onclick=testPush;
function refreshDailyNotices(){
 const d=progressData,uid=identity(),valid=uid&&d&&progressUser===uid;
 const claims=valid?d.missions.filter(m=>!m.claimed&&m.current>=m.target):[];
 const fresh=!!(valid&&d.day_key&&storageGet(dailyKey("seen"))!==d.day_key);
 const b=$("navProgressCount"),notice=$("dailyNotice");
 b.classList.toggle("hidden",!claims.length&&!fresh);b.textContent=claims.length?String(claims.length):"•";
 b.setAttribute("aria-label",claims.length?claims.length+" recompensas pendientes":fresh?"Nuevas ofertas y misiones":"Sin novedades");
 notice.classList.toggle("hidden",!claims.length&&!fresh);
 $("dailyNoticeTitle").textContent=claims.length?"Recompensas por recoger":"Novedades de hoy";
 $("dailyNoticeDetail").textContent=claims.length?claims.length+" misiones completadas":fresh?"Nuevas ofertas y misiones diarias":"";
}
function updateDailyCountdown(){
 const until=Date.parse(progressData?.daily_ends||"");
 if(!Number.isFinite(until)){for(const id of ["missionCountdown","shopCountdown"])$(id).textContent="Renovación diaria · 00:00 UTC";return}
 const left=Math.max(0,Math.ceil((until-Date.now()-dailyClockOffset)/1000));
 const hrs=Math.floor(left/3600),mins=Math.floor(left%3600/60),secs=left%60;
 const label=left?"Renueva en "+String(hrs).padStart(2,"0")+":"+String(mins).padStart(2,"0")+":"+String(secs).padStart(2,"0"):"Renovando…";
 for(const id of ["missionCountdown","shopCountdown"])$(id).textContent=label;
 if(left===0&&identity()&&!v&&!cloud&&!progressBusy&&Date.now()-dailyRefreshAt>10000){dailyRefreshAt=Date.now();loadProgress(true)}
}
$("dailyNoticeOpen").onclick=()=>{showPage("progress");selectProgress(progressData?.missions?.some(m=>!m.claimed&&m.current>=m.target)?"missions":"shop")};
setInterval(updateDailyCountdown,1000);

const APP_VERSION=document.title.split("·").pop().trim(),APP_BUILD=document.querySelector('meta[name="ronda-build"]')?.content||"dev";

let registration=null,remoteRelease=null,checkingUpdate=false,installingUpdate=false,waitingBuild=null,activeBuild=null,applying=false;
function safeToReload(){return !cloud&&!v&&!busy&&!progressBusy&&!document.querySelector("dialog[open]:not(#releaseDialog)")&&!(["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName)&&document.activeElement?.closest("#profileForm,#socialAuthForm,#passwordResetForm"))&&!$("profileForm").dataset.edited&&!$("authPassword").value&&!$("newPassword").value}
function updateNotice(t){$("updateStatus").textContent=t;$("updateStatus").classList.toggle("hidden",!t)}
function compareVersions(a,b){const x=a.split(".").map(Number),y=b.split(".").map(Number);for(let i=0;i<Math.max(x.length,y.length);i++){const delta=(x[i]||0)-(y[i]||0);if(delta)return Math.sign(delta)}return 0}
function newerRelease(){return !!remoteRelease&&remoteRelease.build!==APP_BUILD&&compareVersions(remoteRelease.version,APP_VERSION)>=0}
function knownUpdate(){return newerRelease()}
function paintUpdate(){
 const available=knownUpdate();
 $("updateBanner").classList.toggle("hidden",!available);
 $("updateBannerTitle").textContent="Actualización disponible";
 $("updateBannerDetail").textContent=newerRelease()?"Versión "+remoteRelease.version:"Nueva versión preparada";
 const transferring=installingUpdate||applying;
 $("updateOpen").disabled=transferring;
 $("profileUpdate").disabled=transferring;
 $("releaseClose").disabled=transferring;
 $("releaseDialog").setAttribute("aria-busy",String(transferring));
 $("releaseTitle").textContent=available?"Nueva versión disponible":"Actualizaciones";
 $("releaseVersion").textContent="Instalada: "+APP_VERSION+(newerRelease()?" · Nueva: "+remoteRelease.version:"");
 $("releaseNotes").replaceChildren();
 if(newerRelease())for(const note of remoteRelease.notes)row($("releaseNotes"),"p",note);
 $("releaseApply").textContent=transferring?"Actualizando…":checkingUpdate?"Comprobando…":available?"Actualizar ahora":"Comprobar de nuevo";
 $("releaseApply").disabled=transferring||checkingUpdate;
}
function workerInfo(worker){
 if(!worker)return Promise.resolve(null);
 return new Promise(resolve=>{
  const channel=new MessageChannel();let finished=false;
  const finish=value=>{if(finished)return;finished=true;clearTimeout(timer);channel.port1.close();resolve(value)};
  const timer=setTimeout(()=>finish(null),900);
  channel.port1.onmessage=e=>finish(/^[a-f0-9]{16}$/.test(e.data?.build||"")?{build:e.data.build,sha256:e.data.sha256||null}:null);
  try{worker.postMessage({type:"GET_BUILD"},[channel.port2])}catch{finish(null)}
 });
}
async function inspectWorkers(){
 const waiting=registration?.waiting,active=navigator.serviceWorker?.controller;
 const [w,a]=await Promise.all([workerInfo(waiting),workerInfo(active)]);
 if(waiting===registration?.waiting)waitingBuild=w;
 if(active===navigator.serviceWorker?.controller)activeBuild=a;
 paintUpdate();
}
async function checkRelease(manual=false){
 if(checkingUpdate)return;checkingUpdate=true;
 if(manual)$("releaseState").textContent="Buscando actualizaciones…";
 paintUpdate();
 try{
  const url=new URL("./release.json",location.href);url.searchParams.set("t",Date.now().toString(36));
  const res=await fetch(url,{cache:"no-store",credentials:"same-origin"});if(!res.ok)throw Error("release");
  const d=await res.json();
  if(!/^[a-f0-9]{16}$/.test(d.build)||!/^[0-9]+(?:\.[0-9]+){1,3}$/.test(d.version)||d.entry!=="latest.html"||!/^[a-f0-9]{64}$/.test(d.sha256)||!Array.isArray(d.notes))throw Error("manifest");
  remoteRelease={...d,notes:d.notes.filter(x=>typeof x==="string").slice(0,8).map(x=>x.slice(0,250))};
  await inspectWorkers();
  if(manual||$("releaseDialog").open)$("releaseState").textContent=knownUpdate()?"Lista para actualizar.":"Tienes la última versión.";
 }catch{if(manual||$("releaseDialog").open)$("releaseState").textContent="No se pudo consultar la versión publicada. Revisa tu conexión."}
 finally{checkingUpdate=false;paintUpdate()}
}
function watchWorker(worker){if(!worker)return;worker.addEventListener("statechange",()=>{if(["installed","activated","redundant"].includes(worker.state))inspectWorkers();if(worker.state==="activated")refreshPush()})}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function matchBuild(info,target){return !!info&&info.build===target.build&&(!target.sha256||info.sha256===target.sha256)}
async function installRelease(){
 if(installingUpdate||applying)return;
 if(!knownUpdate()){await checkRelease(true);return}
 if(!safeToReload()){$("releaseState").textContent="Termina la partida o guarda tus cambios antes de actualizar.";return}
 installingUpdate=true;paintUpdate();$("releaseState").textContent="Descargando y verificando…";
 try{
  if(!registration)throw Error("worker");
  const target=newerRelease()?{build:remoteRelease.build,sha256:remoteRelease.sha256}:null;
  if(!target||target.build===APP_BUILD)throw Error("worker");
  await registration.update();
  // Only activate the worker that actually cached and verified the expected build.
  const deadline=Date.now()+22000;let activated=false,requested=false;
  while(Date.now()<deadline){
   if(!safeToReload())throw Error("busy");
   const controller=navigator.serviceWorker.controller,active=await workerInfo(controller);
   if(matchBuild(active,target)){activated=true;break}
   const waiting=registration.waiting,info=await workerInfo(waiting);
   if(waiting&&waiting===registration.waiting&&matchBuild(info,target)&&!requested){
    if(!safeToReload())throw Error("busy");
    $("releaseState").textContent="Versión verificada. Activando…";
    waiting.postMessage({type:"ACTIVATE_UPDATE",build:target.build});requested=true;
   }
   await pause(350);
  }
  if(!activated)throw Error("timeout");
  const controller=navigator.serviceWorker.controller;
  if(!matchBuild(await workerInfo(controller),target)||controller!==navigator.serviceWorker.controller)throw Error("worker");
  if(!safeToReload())throw Error("busy");
  if(applying)return;
  try{sessionStorage.setItem("rondaExpectedBuild",target.build)}catch{}
  applying=true;
  // A single navigation, controlled by the verified new worker's precached shell.
  const next=new URL("./",location.href);next.search=location.search;next.hash=location.hash;next.searchParams.delete("build");next.searchParams.delete("t");next.searchParams.delete("check");
  if(next.searchParams.get("progress")==="update")next.searchParams.delete("progress");
  next.searchParams.set("updated",target.build);location.replace(next.href);
 }catch(e){applying=false;$("releaseState").textContent=e.message==="busy"?"Guarda tus cambios y vuelve a intentarlo.":"No se pudo activar la versión verificada. Tu progreso y la versión actual se conservan. Inténtalo otra vez."}
 finally{installingUpdate=false;await inspectWorkers();paintUpdate()}
}
$("releaseDialog").addEventListener("cancel",event=>{if(installingUpdate||applying)event.preventDefault()});
function openUpdate(){if(!$("releaseDialog").open)$("releaseDialog").showModal();paintUpdate();checkRelease(true)}
if("serviceWorker" in navigator&&window.isSecureContext){
 navigator.serviceWorker.addEventListener("controllerchange",()=>{inspectWorkers();checkRelease();refreshPush()});
 navigator.serviceWorker.addEventListener("message",e=>{if(e.data?.type==="RondaDailyOpen"&&safeToReload()){if(e.data.section==="update")openUpdate();else{showPage("progress");selectProgress(e.data.section==="shop"?"shop":"missions")}}});
 navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).then(reg=>{registration=reg;inspectWorkers();refreshPush();reg.addEventListener("updatefound",()=>watchWorker(reg.installing));watchWorker(reg.installing);reg.update().catch(()=>{})}).catch(()=>{pushSetupError="No se pudo iniciar el servicio de avisos. Comprueba la conexión e inténtalo de nuevo.";paintPush()});
}
function checkUpdates(){if(!document.hidden){registration?.update().catch(()=>{});checkRelease()}}
document.addEventListener("visibilitychange",()=>{checkUpdates();if(!document.hidden)refreshPush()});window.addEventListener("online",()=>{checkUpdates();refreshPush()});setInterval(checkUpdates,60000);
$("profileUpdate").onclick=openUpdate;$("updateOpen").onclick=openUpdate;$("releaseApply").onclick=installRelease;$("releaseClose").onclick=()=>$("releaseDialog").close();
$("profileVersion").textContent="Versión "+APP_VERSION+(APP_BUILD==="dev"?"":" · "+APP_BUILD.slice(0,6));
const arrival=new URL(location.href);
const updateMarker=arrival.searchParams.get("updated");
const expectedBuild=/^[a-f0-9]{16}$/.test(updateMarker||"")?updateMarker:sessionStorage.getItem("rondaExpectedBuild");
if(expectedBuild){
 try{sessionStorage.removeItem("rondaExpectedBuild")}catch{}
 arrival.searchParams.delete("updated");
 if(arrival.searchParams.get("progress")==="update")arrival.searchParams.delete("progress");
 history.replaceState(history.state,"",arrival.href);
 document.querySelector("main").scrollTop=0;
 updateNotice(expectedBuild===APP_BUILD?"Actualizado · versión "+APP_VERSION:"La nueva versión no se cargó. Vuelve a comprobar actualizaciones.");
 setTimeout(()=>updateNotice(""),6000);
}else if(sessionStorage.getItem("rondaUpdated")==="1"){sessionStorage.removeItem("rondaUpdated");updateNotice("Versión abierta · "+APP_VERSION);setTimeout(()=>updateNotice(""),5000)}
// Recovery entry may already display the new shell. Adopt only that exact worker.
async function adoptCurrentBuild(){
 if(installingUpdate||!registration?.waiting||!safeToReload()||APP_BUILD==="dev")return;
 const worker=registration.waiting,info=await workerInfo(worker);
 if(info?.build===APP_BUILD&&safeToReload()&&worker===registration.waiting)worker.postMessage({type:"ACTIVATE_UPDATE",build:APP_BUILD});
}
setInterval(adoptCurrentBuild,5000);
localStorage.setItem("rondaAppVersion",APP_VERSION);paintUpdate();checkRelease();
render();recoverFromLink().then(()=>refresh(false));setInterval(()=>{if(session&&!document.hidden&&!v){refresh(false);if(identity()&&(currentPage==="progress"||Date.now()-progressLoadedAt>60000))loadProgress(true)}},15000);document.addEventListener("visibilitychange",()=>{if(session&&!document.hidden&&!v){refresh(false);if(identity())loadProgress(true)}});const requestedSection=new URL(location.href).searchParams.get("progress");if(requestedSection==="update"&&safeToReload())openUpdate();if(["shop","missions"].includes(requestedSection)&&!cloud&&!v){showPage("progress");selectProgress(requestedSection)}
})();
