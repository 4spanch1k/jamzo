// Stationing is in metres along the centerline, not the spline parameter.
// The server only needs this length and the prop stations; Three stays on the client.
export const routeLength = 1054;
export const routeSectors = [
	{ id: "shopping", start: 0 },
	{ id: "avenue", start: 142 },
	{ id: "viaduct", start: 270 },
	{ id: "serpentine", start: 377 },
	{ id: "kok-tobe", start: 480 },
	{ id: "tunnel", start: 562 },
	{ id: "sprint", start: 638 },
	{ id: "finish", start: 934 },
] as const;
