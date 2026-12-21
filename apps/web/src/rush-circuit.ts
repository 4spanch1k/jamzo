import * as T from "three";
import { routeLength } from "../../../games/almaty-rush/src/route";

// Retain the shopping street and its baked light. Beyond the avenue the route
// climbs east onto a viaduct, turns toward Kok-Tobe, then returns west of town.
export const circuit = new T.CatmullRomCurve3(
	[
		[0, 0, 13],
		[-2, 0.2, -11],
		[-5, 0.8, -32],
		[1, 1.6, -54],
		[16, 2.6, -67],
		[37, 2.9, -62],
		[50, 1.9, -40],
		[53, 0.9, -15],
		[52, -0.2, 12],
		[54.55, 0.26, 34.68],
		[72.4, 1.72, 52.32],
		[99.6, 3.53, 66.6],
		[121.7, 6.79, 88.44],
		[133.6, 9.89, 107.76],
		[155.7, 12.73, 119.52],
		[176.95, 15.05, 114.48],
		[192.25, 16.34, 98.52],
		[193.1, 16.51, 80.04],
		[185.45, 15.22, 62.4],
		[176.1, 13.5, 44.76],
		[176.1, 13.33, 25.44],
		[187.15, 14.19, 4],
		[190.55, 13.76, -19],
		[182.9, 11.61, -44],
		[163.35, 8.6, -67],
		[139.55, 5.16, -84.22],
		[111.5, 2.67, -103.9],
		[82.6, 1.55, -119.48],
		[49, 1.03, -127.68],
		[12, 1.2, -129.32],
		[-17.85, 0.95, -121.12],
		[-39.1, 0.52, -103.9],
		[-52.7, 0.26, -76.02],
		[-61.2, 0, -41],
		[-68.85, -0.52, -1],
		[-69.7, -0.52, 26.28],
		[-59.5, -0.17, 44.76],
		[-40.8, 0, 56.52],
		[-22.95, 0.34, 57.36],
		[-8.5, 0.43, 48.12],
		[-1.7, 0.26, 31.32],
	].map(([x, y, z]) => new T.Vector3(x, y, z)),
	true,
);
circuit.arcLengthDivisions = 4096;

export const circuitPhase = (metres: number) =>
	T.MathUtils.euclideanModulo(metres, routeLength) / routeLength;

const scratchTangent = new T.Vector3();
export function sampleCircuit(
	metres: number,
	lateral: number,
	target: T.Vector3,
	direction?: T.Vector3,
) {
	const u = circuitPhase(metres);
	circuit.getPointAt(u, target);
	const tangent = direction ?? scratchTangent;
	if (direction || lateral) circuit.getTangentAt(u, tangent);
	if (lateral) {
		const k = lateral / Math.hypot(tangent.x, tangent.z);
		target.x -= tangent.z * k;
		target.z += tangent.x * k;
	}
	return target;
}
