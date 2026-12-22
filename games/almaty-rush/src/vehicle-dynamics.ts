// Road-relative quantities: x in lane widths; forward m/s; angles in radians, right positive.
export const laneWidth = 4.3;
const wheelbase = 2.84;
const dt = 1 / 60;
const clamp = (v: number, min: number, max: number) =>
	Math.max(min, Math.min(max, v));

export const neutralMotion = () => ({
	sideSpeed: 0,
	bodyYaw: 0,
	yawRate: 0,
	steerAngle: 0,
	slipAngle: 0,
	longAccel: 0,
});
export type Motion = ReturnType<typeof neutralMotion>;
type Chassis = Motion & { x: number; lane: number; velocity: number; drift?: { slipTarget:number } };

// Lane choice remains discrete. A steering rack follows the trajectory; the bicycle's
// curvature (tan(delta)/wheelbase) produces continuous lateral acceleration at speed.
export function steerAxle(car: Chassis) {
	const u = Math.max(0, car.velocity);
	const error = (car.lane - car.x) * laneWidth;
	const v = car.sideSpeed * laneWidth;
	const rearSlip = car.drift?.slipTarget ?? 0;
	const slipDemand = Math.abs(rearSlip);
	// Rear load reduces lateral reserve progressively, never reverses a steering input.
	const grip = Math.min(40, 27 + u * 0.34) * (1 - Math.min(0.18, 1.15 * slipDemand));
	// At low speed full steering lock limits the available braking force.
	const braking = Math.min(grip, (u * u * Math.tan(0.42)) / wheelbase);
	const stoppingSpeed = Math.sqrt(2 * braking * Math.abs(error));
	const limit = Math.min(10, u * 0.42);
	const targetV = Math.sign(error) * Math.min(limit, stoppingSpeed);
	// Start unwinding the rack before reaching the lane. Without feed-forward
	// the last tick still carries several m/s sideways when it reaches the centre.
	const brakeAhead =
		stoppingSpeed < limit && error * v > 0
			? Math.sign(error) *
				0.8 *
				braking *
				Math.min(1, Math.abs(v) / Math.max(0.1, stoppingSpeed))
			: 0;
	const desiredA = clamp((targetV - v) * 17 - brakeAhead, -grip, grip);
	const targetAngle = clamp(
		Math.atan2(wheelbase * desiredA, Math.max(1, u * u)) - 0.67 * rearSlip,
		-0.42,
		0.42,
	);
	// Countersteer faster at low speed, where the same turn needs more lock.
	const rackRate =
		error * car.steerAngle < 0 && error * targetAngle > 0
			? clamp(60 / Math.max(1, u), 2.3, 4)
			: 2.3;
	car.steerAngle += clamp(
		targetAngle - car.steerAngle,
		-rackRate * dt,
		rackRate * dt,
	);
	if (error === 0 && v === 0) return car.x;
	let acceleration = clamp(
		(u * u * Math.tan(car.steerAngle + 0.67 * rearSlip)) / wheelbase,
		-grip,
		grip,
	);
	// Tap reversals cancel old translation immediately (V2's input contract). Give
	// the new direction a small first impulse while the actual steering rack unwinds.
	if (error * desiredA > 0 && error * acceleration <= 0 && error * v >= 0)
		acceleration = Math.sign(error) * Math.min(Math.abs(desiredA), 4);
	// Reserve enough room to stop even while the rack is still unwinding.
	const coast = v + acceleration * dt;
	const halfTick = 0.5 * braking * dt;
	const safeSpeed = Math.hypot(stoppingSpeed, halfTick) - halfTick;
	const nextV =
		coast * error > 0
			? Math.sign(error) * Math.min(Math.abs(coast), safeSpeed)
			: coast;
	const step = (nextV * dt) / laneWidth;
	if (Math.abs(error - nextV * dt) < 0.001) return car.lane;
	if (step * error > 0 && Math.abs(step * laneWidth) >= Math.abs(error))
		return car.lane;
	// A physical shove may put the chassis onto a shoulder. Never snap it back to the lane edge.
	return clamp(car.x + step, Math.min(-1, car.x), Math.max(1, car.x));
}

// Resolve heading after traffic/road limits. This keeps tire slip tied to *actual*
// velocity, not the unconstrained target trajectory. No independent visual wobble.
export function resolveAxle(car: Chassis, proposed: number, intended: number) {
	// A neighbouring car can deny some or all lateral travel. With no movement
	// into that gap, rack input must not keep rotating the chassis into its door.
	const authority =
		intended === car.x ? 1 : (proposed - car.x) / (intended - car.x);
	car.sideSpeed = proposed === car.lane ? 0 : (proposed - car.x) / dt;
	car.x = proposed;
	const u = Math.max(0, car.velocity);
	const travelYaw = Math.atan2(car.sideSpeed * laneWidth, Math.max(4, u));
	const yawFromRack =
		proposed === car.lane
			? 0
			: (authority * u * Math.tan(car.steerAngle)) / wheelbase;
	const error = travelYaw + (car.drift?.slipTarget ?? 0) - car.bodyYaw;
	// Nonlinear tyre self-alignment: a fast opposite tap can cancel translation, but
	// the old nose angle must unwind promptly rather than holding a prolonged skid.
	const catchup = clamp((Math.abs(error) - 0.08) / 0.14, 0, 1);
	const rateLimit = 1.3 + 0.85 * catchup;
	const wanted = clamp(
		yawFromRack * (1 - catchup) + (6 + 14 * catchup) * error,
		-rateLimit,
		rateLimit,
	);
	const rawRate =
		car.yawRate + (wanted - car.yawRate) * (0.31 + 0.15 * catchup);
	// Limit the heading, not the instantaneous slip: a reversal or impact may
	// redirect the contact velocity without teleporting the body orientation.
	const heading = clamp(car.bodyYaw + rawRate * dt, -0.48, 0.48);
	car.yawRate = (heading - car.bodyYaw) / dt;
	car.bodyYaw = heading;
	car.slipAngle = travelYaw - heading;
}
