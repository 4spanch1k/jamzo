import { createPartyServer } from "./server";

const { http, close } = createPartyServer();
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
