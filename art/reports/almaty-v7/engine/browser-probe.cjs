/* Run inside the integrated worktree: node art/reports/almaty-v7/engine/browser-probe.cjs [out-dir].
   Starts an ephemeral loopback server, loads shipping bank with Chromium's actual decoder and renders
   identical telemetry into OfflineAudioContext. This is a controlled engine audition, not video or FPS. */
const fs=require("node:fs"), http=require("node:http"), path=require("node:path"), {stripTypeScriptTypes}=require("node:module");
const root=process.cwd(), output=path.resolve(process.argv[2] || 'art/reports/almaty-v7/engine');
let chromium;
try {chromium=require("@playwright/test").chromium;}catch{chromium=require("playwright").chromium;}
const server=http.createServer((req,res)=>{
  const p=new URL(req.url,"http://localhost").pathname;
  if(p==="/"){res.end("Almaty recorded vehicle audition");return;}
  if(p==="/engine.mjs"){res.setHeader("Content-Type","text/javascript");res.end(stripTypeScriptTypes(fs.readFileSync(path.join(root,"apps/web/src/rush-engine-bank.ts"),"utf8")));return;}
  if(!/^\/rush\/audio\/v7\/(engine|profiles)\/[a-z-]+\.wav$/.test(p)){res.writeHead(404).end();return;}
  let file=path.join(root,"apps/web/public",p);
  if(!fs.existsSync(file) && p.includes('/profiles/') && process.env.PROFILE_PUBLIC) file=path.join(process.env.PROFILE_PUBLIC,p);
  if(!fs.existsSync(file)){res.writeHead(404).end();return;}
  res.setHeader("Content-Type","audio/wav");fs.createReadStream(file).pipe(res);
});
(async()=>{
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const opts=process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{};
  const browser=await chromium.launch({headless:true,...opts});
  try {
    const page=await browser.newPage(); await page.goto('http://127.0.0.1:'+server.address().port);
    const result=await page.evaluate(async()=>{
      const {loadEngineBank,createEngineVoice}=await import("/engine.mjs");
      const records={};
      for (const team of ["blue","green","red","yellow"]) {
        const hz=24000, seconds=4.5, ctx=new OfflineAudioContext(1,Math.ceil(hz*seconds),hz);
        const loading=loadEngineBank(ctx);
        if(loading!==loadEngineBank(ctx)) throw Error("bank not cached");
        const bank=await loading;
        const voice=createEngineVoice(ctx,ctx.destination,bank,team);
        const set=(rpm01,load01,gear,boost01=0)=>voice.update({rpm01,load01,gear,boost01});
        set(.02,.10,0);const changes=[
          [.5,()=>set(.18,.43,0)],[.76,()=>set(.35,.72,0)],[1.00,()=>set(.56,.85,0)],[1.24,()=>set(.80,.95,0)],
          [1.50,()=>set(.52,.9,1)],[1.75,()=>set(.80,.88,1,1)],[2,()=>set(.95,.95,1,1)],
          [2.13,()=>set(.83,.85,1,.24)],[2.20,()=>set(.73,.63,1,.11)],[2.28,()=>set(.58,.12,1,0)],[2.62,()=>set(.48,.64,1,0)],[2.91,()=>set(.32,.13,1,0)],
          [3.25,()=>voice.quiet()],[3.70,()=>set(.11,.20,0)],[4.10,()=>voice.dispose()]];
        // All suspends are registered before startRendering; each resolution has a real audio clock.
        const points=changes.map(([t,apply])=>ctx.suspend(t).then(async()=>{apply();await ctx.resume();}));
        const out=await ctx.startRendering();await Promise.all(points);
        const x=out.getChannelData(0);
        function stats(a,b){let e=0,m=0,delta=0;for(let i=Math.floor(a*hz);i<Math.floor(b*hz);i++){e+=x[i]**2;m=Math.max(m,Math.abs(x[i]));if(i)delta=Math.max(delta,Math.abs(x[i]-x[i-1]));}return {rms:+Math.sqrt(e/Math.floor((b-a)*hz)).toFixed(5),peak:+m.toFixed(5),maxStep:+delta.toFixed(5)};}
        const s={idle:stats(.19,.48),accel:stats(.84,1.18),shift:stats(1.52,1.69),boost:stats(1.89,2.26),lift:stats(2.36,2.58),quiet:stats(3.57,3.67),restart:stats(3.86,4.03),disposed:stats(4.14,4.40),whole:stats(0,seconds)};
        if(s.idle.rms<.009 || s.boost.rms<.02 || s.restart.rms<.008 || s.quiet.rms>.0001 || s.disposed.peak>0 || s.whole.peak>.85) throw Error(team+JSON.stringify(s));
        let pcm;{const a=new Int16Array(x.length);for(let i=0;i<x.length;i++)a[i]=Math.round(Math.max(-1,Math.min(1,x[i]))*32767);let b='';const u=new Uint8Array(a.buffer);for(let i=0;i<u.length;i+=8192)b+=String.fromCharCode(...u.subarray(i,i+8192));pcm=btoa(b);}
        records[team]={...s,pcm};
      }
      return records;
    });
    fs.mkdirSync(output,{recursive:true});for(const [team,record] of Object.entries(result)) {
      const pcm=Buffer.from(record.pcm,'base64'); delete record.pcm;
      const header=Buffer.alloc(44);header.write("RIFF");header.writeUInt32LE(pcm.length+36,4);header.write("WAVEfmt ",8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);header.writeUInt32LE(24000,24);header.writeUInt32LE(48000,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);header.write("data",36);header.writeUInt32LE(pcm.length,40);
      fs.writeFileSync(path.join(output,"engine-audition-"+team+".wav"),Buffer.concat([header,pcm]));
    }
    fs.writeFileSync(path.join(output,"browser-probe.json"),JSON.stringify({browser:browser.version(),sampleRate:24000,duration:4.5,transport:"local HTTP into OfflineAudioContext",records:result},null,2)+"\n");
    console.log(Object.fromEntries(Object.entries(result).map(([t,v])=>[t,[v.idle.rms,v.boost.rms,v.quiet.rms,v.whole.peak]])));
  } finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
