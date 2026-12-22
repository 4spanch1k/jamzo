# Almaty Rush — Pitwall timing desk

Production solo and the room projector share one timing desk; phone controllers retain the route map and real steering controls. Other games and the server are not changed here.

## Art direction

A letterform cut from a mountain switchback; an ivory race number and vermilion start signal; charcoal instrument faces rather than decorative glass; an independent enamel strip for each team. Position is read before team and live distance gap. The centre is left for the racing line. The gear and speed live together while secondary readings stay below them.

Design research: the official [iRacing black-box guide](https://support.iracing.com/support/solutions/articles/31000167257-black-box-screen-information-and-controls) distinguishes standings from a relative list; the [Gran Turismo race display manual](https://www.gran-turismo.com/ie/gt7/manual/race/02) groups shifting, boost and engine feedback. We used those information hierarchies, not screenshots, artwork, fonts or logos. The mobile and projection decisions were informed by the project's Impeccable, Design Taste and animation review guidance.

## Matched live-game alternatives

| Pitwall, selected | Scrutineering, rejected |
|---|---|
| ![Charcoal timing furniture](screens/02-pitwall.jpg) | ![Ivory timing furniture on the exact same paused pose](screens/03-scrutineering-alternative.jpg) |

Both images are from the same paused production canvas at the same station, not a design mock-up. Scrutineering's warm paper fields compete with the snow and draw peripheral attention away from the turn; Pitwall keeps cream numerals readable at both shadowed buildings and the pale sky. After the comparison we increased label and numeral sizing and retained the dark instrument faces. The selected variant alone ships in the runtime; the alternate is in the evidence script.

[Start lights](screens/01-lights.jpg) · [Solo classification](screens/04-classification.jpg) · [Kazakh phone](screens/05-kk-phone.jpg) · [Actual buffer, renderer, station and runtime errors](screens/facts.json).

## Reading the instruments

- Active race gaps are **metres behind the leader**, not an estimate in seconds. Finished competitors use the difference between two actual finish stamps; a competitor still on course displays distance in classification rather than an invented time.
- Rank changes animate by car identity; the number and DOM order update immediately, with reduced-motion support. On TV the highlighted row says “on board” rather than “you”. Nitro lights are based on actual active boost, not availability. The solo non-boosting AI rivals get no false N₂O badges.
- Ground speed is converted from m/s to km/h. Gear and RPM are modeled from actual road speed by the same existing hysteretic gearbox used by engine audio. The shift strip has an accessible native meter. No independent vehicle-health model or damage percentage exists: the count and flash report actual hits/impact.
- Solo 3–2–1 gates its **real** simulation start. Hidden-tab time doesn't consume the lights. The room uses its own authoritative countdown, when supplied; the browser does not delay the venue renderer while cars move on the server. Race-control captions use transitions, so frame updates do not repeatedly announce the same overtake, final lap or contact.
- The map uses the real route spline, course direction, a checkered start/finish, and actual four-car positions. Close markers use leader lines to their true ground anchors. The host/venue contains no keyboard controls.
- Four transparent renders exported from the new production team meshes by the vehicle artist (360×144, 10–13 KB each) are reused as podium art, with no new WebGL context or substitute stock silhouettes. A distinct results screen shows the three highest classified crews and fourth-place strip, explicitly showing distance rather than issuing a finish time a car did not earn. Mobile labels and results are localized for ru, kk and en, including long Kazakh names.

## Reproduce

From a clean project root, install with the pinned pnpm, then run `pnpm check` and `PORT=3826 pnpm start`. Against that server run:

```sh
HOST_URL=http://127.0.0.1:3826 CHROMIUM=/path/to/chromium SOFTWARE=1 node apps/web/evidence/race-desk.mjs
```

Without SOFTWARE=1 the executable can use its available graphics driver. The test uses the production start button, a controlled simulation clock, actual boost input and actual full-race ticks to classification. It asserts red-light ordering, active nitro, three cars in the podium, responsive width and no page errors. These are **UI captures, not real-time FPS measurements,** and the desktop viewport here is 1280×720 (not a Full HD native claim).

## Verification snapshot

HUD feature branch on V4: 200 tests across 49 files, typecheck, client and server production builds passed. At the same 39 m pose, both alternatives rendered a 1280×720 drawing buffer under Chromium SwiftShader. Mobile view was 390×844 with a 390×540 3D canvas. No page errors in this capture. Final classification loads the actual three visible 360px fleet renders (decode() verified). This stage does not measure hardware frame rate. The vehicle branch carries the four WebP masters; the UI and image dependencies are integrated together in V5.

Browser controls: the actual Playwright steering / solo tests passed **3/3** (620×430 desktop, 390×844 touch, one SwiftShader worker, extended timeout; 3.5 minutes). Covered key down, held mouse, keyboard activation, left/right/boost, a real recoverable hit, full finish, Replay and lobby navigation. In the first concurrent 1280×720 run the 30-second desktop click waits timed out, although the touch test passed; those timeouts are not presented as hardware performance results. Scoped HUD CSS, TSX and brand/progress lint are clean without rule suppressions.
