import * as T from "three";

// Position is expressed in chassis metres. UV.y is nozzle-to-tip and the per-vertex
// channel tags ground (0), translucent mantle (1), and incandescent volume (2).
// All three share one material, one draw per active car, independent of camera angle.
export function plumeGeometry() {
	const xyz: number[] = [], uv: number[] = [], layer: number[] = [], indices: number[] = [];
	function point(x: number,y: number,z: number,u: number,v: number,k: number) {
		xyz.push(x,y,z); uv.push(u,v); layer.push(k);
	}
	for (const nozzle of [-.38, .38]) {
		for (const core of [false, true]) {
			const sides = 8, base = layer.length;
			const rings = core ? [[0,.060],[.075,.089],[.17,.05],[.27,.065],[.40,.019],[.52,.006]]
				: [[0,.081],[.105,.155],[.21,.127],[.34,.194],[.50,.146],[.70,.111],[.87,.069],[1,.008]];
			for (const [j,[s,radius]] of rings.entries()) {
				for(let i=0;i<=sides;i++){
					const a = i*Math.PI*2/sides;
					point(nozzle+Math.cos(a)*radius, .338+Math.sin(a)*radius*.83+s*.06, 2.18+s*4.1,i/sides,s,core?2:1);
					if(i<sides&&j+1<rings.length){
						const p=base+j*(sides+1)+i;
						indices.push(p,p+1,p+sides+1,p+1,p+sides+2,p+sides+1);
					}
				}
			}
		}
		const p = layer.length;
		for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]) {
			point(nozzle+(2*u-1)*(.40+v*.29), .029, 2.02+v*4.45, u,v,0);
		}
		indices.push(p,p+1,p+2,p+1,p+3,p+2);
	}
	const geo = new T.BufferGeometry();
	geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
	geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
	geo.setAttribute("rushJetLayer",new T.Float32BufferAttribute(layer,1));
	geo.setIndex(indices);
	// Vertex shader extends the exhaust up to 23% at peak speed.
	geo.boundingSphere = new T.Sphere(new T.Vector3(0,.38,4.6),3.15);
	return geo;
}

export function slotBoosting(driver: object | undefined, slot: number, present: boolean, venue?: readonly boolean[]) {
	if (!present || !driver) return false;
	// Venue is authoritative even when explicitly false. Solo reads each independent
	// driver's simulation timer, never guesses from speed, distance or the blue car.
	return venue ? venue[slot] === true : "turbo" in driver && typeof driver.turbo === "number" && driver.turbo > 0;
}

// Attack/release is purely optical. Simulation and particle spawning still use the
// raw timer. Presentation resets on car removal, replay seek, or a tab suspension.
export function jetEnvelope() {
	let strength = 0, last = Number.NaN;
	return (on: boolean, time: number, present: boolean) => {
		const dt = time - last;
		last = time;
		if (!present) strength = 0;
		else if (!Number.isFinite(dt) || dt < 0 || dt > .55) strength = +on;
		else {
			strength += (+on-strength)*(-Math.expm1(-dt/(on?.040:.095)));
			if (strength < .007) strength = 0;
			if (strength > .999) strength = 1;
		}
		return strength;
	};
}

export function nitroAir(speed: number, nitro: boolean) {
	const fraction = T.MathUtils.clamp((speed-13)/30,0,1);
	return { wind: .010 + .045*fraction*fraction + (nitro ? .025 : 0),
		induction: nitro ? .113 : .006, pitch: nitro ? 1.055 : 1 };
}
