// Real production mobile controls and server snapshots, with symmetric TCP delay.
// Build and start the local production server first. CHROMIUM=/path node apps/web/evidence/gameplay-latency.mjs 3001
import assert from "node:assert/strict";
import { once } from "node:events";
import net from "node:net";
import { chromium } from "@playwright/test";
import { io } from "socket.io-client";

const port = Number(process.argv[2] || 3001);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, headless: true });
const summary = [];
try {
  for (const rtt of [50, 100, 200]) {
    const sockets = new Set();
    const proxy = net.createServer(client => {
      const remote = net.connect(port,"127.0.0.1");
      for(const [src,dst] of [[client,remote],[remote,client]]) {
        sockets.add(src); src.setNoDelay();
        src.on("data", chunk => setTimeout(() => { if (!dst.destroyed) dst.write(chunk); }, rtt/2));
        src.on("end", () => setTimeout(() => dst.end(), rtt/2));
        src.on("error", () => dst.destroy()); src.on("close", () => sockets.delete(src));
      }
    });
    proxy.listen(0,"127.0.0.1"); await once(proxy,"listening");
    const phone = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
    const host = io('http://127.0.0.1:'+port, {transports:["websocket"],forceNew:true,reconnection:false});
    let opponent;
    try {
      await once(host,"connect");
      const send = async (request) => {
        const reply = await host.timeout(5000).emitWithAck("command",request);
        assert(reply.ok,reply.error);return reply;
      };
      const {code} = await send({type:"create"});
      await send({type:"select-game",gameId:"almaty-rush"});
      // Browser-native event times, not arrival of Playwright/CDP callbacks on Node.
      // Under contention the latter can deliver several old packets in one batch.
      await phone.addInitScript(() => {
        const probe={lane:null,green:false,pending:false,sent:null,target:null,ms:null};
        window.rushLatencyProbe=probe;
        const NativeSocket=window.WebSocket;
        window.WebSocket=class extends NativeSocket {
          constructor(...args){
            super(...args);
            this.addEventListener("message",e=>{
              if(typeof e.data!=="string"||!e.data.startsWith("42["))return;
              const [type,data]=JSON.parse(e.data.slice(2));
              const state=type==="room"?data.game?.state:type==="game"?data.state:null;
              if(state?.kind!=="almaty-rush")return;
              probe.lane=state.cars.find(c=>c.team==="blue").lane;
              if((state.countdown??0)===0&&state.elapsedMs>0)probe.green=true;
              if(probe.pending&&probe.sent!==null&&probe.lane===probe.target){
                probe.ms=performance.now()-probe.sent;probe.pending=false;
              }
            });
          }
          send(payload){
            if(probe.pending && probe.sent===null && typeof payload==="string" && payload.includes('"type":"steer"'))probe.sent=performance.now();
            return super.send(payload);
          }
        };
      });
      await phone.goto('http://127.0.0.1:'+proxy.address().port+'/join/'+code);
      await phone.getByLabel("Language").selectOption("en");
      await phone.getByLabel("Your name").fill("QA");
      await phone.getByRole("button",{name:"Join",exact:true}).tap();
      await phone.locator(".catalog-controller > p").first().waitFor();
      opponent=io('http://127.0.0.1:'+port,{transports:["websocket"],forceNew:true,reconnection:false});
      await once(opponent,"connect");
      assert((await opponent.timeout(5000).emitWithAck("command",{type:"join",code,name:"P2"})).ok);
      await send({type:"start"});
      await phone.waitForFunction(()=>window.rushLatencyProbe.green,null,{timeout:25000});
      const samples=[];
      for(const dir of [1,-1,1,-1,1,-1,1,-1]){
        await phone.evaluate(direction=>{
          const q=window.rushLatencyProbe;
          q.target=q.lane+direction;
          if(q.target < -1 || q.target > 1)throw Error("test requested a clamped lane");
          q.pending=true;q.sent=null;q.ms=null;
        },dir);
        await phone.getByRole("button",{name:dir===1?"Right":"Left",exact:true}).tap();
        await phone.waitForFunction(()=>window.rushLatencyProbe.ms!==null,null,{timeout:5000});
        const ms=await phone.evaluate(()=>window.rushLatencyProbe.ms);
        assert(ms>=rtt-12,`implausible browser-native response ${ms}ms for ${rtt}ms configured RTT`);
        samples.push(Math.round(ms));
      }
      const sorted=samples.toSorted((a,b)=>a-b);
      summary.push({configuredAdditionalRttMs:rtt,samplesMs:samples,medianMs:(sorted[3]+sorted[4])/2,maxMs:sorted.at(-1)});
    } finally {
      host.disconnect(); opponent?.disconnect(); await phone.close();
      for(const s of sockets) s.destroy(); await new Promise(resolve=>proxy.close(resolve));
    }
  }
  console.log(JSON.stringify({browser:browser.version(),method:"Eight actual touch controls per case; browser-monotonic timestamp of native WebSocket.send(steer) to the first native inbound authoritative target-lane snapshot after server GO. Fixed symmetric TCP delay on controller only; not Internet/mobile-radio latency.",summary},null,2));
} finally {await browser.close();}
