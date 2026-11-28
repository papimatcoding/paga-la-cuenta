// Authoritative game engine and room protocol; also embedded for offline practice.

const E=(function engine(){
const cats=["carne","pescado","vegetal"],names={carne:["Gyozas","Yakitori","Karaage","Tonkatsu","Tataki de ternera","Ramen de cerdo","Wagyu","Parrillada"],pescado:["Edamame de gambas","Nigiri","Maki","Tempura","Sashimi","Pulpo","Toro","Barco de sushi"],vegetal:["Edamame","Ensalada wakame","Miso","Gyozas vegetales","Tofu","Yakisoba","Tempura vegetal","Ramen vegetal"]};
const labels={vino:"Sake",quemado:"Plato quemado",cambio:"Cambio de sentido",premium:"Premium",wc:"Al baño",cafe:"Café",tarta:"Cumpleaños",medias:"A medias",pachas:"A pachas",propina:"Propina"};
const desc={vino:"El precio aumenta por cada botella del grupo.",quemado:"Descuenta el valor indicado en la carta y bloquea una categoría.",cambio:"Invierte el orden de turno hasta terminar la ronda. No cancela una cuenta ya pedida.",premium:"Duplica el valor de un plato o quemado. El precio duplicado puede alcanzar el mínimo de la mesa.",wc:"No pagas ni recibes efectos hasta tu próximo turno.",cafe:"Sin coste. Exige las tres categorías; desde entonces solo café o baño antes de pagar.",tarta:"40 €; quedas exento de pagar esta ronda.",medias:"Solo quien pide la cuenta puede dividirla con otro comensal disponible. El acompañante no gana aumento de mano.",pachas:"Reparte la cuenta entre quienes pueden pagar. Solo quien la pidió puede aumentar su mano.",propina:"Después de pedir la cuenta, añade el precio del plato más barato de la ronda."};
function shuffle(a){for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function deck(){let a=[];function add(t,n,v=0,cat=null,name=labels[t]){for(let i=0;i<n;i++)a.push({id:a.length+1,t,v,cat,name})}for(let cat of cats)names[cat].forEach((n,i)=>add("tapa",2,(i+1)*10,cat,n));for(let v of [0,-20,-40,-60])add("quemado",2,v);for(let [t,n,v] of [["vino",10,0],["cambio",4,0],["premium",4,0],["wc",5,0],["cafe",10,0],["tarta",1,40],["medias",3,0],["pachas",1,0],["propina",6,0]])add(t,n,v);return shuffle(a)}
function create(players){let s={gameId:globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random(),players:players.map((p,i)=>({...p,personality:p.bot?["Trol","Codicioso","Cauto","Caótico"][players.slice(0,i).filter(q=>q.bot).length%4]:null,stats:emptyStats(),money:600+100*players.length,limit:5,hand:[],wc:false,birthday:false})),deck:deck(),discard:[],round:1,turn:Math.floor(Math.random()*players.length),dir:1,phase:"play",table:[],closed:[],coffee:false,log:[],payer:null,split:[],passed:[],rev:0};fill(s);note(s,"¡Empieza el primer restaurante!");return s}
function emptyStats(){return {cards:0,specials:0,bills:0,payments:0,paid:0,tips:0,burns:0,premiums:0,timeouts:0,best:null}}
function stats(p){return p.stats||(p.stats=emptyStats())}
function note(s,m){s.log.unshift(m);s.log=s.log.slice(0,20)}
function draw(s){if(!s.deck.length){s.deck=shuffle(s.discard);s.discard=[]}return s.deck.pop()}
function fill(s){s.deal=s.players.map(()=>0);for(let [i,p] of s.players.entries())while(p.hand.length<p.limit){let c=draw(s);if(!c)break;p.hand.push(c);s.deal[i]++}}
function total(s){let wine=s.table.filter(c=>c.t==="vino").length;return Math.max(0,Math.round((Math.floor(wine/5)*240+[0,30,60,120,180][wine%5]+s.table.reduce((a,c)=>a+(c.t==="vino"?0:c.amount||0),0))*100)/100)}
function eligible(p){return !!p&&!p.wc&&!p.birthday}
// Payment eligibility and ability to respond to a bill are distinct. A birthday guest can optionally tip, but never pays.
function canRespond(s,i){let p=s.players[i];return !!p&&!p.wc&&(!p.birthday||p.hand.some(c=>c.t==="propina"))}
function billPasses(s){return s.players.map((p,j)=>canRespond(s,j)?-1:j).filter(j=>j>=0)}
function pendingBill(s,i){return canRespond(s,i)&&!s.passed.includes(i)}
function splitTargets(s,i){return s.players.map((p,j)=>j!==i&&eligible(p)?j:-1).filter(j=>j>=0)}
function high(s,cat){return Math.max(0,...s.table.filter(c=>c.t==="tapa"&&c.cat===cat).map(c=>c.amount))}
function valid(s,i,c,premium=null){let p=s.players[i];if(!c||!p)return false;if(s.phase==="bill")return canRespond(s,i)&&(c.t==="propina"||(eligible(p)&&i===s.payer&&s.split.length===1&&["medias","pachas"].includes(c.t)&&splitTargets(s,i).length>0));if(s.phase!=="play"||s.turn!==i||!eligible(p))return false;if(s.coffee&&["tapa","vino","quemado","cambio","tarta","premium"].includes(c.t))return false;switch(c.t){case "tapa":return !s.closed.includes(c.cat)&&c.v*(premium?2:1)>=high(s,c.cat);case "quemado":return cats.some(cat=>!s.closed.includes(cat)&&s.table.some(x=>x.t==="tapa"&&x.cat===cat));case "cafe":return cats.every(cat=>s.table.some(x=>x.t==="tapa"&&x.cat===cat));case "wc":return s.players.some((q,j)=>j!==i&&!q.birthday);case "tarta":return s.players.some((q,j)=>j!==i&&!q.birthday);case "vino":case "cambio":return true;default:return false}}
function premiumOnly(s,i,c){return c?.t==="tapa"&&!valid(s,i,c)&&s.players[i].hand.some(x=>x.t==="premium")&&valid(s,i,c,true)}
function legal(s,i){return s.players[i].hand.filter(c=>valid(s,i,c)||premiumOnly(s,i,c))}
function advance(s){for(let k=0;k<s.players.length;k++){s.turn=(s.turn+s.dir+s.players.length)%s.players.length;let p=s.players[s.turn];if(p.birthday)continue;p.wc=false;return} }
function remove(p,id){return p.hand.splice(p.hand.findIndex(c=>c.id===id),1)[0]}
function canBill(s,i){return s.phase==="play"&&!!s.players[i]&&eligible(s.players[i])&&s.table.length>0&&(s.table.length>=s.players.length||(s.turn===i&&!legal(s,i).length))}
function bill(s,i){s.orderCount=s.table.length;s.phase="bill";s.payer=i;s.split=[i];s.passed=billPasses(s);note(s,s.players[i].name+" pide la cuenta: "+total(s)+" €")}
// Public receipt metadata, derived exclusively from the table at settlement.
function receiptBreakdown(s){
 const sum=fn=>Math.round(s.table.filter(fn).reduce((n,c)=>n+(c.amount||0),0)*100)/100;
 const bottles=s.table.filter(c=>c.t==="vino").length;
 const rows=cats.map(cat=>({key:cat,amount:sum(c=>c.t==="tapa"&&c.cat===cat)}));
 rows.push({key:"vino",amount:Math.floor(bottles/5)*240+[0,30,60,120,180][bottles%5]},{key:"propina",amount:sum(c=>c.t==="propina")},{key:"special",amount:sum(c=>!["tapa","vino","propina"].includes(c.t))});
 const adjustment=Math.round((total(s)-rows.reduce((n,r)=>n+r.amount,0))*100)/100;
 if(adjustment)rows.push({key:"adjustment",amount:adjustment});
 return rows;
}
function settle(s){const requester=s.payer;const cardsPlayed=s.table.length;let amount=total(s),cents=Math.round(amount*100),n=s.split.length;s.lastSettlement={round:s.round,amount,payer:requester,split:s.split.slice(),payments:[],cardsPlayed,handIncrease:null,breakdown:receiptBreakdown(s),splitMode:s.table.some(c=>c.t==="medias")?"medias":s.table.some(c=>c.t==="pachas")?"pachas":"single"};for(let [k,i] of s.split.entries()){let fee=(Math.floor(cents/n)+(k<cents%n?1:0))/100;s.players[i].money=Math.round((s.players[i].money-fee)*100)/100;s.lastSettlement.payments.push({index:i,name:s.players[i].name,amount:fee});let st=stats(s.players[i]);st.payments++;st.paid=Math.round((st.paid+fee)*100)/100;note(s,s.players[i].name+" paga "+fee.toFixed(2)+" €")}if(s.players.some(p=>p.money<=0)){s.phase="end";return}let p=s.players[requester];if(cardsPlayed>=s.players.length){let prev=p.limit;p.limit=Math.min(10,p.limit+1);if(p.limit>prev)s.lastSettlement.handIncrease={index:requester,name:p.name,from:prev,to:p.limit};s.phase="discard";note(s,p.name+(p.limit>prev?" recibe el aumento de mano (+1) y puede renovar sus cartas.":" puede renovar sus cartas; ya tiene el máximo de 10."))}else{s.discard.push(...p.hand);p.hand=[];note(s,p.name+" cambia toda su mano sin aumento.");next(s)}}
function next(s){s.discard.push(...s.table.map(({amount,owner,...c})=>c.t==="quemado"?{...c,cat:null}:c));s.table=[];s.orderCount=0;s.closed=[];s.coffee=false;s.turn=s.payer;s.payer=null;s.split=[];s.passed=[];s.dir=1;s.round++;s.phase="play";for(let p of s.players){p.wc=false;p.birthday=false}fill(s);note(s,"Nuevo restaurante · ronda "+s.round)}
function act(s,i,a){if(!s||!s.players[i]||!a||typeof a!=="object")return false;let p=s.players[i],beforeTotal=total(s),c=p.hand.find(c=>c.id===a.id),prem=a.premium?p.hand.find(x=>x.id===a.premium&&x.t==="premium"):null;if(a.type==="play"&&(!a.premium||(s.phase==="play"&&prem&&["tapa","quemado"].includes(c?.t)))&&valid(s,i,c,prem)){if(s.phase==="bill"){if(c.t==="medias"&&(!Number.isInteger(a.target)||!splitTargets(s,i).includes(a.target)))return false;remove(p,c.id);if(c.t==="medias")s.split=[i,a.target];if(c.t==="pachas")s.split=s.players.map((q,j)=>eligible(q)?j:-1).filter(j=>j>=0);let amount=c.t==="propina"?Math.min(...s.table.filter(x=>x.t==="tapa").map(x=>x.amount),Infinity):0;if(!Number.isFinite(amount))amount=0;s.table.push({...c,amount,owner:i});note(s,p.name+" juega "+c.name);s.passed=billPasses(s)}
else{let cat=c.cat;if(c.t==="quemado"){cat=a.cat;if(!cats.includes(cat)||s.closed.includes(cat)||!s.table.some(x=>x.t==="tapa"&&x.cat===cat))return false}remove(p,c.id);let amount=c.v*(prem?2:1);if(prem){remove(p,prem.id);s.table.push({...prem,amount:0,owner:i})}s.table.push({...c,cat,amount,owner:i});if(c.t==="quemado")s.closed.push(cat);if(c.t==="cambio")s.dir*=-1;if(c.t==="wc")p.wc=true;if(c.t==="tarta")p.birthday=true;if(c.t==="cafe")s.coffee=true;note(s,p.name+" juega "+c.name+(prem?" ×2":""));advance(s)}}
else if(a.type==="bill"&&canBill(s,i)){bill(s,i)}
else if(a.type==="redraw"&&s.phase==="play"&&s.turn===i&&!s.table.length&&!legal(s,i).length){s.discard.push(...p.hand);p.hand=[];fill(s);note(s,p.name+" cambia su mano")}
else if(a.type==="pass"&&s.phase==="bill"&&pendingBill(s,i)){s.passed.push(i);if(s.passed.length===s.players.length)settle(s)}
else if(a.type==="discard"&&s.phase==="discard"&&i===s.payer&&Array.isArray(a.ids)){let ids=new Set(a.ids);s.discard.push(...p.hand.filter(c=>ids.has(c.id)));p.hand=p.hand.filter(c=>!ids.has(c.id));next(s)}
else return false;let st=stats(p);if(a.type==="bill")st.bills++;if(a.type==="play"){st.cards+=1+(prem?1:0);st.specials+=(c.t!=="tapa"?1:0)+(prem?1:0);if(prem)st.premiums++;if(c.t==="propina")st.tips++;if(c.t==="quemado")st.burns++;let delta=Math.round((total(s)-beforeTotal)*100)/100;if(delta&&(!st.best||Math.abs(delta)>Math.abs(st.best.delta)))st.best={name:c.name,delta}}s.rev++;return true}
function bot(s,i){
 let p=s.players[i],ls=legal(s,i),style=p.personality||"Codicioso",cash=total(s);
 if(s.phase==="discard")return {type:"discard",ids:p.hand.filter(c=>c.t==="tapa"&&c.v>=(style==="Cauto"?50:style==="Trol"?70:60)).map(c=>c.id)};
 if(s.phase==="bill"){let c=ls.find(c=>c.t==="pachas")||ls.find(c=>c.t==="medias")||ls.find(c=>c.t==="propina"&&!s.split.includes(i)&&style!=="Cauto");if(!c)return {type:"pass"};return {type:"play",id:c.id,target:splitTargets(s,i)[0]}}
 if(!ls.length)return {type:s.table.length?"bill":"redraw"};
 let threshold=style==="Cauto"?100:style==="Codicioso"?65:style==="Trol"?35:45;
 if(canBill(s,i)&&p.limit<10&&cash<=Math.min(threshold,p.money*.18))return {type:"bill"};
 let scores=ls.map(c=>{let effective=c.v*(premiumOnly(s,i,c)?2:1),score=c.t==="tapa"?effective:35;
 if(style==="Trol"&&["quemado","cambio","wc","tarta","cafe"].includes(c.t))score+=55;
 if(style==="Cauto"){if(c.t==="tapa")score=90-effective;if(["wc","tarta"].includes(c.t))score+=70;if(c.t==="quemado")score+=30}
 if(style==="Codicioso"){if(c.t==="tapa")score+=18;if(c.t==="vino")score+=26;if(c.t==="wc"&&cash>100)score+=55}
 if(style==="Caótico")score+=Math.random()*65;
 return {c,score}}).sort((a,b)=>b.score-a.score);let c=scores[0].c,options=cats.filter(cat=>!s.closed.includes(cat)&&s.table.some(x=>x.t==="tapa"&&x.cat===cat)),premium=p.hand.find(x=>x.t==="premium");
 let use=premiumOnly(s,i,c)||(style==="Codicioso"&&premium&&c.t==="tapa"&&c.v>=50&&cash>60);
 return {type:"play",id:c.id,premium:use?premium?.id:undefined,cat:c.t==="quemado"?(style==="Caótico"?options[Math.floor(Math.random()*options.length)]:options.sort((a,b)=>high(s,b)-high(s,a))[0]):undefined}
}
function timeoutAction(s,i,random=Math.random){if(s.phase==="bill")return {type:"pass"};if(s.phase==="discard")return {type:"discard",ids:[]};let ls=legal(s,i);if(!ls.length)return {type:s.table.length?"bill":"redraw"};let c=ls[Math.floor(random()*ls.length)],p=s.players[i],options=cats.filter(cat=>!s.closed.includes(cat)&&s.table.some(x=>x.t==="tapa"&&x.cat===cat));return {type:"play",id:c.id,premium:premiumOnly(s,i,c)?p.hand.find(x=>x.t==="premium").id:undefined,cat:c.t==="quemado"?options[Math.floor(random()*options.length)]:undefined}}
function view(s,i){return {...s,canBill:canBill(s,i),deck:s.deck.length,discard:s.discard.length,players:s.players.map((p,j)=>({...p,hand:j===i?p.hand:[],count:p.hand.length})),legal:legal(s,i).map(c=>c.id),premiumOnly:legal(s,i).filter(c=>premiumOnly(s,i,c)).map(c=>c.id)}}
return {cats,desc,deck,create,total,act,bot,view,legal,eligible,canRespond,pendingBill,splitTargets,high,canBill,premiumOnly,timeoutAction,stats}
})();
/* Private room state. HTTP adapter must authenticate user IDs, atomically compare
 * and swap version, and return only snapshot(), never the private room object. */
const labels={carne:"Carne",pescado:"Pescado",vegetal:"Vegetal"};
const euros=n=>new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"}).format(n);
function fail(code){throw new Error(code)}
function member(r,u){let i=r.members.findIndex(p=>!p.bot&&p.userId===u&&!p.left);if(i<0)fail("NOT_MEMBER");return i}
function requireHost(r,u){if(r.host!==u)fail("HOST_ONLY")}
function cleanName(n){return String(n??"").trim().slice(0,24)||"Comensal"}
function createRoom(u,code,name,now=Date.now(),config={}){if(typeof u!=="string"||!u)fail("AUTH_REQUIRED");if(!/^[A-Z2-9]{8}$/.test(code))fail("BAD_CODE");return {code,host:u,version:0,members:[{userId:u,name:cleanName(name),bot:false}],game:null,closed:false,botDue:null,turnDue:null,turnSeconds:[20,30,45,60].includes(config?.turnSeconds)?config.turnSeconds:30,botSpeed:[900,2200,4000].includes(config?.botSpeed)?config.botSpeed:2200,updatedAt:now}}
function nextBot(g){if(!g||g.phase==="end")return -1;let i=g.phase==="play"?g.turn:g.phase==="discard"?g.payer:g.players.findIndex((p,j)=>p.bot&&E.pendingBill(g,j));return i>=0&&g.players[i].bot?i:-1}
function clock(r,now,preserve=false){let g=r.game;if(!g||g.phase==="end"){r.turnDue=r.botDue=null;return}if(!preserve||!Number.isFinite(r.turnDue))r.turnDue=now+(r.turnSeconds||30)*1000;let bot=nextBot(g);r.botDue=bot>=0?Math.min(r.turnDue,now+(r.botSpeed||2200)):r.turnDue}
function timeoutPlayer(g){if(g.phase==="play")return g.turn;if(g.phase==="discard")return g.payer;if(g.phase==="bill")return g.players.findIndex((p,j)=>E.pendingBill(g,j));return -1}
function keepClock(g,phase,round,a){return phase==="bill"&&g.phase==="bill"&&g.round===round&&a.type==="pass"}

function recordAction(g,i,a,auto=false){
 const before={total:E.total(g),round:g.round,settlement:g.lastSettlement,card:g.players[i].hand.find(c=>c.id===a?.id)};
 if(!E.act(g,i,a))fail("INVALID_ACTION");if(auto){E.stats(g.players[i]).timeouts++;g.log.unshift(g.players[i].name+" · tiempo agotado: jugada automática");g.log=g.log.slice(0,20)}
 const paid=g.lastSettlement!==before.settlement?(g.lastSettlement?.payments||[]):[];
 const newRound=g.round!==before.round,after=E.total(g),kind=paid.length?"paid":a.type==="bill"?"bill":a.type==="play"?"card":newRound?"round":a.type;
 const card=a.type==="play"&&before.card?{...before.card,cat:before.card.t==="quemado"?a.cat:before.card.cat}:null;
 let detail=card?(card.t==="tapa"?labels[card.cat]+" · "+euros(card.v)+(a.premium?" ×2 Premium":""):E.desc[card.t]||""):"";
 if(card?.t==="medias"||card?.t==="pachas")detail="Pagan: "+g.split.map(j=>g.players[j].name).join(", ");
 if(card?.t==="quemado")detail="Bloquea "+labels[card.cat]+" · resta "+euros(Math.abs(card.v*(a.premium?2:1)));
 if(paid.length&&g.lastSettlement.handIncrease)detail="Solo "+g.lastSettlement.handIncrease.name+" recibe +1 de mano.";
 if(card?.t==="vino")detail="Sake añadido · "+g.table.filter(c=>c.t==="vino").length+" botellas";
 g.event={rev:g.rev,kind,auto,actorIndex:i,dealt:(newRound||a.type==="redraw")?g.deal.slice():null,premium:!!a.premium,actor:g.players[i].name,bot:!!g.players[i].bot,card,detail,amount:paid.length?paid.reduce((n,p)=>n+p.amount,0):kind==="bill"?after:kind==="card"?Math.round((after-before.total)*100)/100:null,paid,newRound,round:g.round};
 if(paid.length){g.reactions=[];let bots=g.players.map((p,j)=>({p,j})).filter(x=>x.p.bot);if(bots.length&&Math.random()<.75){let b=bots.find(x=>x.p.personality==="Trol"&&!paid.some(y=>y.index===x.j))||bots[Math.floor(Math.random()*bots.length)];g.reactions.push({i:b.j,code:paid.some(x=>x.index===b.j)?"ouch":b.p.personality==="Cauto"?"clap":b.p.personality==="Caótico"?"devil":"laugh",round:g.lastSettlement.round})}}
}
function transition(original,u,cmd,now=Date.now()){
 if(!cmd||!Number.isInteger(cmd.version)||cmd.version!==original.version)fail("STALE_ROOM");
 if(original.closed)fail("ROOM_CLOSED");if(typeof u!=="string"||!u)fail("AUTH_REQUIRED");
 const r=JSON.parse(JSON.stringify(original));let g=r.game;if(g&&g.phase!=="end"&&!Number.isFinite(r.turnDue)){clock(r,now)}
 if(cmd.type==="join"){if(r.members.some(p=>!p.bot&&p.userId===u&&!p.left))return r;if(g||r.members.length>=8)fail("ROOM_UNAVAILABLE");r.members.push({userId:u,name:cleanName(cmd.name),bot:false})}
 else{let i=member(r,u);switch(cmd.type){
 case "addbot":requireHost(r,u);if(g||r.members.length>=8)fail("ROOM_UNAVAILABLE");{let n=1;while(r.members.some(p=>p.name==="Bot "+n))n++;r.members.push({userId:null,name:"Bot "+n,bot:true})}break;
 case "removebot":requireHost(r,u);if(g||!Number.isInteger(cmd.index)||!r.members[cmd.index]?.bot)fail("ROOM_UNAVAILABLE");r.members.splice(cmd.index,1);break;
 case "configure":requireHost(r,u);if(g)fail("GAME_ACTIVE");if([20,30,45,60].includes(cmd.turnSeconds))r.turnSeconds=cmd.turnSeconds;if([900,2200,4000].includes(cmd.botSpeed))r.botSpeed=cmd.botSpeed;break;
 case "start":requireHost(r,u);if(g||r.members.length<3)fail("NEED_PLAYERS");r.game=E.create(r.members.map(({name,bot})=>({name,bot})));clock(r,now);break;
 case "action":{if(!g||g.phase==="end"||cmd.gameId!==g.gameId||cmd.rev!==g.rev)fail("STALE_GAME");let phase=g.phase,round=g.round;if(Number.isFinite(r.turnDue)&&now>=r.turnDue)fail("TIME_EXPIRED");recordAction(g,i,cmd.action);clock(r,now,keepClock(g,phase,round,cmd.action));break}
 case "tick":{if(!g||!Number.isFinite(r.botDue)||now<r.botDue||cmd.gameId!==g.gameId||cmd.rev!==g.rev)fail("BOT_NOT_DUE");let j=nextBot(g),auto=j<0;if(auto){if(!Number.isFinite(r.turnDue)||now<r.turnDue)fail("BOT_NOT_DUE");j=timeoutPlayer(g)}if(j<0)fail("BOT_NOT_DUE");let phase=g.phase,round=g.round,action=auto?E.timeoutAction(g,j):E.bot(g,j);recordAction(g,j,action,auto);clock(r,now,keepClock(g,phase,round,action));break}
 case "reaction":{if(!g||cmd.gameId!==g.gameId||!g.lastSettlement||g.round>g.lastSettlement.round+1||(g.phase==="bill"&&g.lastSettlement.round!==g.round)||cmd.round!==g.lastSettlement.round||!["laugh","ouch","clap","devil","gg"].includes(cmd.reaction||cmd.code))fail("INVALID_REACTION");let list=g.reactions||(g.reactions=[]);if(list.some(x=>x.i===i&&x.round===cmd.round))fail("REACTION_ALREADY_SENT");list.push({i,code:cmd.reaction||cmd.code,round:cmd.round});break}
 case "return_lobby":requireHost(r,u);if(g&&g.phase!=="end")fail("GAME_ACTIVE");if(g&&cmd.gameId!==g.gameId)fail("STALE_GAME");r.members=r.members.filter(p=>!p.left);r.game=null;r.botDue=r.turnDue=null;break;
 case "rematch":requireHost(r,u);if(!g||g.phase!=="end")fail("GAME_ACTIVE");r.members=r.members.filter(p=>!p.left);if(r.members.length<3)fail("NEED_PLAYERS");r.game=E.create(r.members.map(({name,bot})=>({name,bot})));clock(r,now);break;
 case "leave":if(g&&g.phase!=="end")fail("GAME_ACTIVE");if(i===0)r.closed=true;else if(g)r.members[i].left=true;else r.members.splice(i,1);break;
 case "close":requireHost(r,u);r.closed=true;r.botDue=r.turnDue=null;break;
 default:fail("UNKNOWN_COMMAND")}}
 r.version++;r.updatedAt=now;return r;
}
function snapshot(r,u){let i=member(r,u);return {protocol:3,code:r.code,version:r.version,me:i,host:r.host===u,closed:r.closed,botDue:r.botDue,turnDue:r.turnDue??null,turnSeconds:r.turnSeconds||30,botSpeed:r.botSpeed||2200,serverNow:Date.now(),roster:r.members.map(({name,bot,left,back})=>({name,bot,online:!left,back:typeof back==="string"&&/^back_(classic|indigo|sakura|koi|dragon)$/.test(back)?back:"back_classic"})),game:r.game?E.view(r.game,i):null}}

export {createRoom,transition,snapshot};
