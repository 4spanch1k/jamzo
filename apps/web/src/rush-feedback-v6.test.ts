import { expect, it, vi } from "vitest";
import * as T from "three";
import { bodyNudge, scrapeLevel } from "./rush-contact-feel";
import { createContactVfx } from "./rush-contact-vfx";
import { trackOrder } from "./rush-position-feedback";
import { newCues, type Sounds } from "./rush-sound-design";
const mark={id:"pairA", kind:"side" as const, seconds:1,x:.3,distance:20,normalX:1,normalZ:0,nitro:false,strength:.8};
it("isolates a physical impact from sustained slip, pauses and lost contact",()=>{
	expect(scrapeLevel(mark,1.3)).toBe(0);
	const rub={...mark,touchSeconds:1.4,tangentSpeed:7};
	expect(scrapeLevel(rub,1.4)).toBe(1); expect(scrapeLevel(rub,1.5)).toBeGreaterThan(0);
	expect(scrapeLevel(rub,1.6)).toBe(0); expect(scrapeLevel(rub,1)).toBe(0);
	expect(scrapeLevel({...rub,kind:"rear"},1.4)).toBe(0);
	expect(scrapeLevel({...rub,tangentSpeed:.2},1.4)).toBe(0);
	expect(bodyNudge(mark,1.07)).toBeGreaterThan(0);expect(bodyNudge(rub,1.4)).toBe(0);
	expect(bodyNudge({...mark,strength:.05},1.07)).toBe(0);
});
it("does not ring a physical impact voice for a slow but continuing paint rub",()=>{
	const base:Sounds={racing:true,seconds:.98,distance:12, speed:28,scrub:0,turbo:0,hits:0};
	expect(newCues(base,{...base,seconds:1.1,contact:{...mark,strength:0,touchSeconds:1.1,tangentSpeed:6}})).toEqual([]);
	expect(newCues(base,{...base,seconds:1.1,contact:mark})).toEqual(["side"]);
});
it("shows signed correlated position changes, never invents gains on roster changes, replay seeks or pause",()=>{
	const base=trackOrder(undefined,"0,1,2,3",10,true);
	const now=trackOrder(base,"0,3,1,2",10.1,true);
	expect([...now.changes].map(([id,c])=>[id,c.delta])).toEqual([[3,2],[1,-1],[2,-1]]);
	expect(trackOrder(now,now.order,10.2,true).changes).toBe(now.changes);
	for(const [ids,at,active] of [["0,1,2",10.2,true],["2,1,0,3",9,true],["2,1,0,3",11.2,true],["2,1,0,3",10.2,false]] as const)
		expect(trackOrder(now,ids,at,active).changes.size).toBe(0);
});
it("pins the first burst in world space, follows the live patch with distinct low-cost trails, and stops after separation",()=>{
	const spy=vi.spyOn(T.TextureLoader.prototype,"load").mockReturnValue(new T.Texture());
	const scene=new T.Scene(), camera=new T.PerspectiveCamera();
	const fx=createContactVfx(scene,()=>{},(o,m,x,y)=>{o.position.set(x,y,-m);o.quaternion.identity()});
	const mesh=scene.getObjectByName("rush-contact-bursts") as T.InstancedMesh;
	const chips=scene.getObjectByName("rush-barrier-fragments") as T.InstancedMesh;
	const draw=(e:typeof mark & {touchSeconds?:number;tangentSpeed?:number},t:number,reduced=false)=>{
		fx.begin();fx.vehicle({lastContact:e},t,camera,reduced);fx.vehicle({lastContact:e},t,camera,reduced);fx.end();
	};
	try{
		draw(mark,1.02);expect(mesh.count).toBe(8);
		const live={...mark,touchSeconds:1.2,tangentSpeed:7,distance:29};
		draw(live,1.2);expect(mesh.count).toBe(11);
		const positions=Array.from({length:mesh.count},(_,i)=>{const m=new T.Matrix4();mesh.getMatrixAt(i,m);return -m.elements[14]});
		expect(positions.slice(0,3).every(m=>m>27)).toBe(true);expect(positions.slice(3).every(m=>m<22)).toBe(true);
		const scrape={...mark,id:"brush",strength:.03,touchSeconds:1.7,tangentSpeed:6};
		draw(scrape,1.7);expect(mesh.count).toBe(3);expect(chips.count).toBe(0);
		draw(scrape,1.7,true);expect(mesh.count).toBe(0);
		draw(scrape,1.88);expect(mesh.count).toBe(0);
	}finally{fx.dispose();spy.mockRestore()}
});
