// Drive the actual four-team round through the public Game SDK. Standard grid,
// no teleport, patched state or injected collision. This is deterministic model
// evidence, not a realtime video or hardware FPS result.
const {almatyRush,almatyTeams:teams}=require("../../games/almaty-rush/src/room-game.ts");
const room=almatyRush.create(teams.map(team=>({id:team,team})),0);
let goAt=0;while((room.view().state.countdown??0)>0){room.tick(goAt+=10);}
const events=new Map();
const commands=[];
function send(team,input,t){
 const error=room.input(team,input,goAt+t); if(error)throw Error(error);
 commands.push({racingMs:t,team,input});
}
for(let ms=0;ms<=120000&&!room.done();ms+=10){
 if(ms===100)for(const team of ["yellow","green"])send(team,{type:"boost"},ms);
 if(ms===600)for(const [i,team] of teams.entries())send(team,{type:"steer",direction:i%2?-1:1},ms);
 room.tick(goAt+ms);
 for(const car of room.view().state.cars){
  const c=car.lastContact;
  if(c&&!events.has(c.id)) events.set(c.id,{tickId:c.id,elapsedSeconds:+c.seconds.toFixed(4),kind:c.kind,nitro:c.nitro});
 }
}
const end=room.view(), opening=[...events.values()].filter(x=>x.elapsedSeconds<1.5);
if(!end.state.complete||!end.state.cars.every(c=>c.status==="finished"&&c.lapTimes.length===3))throw Error("Round did not finish for all four teams.");
if(opening.filter(e=>e.kind==="rear" && e.nitro).length<2||opening.filter(e=>e.kind==="side").length<2)throw Error("Missing four-way stock-grid contact.");
console.log(JSON.stringify({source:"Real Game SDK room; recorded normal inputs; no browser or frame-rate claim.",commands,opening,distinctContacts:events.size,finishers:end.state.cars.map(c=>({team:c.team,place:c.place,finishTime:c.finishTime,lapTimes:c.lapTimes,score:end.scores[c.team]}))},null,2));
