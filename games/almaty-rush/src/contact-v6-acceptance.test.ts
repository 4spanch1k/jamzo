import {expect,it} from "vitest";
import {type Race, boost, lapLength, startRace, steer, tickFleet} from "./race";
import {soloClock} from "./solo-clock";
import {chassisPenetration,contactRail,halfChassisWidth} from "./contact";
import {laneWidth} from "./vehicle-dynamics";
const car=(s:number,x:number,v:number,slot:number)=>Object.assign(startRace(),{distance:s,lane:x,x,velocity:v,rivals:[],contactSlot:slot});
it("keeps the same actual race at 15, 30, 60 and 144 Hz with sub-frame input instants",()=>{
 function run(hz:number){const r=startRace(),timeline=soloClock(r,0);
  const actions:[[number,-1|1|"boost"],...[number,-1|1|"boost"][]]=[[335,-1],[733,"boost"],[1281,1],[1394,1],[2011,-1],[2913,1],[4351,-1],[4519,-1],[7027,"boost"],[8792,1]];
  let n=0, renders=0;
  for(let i=0;i<=12*hz;i++){const now=i*1000/hz;
   while(n<actions.length&&actions[n][0]<=now){const [at,input]=actions[n++];timeline.advance(at);if(input==="boost")boost(r);else steer(r,input)}
   timeline.advance(now); const display=timeline.sample(); expect(Number.isFinite(display.x)).toBe(true); renders++;
  }return {r,renders};}
 const ref=run(60);for(const rate of [15,30,144]){const other=run(rate);expect(other.r).toEqual(ref.r);expect(other.renders).not.toBe(ref.renders)}
});
it("recovers finite forward motion after a left/right rear-corner hit, honours subsequent steering and bounds correction per tick",()=>{
 for(const mirror of [-1,1]){
  const a=car(598,mirror*.22,38,0),b=car(603.65,0,23,1);
  let contact=false, peakPush=0,maxPen=0,maxJump=0;
  for(let i=0;i<160;i++){if(i===75)steer(b,mirror as -1|1);const x0=b.x,d0=b.distance;tickFleet([a,b]);
   contact ||= !!b.lastContact;peakPush=Math.max(peakPush,Math.abs(b.yawRate));maxPen=Math.max(maxPen,chassisPenetration(a,b));maxJump=Math.max(maxJump,Math.abs(b.x-x0)*laneWidth);
   expect(b.distance).toBeGreaterThan(d0);expect(b.velocity).toBeGreaterThan(5);expect(Number.isFinite(b.yawRate)).toBe(true);
  }expect(contact).toBe(true);expect(peakPush).toBeGreaterThan(.01);expect(maxPen).toBeLessThan(.02);expect(maxJump).toBeLessThan(.35);
  expect(b.x*mirror).toBeGreaterThan(.68);expect(Math.abs(b.bodyYaw)).toBeLessThan(.10);
 }
});
it("rail slide decays without crossing to the other side and a persistent push has bounded travel",()=>{
 const a=car(601,1,30,0);a.x=(contactRail-halfChassisWidth-.004)/laneWidth;a.sideSpeed=1.5;a.contactSlide=1.5*laneWidth;let touched=false,min=Infinity;
 for(let n=0;n<100;n++){tickFleet([a]);touched ||= a.lastContact?.kind==="rail";min=Math.min(min,a.x);expect(a.velocity).toBeGreaterThan(4)}
 expect(touched).toBe(true);expect(min).toBeGreaterThan(.58);
});
it("keeps four cars separable across the lap seam with independently applied boosts",()=>{
 const a:Race[]=[car(lapLength-2,0,38,0),car(lapLength+3.1,0,23,1),car(lapLength+2,-.72,27,2),car(lapLength+2,.72,27,3)];
 for(const r of a)boost(r);expect(a.every(r=>r.turbo>0&&r.charges===2)).toBe(true);
 let contacts=0,peak=0;for(let n=0;n<120;n++){if(n===6){steer(a[2],1);steer(a[3],-1)}tickFleet(a);for(let i=0;i<4;i++){contacts+=Number(!!a[i].lastContact);for(let j=i+1;j<4;j++)peak=Math.max(peak,chassisPenetration(a[i],a[j]))}}
 expect(contacts).toBeGreaterThan(0);expect(peak).toBeLessThan(.016);expect(a.every(c=>c.distance>lapLength+35&&Math.abs(c.yawRate)<2.5)).toBe(true);
});
