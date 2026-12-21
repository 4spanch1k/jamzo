// Real production mobile controls and server snapshots, with symmetric TCP delay.
// Build and start the local production server first. CHROMIUM=/path node apps/web/evidence/gameplay-latency.mjs 3001
import assert from "node:assert/strict";
import { once } from "node:events";
import net from "node:net";
import { setTimeout as wait } from "node:timers/promises";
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
      let lane = null, sentTime = 0, target = null, resolveMove;
      phone.on("websocket", ws => {
        ws.on("framesent",({payload}) => {
          if(typeof payload === "string" && payload.includes('"type":"steer"')) sentTime=performance.now();
        });
        ws.on("framereceived",({payload}) => {
          if(typeof payload!=="string" || !payload.startsWith("42[")) return;
          const [type,data] = JSON.parse(payload.slice(2));
          const state = type==="room"?data.game?.state:type==="game"?data.state:null;
          if(state?.kind!=="almaty-rush") return;
          lane=state.cars.find(c=>c.team==="blue").lane;
          if(lane===target && sentTime && resolveMove) {
            resolveMove(performance.now()-sentTime);resolveMove=null;
          }
        });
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
      const samples=[];
      for(const dir of [1,-1,1,-1,1,-1,1,-1]) {
        await phone.getByRole("button",{name:dir===1?"Right":"Left",exact:true}).waitFor();
        for(let i=0;lane===null && i<100;i++) await wait(30);
        assert.notEqual(lane,null,"missing real controller snapshots");
        target=lane+dir; assert(target>=-1 && target<=1);
        sentTime=0;
        let timer;
        const move = new Promise((ok,bad) => {resolveMove=ok;timer=setTimeout(()=>bad(Error("no authoritative lane change")),4e3);});
        try {
          await phone.getByRole("button",{name:dir===1?"Right":"Left",exact:true}).tap();
          const ms=await move;
          assert(ms>=rtt-15,`implausible response ${ms} ms for ${rtt} ms configured RTT`);
          samples.push(Math.round(ms));
        } finally {clearTimeout(timer);}
      }
      const sorted=samples.toSorted((a,b)=>a-b);
      summary.push({configuredAdditionalRttMs:rtt,samplesMs:samples,medianMs:(sorted[3]+sorted[4])/2,maxMs:sorted.at(-1)});
    } finally {
      host.disconnect(); opponent?.disconnect(); await phone.close();
      for(const s of sockets) s.destroy(); await new Promise(resolve=>proxy.close(resolve));
    }
  }
  console.log(JSON.stringify({browser:browser.version(),method:"Eight actual touch controls per case; controller outbound WebSocket steering packet to the first inbound authoritative target-lane snapshot. Fixed symmetric TCP delay on controller only; not Internet/mobile-radio latency.",summary},null,2));
} finally {await browser.close();}
