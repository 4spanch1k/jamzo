// Compare the same competitors, in official classified order, across adjacent
// race snapshots. A new roster, countdown or reconnect is not an overtake.
export type OrderHistory = {
	order: string;
	seconds: number;
	active: boolean;
	changes: ReadonlyMap<number,{delta:number; at:number}>;
};
export function trackOrder(previous: OrderHistory | undefined, order: string, seconds: number, active: boolean): OrderHistory {
	const base = {order, seconds, active};
	if (!active || !previous?.active || seconds < previous.seconds || seconds-previous.seconds > .85)
		return {...base,changes:new Map()};
	if (order===previous.order) return {...base,changes:previous.changes};
	const before=previous.order.split(",").map(Number), now=order.split(",").map(Number);
	if (before.length!==now.length || now.some(id=>!before.includes(id))) return {...base,changes:new Map()};
	const changes = new Map(previous.changes);
	now.forEach((id, i) => {
		const delta=before.indexOf(id)-i;
		if (delta) changes.set(id,{delta,at:seconds});
	});
	return {...base,changes};
}
