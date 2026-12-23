import { describe, expect, it } from "vitest";
import { jetEnvelope, slotBoosting, plumeGeometry, nitroAir } from "./rush-nitro";

describe("per-car nitro optics", () => {
	it("never paints a non-boosting slot in solo or a disconnected venue car", () => {
		const cars = [{turbo:0},{turbo:1.2},{turbo:0},{turbo:.7}];
		expect(cars.map((c,i)=>slotBoosting(c,i,true))).toEqual([false,true,false,true]);
		const venue = [true,false,true,true];
		expect(cars.map((c,i)=>slotBoosting(c,i,i!==3,venue))).toEqual([true,false,true,false]);
		expect(slotBoosting(undefined,0,true,venue)).toBe(false);
	});
	it("keeps the attack, release and replay reset deterministic and independent", () => {
		const a=jetEnvelope(),b=jetEnvelope(); a(false,0,true);b(false,0,true);
		expect(a(true,.05,true)).toBeGreaterThan(.7);
		expect(b(false,.05,true)).toBe(0);
		const peak=a(true,.25,true);
		expect(peak).toBeGreaterThan(.99);
		const tail=a(false,.30,true);
		expect(tail).toBeLessThan(peak);expect(tail).toBeGreaterThan(.5);
		expect(a(false,.8,true)).toBe(0);
		expect(a(true,.81,true)).toBeGreaterThan(0);
		expect(a(false,0,true)).toBe(0);
		expect(a(true,.1,false)).toBe(0);
	});
	it("builds two volumetric cores, two mantles and road spill, batched together",()=>{
		const geo=plumeGeometry(), pos=geo.getAttribute("position"), layer=geo.getAttribute("rushJetLayer");
		for(const kind of [1,2])for(const side of [-1,1]) {
			const ring=[];
			for(let i=0;i<pos.count;i++)if(layer.getX(i)===kind&&Math.sign(pos.getX(i))===side&&Math.abs(pos.getZ(i)-2.18)<.001)ring.push(pos.getY(i));
			expect(ring.length).toBe(9); expect(Math.max(...ring)-Math.min(...ring)).toBeGreaterThan(.09);
		}
		expect(Array.from(layer.array).filter(x=>x===0)).toHaveLength(8);
		expect(geo.index!.count/3).toBeLessThan(410);expect(geo.groups).toHaveLength(0);
		geo.dispose();
	});
	it("adds bounded focused wind and pitch without tying nitro to speed",()=>{
		expect(nitroAir(40,false).induction).toEqual(nitroAir(20,false).induction);
		expect(nitroAir(21,true).wind).toBeGreaterThan(nitroAir(21,false).wind);
		expect(nitroAir(50,true).wind).toBeLessThan(.09);
		expect(nitroAir(50,true).pitch).toBeLessThan(1.07);
	});
});
