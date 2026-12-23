import {useEffect, useState} from "react";
import {createRoot} from "react-dom/client";
import {Circuit} from "../../src/rush-scene";
import {startRace} from "../../../../games/almaty-rush/src/race";
import {poses,type Scenario} from "./scenarios";
import "../../src/rush.css";
const params=new URLSearchParams(location.search), kind=params.get("kind") as Scenario;
if(!["rear","corner","rub","jets","cornerSkid"].includes(kind))throw Error("unknown case");
const modelDrivers=startRace(false).rivals;
const tape=poses(kind);
const global=window as unknown as {setContactTick:(t:number)=>unknown};
function Evidence(){
 const [n,set]=useState(0);const [failed,setFailed]=useState(false);const cars=tape[n];
 useEffect(()=>{global.setContactTick=t=>{if(!Number.isInteger(t)||t<0||t>=tape.length)throw Error("bad frame");set(t);return tape[t].map(c=>({seconds:c.seconds,d:c.distance,x:c.x,yaw:c.bodyYaw,rate:c.yawRate,turbo:c.turbo,contact:c.lastContact,sideSpeed:c.sideSpeed,touchingPeer:c.contactSeen?.[c.contactSlot===0?1:0]??null}))};},[]);
 const race={...cars[0],rivals:cars.slice(1).map((c,i)=>({...modelDrivers[i],...c,finishTime:null,nextDecision:0}))};
 return <main data-tick={n} data-failed={failed}><div className="rush-scene"><Circuit race={race} focusSlot={0} contactStates={cars} present={[true,true,kind==="jets",kind==="jets"]} boosting={cars.map(c=>c.turbo>0)} label="Almaty: controlled run" unavailable="WebGL failed" failed={failed} onFailed={setFailed}/></div></main>;
}
createRoot(document.getElementById("app")!).render(<Evidence/>);
