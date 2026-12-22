// node --import tsx scripts/gameplay/profile-almaty-contact.cjs [/absolute/path/to/optional/npm-install]
// Optional comparison: npm install --prefix /tmp/planck-trial --no-save --ignore-scripts planck@1.5.1 sat@0.9.0
const {performance}=require("node:perf_hooks"),path=require("node:path"),{gzipSync}=require("node:zlib");
const {startRace,steer,tickFleet,boost}=require("../../games/almaty-rush/src/race.ts");
function sample(action,iterations,rounds,unit){
 action(2000);const timings=[];let checksum;
 for(let i=0;i<rounds;i++){
  const start=performance.now();checksum=action(iterations);timings.push(1000*(performance.now()-start)/iterations);
 }
 const sorted=timings.toSorted((a,b)=>a-b);
 return {unit,iterationsPerTrial:iterations,trials:timings.map(x=>+x.toFixed(3)),median:+sorted[Math.floor(rounds/2)].toFixed(3),checksum};
}
// Identical replays each sample: four authoritative cars, contact, barriers, steering and nitro.
// Each tick includes the existing game logic, not just collision detection.
function fleet(n){
 let cars=[],count=0,last=[];for(let i=0;i<n;i++){
  const t=i%2000;
  if(!t){ cars=[0,1,2,3].map((_,k)=>Object.assign(startRace(),{distance:200+(k===3?-4.6:0),velocity:[37,28,29,43][k],lane:[-1,0,1,0][k],x:[-1,0,1,0][k],rivals:[]}));last=[];boost(cars[3]); }
  if(t===1){steer(cars[0],1);steer(cars[2],-1);}
  if(t%130===66) steer(cars[t%4],t%2?-1:1);
  tickFleet(cars);
  cars.forEach((car,k)=>{if(car.lastContact&&last[k]!==car.lastContact.id){count++;last[k]=car.lastContact.id;}});
 }
 return count;
}
const report={node:process.version, simulationTick:sample(fleet,12000,5,"microseconds / 4-car CPU tick")};
const trial=process.argv[2];
if(trial){
 const root=path.resolve(trial);
 const planck=require(require.resolve("planck",{paths:[root]})),SAT=require("sat"),esbuild=require("esbuild");
 const poly=()=>new SAT.Polygon(new SAT.Vector(),[[-1.125,-2.25],[1.125,-2.25],[1.125,2.25],[-1.125,2.25]].map(p=>new SAT.Vector(...p)));
 const a=poly(),b=poly(),r=new SAT.Response();
 const box=new planck.Box(1.125,2.25),ma=new planck.Manifold(),pa=new planck.Transform(),pb=new planck.Transform();
 function sat(n){let count=0;for(let i=0;i<n;i++){b.pos.x=i%2?1.8:3.3;b.pos.y=((i%100)-50)/100;b.setAngle(Math.sin(i*.01)*.2);r.clear();if(SAT.testPolygonPolygon(a,b,r))count++;}return count;}
 function pl(n){let count=0;for(let i=0;i<n;i++){pb.p.set(i%2?1.8:3.3,((i%100)-50)/100);pb.q.setAngle(Math.sin(i*.01)*.2);planck.CollidePolygons(ma,box,pa,box,pb);if(ma.pointCount)count++;}return count;}
 function bytes(code){
  const out=esbuild.buildSync({stdin:{contents:code,resolveDir:root},format:"esm",bundle:true,platform:"browser",minify:true,write:false,legalComments:"none"}).outputFiles[0].contents;
  return {raw:out.byteLength,gzip:gzipSync(out).byteLength};
 }
 report.matchedBoxManifolds={sat:sample(sat,60000,5,"microseconds / narrow-phase query"),planck:sample(pl,60000,5,"microseconds / narrow-phase query")};
 report.isolatedProductionBundles={sat:bytes('export { default as SAT } from "sat";'),planckNarrowPhase:bytes('export { CollidePolygons, Manifold, Box, Transform } from "planck";'),planckWorld:bytes('export { World, Vec2, Box } from "planck";')};
}
console.log(JSON.stringify(report,null,2));
