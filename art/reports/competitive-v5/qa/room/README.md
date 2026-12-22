# Final competition-room evidence
Runtime: **f0b36b244a99b253a62889c92126acb126de85a6** (both production bundles). This changes only QA. No external service, physical phones or hardware GPU used.

A screenshot of the *displayed* projector QR was decoded offline with libzbar. Four independent 390×844 touch-enabled Chromium clients actually opened its URL, joined four different teams and sent controls to the authoritative game server. A real disconnect/reconnect retained the green ID. All four cars reached 3,162 m over three laps, with 3,162 points shown on each controller. **103.433 s** authoritative race, 1,040 native state packets seen on blue, 702 WebSocket observations via projector DevTools, no page errors. The phone’s chosen marker and four venue markers passed; worst synchronized map anchor error was 1.804 SVG units at 16.300 s.

[Real venue](live-host.png) · [Real touch controller](live-controller.png) · [Local test QR](projector-qr.png) · [Raw observations](room-result.json)

The room shot shows the cars racing in the tunnel on lap two, not just HUD over a blank canvas. Its native 406×228 drawing buffer is deliberate for slow software rendering and is **not** a Full HD render. The separate [deterministic render gallery](../matched/index.html) includes real native 720p, 1080p and 1440p frames. The live room and controller PNGs were captured separately, not synchronized to the same instant; the compositor call spanned 57.717 to 103.433 server seconds on this machine. Actual timestamps and two HUD-free scene-content sanity checks are recorded in the JSON.

The first attempt compared only host-CDP frames while the host was compiling/rendering; that listener still had a countdown state even though the mobile native socket had reached GO. The final test observes the exact confirmed steer and four boosts on the controller and independently checks projector pixels, rendered markers and final server/client scores. No room input or timing fabricated. This is one targeted real-room pass, **not** a claim that every game’s full browser suite passed. An earlier, interrupted cross-game run included a Bomb Party handoff timeout; not re-certified here.

Run production `pnpm build`; install the Playwright Chromium version matched to the repo plus Python/Pillow/libzbar. From the repo root:

```sh
JAMZO_QR_PROOF=1 JAMZO_ROOM_PROOF=1 pnpm exec playwright test apps/web/e2e/almaty-room.e2e.ts --workers=1
```
