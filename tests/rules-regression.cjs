// Run with node tests/rules-regression.cjs
const fs=require("node:fs");
const source=fs.readFileSync("supabase/functions/ronda-game/room-engine.js","utf8");
const html=fs.readFileSync("index.html","utf8");
if(html.slice(html.indexOf("const E="),html.indexOf("const $=")).trim()!==source.slice(source.indexOf("const E="),source.indexOf("/* Private room")).trim())throw Error("offline and online engine differ");
const {E,createRoom,transition,snapshot}=new Function(source.replace(/export\s*\{[^}]+\};/,"")+"\nreturn {E,createRoom,transition,snapshot}")();
const results=(()=>{
let checks=0,actions=0,settlements=0,splitSettlements=0,tipPlays=0;
function check(value,msg){checks++;if(!value)throw Error(msg)}
function eq(a,b,msg){check(JSON.stringify(a)===JSON.stringify(b),msg+" ("+JSON.stringify(a)+" != "+JSON.stringify(b)+")")}
function fixture(n=3){
 let s=E.create(Array.from({length:n},(_,i)=>({name:"P"+i,bot:i>=2})));
 let pool=[...s.deck,...s.discard,...s.players.flatMap(p=>p.hand)];s.deck=pool;s.discard=[];s.table=[];s.players.forEach(p=>p.hand=[]);s.turn=0;
 function take(t,value,cat){let i=s.deck.findIndex(c=>c.t===t&&(value===undefined||c.v===value)&&(cat===undefined||c.cat===cat));check(i>=0,"missing fixture card "+t);return s.deck.splice(i,1)[0]}
 function hand(i,t,value,cat){let c=take(t,value,cat);s.players[i].hand.push(c);return c}
 function table(t,value,cat){let c=take(t,value,cat);s.table.push({...c,amount:c.v,owner:0});return c}
 return {s,hand,table}
}
function act(s,i,a){check(E.act(s,i,a),"action rejected "+JSON.stringify(a)+" at "+s.phase+" P"+i)}
function play(s,i,c,extra={}){act(s,i,{type:"play",id:c.id,...extra})}
function passAll(s){for(let k=0;k<16&&s.phase==="bill";k++){let i=s.players.findIndex((p,j)=>E.pendingBill(s,j));check(i>=0,"bill stuck");act(s,i,{type:"pass"})}check(s.phase!=="bill","bill never settled")}
function deckInvariant(s){let all=[...s.deck,...s.discard,...s.table,...s.players.flatMap(p=>p.hand)];check(all.length===100&&new Set(all.map(c=>c.id)).size===100,"card conservation");check(s.players.every(p=>p.limit>=5&&p.limit<=10&&p.hand.length<=p.limit),"hand cap")}
eq(E.deck().length,100,"deck size");
for(const [type,count] of Object.entries({tapa:48,vino:10,quemado:8,cambio:4,premium:4,wc:5,cafe:10,tarta:1,medias:3,pachas:1,propina:6}))eq(E.deck().filter(c=>c.t===type).length,count,"deck "+type);
for(const target of [1,2]){
 let {s,hand,table}=fixture();table("tapa",10,"carne");table("tapa",20,"pescado");table("tapa",30,"vegetal");let half=hand(0,"medias"),tip=hand(1,"propina"),otherHalf=hand(1,"medias");
 check(E.canBill(s,1),"voluntary bill outside turn after full table");act(s,0,{type:"bill"});
 check(!E.act(s,1,{type:"play",id:otherHalf.id,target:0}),"nonpayer split accepted");
 check(!E.act(s,0,{type:"play",id:half.id,target:0}),"self split accepted");
 act(s,1,{type:"pass"});check(E.legal(s,1).some(c=>c.id===tip.id),"tip blocked after pass");
 play(s,1,tip);eq(E.total(s),70,"tip amount");check(!s.passed.includes(1),"tip did not reopen passes");
 check(E.legal(s,0).some(c=>c.id===half.id),"split blocked after tip");
 play(s,0,half,{target});eq(s.split,[0,target],"split target");
 eq(s.payer,0,"requester changed");passAll(s);
 eq(s.lastSettlement.payments.map(p=>[p.index,p.amount]),[[0,35],[target,35]],"half payments");
 eq(s.players.map(p=>p.limit),[6,5,5],"co-payer hand changed");
 eq(s.lastSettlement.handIncrease,{index:0,name:"P0",from:5,to:6},"token recipient");
 act(s,0,{type:"discard",ids:[]});eq(s.turn,0,"requester must start");deckInvariant(s);
}
{
 let {s,hand,table}=fixture(4);for(let cat of E.cats)table("tapa",10,cat);let all=hand(0,"pachas");let tip=hand(3,"propina");s.players[1].wc=true;s.players[3].birthday=true;
 act(s,0,{type:"bill"});check(!E.splitTargets(s,0).includes(1)&&!E.splitTargets(s,0).includes(3),"exempt targeted");
 check(E.legal(s,3).some(c=>c.id===tip.id),"birthday optional tip unavailable");play(s,3,tip);play(s,0,all);
 eq(s.split,[0,2],"go Dutch eligibility");passAll(s);eq(s.players.map(p=>p.limit),[6,5,5,5],"go Dutch token recipient");eq(s.lastSettlement.amount,40,"tip added");eq(s.lastSettlement.payments.map(p=>p.amount),[20,20],"go Dutch paid amount");deckInvariant(s)
}
{
 let {s,hand,table}=fixture();table("tapa",20,"carne");table("tapa",20,"pescado");let half=hand(0,"medias");
 check(E.canBill(s,0),"forced bill with no regular action");act(s,0,{type:"bill"});play(s,0,half,{target:1});passAll(s);
 eq(s.lastSettlement.cardsPlayed,3,"bill effect counted");eq(s.players.map(p=>p.limit),[6,5,5],"threshold after bill effects");
}
{
 let {s,table}=fixture();table("tapa",10,"carne");act(s,0,{type:"bill"});passAll(s);eq(s.round,2,"short round restart");eq(s.players.map(p=>p.limit),[5,5,5],"short round hand increase");eq(s.lastSettlement.handIncrease,null,"short round token");deckInvariant(s)
}
{
 let {s,hand,table}=fixture();table("tapa",40,"carne");let small=hand(0,"tapa",20,"carne"),premium=hand(0,"premium"),burn=hand(1,"quemado",-20),next=hand(2,"tapa",50,"carne");
 check(E.premiumOnly(s,0,small),"premium minimum");check(!E.act(s,0,{type:"play",id:small.id}),"low price allowed");play(s,0,small,{premium:premium.id});eq(E.high(s,"carne"),40,"premium high");eq(E.total(s),80,"premium doubles");play(s,1,burn,{cat:"carne"});eq(E.total(s),60,"burn reduction");check(!E.legal(s,2).some(c=>c.id===next.id),"burned category accepted");deckInvariant(s)
}
{
 let {s,hand,table}=fixture();let coffee=hand(0,"cafe"),wine=hand(1,"vino"),wc=hand(1,"wc"),reverse=hand(2,"cambio"),birthday=hand(2,"tarta"),tip=hand(1,"propina");table("tapa",10,"carne");table("tapa",10,"pescado");check(!E.legal(s,0).some(c=>c.id===coffee.id),"coffee before three categories");table("tapa",10,"vegetal");play(s,0,coffee);check(!E.legal(s,1).some(c=>c.id===wine.id),"wine after coffee");play(s,1,wc);check(!E.legal(s,2).some(c=>c.id===reverse.id||c.id===birthday.id),"blocked effects after coffee");act(s,2,{type:"bill"});check(!E.legal(s,1).some(c=>c.id===tip.id),"WC played tip");passAll(s);deckInvariant(s)
}
{
 let {s,hand}=fixture();let r=hand(0,"cambio"),wc=hand(2,"wc"),cake=hand(1,"tarta"),wine=hand(0,"vino");play(s,0,r);eq(s.turn,2,"reverse order");play(s,2,wc);eq(s.turn,1,"WC turn order");play(s,1,cake);eq(s.turn,0,"birthday turn advance");play(s,0,wine);eq(s.turn,2,"WC return");check(!s.players[2].wc,"WC did not expire");check(s.players[1].birthday,"birthday did not persist");
}
{
 let {s,table}=fixture();for(let i=1;i<=10;i++){table("vino");eq(E.total(s),Math.floor(i/5)*240+[0,30,60,120,180][i%5],"wine set "+i)}
}
{
 let {s,hand,table}=fixture();table("tapa",20,"carne");table("tapa",20,"pescado");table("tapa",20,"vegetal");let t=hand(1,"propina"),half=hand(0,"medias");s.players[0].limit=10;act(s,0,{type:"bill"});play(s,0,half,{target:1});play(s,1,t);passAll(s);eq(s.lastSettlement.handIncrease,null,"max limit token");eq(s.players.map(p=>p.limit),[10,5,5],"max limit overflow")
}
{
 let {s,table}=fixture();table("tapa",80,"carne");s.players[0].money=50;act(s,0,{type:"bill"});passAll(s);eq(s.phase,"end","end on bankruptcy");eq(s.lastSettlement.handIncrease,null,"token at game end")
}
{
 let r=createRoom("H","ABCDEFGH","P0",0);r=transition(r,"G",{type:"join",version:r.version,name:"P1"},1);r=transition(r,"H",{type:"addbot",version:r.version},2);
 let {s,hand,table}=fixture();table("tapa",10,"carne");table("tapa",20,"pescado");table("tapa",30,"vegetal");let h=hand(0,"medias"),tip=hand(1,"propina");r.game=s;r.turnDue=30000;r.botDue=30000;
 function cmd(u,a,t=1000){r=transition(r,u,{type:"action",version:r.version,gameId:r.game.gameId,rev:r.game.rev,action:a},t)}
 cmd("H",{type:"bill"});let oldRev=r.game.rev;cmd("G",{type:"play",id:tip.id},1200);
 let failed=false;try{transition(r,"H",{type:"action",version:r.version,gameId:r.game.gameId,rev:oldRev,action:{type:"play",id:h.id,target:1}},1300)}catch(e){failed=e.message==="STALE_GAME"}check(failed,"stale revision accepted");
 check(snapshot(r,"H").game.legal.includes(h.id),"valid half not in refreshed snapshot");
 check(snapshot(r,"H").game.players[1].hand.length===0,"opponent hand leaked");
 cmd("H",{type:"play",id:h.id,target:1},1400);
 eq(r.game.split,[0,1],"online human split");cmd("H",{type:"pass"},1500);cmd("G",{type:"pass"},1600);
 r=transition(r,"H",{type:"tick",version:r.version,gameId:r.game.gameId,rev:r.game.rev},r.botDue);
 eq(r.game.players.map(p=>p.limit),[6,5,5],"online token");
 r=transition(r,"G",{type:"reaction",version:r.version,gameId:r.game.gameId,round:r.game.lastSettlement.round,reaction:"clap"},r.updatedAt+1);
 check(r.game.reactions.some(x=>x.i===1&&x.code==="clap"),"online reaction rejected");
}
{
 let r=createRoom("H","ABCDEFGH","Host",0);
 const move=(u,cmd)=>{r=transition(r,u,{...cmd,version:r.version},r.updatedAt+1)};
 move("G",{type:"join",name:"Guest"});move("H",{type:"addbot"});move("H",{type:"start"});
 const id=r.game.gameId, members=JSON.stringify(r.members);
 let blocked=false;try{move("H",{type:"return_lobby",gameId:id})}catch(e){blocked=e.message==="GAME_ACTIVE"}check(blocked,"active match reset");
 r.game.phase="end";r.botDue=r.turnDue=null;
 blocked=false;try{move("G",{type:"return_lobby",gameId:id})}catch(e){blocked=e.message==="HOST_ONLY"}check(blocked,"guest reset room");
 blocked=false;try{move("H",{type:"return_lobby",gameId:"stale"})}catch(e){blocked=e.message==="STALE_GAME"}check(blocked,"stale match reset");
 move("H",{type:"return_lobby",gameId:id});
 eq(JSON.stringify(r.members),members,"same party after menu");eq(r.game,null,"lobby reset");eq(r.closed,false,"room closed unexpectedly");eq(r.code,"ABCDEFGH","room code changed");
 eq(snapshot(r,"G").game,null,"guest no longer in lobby");eq(r.turnDue,null,"turn deadline retained");
 move("H",{type:"start"});check(r.game.gameId!==id,"match ID reused");eq(JSON.stringify(r.members),members,"party changed in next game");
 r.game.phase="end";move("G",{type:"leave"});move("H",{type:"return_lobby",gameId:r.game.gameId});
 check(r.members.every(p=>!p.left),"departed member retained");eq(r.members.length,2,"explicit leave failed");
}
let seed=82736;const originalRandom=Math.random;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
try{
 for(let k=0;k<100;k++){
  let n=3+k%6,s=E.create(Array.from({length:n},(_,i)=>({name:"B"+i,bot:true})));
  for(let step=0;step<6000&&s.phase!=="end";step++){
   let i=s.phase==="play"?s.turn:s.phase==="discard"?s.payer:s.players.findIndex((p,j)=>E.pendingBill(s,j));
   check(i>=0,"no active actor");let a=E.bot(s,i),old=s.lastSettlement,limits=s.players.map(p=>p.limit),played=s.players[i].hand.find(c=>c.id===a.id);
   if(a.type==="play"&&played?.t==="propina")tipPlays++;
   act(s,i,a);actions++;deckInvariant(s);
   if(s.lastSettlement!==old){settlements++;let q=s.lastSettlement;
    eq(Math.round(q.breakdown.reduce((sum,row)=>sum+row.amount,0)*100),Math.round(q.amount*100),"receipt itemization reconciles");
    check(["medias","pachas","single"].includes(q.splitMode),"receipt split mode");
    check(q.breakdown.every(row=>Number.isFinite(row.amount)),"receipt contains invalid amount");if(q.split.length>1)splitSettlements++;
    eq(Math.round(q.payments.reduce((sum,p)=>sum+p.amount,0)*100),Math.round(q.amount*100),"payment conservation");
    for(let j=0;j<n;j++)if(j!==q.payer)eq(s.players[j].limit,limits[j],"nonrequester awarded token");
    if(q.handIncrease){eq(q.handIncrease.index,q.payer,"wrong token metadata");eq(q.handIncrease.to-q.handIncrease.from,1,"token size");check(q.cardsPlayed>=n,"premature token")}
   }
  }
  check(s.phase==="end","simulation did not finish");
 }
}finally{Math.random=originalRandom}
return {checks,actions,settlements,splitSettlements,tipPlays,games:100};

})();
console.log(JSON.stringify(results));
