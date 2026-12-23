// Isolated contact solver: no engine input, steering, tyre recovery, AI or boost thrust.
// Feed exactly the same seeded cases to V5 and V6. Only V6 must pass --gate-v6.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { startRace, lapLength } from "../../../games/almaty-rush/src/race.ts";
import { chassisPenetration, contactStep, contactRail, halfChassisWidth } from "../../../games/almaty-rush/src/contact.ts";
import * as contact from "../../../games/almaty-rush/src/contact.ts";
import { sampleRoadFrame, roadFrame } from "../../../games/almaty-rush/src/contact-road.ts";
import { laneWidth } from "../../../games/almaty-rush/src/vehicle-dynamics.ts";
const mass=Reflect.get(contact,"contactMassKg") ?? 1250, inertia=Reflect.get(contact,"contactInertiaKgM2") ?? 2700;
let seed=0x954d41a6;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)+0.5)/4294967296;
const car=(d:number,l:number,s:number,lat=0,yaw=0)=>Object.assign(startRace(),{rivals:[],distance:d,x:l/laneWidth,lane:0,velocity:s,sideSpeed:lat/laneWidth,bodyYaw:yaw});
const categories=["centreRear","rearLeft","rearRight","side","cutIn","nitro","pack","wall","bend","seam"] as const;
const bins=Object.fromEntries(categories.map(k=>[k,{trials:0,touched:0,positiveEnergy:0,maxGain:0,maxOverlap:0,peakYaw:0,peakYawRecipient:0,energyChanges:[] as number[],recipientYaw:[] as number[],restitution:[] as number[]}]));
function simulate(key:typeof categories[number]){
 const r=rand(),v=19+12*rand(),closing=3+12*rand(),s=key==="seam"?lapLength-1.1-r*2:key==="bend"?340+26*r:604+10*r;
 const l=key==="rearLeft"?-.68-r*.40:key==="rearRight"?.68+r*.40:key==="cutIn"?1.08+r*.24:0;
 // Start bodies 0.025..0.13 m inside contact at the prediction step. Solver input lateral speed
 // affects impulse, not preintegrated x (this function sits immediately after axle integration).
 const gap=4.43-r*.065;
 let cars=[car(s,l,v+closing),car(s+gap+closing/60,0,v)];
 if(key==="nitro")cars[0].turbo=1;
 if(key==="side")cars=[car(s+.06*r,-2.05-r*.025,v+closing*.3,1.2+2*r),car(s,0,v)];
 if(key==="cutIn"){cars[0].sideSpeed=-1.3/laneWidth;cars[0].bodyYaw=-.10}
 if(key==="wall")cars=[car(s,contactRail-halfChassisWidth+.012+r*.03,v,1.4+r*4)];
 if(key==="pack")cars.push(car(s+gap*2+(closing+3)/60,0,v-3));
 const f=cars.map(c=>{const frame=roadFrame();sampleRoadFrame(c.distance+c.velocity/60,c.x*laneWidth,frame);return frame});
 const ke=(i:number,speed:number)=>.5*mass*((speed*f[i].metric)**2+(cars[i].sideSpeed*laneWidth)**2)+.5*inertia*cars[i].yawRate**2;
 const before=cars.reduce((a,c,i)=>a+ke(i,c.velocity),0),out=contactStep(cars,cars.map(c=>c.velocity),2,cars.map((_,i)=>i));
 const after=cars.reduce((a,_,i)=>a+ke(i,out[i].speed),0),gain=(after-before)/before;
 const b=bins[key];b.trials++;b.touched+=Number(cars.some(c=>c.lastContact));b.maxGain=Math.max(b.maxGain,gain);b.positiveEnergy+=Number(gain>1e-5);b.energyChanges.push(gain);
 for(let i=0;i<cars.length;i++){const c=cars[i];assert(Number.isFinite(out[i].speed)&&out[i].speed>0);assert(Number.isFinite(c.yawRate)&&Number.isFinite(c.x));b.peakYaw=Math.max(b.peakYaw,Math.abs(c.yawRate));c.distance+=out[i].movement}
 for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++)b.maxOverlap=Math.max(b.maxOverlap,chassisPenetration(cars[i],cars[j]));
 if(cars[1]){b.peakYawRecipient=Math.max(b.peakYawRecipient,Math.abs(cars[1].yawRate));b.recipientYaw.push(cars[1].yawRate);}
 if(key==="centreRear"||key==="nitro")b.restitution.push((out[1].speed-out[0].speed)/closing);
 return cars.map((c,i)=>[c.x,c.distance,out[i].speed,c.sideSpeed,c.yawRate,c.lastContact?.kind]);
}
const digest=createHash("sha256");for(let n=0;n<128;n++)for(const k of categories)digest.update(JSON.stringify(simulate(k)));
const median=(xs:number[])=>xs.length?[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)]:null;
const rows=Object.entries(bins).map(([scenario,{energyChanges,recipientYaw,restitution,...rest}])=>({scenario,...rest,energyChangeMedian:median(energyChanges),recipientYawMedian:median(recipientYaw),centreReboundMedian:median(restitution)}));
const output={method:"1280 independent seeded scenarios assigned to ten named geometries. Predicted contact, then one fixed solver step only, no engine or steering work. Energy includes linear road metric and rotational kinetic energy, relative tolerance 1e-5. V5 fallback mass/inertia declared for normalization; see V6 values. Centre rebound is outgoing divided by incoming relative centreline speed (signed).",seed:"0x954d41a6",mass,inertia,digest:digest.digest("hex"),rows};
console.log(JSON.stringify(output,null,2));
if(process.argv.includes("--gate-v6")){
 for(const row of rows){assert(row.touched>=120,`invalid contact corpus ${row.scenario}: ${row.touched}/128`);assert(row.maxOverlap<.012,`residual overlap ${row.scenario}: ${row.maxOverlap}`);assert.equal(row.positiveEnergy,0,`energy creation ${row.scenario}`)}
 for(const k of ["centreRear","nitro"])assert(Math.abs(median(bins[k].restitution)!)<.1,`excess centre bounce in ${k}`);
 assert(median(bins.rearLeft.recipientYaw)!*median(bins.rearRight.recipientYaw)!<0,"rear corner yaw must mirror");assert(Math.abs(median(bins.centreRear.recipientYaw)!)<.08,"centred shunt should not spin leading car");
}
