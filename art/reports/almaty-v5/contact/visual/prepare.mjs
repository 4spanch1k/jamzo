// Run on an extracted disposable COPY of the f0b36b2 portable distribution, not production.
import {readFileSync,writeFileSync,readdirSync,copyFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]), web=join(root,'apps/web/dist'), assets=join(web,'assets');
const asset=n=>readdirSync(assets).find(s=>s.startsWith(n)&&s.endsWith('.js'));
const index=asset('index-'), venue=asset('almaty-rush-'), desk=asset('rush-race-desk-');
if(index!=='index-D0pa0cZI.js'||venue!=='almaty-rush-BOiRhEEy.js'||desk!=='rush-race-desk-Dx0QMXsL.js')throw Error('Expected the pinned f0b36b2 production assets.');
// The bundles have closure-private bindings; expose references, not a copy of the renderer or transforms.
function expose(p,code){const s=readFileSync(p,'utf8'); if(!s.includes(code))writeFileSync(p,s+'\n'+code);}
expose(join(assets,index),'export { _ as captureRootApi, E as captureJsx };');
expose(join(assets,venue),'export { S as captureProject };');
const server=readFileSync(join(root,'apps/server/dist/index.js'),'utf8'), start='// src/index.ts\nvar raceGame =';
if(!server.includes(start))throw Error('Expected actual production authority bundle');
const game=join(root,'apps/server/dist/capture-authority.mjs');
writeFileSync(game,server.slice(0,server.indexOf(start))+'\nexport {almatyRush,almatyTeams};\n');
const {almatyRush,almatyTeams:teams}=await import(pathToFileURL(game));
for(const mode of ['side','rear','pack','jets']){
 const room=almatyRush.create(teams.map(team=>({id:team,team})),0);
 let zero=0;while(room.view().state.countdown>0)room.tick(zero+=10);
 const inputLog=[], frames=[], contacts=new Map();
 const send=(team,input,ms)=>{const err=room.input(team,input,zero+ms);if(err)throw Error(err);inputLog.push({team,input,ms});};
 for(let frame=0;frame<=132;frame++){
  const ms=frame*1000/60;
  if(frame===6)for(const team of mode==='jets'?teams:mode==='pack'?['yellow','green']:mode==='rear'?['yellow']:[])send(team,{type:'boost'},ms);
  if(mode==='side'&&frame===12)for(const [i,team] of ['blue','red'].entries())send(team,{type:'steer',direction:i?-1:1},ms);
  if(mode==='pack'&&frame===36)for(const [i,team] of teams.entries())send(team,{type:'steer',direction:i%2?-1:1},ms);
  room.tick(zero+ms);const state=room.view().state;frames.push(structuredClone(state));
  for(const car of state.cars)if(car.lastContact&&!contacts.has(car.lastContact.id))contacts.set(car.lastContact.id,car.lastContact);
 }
 writeFileSync(join(web,mode+'.json'),JSON.stringify({inputLog,contacts:[...contacts.values()],frames}));
 console.log(mode,[...contacts.values()].slice(0,8).map(c=>[c.id,c.kind,c.nitro]));
}
const css=readdirSync(assets).filter(f=>f.endsWith('.css')).map(f=>'<link rel="stylesheet" href="/assets/'+f+'">').join('');
const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+css+
'<style>html,body,#proof{margin:0!important;padding:0!important;width:100vw;height:100vh;overflow:hidden}.rush-circuit{position:absolute;inset:0}</style><div id="proof"></div><script type="module" src="/contact-proof.js"></script>';
writeFileSync(join(web,'contact-proof.html'),html);
writeFileSync(join(web,'contact-proof.js'),`
import {captureRootApi,captureJsx} from '/assets/${index}';
import {captureProject} from '/assets/${venue}';
import {n as Circuit} from '/assets/${desk}';
const q=new URLSearchParams(location.search), mode=q.get('mode')||'pack',focus=Number(q.get('focus')||2);
const tape=await (await fetch('/'+mode+'.json')).json(), root=captureRootApi.createRoot(document.querySelector('#proof'));
const fail=reason=>{if(reason)window.contactError='WebGL scene creation failed';};
window.showContactFrame=i=>{
 const s=tape.frames[i],v=captureProject(s),slots=s.cars;
 root.render(captureJsx.jsx(Circuit,{race:v,onFailed:fail,failed:false,focusSlot:focus,focusPickups:slots[focus].collected,contactStates:slots,
   boosting:slots.map(c=>c.turbo>0),present:slots.map(c=>c.status==='racing'),label:'Almaty Rush',unavailable:'WebGL unavailable'}));
 return {frame:i,ms:s.elapsedMs,distance:slots.map(c=>c.distance),turbo:slots.map(c=>c.turbo),contact:slots.map(c=>c.lastContact?.id??null)};
};
window.showContactFrame(0);
`);

