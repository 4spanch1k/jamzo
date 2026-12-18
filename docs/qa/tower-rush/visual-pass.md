# Tower Rush: working room, revised city surface

![Four live teams at six floors, halfway through the round](round.webp)

The host used the standard JAMZO production web bundle and Socket.IO server. This is a capture of a running round, not concept art. The backdrop improvement changes the existing ground and instanced building materials; nothing in the stacking rules or server protocol was replaced.

- In one full room, four independent Socket.IO clients dropped blocks. One disconnected mid-round and resumed with its existing token and player ID. The broadcast acknowledged the disconnect. The server closed the round with scores 12 blue, 11 red, 12 yellow and 12 green; no host page errors were collected.
- In a second room, four independent touch-enabled Chromium browser contexts (390 × 844) joined via the join path encoded by the host QR, tapped the actual **Drop block** control and saw their scores rise to two floors on the host. One controller reloaded and kept its team and working controls. QR presence was checked, not a physical camera scan.
- With the host at 1200 × 840, the game canvas occupied 1028 × 645 CSS pixels at 616 × 387 internal resolution. A short six-floor sample on headless Chromium software WebGL (SwiftShader) produced 18 rendered frames across 3.32 s: **5.13 FPS**, **450 ms p95** interval, **62 median WebGL draws per rendered frame**. This is a software-rendering smoke sample, not a customer-device measurement or proof of stable 60 FPS.
- Production web/server builds, TypeScript, targeted lint and all 46 unit tests passed. Physical phones and hardware-GPU frame times remain unverified. Background blocks still share one wall atlas; this is not photorealism.
