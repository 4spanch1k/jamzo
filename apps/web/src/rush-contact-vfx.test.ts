import { expect, it, vi } from "vitest";
import * as T from "three";
import {
	activeContact,
	activePickup,
	createContactVfx,
} from "./rush-contact-vfx";
import {
	gates,
	pickups,
	startRace,
	steer,
	tick,
} from "../../../games/almaty-rush/src/race";

it("emits no near miss or passive collectible and uses only confirmed race events", () => {
	const race = startRace();
	expect(activeContact(race)).toBeUndefined();
	expect(activePickup(race)).toBeUndefined();
	while (race.distance < 52) tick(race);
	expect(race.hits).toBe(1);
	expect(activeContact(race)).toEqual(gates[0]);
	while (race.impact > 0) tick(race);
	expect(activeContact(race)).toBeUndefined();
});
it("retrieves the actual pickup from its per-lap server ID despite presentation lag", () => {
	const race = startRace();
	steer(race, -1);
	while (race.distance < 32) tick(race);
	expect(race.collected).toEqual([0]);
	expect(activePickup(race)).toBe(pickups[0]);
	expect(activePickup({ ...race, collected: [0, 3] })).toBe(pickups[3]);
	expect(activePickup({ ...race, pickupFlash: 0 })).toBeUndefined();
	expect(activeContact({ ...race, impact: 0.8, lastBarrier: 4 })).toBe(
		gates[4],
	);
});

it("draws bounded, world-space barrier fragments only for actual contact; reduced motion suppresses them", () => {
	const load = vi
		.spyOn(T.TextureLoader.prototype, "load")
		.mockReturnValue(new T.Texture());
	try {
		const scene = new T.Scene();
		const effect = createContactVfx(
			scene,
			() => {},
			(o, metre, side, h) => {
				o.position.set(side, h, metre);
				o.quaternion.identity();
			},
		);
		const race = startRace();
		const shards = scene.getObjectByName(
			"rush-barrier-fragments",
		) as T.InstancedMesh;
		const snapshot = {
			...race,
			lastBarrier: 0,
			impact: 0.51,
			impactSide: 1 as const,
		};
		const cam = new T.PerspectiveCamera();
		effect.begin();
		effect.emit(snapshot, gates[0].distance + 9, cam, false);
		effect.end();
		expect(shards.visible).toBe(true);
		expect(shards.count).toBe(4);
		const pose = new T.Matrix4();
		shards.getMatrixAt(1, pose);
		const position = new T.Vector3().setFromMatrixPosition(pose);
		expect(position.y).toBeGreaterThan(0.25);
		expect(Math.abs(position.z - gates[0].distance)).toBeLessThan(3);
		for (const [state, reduced] of [
			[snapshot, true],
			[race, false],
		] as const) {
			effect.begin();
			effect.emit(state, gates[0].distance, cam, reduced);
			effect.end();
			expect(shards.visible).toBe(false);
			expect(shards.count).toBe(0);
		}
		effect.dispose();
	} finally {
		load.mockRestore();
	}
});

it("detaches light smoke from the axle, bounds all four trails and respects reduced motion", () => {
	const load = vi.spyOn(T.TextureLoader.prototype, "load").mockReturnValue(new T.Texture());
	try {
		const scene = new T.Scene(), axle = new T.Object3D(), camera = new T.PerspectiveCamera();
		const effect = createContactVfx(scene, () => {}, () => {});
		const mesh = scene.getObjectByName("rush-contact-bursts") as T.InstancedMesh;
		for (const seconds of [1, 1.1, 1.2]) {
			effect.begin();
			for (let i = 0; i < 4; i++) effect.tyres(i, seconds, .9, axle, camera, false);
			effect.end();
		}
		expect(mesh.count).toBe(12);
		axle.position.z = -40;
		effect.begin();
		effect.tyres(0, 1.201, 0, axle, camera, false);
		effect.end();
		const matrix = new T.Matrix4();
		mesh.getMatrixAt(0, matrix);
		expect(matrix.elements[14]).toBeCloseTo(1.44);
		for (const [at, scrub, reduced] of [[1.6, 0, false], [1.7, 1, true]] as const) {
			effect.begin(); effect.tyres(0, at, scrub, axle, camera, reduced); effect.end();
			expect(mesh.count).toBe(0);
		}
		effect.dispose();
	} finally {
		load.mockRestore();
	}
});

it("leaves team-coloured exhaust in world space and never exceeds its budget or emits when unpowered", () => {
	const load=vi.spyOn(T.TextureLoader.prototype,"load").mockReturnValue(new T.Texture());
	try {
		const scene = new T.Scene(), axle = new T.Object3D(), cam = new T.PerspectiveCamera();
		const fx = createContactVfx(scene, () => {}, () => {});
		const mesh = scene.getObjectByName("rush-contact-bursts") as T.InstancedMesh;
		fx.begin(); fx.exhaust(0, 0, false, axle, cam, false); fx.end();
		expect(mesh.count).toBe(0);
		for(let k=0;k<8;k++){
			fx.begin(); for(let i=0;i<4;i++) fx.exhaust(i,k*.05,true,axle,cam,false); fx.end();
		}
		expect(mesh.count).toBe(24);
		const tint = new T.Color(), hues = new Set<number>();
		for(let i=0;i<mesh.count;i++){mesh.getColorAt(i,tint);hues.add(tint.getHex());}
		expect(hues.size).toBe(4);
		axle.position.z=-120;
		fx.begin(); fx.exhaust(0,.36,false,axle,cam,false); fx.end();
		for(let i=0;i<mesh.count;i++){const m=new T.Matrix4();mesh.getMatrixAt(i,m);expect(m.elements[14]).toBeGreaterThan(2);}
		fx.begin(); fx.exhaust(0,.7,false,axle,cam,false); fx.end(); expect(mesh.count).toBe(0);
		fx.begin(); fx.exhaust(0,.8,true,axle,cam,true); fx.end(); expect(mesh.count).toBe(0);
		fx.dispose();
	} finally {load.mockRestore();}
});

it("anchors a shared authoritative side, rear or rail hit once, drops expired events and bounds fragments",()=>{
	const load=vi.spyOn(T.TextureLoader.prototype,"load").mockReturnValue(new T.Texture());
	try{
		const scene=new T.Scene(), cam=new T.PerspectiveCamera();
		const fx=createContactVfx(scene,()=>{},(o,m,x,y)=>{o.position.set(x,y,-m);o.quaternion.identity();});
		const mesh=scene.getObjectByName("rush-contact-bursts") as T.InstancedMesh;
		const chips=scene.getObjectByName("rush-barrier-fragments") as T.InstancedMesh;
		const m=new T.Matrix4();
		for(const kind of ["side","rear","rail"]){
			const event={id:"impact/5",kind,seconds:2,distance:51,x:.5,normalX:1,normalZ:0,strength:.8,nitro:false};
			fx.begin(); fx.vehicle({},2.1,cam,false); fx.end(); expect(mesh.count).toBe(0);
			fx.begin();fx.vehicle({lastContact:event},2.1,cam,false);
			fx.vehicle({lastContact:{...event,normalX:-1}},2.1,cam,false);fx.end();
			expect(mesh.count).toBe(8); expect(chips.count).toBe(2);
			mesh.getMatrixAt(0,m);expect(m.elements[12]).toBeGreaterThan(2.15);expect(Math.abs(m.elements[14]+51)).toBeLessThan(.4);
			fx.begin();fx.vehicle({lastContact:event},2.8,cam,false);fx.end();expect(mesh.count).toBe(0);expect(chips.count).toBe(0);
			fx.begin();fx.vehicle({lastContact:event},2.1,cam,true);fx.end();expect(mesh.count).toBe(1);expect(chips.count).toBe(0);
		}
		fx.dispose();
	}finally{load.mockRestore();}
});
