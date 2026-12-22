// Node CPU only; physical GPU timing belongs to pnpm benchmark:almaty. Run on V5:
// node --import tsx apps/web/evidence/v5-contact-cost.mts
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import {contactStep} from "../../../games/almaty-rush/src/contact.ts";
import {startRace} from "../../../games/almaty-rush/src/race.ts";
const cases=["separated","side","nitroRear","threeCarPile"] as const;
type Case=typeof cases[number];
const count=1000, now=10;
function fixture(which:Case,k:number){
  const s=610+(k%11)*.03; // inside tunnel, fixed station band, not a synthetic infinite straight
  const xyz=which==="separated"?[[s,-1,30],[s+16,0,30],[s+32,1,30],[s+47,0,30]]:
    which==="side"?[[s,-.49,30],[s,0,30],[s+16,1,30],[s+30,-1,30]]:
    which==="nitroRear"?[[s,0,43],[s+4.60,0,23],[s+20,1,30],[s+38,-1,30]]:
                         [[s,0,43],[s+4.50,0,27],[s+9.01,0,16],[s+27,1,30]];
  const cars=xyz.map(([distance,x,velocity],i)=>Object.assign(startRace(),{rivals:[],distance,x,lane:Math.sign(x),velocity,contactSlot:i,seconds:now}));
  if(which==="nitroRear")cars[0].turbo=1;
  if(which==="side")cars[0].sideSpeed=0.9;
  return {cars,speeds:xyz.map(v=>v[2])};
}
const slots=[0,1,2,3],runs=Object.fromEntries(cases.map(k=>[k,[] as number[]])) as Record<Case,number[]>;
const events:Record<string,number>={};
for(let cycle=-2;cycle<9;cycle++){
  // Warm V8, rotate variant order; construct each disposable independent input *before* timing.
  for(let i=0;i<cases.length;i++){
    const scenario=cases[(i+cycle+cases.length)%cases.length];
    const corpus=Array.from({length:count},(_,k)=>fixture(scenario,k));
    const start=performance.now();
    for(const {cars,speeds} of corpus)contactStep(cars,speeds,now,slots);
    const us=(performance.now()-start)*1000/count;
    const emitted=corpus.filter(f=>f.cars.some(c=>!!c.lastContact)).length;
    assert.equal(emitted,scenario==="separated"?0:count,`invalid contact fixture ${scenario}`);
    if(cycle>=0){runs[scenario].push(us);events[scenario]=emitted;}
  }
}
console.log(JSON.stringify({scope:"Isolated authoritative contactStep CPU in Node, incl. broad phase and solver but not input, visual, networking or GC-free guarantee. Each batch sees 1000 distinct four-car worlds, nine batches after two warmup batches; median vs separated is illustrative marginal cost for this fixture, not an average game frame.",node:process.version,count,rows:cases.map(s=>({scenario:s,worldsWithContactPerBatch:events[s],medianMicrosecondsPerFourCarStep:runs[s].toSorted((a,b)=>a-b)[4],batchMicrosecondsPerStep:runs[s]}))},null,2));
