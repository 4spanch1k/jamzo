// node --import tsx scripts/gameplay/bake-almaty-contact-road.cjs
// Bake the actual client centreline; authoritative collision does not need Three.
const fs=require("node:fs"),path=require("node:path");
const {sampleCircuit}=require("../../apps/web/src/rush-circuit.ts");
const {routeLength}=require("../../games/almaty-rush/src/route.ts");
const {Vector3}=require(require.resolve("three",{paths:[path.resolve("apps/web")]}));
const samples=Math.ceil(routeLength/2), p=new Vector3(), t=new Vector3(), values=[];
for(let i=0;i<samples;i++){
 sampleCircuit(i*routeLength/samples,0,p,t);
 values.push([Math.round(p.x*1000),Math.round(p.z*1000),Math.round(t.x*10000),Math.round(t.z*10000)].join(","));
}
const rows=[];for(let i=0;i<samples;i+=8) rows.push(values.slice(i,i+8).join(","));
fs.writeFileSync("games/almaty-rush/src/contact-road-bake.ts","// Generated from rush-circuit.ts. x,z: mm; horizontal tangent: 1e-4.\nexport const samples = new Int32Array([\n"+rows.join(",\n")+",\n]);\n");
