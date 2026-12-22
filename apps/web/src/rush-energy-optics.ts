import * as T from "three";
import { lapLength, pads, pickups } from "../../../games/almaty-rush/src/race";

type Place = (
	object: T.Object3D,
	metre: number,
	lateral: number,
	height: number,
) => void;

// These five anchored practicals need no point lights, bloom pass or scene-color
// reads. Sample the sloping road at the actual lane centres, not a flat XZ plane.
export function addEnergyOptics(
	scene: T.Scene,
	place: Place,
	roadNormal: T.Texture | null,
) {
	const objects = [
		...pickups.filter((p) => p.distance < lapLength),
		...pads.filter((p) => p.distance < lapLength),
	];
	const pickupCount = pickups.filter((p) => p.distance < lapLength).length;
	const anchor = new T.Object3D();
	const pos: number[] = [],
		uv: number[] = [],
		tags: number[] = [],
		roadUvs: number[] = [],
		indices: number[] = [];
	function strip(
		id: number,
		kind: number,
		width: number,
		length: number,
		rows: number,
	) {
		const source = objects[id];
		const first = pos.length / 3;
		for (let row = 0; row <= rows; row++) {
			const v = row / rows;
			for (const u of [0, 1]) {
				const meter =
					source.distance + (v - 0.5) * length - (kind === 2 ? 0.15 : 0);
				const lateral = source.lane * 4.3 + (u - 0.5) * width;
				place(anchor, meter, lateral, kind === 0 ? 1.16 : 0.05);
				roadUvs.push((lateral + 7.2) / 5, meter / 5);
				pos.push(anchor.position.x, anchor.position.y, anchor.position.z);
				uv.push(u, v);
				tags.push(kind, id);
			}
			if (row < rows) {
				const i = first + row * 2;
				indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
			}
		}
	}
	for (let i = 0; i < objects.length; i++) {
		if (i < pickupCount) {
			strip(i, 0, 0, 0, 1); // haze surrounding the rotating crystal
			strip(i, 1, 3.8, 4.6, 4); // violet pool on the actual deck
		} else strip(i, 2, 6.2, 8.2, 8); // cyan light outside the metal plate
	}
	const geometry = new T.BufferGeometry();
	geometry.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
	geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
	geometry.setAttribute("tag", new T.Float32BufferAttribute(tags, 2));
	geometry.setAttribute("roadUv", new T.Float32BufferAttribute(roadUvs, 2));
	geometry.setIndex(indices);
	const intensity = new Float32Array(objects.length).fill(1);
	const bob = new Float32Array(pickupCount);
	const material = new T.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: T.AdditiveBlending,
		side: T.DoubleSide,
		forceSinglePass: true,
		toneMapped: false,
		defines: roadNormal ? { HAS_ASPHALT_NORMAL: 1 } : {},
		uniforms: {
			asphaltNormal: { value: roadNormal },
			energy: { value: intensity },
			crystalY: { value: bob },
		},
		vertexShader: `
			attribute vec2 tag,roadUv; varying vec2 deckUv;
			uniform float energy[${objects.length}]; uniform float crystalY[${pickupCount}];
			varying vec2 p; varying float mode; varying float power; varying float beat;
			void main() {
				p=uv*2.-1.;deckUv=roadUv;mode=tag.x;power=energy[int(tag.y)];beat=mode<1.5 ? crystalY[min(int(tag.y),${pickupCount-1})] / .12 : 0.;
				if(power<.001){gl_Position=vec4(2.,2.,2.,1.); return;}
				vec3 wp=position;
				if(mode<.5) wp.y+=crystalY[int(tag.y)];
				vec4 eye=modelViewMatrix*vec4(wp,1.);
				if(mode<.5) eye.xy+=p*1.75;
				gl_Position=projectionMatrix*eye;
			}`,
		fragmentShader: `
			uniform sampler2D asphaltNormal; varying vec2 deckUv;
			varying vec2 p; varying float mode; varying float power; varying float beat;
			void main(){
				vec3 tint=vec3(.73,.17,1.); float strength;
				float r=dot(p,p);
				if(mode<.5){
					// A compressed bright core and soft aerial falloff, depth-tested
					// against the opaque cube, cars, uprights and other shields.
					float halo=1.-smoothstep(.65,1.,r);
					float flare=exp(-abs(p.y)*38.-abs(p.x)*2.8);
					float facet=exp(-abs(abs(p.x)+abs(p.y)-.65)*16.);
					strength=(.54*exp(-4.6*r)+.31*flare+.10*facet)*halo*(1.+.14*beat);
					tint=mix(tint,vec3(1.,.72,1.),flare);
				} else if(mode<1.5) {
					float annulus=exp(-abs(r-(.32+.055*beat))*18.);
					strength=(.37*exp(-2.9*r)+.12*annulus)*(1.-smoothstep(.69,1.,r));
				} else {
					// Light from the perimeter of the actual 3.5 x 5.2 m plate.
					vec2 d=abs(p)*vec2(3.1,4.1)-vec2(1.75,2.6);
					float s=length(max(d,0.))+min(max(d.x,d.y),0.);
					strength=(.49*exp(-max(0.,s)*2.1)+.37*exp(-abs(s)*10.))*smoothstep(-.11,.04,s)
						*(1.-smoothstep(.87,1.,max(abs(p.x),abs(p.y))));
					tint=mix(vec3(.025,.42,1.),vec3(.32,.94,1.),exp(-abs(s)*4.));
				}
				#ifdef HAS_ASPHALT_NORMAL
					// Reuse the physical road's normal tile and mip filtering. Only
					// illuminated ground fragments pay this fetch, not the road pass.
					if(mode>.5) {
						vec2 grain=texture2D(asphaltNormal,deckUv).rg*2.-1.;
						strength*=clamp(.92+dot(grain,vec2(.95,-.68)),.58,1.24);
					}
				#endif
				gl_FragColor=vec4(tint,strength*power);
				#include <colorspace_fragment>
			}`,
	});
	const mesh = new T.Mesh(geometry, material);
	mesh.name = "Almaty race energy spill";
	scene.add(mesh);
	return {
		pickup(id: number, visible: boolean, height: number) {
			intensity[id] = Number(visible);
			bob[id] = height;
		},
		pad(id: number, pulse: number) {
			intensity[pickupCount + id] = 0.8 + 0.65 * pulse;
		},
	};
}
