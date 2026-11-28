const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const handlers = {}, notifications = [], messages = [], opened = [];
let focused = 0, windows = [];
const self = {location:{href:"https://papimatcoding.github.io/paga-la-cuenta/sw.js"},addEventListener:(name,fn)=>handlers[name]=fn,registration:{showNotification:async(title,opts)=>notifications.push({title,...opts})},clients:{matchAll:async()=>windows,openWindow:async url=>opened.push(url)}};
vm.runInNewContext(fs.readFileSync("sw.js","utf8"),{self,URL});
async function fire(name,data){let promise;handlers[name]({...data,waitUntil:p=>promise=p});assert.ok(promise);await promise}
(async()=>{
 await fire("push",{data:{json:()=>({kind:"update",version:"8.4.2",daily:true})}});
 assert.equal(notifications[0].tag,"ronda-release");assert.equal(notifications[0].data.section,"update");assert.match(notifications[0].body,/8\.4\.2/);assert.match(notifications[0].body,/misiones/);
 await fire("push",{data:{json:()=>({kind:"daily"})}});assert.equal(notifications[1].data.section,"shop");
 await fire("push",{data:{json:()=>({kind:"test"})}});assert.equal(notifications[2].tag,"ronda-push-test");
 await fire("push",{data:{json:()=>{throw Error("bad payload")}}});assert.equal(notifications[3].data.section,"missions");
 await fire("push",{data:{json:()=>({kind:"reward",count:2,daily:true})}});assert.equal(notifications[4].tag,"ronda-reward");assert.equal(notifications[4].data.section,"missions");
 await fire("notificationclick",{notification:{data:{section:"update"},close(){}}});assert.equal(opened[0],"https://papimatcoding.github.io/paga-la-cuenta/?progress=update");
 windows=[{url:"https://papimatcoding.github.io/paga-la-cuenta/",focus:async()=>focused++,postMessage:x=>messages.push(x)}];
 await fire("notificationclick",{notification:{data:{section:"shop"},close(){}}});assert.equal(focused,1);assert.equal(messages[0].section,"shop");
 console.log("PASS: push payloads, malformed payload fallback, update and daily deep links.");
})().catch(e=>{console.error(e);process.exit(1)});
