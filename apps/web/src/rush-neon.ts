import * as T from "three";

// Linear-light tint is set once per car. The existing four contact decal draws
// carry this light; no point lights, extra projection draws or full-screen pass.
export const exhaustTints = [0x19acff, 0xff3749, 0xffca30, 0x4bed79].map(n => new T.Color(n));

export function neonContactPatch(map: T.Texture, slot: number) {
	const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
	const powered = { value: 0 };
	material.onBeforeCompile = shader => {
		shader.uniforms.rushSill = { value: exhaustTints[slot] };
		shader.uniforms.rushExhaust = powered;
		shader.fragmentShader = shader.fragmentShader
			.replace("#include <common>", "#include <common>\nuniform vec3 rushSill; uniform float rushExhaust;")
			.replace("#include <map_fragment>", `#include <map_fragment>
				vec2 q=vMapUv-.5;
				// UV -Y is behind the car on its road-aligned contact plane.
				float rail=abs(abs(q.x)-.282)*9.;
				float end=max(0.,abs(q.y)-.19)*7.;
				float sills=.23*exp(-rail*rail-end*end);
				vec2 tail=vec2((abs(q.x)-.12)*7.5,(q.y+.39)*7.);
				float spill=(.08+.49*rushExhaust)*exp(-dot(tail,tail));
				float edge=1.-smoothstep(.445,.495,max(abs(q.x),abs(q.y)));
				float f=(sills+spill)*edge;
				float a=f+diffuseColor.a*(1.-f);
				diffuseColor.rgb=(diffuseColor.rgb*diffuseColor.a*(1.-f)+rushSill*f)/max(.0001,a);
				diffuseColor.a=a;`);
	};
	return { material, powered };
}
