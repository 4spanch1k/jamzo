// Deterministic diagnostic replay, deliberately separate from both real-time capture
// and the shipping game. Samples the normal model at 15 Hz; never a GPU benchmark.
import { defineConfig, mergeConfig, type Plugin } from "vite";
import normal from "./vite.config";
function one(s: string, a: string, b: string) {
	if (s.split(a).length !== 2)
		throw Error("Review drift inspection anchor: " + a);
	return s.replace(a, b);
}
const qa: Plugin = {
	name: "drift-model-inspection",
	enforce: "pre",
	transform(code, id) {
		if (!id.split("?")[0].endsWith("/src/rush-scene.tsx")) return;
		code = one(
			code,
			"const baseRatio = Math.min(devicePixelRatio, 1.6);",
			"const baseRatio = 1;",
		);
		code = one(
			code,
			"const sampleQuality = renderQuality(baseRatio);",
			"const sampleQuality = (_:number):number|undefined=>undefined;",
		);
		code = one(
			code,
			"gl.setSize(rect.width, rect.height, false);",
			"gl.setSize(640,360,false);",
		);
		code = one(
			code,
			"camera.aspect = rect.width / rect.height;",
			"camera.aspect = 640/360;",
		);
		code = one(
			code,
			"function render(now: number) {",
			`
 const entry=startDriftModel(); entry.distance=315; entry.velocity=30; for(const rv of entry.rivals){rv.distance+=325;rv.velocity=30;}
 const inspectFrames=[];const inspectOn=new URLSearchParams(location.search).get("drift")!=="off";if(!inspectOn)entry.drift=undefined;
 let turned=false;
 for(let n=0;n<=300;n++){
  if(!turned && entry.distance>=320){turnDriftModel(entry,-1);turned=true;}
  if(n%4===0)inspectFrames.push(structuredClone(entry));
  tickDriftModel(entry);
 }
 let requested=0,delivered=-1;
 (window as any).__driftRequest=(n:number)=>{requested=Math.max(0,Math.min(inspectFrames.length-1,n));};
 function render(now:number){`,
		);
		code = one(
			code,
			"const r = liveRace?.current ?? live.current;",
			"const r=inspectFrames[requested];now=r.seconds*1000;",
		);
		code = one(
			code,
			"gl.render(scene, camera);",
			`gl.render(scene,camera);
  if(requested!==delivered){delivered=requested;
   const buf=gl.getDrawingBufferSize(new T.Vector2());
   (window as any).__driftInspect={idx:requested,total:inspectFrames.length,s:r.distance,t:r.seconds,active:!!r.drift?.active,rewards:r.drift?.rewards??0,slip:r.slipAngle,rack:r.steerAngle,buffer:[buf.x,buf.y],still:gl.domElement.toDataURL("image/jpeg",0.92)};
  }`,
		);
		return {
			code:
				'import {startRace as startDriftModel, steer as turnDriftModel, tick as tickDriftModel} from "../../../games/almaty-rush/src/race";\n' +
				code,
			map: null,
		};
	},
};
export default mergeConfig(normal, defineConfig({ plugins: [qa] }));
