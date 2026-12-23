import {boost, startRace, steer, tickFleet} from "../../../../games/almaty-rush/src/race";
export type Scenario = "rear" | "corner" | "rub" | "jets";
export function poses(scenario: Scenario) {
  // Deliberately controlled initial fixtures, followed only by real production tickFleet.
  // The two trailing non-participants in paired fixtures are hidden by the capture host.
  const cars = Array.from({length: 4},(_,i)=>Object.assign(startRace(),{rivals:[],contactSlot:i,seconds:0}));
  const layout = scenario==="jets"? [[14,0,29],[21,-1,29],[21,1,29],[28,0,29]]
    : scenario==="rub"? [[202,-1,28],[202.4,0,28],[240,1,27],[260,-1,26]]
    : [[598,0,39],[603.65,scenario==="corner"?.25:0,24],[680,1,27],[690,-1,26]];
  for(let i=0;i<4;i++){const c=cars[i];[c.distance,c.x,c.velocity]=layout[i];c.lane=c.x}
  const frames=[];
  for(let i=0;i<=210;i++){
    if(i===5&&scenario==="jets")cars.forEach(c=>boost(c));
    if(i===8&&scenario==="rub")steer(cars[0],1); // the second car guards its original lane
    if(i===130&&scenario==="rub")steer(cars[0],-1);
    frames.push(structuredClone(cars));
    tickFleet(cars);
  }
  return frames;
}
