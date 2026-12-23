// Opt-in engineer view (?physics=1). It reads the HUD tick; it never advances the simulation.
import {contactHullMeters} from "../../../games/almaty-rush/src/contact";
import {contactGrip,laneWidth} from "../../../games/almaty-rush/src/vehicle-dynamics";
import {roadFrame,sampleRoadFrame} from "../../../games/almaty-rush/src/contact-road";
import type {Race} from "../../../games/almaty-rush/src/race";
import {useState} from "react";
import "./rush-physics-inspector.css";

const tints=["#45cfff","#ff6188","#ffcb53","#52e29d"];
const scale=4.6,mx=100,my=110;
const rf=(s:number,x:number)=>{const f=roadFrame();sampleRoadFrame(s,x,f);return f};
export function RushPhysicsInspector({race}:{race:Race}){
 const [focus,setFocus]=useState(0), fleet=[race,...race.rivals], car=fleet[focus]??race;
 const origin=rf(car.distance,car.x*laneWidth);
 // Project actual world points into subject's road tangent plane, not an unwrapped lane diagram.
 const chart=(x:number,z:number)=>{
   const dx=x-origin.x,dz=z-origin.z;
   return [mx+(-origin.tz*dx+origin.tx*dz)*scale,my-(origin.tx*dx+origin.tz*dz)*scale];
 };
 function arrow(x:number,y:number,tx:number,ty:number,color:string,name:string){
   const dx=tx-x,dy=ty-y,length=Math.hypot(dx,dy);if(length<.35)return null;
   const ax=dx/length,ay=dy/length,head=Math.min(4,length*.5);
   return <g fill={color} stroke={color}><title>{name}</title><path d={`M${x} ${y}L${tx} ${ty}`} strokeWidth="1.5"/><path d={`M${tx} ${ty}l${-ax*head-ay*head*.52} ${-ay*head+ax*head*.52}l${ay*head*1.04} ${-ax*head*1.04}z`}/></g>;
 }
 const grip=contactGrip(car.contactGripUntil,race.seconds), deg=180/Math.PI,contact=car.lastContact;
 return <aside className="rush-physics-inspector" aria-label="Live contact physics inspector">
 <header><b>CONTACT LAB</b><span>{race.seconds.toFixed(2)} s</span></header>
 <div className="rush-probe-picks">{fleet.map((_,i)=><button type="button" key={tints[i]} title={`Inspect car ${i+1}`} aria-pressed={i===focus} onClick={()=>setFocus(i)} style={{color:tints[i]}}>{i+1}</button>)}</div>
 <svg viewBox="0 0 200 164" role="img" aria-label="Road-plane collider outlines, mass centres, velocities and last contact impulses">
 <path d="M0 110H200 M100 0V164" stroke="#436078" strokeDasharray="2 5"/><text x="5" y="13">↑ travel</text>
 {fleet.map((d,i)=>{const r=rf(d.distance,d.x*laneWidth), [cx,cy]=chart(r.x,r.z);
   const world=(x:number,z:number)=>chart(r.x-r.tz*x+r.tx*z,r.z+r.tx*x+r.tz*z);
   const sn=Math.sin(d.bodyYaw),cs=Math.cos(d.bodyYaw);
   const polygon=contactHullMeters.map(([x,z])=>world(x*cs+z*sn,-x*sn+z*cs).join(",")).join(" ");
   const velocity=world(d.sideSpeed*laneWidth*.22,d.velocity*r.metric*.22);
   const c=d.lastContact;
   const age=c?race.seconds-(c.touchSeconds??c.seconds):Infinity;
   let glyph=null;
   // Event normal is expressed in *recipient track axes*, not vehicle yaw axes. Do not
   // anchor an old impulse to the moving body. Plot a short-lived mark at its own station.
   if(c&&age>=-.002&&age<.6){
      const eventFrame=rf(c.distance,c.x*laneWidth),[ex,ey]=chart(eventFrame.x,eventFrame.z);
      const j=c.normalImpulse??0,friction=c.tangentImpulse??0,jx=j*c.normalX-friction*c.normalZ,jz=j*c.normalZ+friction*c.normalX;
      const tip=chart(eventFrame.x+(-r.tz*jx+r.tx*jz)*.00045,eventFrame.z+(r.tx*jx+r.tz*jz)*.00045);
      glyph=<g><circle cx={ex} cy={ey} r="2.4" fill="#ffd26c"/>{arrow(ex,ey,tip[0],tip[1],"#ffa94a","Contact impulse · 0.45 m per kN·s")}</g>;
   }
   return <g key={tints[i]}><polygon points={polygon} stroke={tints[i]} fill={tints[i]} fillOpacity=".18"/><circle cx={cx} cy={cy} r="1.9" fill="white"/>{arrow(cx,cy,velocity[0],velocity[1],"#66e8cd","Velocity · 0.22 s vector")}{glyph}</g>;
 })}
 </svg>
 <div className="rush-probe-readout"><span>Speed <b>{car.velocity.toFixed(1)} m/s</b></span><span>Yaw rate <b>{(car.yawRate*deg).toFixed(1)}°/s</b></span><span>Slip <b>{(car.slipAngle*deg).toFixed(1)}°</b></span><span>Tyre grip <b>{(grip*100).toFixed(0)}%</b></span></div>
 <small>Hull · white: COM · mint: velocity · amber: contact/impulse</small>
 {contact&&<small>Last onset: {contact.kind} · {(contact.normalImpulse??0).toFixed(0)} N·s normal · {(contact.tangentImpulse??0).toFixed(0)} N·s tangent</small>}
 </aside>;
}
