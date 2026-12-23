import * as T from "three";

// References rather than cloned uniforms: all wheel batches on one car share one pose.
export function coupeInputs() {
	return {
		wheelAngle: new T.Vector2(),
		jet: new T.Vector2(),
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
				reflectedLight.directSpecular+=vec3(1.,.69,.42)*(1.32*pow(nh,104.)+.29*pow(nh,17.))*ndl*(100./(d2+4.));
			}`,
			);
	};
	m.customProgramCacheKey = () => `${key}-street-spec-v8`;
}

// Shock diamonds, translucent mantle and road wash all use the same batch. The
// texture modulates colour and density; it is never a billboard standing in for the jet.
export function exhaustOptics(material: T.MeshBasicMaterial, input: Inputs, team: number) {
	const style = [new T.Vector2(1.07,23),new T.Vector2(.99,28),new T.Vector2(.95,21),new T.Vector2(1.02,25)][team];
	material.onBeforeCompile = shader => {
		shader.uniforms.uRushAttitude = { value: input.attitude };
		shader.uniforms.uJetState = { value: input.jet };
		shader.uniforms.uJetStyle = { value: style };
		const uniforms = "uniform vec4 uRushAttitude; uniform vec2 uJetState,uJetStyle; varying float jetLayer;";
		shader.vertexShader = shader.vertexShader.replace("#include <common>",`#include <common>\n${uniforms} attribute float rushJetLayer;`)
			.replace("#include <begin_vertex>",`#include <begin_vertex>
			jetLayer=rushJetLayer;
			float stretch=uJetStyle.x*(.52+.53*uJetState.x+.12*uJetState.y);
			transformed.z=2.18+(position.z-2.18)*stretch;
			if(jetLayer>.5){
				float c=cos(uRushAttitude.y),s=sin(uRushAttitude.y);
				transformed.xy=mat2(c,s,-s,c)*transformed.xy;
				c=cos(uRushAttitude.x);s=sin(uRushAttitude.x);
				transformed.yz=mat2(c,s,-s,c)*transformed.yz;
				transformed.y+=uRushAttitude.z;
			}`);
		shader.fragmentShader=shader.fragmentShader.replace("#include <common>",`#include <common>\n${uniforms}`)
			.replace("#include <map_fragment>",`
			float s=vMapUv.y, u=vMapUv.x;
			float band=.5+.5*cos(s*uJetStyle.y-uRushAttitude.w);
			float grain=texture2D(map,vec2(.5+.35*cos(6.283185*u),s)).a;
			if(jetLayer>1.5){
				float white=1.-smoothstep(.17,.52,s);
				diffuseColor.rgb=mix(diffuse,vec3(1.,.985,.955),.30+.70*white);
				diffuseColor.a=uJetState.x*(1.-smoothstep(.19,.52,s))*(.74+.26*band);
			}else if(jetLayer>.5){
				diffuseColor.rgb=mix(diffuse,vec3(1.),.15*(1.-s));
				diffuseColor.a=uJetState.x*(.17+.2*grain+.10*band)*(1.-smoothstep(.20,1.,s));
			}else{
				float x=abs(2.*u-1.);
				float wash=pow(max(0.,1.-x*x),3.)*(1.-smoothstep(.12,1.,s))*smoothstep(0.,.11,s);
				diffuseColor.a=uJetState.x*wash*(.32+.08*grain);
			}`);
	};
	material.customProgramCacheKey=()=>"rush-volume-jet-v6";
}
