// CPU-only microbench of four car wake updates; no GL context or FPS inference.
import { Group, Scene } from "three";
import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";
import { createNitroWake } from "../src/rush-nitro-wake";
import { plumeGeometry } from "../src/rush-nitro";
const scene=new Scene(), wake=createNitroWake(scene), cars=Array.from({length:4},()=>new Group());
const samples:number[]=[];let maxSegments=0;
for(let i=0;i<16000;i++){
 const t=i/60;for(let j=0;j<4;j++){const p=cars[j];p.position.set(j*2+Math.sin(t)*1.5, .12, -t*30);p.rotation.y=.045*Math.cos(t);}
 const start=performance.now();wake.begin();for(let j=0;j<4;j++)wake.car(j,t,true,cars[j]);const n=wake.end();
 const stop=performance.now();if(i>=1000)samples.push((stop-start)*1000);maxSegments=Math.max(maxSegments,n);
}
samples.sort((a,b)=>a-b);
const geometry=plumeGeometry();
const summary={scope:"4 simultaneously active cars. Node CPU wake-mesh updates, 1000 warmup/15000 samples. No browser/GPU/texture cost or FPS implied.",
 samples:samples.length,p50us:samples[Math.floor(samples.length*.50)],p95us:samples[Math.floor(samples.length*.95)],p99us:samples[Math.floor(samples.length*.99)],
 submittedWakeTrianglesPeak:maxSegments*2,maxWakeDraws:1,plumeIndexedTrianglesPerActiveCar:(geometry.index?.count??0)/3,extraPerCarJetDrawsVsV5:0};
wake.dispose();geometry.dispose();
writeFileSync(process.env.OUT??"art/reports/almaty-v6/nitro/cpu.json",JSON.stringify(summary,null,2)+"\n");console.log(JSON.stringify(summary));
