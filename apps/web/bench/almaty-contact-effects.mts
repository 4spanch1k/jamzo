// Run in the combined V5 checkout after contact physics has been integrated.
// Replace only the GPU atlas loader; actual room, events and geometry lifecycle stay live.
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {almatyRush} from '../../../games/almaty-rush/src/room-game.ts';
import {createContactVfx} from '../src/rush-contact-vfx.ts';
import * as T from 'three';
const load=T.TextureLoader.prototype.load;
T.TextureLoader.prototype.load=function(){return new T.Texture()};
try{
 const scene=new T.Scene(),cam=new T.PerspectiveCamera();
 const fx=createContactVfx(scene,()=>{},(o,m,x,h)=>{o.position.set(x,h,-m);o.quaternion.identity()});
 const mesh=scene.getObjectByName('rush-contact-bursts'), chips=scene.getObjectByName('rush-barrier-fragments');
 const game=almatyRush.create([{id:'r',team:'red'},{id:'g',team:'green'}],-3000);
 assert.equal(game.input('g',{type:'boost'},0),null);
 const events=new Map();let maxSprites=0,maxChips=0,paired=0,none=0;
 for(let ms=0;ms<=4200;ms+=50){
  game.tick(ms); const view=game.view().state;const live=view.cars.filter(c=>c.crew>0);
  fx.begin();for(const car of live)fx.vehicle(car,view.elapsedMs/1000,cam,false);fx.end();
  const fresh=new Set(live.filter(c=>c.lastContact&&view.elapsedMs/1000-c.lastContact.seconds<.46).map(c=>c.lastContact.id));
  for(const c of live){const e=c.lastContact;if(!e)continue;if(!events.has(e.id))events.set(e.id,{id:e.id,kind:e.kind,seconds:e.seconds,point:[e.x*4.3,e.distance],strength:e.strength,teams:[c.team]});
   const log=events.get(e.id);if(!log.teams.includes(c.team))log.teams.push(c.team);}
  maxSprites=Math.max(maxSprites,mesh.count);maxChips=Math.max(maxChips,chips.count);
  assert.equal(mesh.count,fresh.size*8);if(fresh.size===1&&live[0].lastContact?.id===live[1].lastContact?.id&&mesh.count===8)paired++;if(!fresh.size &&events.size)none++;
 }
 assert.ok(events.size>0&&paired>0&&none>0);
 const result={proof:"Real red/green room inputs, authoritative fixed-step server and real VFX mesh instance counts; no browser or timing claim.",events:[...events.values()],pairedFrames:paired,postContactZeroFrames:none,maxSprites,maxChips};
 writeFileSync(process.env.OUT ?? 'art/reports/v5-vfx/room-contact.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{T.TextureLoader.prototype.load=load;}
