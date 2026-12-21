// Reproduce the server's first-lap drive on the rendered spline; no GPU timings here.
// node --import tsx apps/web/evidence/vehicle-path.mts
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { boost, lapLength, startRace, steer, tickFleet } from "../../../games/almaty-rush/src/race.ts";
import { laneWidth } from "../../../games/almaty-rush/src/vehicle-dynamics.ts";
import { sampleCircuit } from "../src/rush-circuit.ts";

const car = startRace();
car.rivals = [];
const turn = [[373, 1], [387,-1], [400,1], [415,-1], [425,-1], [442,1], [459,1], [482,-1]] as const;
let cursor = 0, minForward = Infinity, maxSlip = 0, peakRollInput = 0;
let slipAbove12Ticks = 0, longestSlipRun = 0, slipRun = 0;
let peakSlipStation = 0;
let climbSteps = 0, descentSteps = 0, curveLeft = 0, curveRight = 0, nitroSCurveFrames = 0;
const from = new Vector3(), to = new Vector3(), fwd = new Vector3(), newFwd = new Vector3();
while (car.distance < lapLength) {
	if (cursor < turn.length && car.distance >= turn[cursor][0]) {
		steer(car, turn[cursor][1]);
		if (cursor === 2) boost(car);
		cursor++;
	}
	const start = car.distance;
	sampleCircuit(start, car.x * laneWidth, from, fwd);
	tickFleet([car]);
	sampleCircuit(car.distance, car.x * laneWidth, to, newFwd);
	const forward = to.sub(from).dot(fwd);
	assert(forward > 0 && car.distance > start, "Unexpected backward movement on rendered route");
	minForward = Math.min(minForward, forward);
	assert(Number.isFinite(car.bodyYaw) && Number.isFinite(car.slipAngle));
	if (Math.abs(car.slipAngle) > maxSlip) { maxSlip = Math.abs(car.slipAngle); peakSlipStation = car.distance; }
	if (Math.abs(car.slipAngle) > Math.PI/15) { slipAbove12Ticks++; slipRun++; } else slipRun = 0;
	longestSlipRun = Math.max(longestSlipRun, slipRun);
	peakRollInput = Math.max(peakRollInput, Math.abs(car.yawRate));
	if (fwd.y > 0.03) climbSteps++;
	if (fwd.y < -0.03) descentSteps++;
	if (start >= 377 && start < 480) {
		const bend = fwd.z * newFwd.x - fwd.x * newFwd.z;
		if (bend > 0.001) curveLeft++;
		if (bend < -0.001) curveRight++;
		if (car.turbo > 0) nitroSCurveFrames++;
	}
}
assert.equal(cursor, turn.length);
assert(Math.min(climbSteps, descentSteps, curveLeft, curveRight, nitroSCurveFrames) > 0);
assert(car.hits > 0 && maxSlip > 0 && peakRollInput > 0);
console.log(JSON.stringify({ stepHz:60, routeM:lapLength, elapsedSeconds:car.seconds, hits:car.hits,
	commands:turn.length, minWorldForwardStepM:minForward, climbingFrames:climbSteps, descendingFrames:descentSteps,
	sCurveLeftFrames:curveLeft, sCurveRightFrames:curveRight, nitroDuringSCurveFrames:nitroSCurveFrames,
	peakSlipStation, slipAbove12Ticks, longestSlipRun, peakAbsoluteBodyYawRateRadPerSec:peakRollInput, peakAbsoluteSlipDeg:maxSlip * 180 / Math.PI }, null, 2));
