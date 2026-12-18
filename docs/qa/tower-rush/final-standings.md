# What a JAMZO audience sees at the end of Tower Rush

The four-team browser regression uses a normal JAMZO room and five independent browser contexts: one host and four touch-enabled controllers. Players enter the join route, submit real touchscreen taps, disconnect one tab after all four have six floors, and reconnect it using that participant's existing browser storage. It checks that the server acknowledges the same player ID, preserves the team and floor count, and accepts more drops after reconnect.

The ending can be the winning height or the clock. The regression compares the four displayed host scores and each controller's personal score with the final broadcast, checks that taps are disabled and verifies winner/tie labels. No round clock, score, outcome, team or game input is injected. The test reads the public broadcast to aim taps, so it measures the integration, not human accuracy.

## Why the finished board changed

In a real before-fix run (blue 12, red 8, yellow 9, green 10), the winning blue site still said “Trimmed”. The state in a finished room no longer ticks; the last placement would not age out, and an unlanded drop could remain labeled “Dropping”. Tower now replaces transient feedback at finish with **Winner** or **Joint first** (localized), restricted to active teams. The rule still comes from server floor counts; inactive sites never win.

![Before: the winning team shows the transient trimmed placement label](final-before.webp)

## Reproduce

Run the existing production build, then `pnpm exec playwright test apps/web/e2e/tower-round.e2e.ts`. The runner starts the JAMZO server. Midround/final PNG and a JSON result are attached to that test. This uses [isolated browser contexts](https://playwright.dev/docs/browser-contexts) and the actual [touchscreen API](https://playwright.dev/docs/api/class-touchscreen). The SVG QR is present and the join path exercised; this is not a physical smartphone camera test. Headless SwiftShader evidence is not a hardware-GPU or 60 FPS result.

## Final candidate result

Four active sites at 6/6/6/6 when Blue disconnected; one returning player and four total, not a duplicate. Final public server scores: Blue **12**, Red **8**, Yellow **9**, Green **10** (height finish). Actual touch drops per client: 13, 8, 9, 10. None of the five clients reported a JavaScript runtime error, a shader compilation error, or WebGL context loss. The production build, type checking and 50 unit tests passed.

![Four six-floor sites after reconnect](touch-midround.webp)

![Final host result with the winning site identified](touch-final.webp)
