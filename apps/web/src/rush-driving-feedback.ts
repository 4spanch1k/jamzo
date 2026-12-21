import { routeLength, routeSectors } from "../../../games/almaty-rush/src/route";

// The component across the tyre's heading is lost grip, not all sideways lane motion.
export function tyreScrub(car: { velocity: number; sideSpeed: number; slipAngle?: number }) {
	const across = car.slipAngle === undefined
		? Math.abs(car.sideSpeed) * 4.3
		: Math.abs(Math.sin(car.slipAngle)) * car.velocity;
	return Math.max(0, Math.min(1, (across - 0.8) / 3.6));
}

const shifts = [12, 20, 29, 39, 50];
const ratios = [3.3, 2.35, 1.68, 1.26, 1.02, 0.84];
export function gearbox(speed: number, previousGear = 0) {
	let gear = previousGear;
	while (gear < shifts.length && speed >= shifts[gear]) gear++;
	// Separate thresholds avoid gear chatter when formation speed hovers at a shift.
	while (gear > 0 && speed < shifts[gear - 1] - 2.4) gear--;
	const wheelRpm = speed * 60 / (2 * Math.PI * 0.311);
	return { gear, rpm: Math.max(850, Math.min(7600, wheelRpm * ratios[gear] * 4.05)) };
}

const tunnelIndex = routeSectors.findIndex(s => s.id === "tunnel");
export function tunnelMix(distance: number) {
	const m = ((distance % routeLength) + routeLength) % routeLength;
	return Math.max(0, Math.min(1, (m - routeSectors[tunnelIndex].start) / 7,
		(routeSectors[tunnelIndex + 1].start - m) / 7));
}
