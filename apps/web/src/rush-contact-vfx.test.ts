import { expect, it } from "vitest";
import { activeContact, activePickup } from "./rush-contact-vfx";
import {
	gates,
	pickups,
	startRace,
	steer,
	tick,
} from "../../../games/almaty-rush/src/race";

it("emits no near miss or passive collectible and uses only confirmed race events", () => {
	const race = startRace();
	expect(activeContact(race, 52)).toBeUndefined();
	expect(activePickup(race)).toBeUndefined();
	while (race.distance < 52) tick(race);
	expect(race.hits).toBe(1);
	expect(activeContact(race, race.distance)).toEqual(gates[0]);
	while (race.impact > 0) tick(race);
	expect(activeContact(race, race.distance)).toBeUndefined();
});
it("retrieves the actual pickup from its per-lap server ID despite presentation lag", () => {
	const race = startRace();
	steer(race, -1);
	while (race.distance < 32) tick(race);
	expect(race.collected).toEqual([0]);
	expect(activePickup(race)).toBe(pickups[0]);
	expect(activePickup({ ...race, collected: [0, 3] })).toBe(pickups[3]);
	expect(activePickup({ ...race, pickupFlash: 0 })).toBeUndefined();
	expect(activeContact({ ...race, impact: 0.8 }, 290)).toBe(gates[4]);
});
