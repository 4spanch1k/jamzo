// Package two REAL benchmark directories (not rendered frames from an image generator).
// node apps/web/evidence/compare-v5-render.mjs V4_DIR V5_DIR NEW_OUTPUT_DIR
import {readFile,writeFile,mkdir,cp} from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
const [left,right,dest]=process.argv.slice(2);
assert(left&&right&&dest);
const root=path.resolve(dest);
await mkdir(root,{recursive:true});
const reports=await Promise.all([left,right].map(async(dir,i)=>{
  const raw=JSON.parse(await readFile(path.join(dir,"results.json"),"utf8"));
  assert.equal(raw.status,"complete");
  await cp(dir,path.join(root,i?"candidate":"baseline"),{recursive:true});
  return raw;
}));
const safe=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const [a,b]=reports, comparison=[];
for(const mode of ["720p","1080p","1440p"]){
  const pick=report=>report.trials.find(t=>t.mode===mode&&t.stage==="singles"&&t.repeat===1&&t.off.length===0);
  const va=pick(a),vb=pick(b);assert(va&&vb,`missing matched size ${mode}`);
  assert.deepEqual(va.raw.drawingBuffer,vb.raw.drawingBuffer);
  assert.equal(a.renderer,b.renderer);assert.equal(a.flags.warmup,b.flags.warmup);assert.equal(a.flags.frames,b.flags.frames);
  const pack=t=>({poseChecksum:t.raw.replayFingerprint,endingMetres:t.raw.endingMetres,png:t.png,stats:t.stats,textureCount:t.raw.textureCount,geometryCount:t.raw.geometryCount,heapDeltaUnforcedBytes:t.cdpWindow.heapUsedDeltaBytes,maxActiveContactSprites:t.raw.samples.every(p=>Number.isFinite(p.contactParticles))?Math.max(...t.raw.samples.map(s=>s.contactParticles)):null,maxActiveBarrierFragments:t.raw.samples.every(p=>Number.isFinite(p.barrierFragments))?Math.max(...t.raw.samples.map(s=>s.barrierFragments)):null});
  comparison.push({mode,buffer:va.raw.drawingBuffer,allRenderedVehicleCameraTransformsMatched:va.raw.replayFingerprint===vb.raw.replayFingerprint,baseline:pack(va),candidate:pack(vb)});
}
const met={baseline:a.revision,candidate:b.revision,frozenTapeSource:b.flags.poseTapeSource,renderer:a.renderer,
  scope:"Actual full-quality WebGL render throughput on 12 sampled first-lap poses after four warmups from explicit V4 snapshots. Confirmation compares submitted camera lens/transforms and all four vehicle orientations and positions. Not continuous realtime, not hardware FPS; one run per size. A null particle counter means not instrumented.",comparison};
await writeFile(path.join(root,"comparison.json"),JSON.stringify(met,null,2));
function card(v,folder){
  const img=path.basename(v.png);assert(img.endsWith(".png")&&img===v.png);
  return `<section><h3>${folder==="baseline"?"V4":"V5"}</h3><a href="${folder}/${safe(img)}"><img src="${folder}/${safe(img)}" width="720" alt="Unedited WebGL screenshot"></a><p>${v.stats.fps.toFixed(3)} FPS • CPU submit ${v.stats.cpu.toFixed(1)} ms • WebGL GPU query ${v.stats.gpu?.toFixed(1)??"unavailable"} ms • P95 ${v.stats.p95.toFixed(0)} ms • ${v.stats.calls} calls • ${v.stats.triangles.toLocaleString("en-US")} triangles</p></section>`;
}
const html=`<!DOCTYPE html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Almaty Rush: V4 and V5</title><style>body{background:#101521;color:#edf2fd;font:16px system-ui;margin:3vw}.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr));gap:1.2rem}img{width:100%;height:auto}a{color:#9cdcfd}p{line-height:1.5}code{overflow-wrap:anywhere}</style><h1>Almaty Rush / V4 → V5</h1><p>${safe(met.scope)}</p><p>Baseline <code>${safe(a.revision)}</code><br>Candidate <code>${safe(b.revision)}</code><br>${safe(a.renderer)}</p><p><a href="comparison.json">Comparison data</a> · <a href="baseline/index.html">V4 report</a> · <a href="candidate/index.html">V5 report</a></p>${comparison.map(c=>`<h2>${c.buffer.join(" × ")}</h2><p>Submitted pose checksum: ${c.allRenderedVehicleCameraTransformsMatched?"match":"DIFFERENT – not an exact comparison"} (${c.baseline.poseChecksum} / ${c.candidate.poseChecksum})</p><div class=pair>${card(c.baseline,"baseline")}${card(c.candidate,"candidate")}</div>`).join("")}</html>`;
await writeFile(path.join(root,"index.html"),html);
console.log(JSON.stringify(met,null,2));
