import * as T from "three";
import { exhaustTints } from "./rush-neon";

// Wake knots are recorded in track/world space rather than parented to a speeding car.
// A banked, turning rear axle leaves its actual path behind instead of a straight cone.
const knots = 13, interval = .024, life = .28;
export function createNitroWake(scene: T.Scene) {
	const fleet = Array.from({length:4},()=>({ head: 0, count: 0, last: -Infinity,
		a: Array.from({length:knots},()=>({time:-Infinity,p:new T.Vector3(),q:new T.Vector3(),right:new T.Vector3()})) }));
	const max = 4*2*(knots-1)*4;
	const positions = new T.Float32BufferAttribute(new Float32Array(max*3),3).setUsage(T.DynamicDrawUsage);
	const colors = new T.Float32BufferAttribute(new Float32Array(max*3),3).setUsage(T.DynamicDrawUsage);
	const edge = new T.Float32BufferAttribute(new Float32Array(max),1);
	const indices = [];
	for(let j=0;j<max;j+=4) {
		indices.push(j,j+1,j+2,j+2,j+1,j+3);
		for(let k=0;k<4;k++)edge.setX(j+k,k%2?1:-1);
	}
	const geometry=new T.BufferGeometry();
	geometry.setAttribute("position",positions);
	geometry.setAttribute("color",colors);
	geometry.setAttribute("rushEdge",edge);
	geometry.setIndex(indices);
	const material=new T.MeshBasicMaterial({color:0xffffff,vertexColors:true,transparent:true,blending:T.AdditiveBlending,
		side:T.DoubleSide,forceSinglePass:true,depthWrite:false,toneMapped:false});
	material.onBeforeCompile=shader=>{
		shader.vertexShader=shader.vertexShader.replace("#include <common>","#include <common>\nattribute float rushEdge; varying float vWakeEdge;")
			.replace("#include <begin_vertex>","#include <begin_vertex>\nvWakeEdge=rushEdge;");
		shader.fragmentShader=shader.fragmentShader.replace("#include <common>","#include <common>\nvarying float vWakeEdge;")
			.replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.a*=(1.-smoothstep(.08,1.,abs(vWakeEdge)))*.45;");
	};
	const mesh = new T.Mesh(geometry,material);
	mesh.name="Almaty world-space nitro wakes";
	mesh.visible=false; mesh.frustumCulled=false;scene.add(mesh);
	let cursor=0;
	return {
		begin() {cursor=0;},
		car(slot:number,time:number,on:boolean,axle:T.Object3D,visible=true) {
			const f=fleet[slot];
			if(!visible || time<f.last || time-f.last>life) {f.head=0; f.count=0; f.last=-Infinity;}
			if(!visible)return;
			if(on && time-f.last>=interval) {
				const k=f.a[f.head];
				k.p.set(-.38,.33,2.48).applyQuaternion(axle.quaternion).add(axle.position);
				k.q.set(.38,.33,2.48).applyQuaternion(axle.quaternion).add(axle.position);
				k.right.set(1,0,0).applyQuaternion(axle.quaternion);
				k.time=f.last=time; f.count=Math.min(knots,f.count+1);f.head=(f.head+1)%knots;
			}
			const tint=exhaustTints[slot];
			for(let n=1;n<f.count;n++){
				const near=f.a[(f.head-n+knots)%knots],far=f.a[(f.head-n-1+knots)%knots];
				if(time-far.time>life || near.p.distanceToSquared(far.p)>6.5*6.5)break;
				const segment = (right:boolean)=>{
					for(let end=0;end<2;end++){
						const sample=end?far:near, pos=right?sample.q:sample.p;
						const age=(time-sample.time)/life;
						// Near the nozzle the mantle already supplies the intense light.
						const power=(1-age)**1.8*(.21+.70*T.MathUtils.smoothstep(age,0,.23));
						const w=.073+.14*age, h=.16*age;
						for(let edge=-1;edge<=1;edge+=2) {
							positions.setXYZ(cursor,pos.x+sample.right.x*w*edge,pos.y+sample.right.y*w*edge+h,pos.z+sample.right.z*w*edge);
							colors.setXYZ(cursor,tint.r*power,tint.g*power,tint.b*power);cursor++;
						}
					}
				};
				segment(false);segment(true);
			}
		},
		end() {
			mesh.visible=cursor>0;
			geometry.setDrawRange(0,cursor/4*6);
			if(cursor){positions.clearUpdateRanges();positions.addUpdateRange(0,cursor*3);colors.clearUpdateRanges();colors.addUpdateRange(0,cursor*3);
				positions.needsUpdate=true;colors.needsUpdate=true;}
			return cursor/4;
		},
		dispose(){mesh.removeFromParent();geometry.dispose();material.dispose();},
	};
}
