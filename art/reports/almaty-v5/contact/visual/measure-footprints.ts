// Compile from this report inside the pinned source checkout; run with <gltf> <tape directory>.
// Ignores suspension/wheel animation; these are XZ distances between convex envelopes of the real near LOD, not visible-pixel distances.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {Object3D,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {coupeBatches} from '../../../../../apps/web/src/rush-cars';
import {sampleCircuit} from '../../../../../apps/web/src/rush-circuit';
type Pt=[number,number];
const cross=(a:Pt,b:Pt,c:Pt)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function hull(points:Pt[]){const p=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);function half(s:Pt[]){const a:Pt[]=[];for(const q of s){while(a.length>=2&&cross(a[a.length-2],a[a.length-1],q)<=0)a.pop();a.push(q)}return a.slice(0,-1)}return half(p).concat(half(p.reverse()))}
const dot=(p:Pt,x:number,y:number)=>p[0]*x+p[1]*y;
function gap(a:Pt[],b:Pt[]){let separated=false,minimum=Infinity;
 for(const [p,q] of [[a,b],[b,a]])for(let i=0;i<p.length;i++){
  const u=p[i],v=p[(i+1)%p.length],dx=v[0]-u[0],dy=v[1]-u[1],pp=p.map(k=>dot(k,-dy,dx)),qq=q.map(k=>dot(k,-dy,dx));
  if(Math.max(...pp)<Math.min(...qq)||Math.max(...qq)<Math.min(...pp))separated=true;
  for(const k of q){const t=Math.min(1,Math.max(0,((k[0]-u[0])*dx+(k[1]-u[1])*dy)/(dx*dx+dy*dy)));minimum=Math.min(minimum,Math.hypot(k[0]-u[0]-t*dx,k[1]-u[1]-t*dy))}
 }return separated?minimum:0}
const buf=readFileSync(process.argv[2]),{scene}=await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),'');
const shapes=['gt','red','yellow','green'] as const;
const models=shapes.map(s=>{const parts=coupeBatches(scene,true,s,false);
 const points=parts.flatMap(p=>{const a=p.geometry.getAttribute('position');return Array.from({length:a.count},(_,i)=>new Vector3(a.getX(i),a.getY(i),a.getZ(i)))});
 if(points.length<1000)throw Error('missing production batches');return points;});
const report={method:'XZ convex-hull gap of final near-LOD GLB vertices at first post-solver snapshot per contact. Uses production spline positions and rotation; excludes suspension pitch/roll, wheel shader deformation and GT rear lamp applique. Convex envelope can bridge concave gaps.',nativeWidths:models.map((pts,i)=>({slot:i,width:Math.max(...pts.map(p=>p.x))-Math.min(...pts.map(p=>p.x)),length:Math.max(...pts.map(p=>p.z))-Math.min(...pts.map(p=>p.z))})),pairs:[] as object[]};
for(const mode of ['side','rear','pack']){const tape=JSON.parse(readFileSync(join(process.argv[3],mode+'.json'),'utf8'));const seen=new Set<string>();
 for(const s of tape.frames)for(const [i,c] of s.cars.entries()){const e=c.lastContact;if(!e||e.otherSlot==null||seen.has(e.id))continue;seen.add(e.id);
  const outline=(slot:number,box=false)=>{const a=s.cars[slot],t=new Vector3(),o=new Object3D();sampleCircuit(a.distance,a.x*4.3,o.position,t);o.rotation.set(Math.asin(Math.max(-1,Math.min(1,t.y))),Math.atan2(-t.x,-t.z),0);o.rotateY(-a.bodyYaw);o.updateMatrix();
   const points=box?[-1.125,1.125].flatMap(x=>[-2.25,2.25].map(z=>new Vector3(x,0,z))):models[slot];
   return hull(points.map(v=>{const p=v.clone().applyMatrix4(o.matrix);return [p.x,p.z]}));};
  report.pairs.push({mode,id:e.id,seconds:e.seconds,kind:e.kind,pair:[i,e.otherSlot],envelopeGapM:+gap(outline(i),outline(e.otherSlot)).toFixed(3),postSolverBoxGapM:+gap(outline(i,true),outline(e.otherSlot,true)).toFixed(3)});
 }}
console.log(JSON.stringify(report,null,2));
