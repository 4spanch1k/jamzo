// Real room's stock grid, real programmatic server input, unmodified state, fixed wall timestamps.
// This is the simulation side of a replay, NOT a GPU recording or a physical-phone test.
import assert from "node:assert/strict";
import {almatyRush,almatyTeams} from "../../../games/almaty-rush/src/room-game.ts";
const start=1700000000000,go=start+3000;
function stock(){
  const g=almatyRush.create(almatyTeams.map(id=>({id,team:id})),start);
  // Pre-GO taps must be rejected, not remembered or replayed later.
  assert.equal(g.input("blue",{type:"steer",direction:1},start+250),"round_closed");
  assert.equal(g.view().state.cars[0].lane,-1);
  const seen=new Map<string,object>();
  for(let n=0;n<60*4;n++){
    const at=go+n*1000/60;
    if(n===6)for(const id of ["green","yellow"])assert.equal(g.input(id,{type:"boost"},at),null);
    if(n===36)for(const [i,id] of almatyTeams.entries())assert.equal(g.input(id,{type:"steer",direction:i%2?-1:1},at),null);
    g.tick(at);
    const cars=g.view().state.cars;
    for(const c of cars){
      const e=c.lastContact;if(!e||e.otherSlot===null||seen.has(e.id)) continue;
      assert(Number.isFinite(e.strength)&&e.strength>0&&e.strength<=1);
      seen.set(e.id,{id:e.id,t:e.seconds,kind:e.kind,nitro:e.nitro,teams:[c.team,almatyTeams[e.otherSlot]].sort()});
    }
  }
  const events=[...seen.values()] as {id:string;t:number;kind:string;nitro:boolean;teams:string[]}[];
  const early=events.filter(e=>e.t<1.3);
  assert.equal(new Set(early.flatMap(e=>e.teams)).size,4);
  assert(early.filter(e=>e.kind==="side").length>=2);
  assert(early.filter(e=>e.kind==="rear"&&e.nitro).length>=2);
  assert(early[early.length-1].t-early[0].t<.25);
  return {events,at4s:g.view().state.cars.map(c=>({team:c.team,station:c.distance,speed:c.speed}))};
}
const first=stock();assert.deepEqual(first,stock());
console.log(JSON.stringify({scope:"Stock room; +3s server GO; then 100ms green/yellow boost and 600ms all four steer toward centre. Simulated 60Hz poll. Distinct authoritative events, no position injection, no rendering or wall-clock claim.",...first},null,2));
