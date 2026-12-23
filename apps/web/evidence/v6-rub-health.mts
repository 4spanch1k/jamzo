import assert from "node:assert/strict";
import { poses } from "./contact-v6/scenarios.ts";
const tape=poses("rub");let longest=0,live=0,end=0,count=0;const ids=new Set<string>();const tangent:number[]=[];
for(let i=0;i<tape.length;i++){
 const car=tape[i][0],c=car.lastContact;
 const slipOk=c?.kind==="side" && car.seconds>0 && (c.touchSeconds??-1)>=car.seconds-.0001 && (c.tangentSpeed??0)>.42;
 if(!slipOk){live=0;continue}
 count++;live++;ids.add(c.id);tangent.push(c.tangentSpeed!);if(live>longest){longest=live;end=i}
}
console.log(JSON.stringify({scope:"No position forcing after the starting grid. At t=0 blue and red each choose the other's lane once. Continuous counts require the same physical tick to update the side contact, tangential slip >0.42 m/s; a stale onset alone does not count.",ticks:tape.length,secondsContinuous:longest/60,longestConsecutiveTicks:longest,intervalTicks:[end-longest+1,end],totalSlipTicks:count,onsetIDs:[...ids],meanTangentialSlip:tangent.length?tangent.reduce((s,n)=>s+n,0)/tangent.length:null},null,2));
if(process.argv.includes("--gate")){assert(longest>=120,"expected at least two uninterrupted seconds of genuine slipping contact");assert(ids.size===1,"sustained pair should not retrigger a stream of impact IDs")}
