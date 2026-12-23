// From the integrated branch: pnpm exec tsx apps/web/bench/almaty-v6-side-rub.mjs
// Authoritative room inputs -> real contact manifold -> production Three.js stream.
// GPU atlas loading is stubbed here; this isn't a browser render or FPS result.
import {writeFile} from "node:fs/promises";
import assert from "node:assert/strict";
import * as T from "three";
import {almatyRush} from "../../../games/almaty-rush/src/room-game.ts";
import {createContactVfx} from "../src/rush-contact-vfx.ts";
import {scrapeLevel} from "../src/rush-contact-feel.ts";
const old=T.TextureLoader.prototype.load;
T.TextureLoader.prototype.load=function(){return new T.Texture()};
try{
	const game=almatyRush.create([{id:"a",team:"blue"},{id:"b",team:"red"}],-3000);
	const scene=new T.Scene(),cam=new T.PerspectiveCamera();
	const fx=createContactVfx(scene,()=>{},(o,m,x,h)=>{o.position.set(x,h,-m);o.quaternion.identity()});
	const sparks=scene.getObjectByName("rush-contact-bursts"),chips=scene.getObjectByName("rush-barrier-fragments");
	const sampled=[];
	for(let i=0;i<=822;i++){
		const ms=i*1000/60;
		if(i===480){assert.equal(game.input("a",{type:"steer",direction:1},ms),null);assert.equal(game.input("b",{type:"steer",direction:-1},ms),null)}
		game.tick(ms);const state=game.view().state,sec=state.elapsedMs/1000,cars=state.cars.filter(c=>c.crew>0);
		fx.begin();for(const car of cars)fx.vehicle(car,sec,cam,false);fx.end();
		if(i<616)continue;
		const event=cars[0].lastContact;assert.equal(event?.kind,"side");
		assert.ok(Math.abs(sec-event.touchSeconds)<.002&&sec-event.seconds>.46);
		assert.equal(event.id,cars[1].lastContact?.id);
		// Contact without relative sliding must go quiet, even while the hulls touch.
		const level=scrapeLevel(event,sec);
		assert.equal(sparks.count,level>0?(level>.45?3:1):0);
		assert.equal(chips.count,0);
		sampled.push({i,id:event.id,level:scrapeLevel(event,sec),slip:event.tangentSpeed,sprites:sparks.count});
	}
	const ids=new Set(sampled.map(s=>s.id));assert.equal(ids.size,1);
	const stats=key=>{const a=sampled.map(r=>r[key]);return {min:Math.min(...a),mean:a.reduce((sum,v)=>sum+v,0)/a.length,max:Math.max(...a)}};
	let longest=0,live=0;
	for(const row of sampled){live=row.sprites>0?live+1:0;longest=Math.max(live,longest)}
	assert.ok(longest>=120,"Expected at least two seconds of sliding without duplicate impact bursts");
	const data={description:"Unmodified Blue/Red room with one inward steering command per team at 8 seconds; real renderer stream, only atlas loader stubbed; no timing claim.",fromTick:616,toTick:822,count:sampled.length,event:[...ids][0],tangentSpeedMps:stats("slip"),surfaceRubGainControl:stats("level"),liveScrapeSpritesBothRecipientsDeduped:stats("sprites"),activeFrames:sampled.filter(r=>r.sprites>0).length,quietFrames:sampled.filter(r=>r.sprites===0).length,longestConsecutiveActiveFrames:longest,metalFragmentsAfterOnset:0};
	await writeFile(process.env.OUT??"art/reports/almaty-v6/feedback/real-side-rub.json",JSON.stringify(data,null,2)+"\n");
	console.log(data);fx.dispose();
}finally{T.TextureLoader.prototype.load=old}
