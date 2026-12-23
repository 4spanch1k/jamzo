import {boost, startRace, steer, tickFleet} from "../../../../games/almaty-rush/src/race";
export type Scenario = "rear" | "corner" | "rub" | "jets" | "cornerSkid";
export function poses(scenario: Scenario) {
  // Deliberately controlled initial fixtures, followed only by real production tickFleet.
  // The two trailing non-participants in paired fixtures are hidden by the capture host.
  const cars = Array.from({length: 4},(_,i)=>Object.assign(startRace(false),{rivals:[],contactSlot:i,seconds:0}));
  const layout = scenario==="jets"? [[14,0,29],[21,-1,29],[21,1,29],[28,0,29]]
    : scenario==="rub"? [[940,-.65,30],[940.5,0,30],[995,1,27],[1010,-1,26]]
    : scenario==="cornerSkid"?[[195,0,43],[201,-.32,18],[260,1,27],[271,-1,26]]
    : [[598,0,39],[603.65,scenario==="corner"?.25:0,24],[680,1,27],[690,-1,26]];
  for(let i=0;i<4;i++){const c=cars[i];[c.distance,c.x,c.velocity]=layout[i];c.lane=c.x}
  if(scenario==="rub"){cars[0].lane=-1;steer(cars[0],1);steer(cars[1],-1)}
  if(scenario==="cornerSkid"){cars[0].sideSpeed=-.7;cars[0].bodyYaw=-.7*.14;boost(cars[0])}
  const frames=[];
  for(let i=0;i<=210;i++){
    if(i===5&&scenario==="jets")cars.forEach(c=>boost(c));
    frames.push(structuredClone(cars));
    tickFleet(cars);
  }
  return frames;
}
