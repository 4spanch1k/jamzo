// Run from repo root: node --import tsx apps/web/evidence/v5-driving-acceptance.mts
// Deliberately uses the authoritative game code and clock, not a visual mock/interpolator.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { boost, finish, gridRowSpacing, lapCount, startRace, status, steer, tickFleet } from "../../../games/almaty-rush/src/race.ts";

const neat = (n:number) => Math.round(n*1e3)/1e3;
function steering() {
  let commands=0, complete=0, firstStepReversed=0, worstError=0;
  let minSignedTravel=Infinity;
  let random=0x52325a51;
  const coin=()=>{ random=(Math.imul(random,1664525)+1013904223)>>>0;return random>=0x80000000?1:-1; };
  // Ten independent full races (the circuit cannot fit 1000 settled lane traversals).
  for(let seed=0;seed<10;seed++){
    const r=startRace(); r.rivals=[];
    for(let i=0;i<100;i++){
      assert.equal(status(r),"racing");
      const direction: -1|1 = r.lane===0 ? coin() : r.lane===1 ? -1 : 1;
      const before=r.x;
      steer(r,direction); commands++;
      tickFleet([r]);
      if((r.x-before)*direction < -0.001) firstStepReversed++;
      for(let j=0;j<51;j++) tickFleet([r]);
      const error=Math.abs(r.lane-r.x);
      const travel=(r.x-before)*direction;
      minSignedTravel=Math.min(minSignedTravel,travel);
      worstError=Math.max(worstError,error);
      if(travel>.75 && error<.18) complete++;
      if((i+seed)%17===0) boost(r);
    }
  }
  return {seed:"0x52325a51",choice:"seeded random valid lane at every junction; return inward from edges",commands,complete,firstStepReversed,minSignedTravel:neat(minSignedTravel),worstError:neat(worstError),laneUnits:"one lane-centre spacing"};
}

function pack(){
  const fleet=Array.from({length:4},(_,i)=>{
    const r=startRace();r.rivals=[];r.distance=i<2?0:-gridRowSpacing;r.x=r.lane=i%2?-1:1;
    return r;
  });
  const trace: number[][]=[];
  let commandCount=0,reversePairs=0,turboFrames=0,steps=0;
  const sign=(i:number,k:number):1|-1=>((k+i+Math.floor(k/7))%2?1:-1);
  for(;steps<60*150&&fleet.some(c=>status(c)==="racing");steps++) {
    const prev=fleet.map(c=>c.distance);
    // 5-tick bursts give a pair of opposite taps 83ms apart, then a longer settling period.
    const segment=Math.floor(steps/48), offset=steps%48;
    if(segment<125 && (offset===0 || offset===5)){
      for(let i=0;i<4;i++){
        assert.equal(status(fleet[i]),"racing");
        const d=sign(i,segment);
        steer(fleet[i],offset===0?d:(-d as -1|1));commandCount++;
        if(offset===5)reversePairs++;
      }
    }
    if(steps%91===0)boost(fleet[Math.floor(steps/91)%4]);
    tickFleet(fleet);
    for(let i=0;i<4;i++){
      const c=fleet[i];
      assert([c.distance,c.x,c.velocity,c.bodyYaw,c.steerAngle,c.longAccel].every(Number.isFinite));
      assert(c.distance>=prev[i]-0.002,`backwards progress at tick ${steps}, slot ${i}`);
      assert(c.velocity>=0 && Math.abs(c.x)<1.5);
      if(c.turbo>0)turboFrames++;
    }
    if(steps%60===0)trace.push(fleet.flatMap(c=>[c.distance,c.x,c.velocity,c.bodyYaw,c.hits]));
  }
  assert(fleet.every(c=>status(c)==="finished"&&c.distance===finish&&c.lapTimes.length===lapCount));
  return {trace,summary:{commandCount,reversePairs,frameHz:60,steps,turboCarTicks:turboFrames,
    cars:fleet.map(c=>({distance:c.distance,lapTimes:c.lapTimes.map(neat),elapsed:neat(c.seconds),barrierHits:c.hits}))}};
}
const maneuvers=steering();
const a=pack(),b=pack();
assert.deepEqual(a,b,"second deterministic replay diverged");
assert.equal(maneuvers.commands,1000);assert.equal(maneuvers.complete,1000);
assert.equal(maneuvers.firstStepReversed,0);
assert.equal(a.summary.commandCount,1000);
console.log(JSON.stringify({revision:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),scope:"production physics at fixed 60 Hz, not network, visual or FPS evidence",maneuvers,
  fourDriverMixedReplay:a.summary,matchingOneSecondSamples:a.trace.length},null,2));
