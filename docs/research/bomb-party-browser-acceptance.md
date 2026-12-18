# Bomb Party: controller and projector acceptance

The form's **Room code** caption exists before the player joins. In six instrumented local lobbies with four independent Chromium touch contexts each, all 24 phones already matched the old caption assertion before they submitted the form. Every phone subsequently sent exactly one join and received the controller. The host's first un-awaited roster read ranged from 0 to 3 even though all four controller pages had appeared: immediate host DOM reads are not join acknowledgements.

The tests now wait for the **assigned team and room** inside the Bomb Party controller, followed by the foreground host's whole roster. The team caption requires both the player's acknowledged identity and a matching public roster entry. No retry loop sends duplicate joins. See [Playwright's isolated browser contexts](https://playwright.dev/docs/browser-contexts) and [web-first assertions](https://playwright.dev/docs/test-assertions).

## Run on a machine with WebGL2

Build, then run with the repository's Chromium setup:

    pnpm build
    pnpm exec playwright test bomb-party.e2e.ts bomb-handoff.e2e.ts bomb-stage-cache.e2e.ts --workers=1

* **Three mobile clients:** handoff, holder reload/rejoin without duplicating a player, survivor-only targets, spectating, final server scores; no public fuse.
* **Four mobile clients:** independent touch pages, named handoff and elimination HUD, eliminated phone state, server-scored finish. Attachments contain a full projector stage and a phone screenshot with the ephemeral lobby identifier hidden.
* **Projector cache:** observe real WebGL2 draw and framebuffer-copy calls. The decorated scene must not be copied on every animated draw; resizing must rebuild a narrower background. Wide/narrow crops and the raw counter values are attached. These counters do **not** establish frame rate or prove performance on a physical phone/projector.

The scenarios use the actual server and Three.js renderer, not externally generated mock screenshots. The mobile pages emulate touch devices; they do not constitute a physical smartphone test.
