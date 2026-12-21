// Independent acceptance probes on the same fixed-step fleet simulation used by the server.
// Run from project root: pnpm exec tsx apps/web/evidence/gameplay-physics.mts [--accept]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { boost, finish, gates, lapLength, startRace, status, steer, tickFleet } from "../../../games/almaty-rush/src/race.ts";

const fixedHz = 60;
const rnd = (v: number) => Number(v.toFixed(3));

function collide(approach: number, nitro: boolean) {
  const car = startRace(), gate = gates[0];
  car.rivals = [];
  car.distance = gate.distance - approach / 120;
  car.x = car.lane = gate.lane;
  car.velocity = approach;
  if (nitro) boost(car);
  tickFleet([car]);
  assert.equal(car.hits, 1);
  const impactSpeed = car.velocity;
  const samples = [car.velocity];
  let progress = car.distance, monotonic = true, maxSide = 0;

  for (let t = 1; t <= 120; t++) {
    tickFleet([car]);
    monotonic &&= car.distance > progress;
    progress = car.distance;
    samples.push(car.velocity);
    maxSide = Math.max(maxSide, Math.abs(car.x - car.lane));

  }
  const lastOutsideCruise=samples.findLastIndex(v=>Math.abs(v-30)>0.25);
  return { approach, nitro, impactSpeed: rnd(impactSpeed), instantLoss: rnd(1-impactSpeed/approach),
    minSpeed: rnd(Math.min(...samples)), speedAt2s: rnd(samples[120]), settledAtCruiseSeconds:lastOutsideCruise===samples.length-1?null:rnd((lastOutsideCruise+1)/fixedHz), maxSide: rnd(maxSide),
    monotonic, repeatHits: car.hits - 1, status: status(car) };
}

function slalom() {
  const car = startRace();
  car.rivals = [];
  let switched = 0, signMisses = 0, firstTickWrong = 0;
  // 0 → −1 → 0 → +1 → 0. Never request an already-clamped outside lane.
  const turns = [-1,1,1,-1] as const;
  for (let n=0; n<100 && status(car)==="racing"; n++) {
    const dir = turns[n%4], from = car.x;
    steer(car,dir);
    tickFleet([car]);
    if ((car.x-from)*dir < -0.001) firstTickWrong++;
    for(let i=1;i<36 && status(car)==="racing";i++) tickFleet([car]);
    // Intentional hit kick can put the starting position 0.09 lanes off-centre.
    if ((car.x-from)*dir <= 0.70 || Math.abs(car.x-car.lane) > 0.18) signMisses++; else switched++;
  }
  return { switched, firstTickWrong, signMisses, status: status(car), hits:car.hits };
}

function runToFinish() {
  const car=startRace(); car.rivals=[];
  const collisions: number[]=[];
  for(let t=0;t<60*165 && status(car)==="racing";t++) {
    const old=car.hits;
    tickFleet([car]);
    if(car.hits>old) collisions.push(rnd(car.distance));
  }
  return { status:status(car), metres:rnd(car.distance), elapsed:rnd(car.seconds), laps:car.lapTimes.map(rnd), collisions };
}
const result={
  revision:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),
  clock:"60 Hz simulated, authoritative physics (not browser/FPS)",
  lapLength, finish, collisions:[collide(16,false),collide(30,false),collide(43,true)], slalom:slalom(), unsteeredThreeLaps:runToFinish()
};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes("--accept")) {
  for(const hit of result.collisions) {
    assert(hit.instantLoss>=0.29 && hit.instantLoss<=0.41);
    assert(hit.minSpeed>0 && hit.monotonic && hit.repeatHits===0 && hit.speedAt2s>=27);
  }
  assert.equal(result.slalom.switched,100);
  assert.equal(result.slalom.firstTickWrong,0);
  assert.equal(result.unsteeredThreeLaps.status,"finished");
  assert.equal(result.unsteeredThreeLaps.laps.length,3);
  assert(result.lapLength>=800 && result.lapLength<=1200);
  assert(result.unsteeredThreeLaps.elapsed>=90 && result.unsteeredThreeLaps.elapsed<=120);
}
