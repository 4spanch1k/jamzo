import { createPartyServer } from "./server";
import { rocketRush } from "../../../games/rocket-rush/src/index";
import { bombParty } from "../../../games/bomb-party/src/index";
import { towerRush } from "../../../games/tower-rush/src/index";
import { colorWar } from "../../../games/color-war/src/index";
import { almatyRush } from "../../../games/almaty-rush/src/room-game";

// Server operator controls the experiment for every crew; phones cannot switch physics.
const raceGame: typeof almatyRush = { ...almatyRush, create: (players, now) => almatyRush.create(players, now, process.env.ALMATY_DRIFT !== "0") };
const { http, close } = createPartyServer({ games: [raceGame, rocketRush, bombParty, towerRush, colorWar] });
const port = Number(process.env.PORT ?? 3001);
http.listen(port, "0.0.0.0", () => console.log(`PartyVerse listening on port ${port}`));

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    close().then(() => process.exit(0), (error: Error) => {
      console.error(error);
      process.exit(1);
    });
  });
}
