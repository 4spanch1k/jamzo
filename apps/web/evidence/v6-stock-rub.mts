// Extra validation without a custom starting fixture: true room grid and tick advancement.
import assert from "node:assert/strict";
import {almatyRush} from "../../../games/almaty-rush/src/room-game.ts";
const g=almatyRush.create([{id:"a",team:"blue"},{id:"b",team:"red"}],-3000,false);
let span=0,longest=0,end=0,previous="",id="",count=0;
for(let i=0;i<900;i++){const t=i*1000/60;if(i===480){assert.equal(g.input("a",{type:"steer",direction:1},t),null);assert.equal(g.input("b",{type:"steer",direction:-1},t),null)}
g.tick(t);const s=g.view().state,c=s.cars.find(c=>c.team==="blue")!,contact=c.lastContact;
if(contact?.kind==="side"&&(contact.tangentSpeed??0)>.42&&Math.abs((contact.touchSeconds??-1)-s.elapsedMs/1000)<.005){count++;span=previous===contact.id?span+1:1;previous=contact.id;if(span>longest){longest=span;end=i;id=contact.id}}else span=0;}
console.log(JSON.stringify({scope:"Unmodified stock two-team starting grid. Single opposing legal lane change for both teams at 8.000s after GO; 60 Hz authoritative server ticks, no client renderer. No teleport or repeated inputs.",longestConsecutiveTicks:longest,continuousSeconds:longest/60,intervalSeconds:[(end-longest+1)/60,end/60],totalScrapeTicks:count,id},null,2));
if(process.argv.includes("--gate"))assert(longest>=120,"stock game must support 2s of real shared rubbing contact");
