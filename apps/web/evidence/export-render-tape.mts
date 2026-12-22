// Run at the desired baseline revision. Snapshots must be deep-copied before the next tick.
import {execFileSync} from "node:child_process";
import {createTape} from "../bench/replay.ts";
const [warmupFrames,sampleFrames]=process.argv.slice(2).map(Number);
if(!Number.isInteger(warmupFrames)||warmupFrames<1||!Number.isInteger(sampleFrames)||sampleFrames<2) throw Error("export-render-tape.mts WARMUP_FRAMES SAMPLE_FRAMES");
const tape=createTape(warmupFrames,sampleFrames,true);
console.log(JSON.stringify({version:1,revision:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),warmupFrames,sampleFrames,throughLap:true,poses:Array.from({length:warmupFrames+sampleFrames},(_,i)=>structuredClone(tape(i)))}));
