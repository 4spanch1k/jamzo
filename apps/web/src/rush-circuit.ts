import * as T from "three";

// Follow the same closed center line for the level mesh, cars and camera. The
// wide approach gives the opening frame a long S bend rather than a hairpin.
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
		[43, -0.6, 31],
		[23, -0.5, 37],
		[6, -0.25, 29],
	].map(([x, y, z]) => new T.Vector3(x, y, z)),
	true,
);
circuit.arcLengthDivisions = 768;
