import * as T from "three";

// References rather than cloned uniforms: all wheel batches on one car share one pose.
export function coupeInputs() {
	return {
		wheelAngle: new T.Vector2(),
		contacts: new T.Vector4(),
		chassis: new T.Matrix3(),
		attitude: new T.Vector4(),
		lamps: [new T.Vector3(), new T.Vector3()],
	};
}
type Inputs = ReturnType<typeof coupeInputs>;
export function wheelMaterial(original: T.Material, input: Inputs) {
	const m = original.clone();
	const caliper = /caliper/i.test(original.name);
	m.onBeforeCompile = (shader) => {
		shader.uniforms.uRushSprung = { value: input.chassis };
		shader.uniforms.uRushAttitude = { value: input.attitude };
		shader.uniforms.uRushWheel = { value: input.wheelAngle };
		shader.uniforms.uRushContact = { value: input.contacts };
		shader.vertexShader = shader.vertexShader
			.replace(
				"#include <common>",
				`#include <common>
		attribute float rushWheel; uniform mat3 uRushSprung; uniform vec4 uRushAttitude; uniform vec2 uRushWheel; uniform vec4 uRushContact;`,
			)
			.replace(
				"#include <beginnormal_vertex>",
				`#include <beginnormal_vertex>
		mat3 axle=uRushSprung; vec3 hub=vec3(0.); float travel=uRushAttitude.z;
		if(rushWheel>.5){
		bool front=position.z<0.;bool left=position.x<0.;
		hub=vec3(left?-.805:.805,.3108,front?-1.4:1.442);
		travel=front?(left?uRushContact.x:uRushContact.y):(left?uRushContact.z:uRushContact.w);
		float spin=${caliper ? "0.0" : "uRushWheel.x"},steer=front?uRushWheel.y:0.;
		float c=cos(spin),s=sin(spin),cy=cos(steer),sy=sin(steer);
		axle=mat3(cy,0.,-sy, sy*s,c,cy*s, sy*c,-s,cy*c);
		}
		objectNormal=axle*objectNormal;`,
			)
			.replace(
				"#include <begin_vertex>",
				`#include <begin_vertex>
		transformed=hub+axle*(position-hub)+vec3(0.,travel,0.);`,
			);
	};
	m.customProgramCacheKey = () =>
		caliper ? "almaty-caliper-v8" : "almaty-wheel-v8";
	return m;
}

// Analytic direct specular from the actual two closest street luminaires. Uses existing
// car pass and environment lighting, not a mirrored scene, cubecamera or transmission pass.
export function lampSpecular(
	m: T.MeshPhysicalMaterial | T.MeshStandardMaterial,
	input: Inputs,
) {
	const original = m.onBeforeCompile.bind(m);
	const key = m.customProgramCacheKey();
	m.onBeforeCompile = (shader, renderer) => {
		original(shader, renderer);
		shader.uniforms.uRushLamps = { value: input.lamps };
		shader.vertexShader = shader.vertexShader
			.replace("#include <common>", "#include <common>\nvarying vec3 vRushWP;")
			.replace(
				"#include <project_vertex>",
				"#include <project_vertex>\nvRushWP=(modelMatrix*vec4(transformed,1.)).xyz;",
			);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				"#include <common>",
				"#include <common>\nuniform vec3 uRushLamps[2]; varying vec3 vRushWP;",
			)
			.replace(
				"#include <lights_fragment_end>",
				`#include <lights_fragment_end>
			vec3 wN=inverseTransformDirection(normal,viewMatrix);
			vec3 wV=normalize(cameraPosition-vRushWP);
			for(int j=0;j<2;j++){
				vec3 lightDelta=uRushLamps[j]-vRushWP;float d2=max(dot(lightDelta,lightDelta),1.);
				vec3 l=lightDelta*inversesqrt(d2);
				float nh=max(0.,dot(wN,normalize(l+wV)));
				float ndl=max(0.,dot(wN,l));
				reflectedLight.directSpecular+=vec3(1.,.69,.42)*(1.28*pow(nh,108.)+.35*pow(nh,28.)+.09*pow(nh,8.))*ndl*(100./(d2+4.));
			}`,
			);
	};
	m.customProgramCacheKey = () => `${key}-street-spec-v8`;
}

// Engine cores stay bolted to the sprung exhausts. The dim road spill uses the
// same draw but remains on the unsprung deck plane, even under heavy acceleration.
export function exhaustOptics(material: T.MeshBasicMaterial, input: Inputs, team: number) {
	// Length, shock-cell count and spread distinguish the four existing team tints.
	const signature = [
		new T.Vector3(1.12, 31, .94), new T.Vector3(1.02, 23, 1.08),
		new T.Vector3(.94, 26, 1.15), new T.Vector3(1.06, 35, 1.01),
	][team];
	material.onBeforeCompile = (shader) => {
		shader.uniforms.uRushAttitude = { value: input.attitude };
		shader.uniforms.uJetShape = { value: signature };
		shader.vertexShader = shader.vertexShader
			.replace(
				"#include <common>",
				"#include <common>\nuniform vec4 uRushAttitude; uniform vec3 uJetShape;",
			)
			.replace(
				"#include <begin_vertex>",
				`#include <begin_vertex>
		transformed.z += max(0.,position.z-2.18)*(uJetShape.x-1.);
		transformed.x += sign(position.x)*max(0.,position.z-2.18)*.12*(uJetShape.z-1.);
		if(color.r>.25){
			float c=cos(uRushAttitude.y),s=sin(uRushAttitude.y);
			transformed.xy=mat2(c,s,-s,c)*transformed.xy;
			c=cos(uRushAttitude.x); s=sin(uRushAttitude.x);
			transformed.yz=mat2(c,s,-s,c)*transformed.yz;
			transformed.y+=uRushAttitude.z;
		}
		`,
			);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				"#include <common>",
				"#include <common>\nuniform vec4 uRushAttitude; uniform vec3 uJetShape;",
			)
			.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
		float axis=abs(vMapUv.x*2.-1.), plume=vMapUv.y;
		float phase=uRushAttitude.w;
		float bands=.80+.20*cos(plume*uJetShape.y-phase);
		float hot=(1.-smoothstep(.04,.59,axis))*(1.-smoothstep(.03,.61,plume))*bands;
		if(vColor.r>.25){
			vec3 teamCore=mix(normalize(diffuse),vec3(.88,.99,1.),.64);
			diffuseColor.rgb=mix(diffuseColor.rgb,teamCore,hot*.90);
			diffuseColor.a*=.90+.10*bands;
		}else{
			// The recovered plume is sharp on exhaust but dry asphalt returns a
			// broad, broken, grazing lobe, not another image of a flame.
			float wash=pow(1.-min(axis*axis,1.),3.)*pow(1.-plume,1.65)*smoothstep(0.,.085,plume);
			float grain=.88+.12*cos(52.*vMapUv.x+11.*plume)*cos(18.*plume);
			diffuseColor.rgb=diffuse;
			diffuseColor.a=(.22*diffuseColor.a+.32*wash*grain)*opacity;
		}
		`,
			);
	};
}
