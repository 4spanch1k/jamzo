# Almaty V5: authoritative car contacts

The invisible 6.55 m following-gap brake and denied merges are gone. Solo rivals still *choose* safe lanes, but every body uses the same contact solver. The server owns the fleet; the solo game uses the same 60 Hz tick. Snapshot fields are additive: a contact is not a barricade hit, and a client cannot send a contact, impulse or location.

* The broad phase rejects distant stations (with the lap seam wrapped). For neighbouring cars, a ~2 m Hermite survey of the render spline reconstructs each chassis's **world** position and local tangent. The [shared, coachwork-fitted 12-vertex footprints](../hull/README.md) take both chassis yaw and the tighter distance on the inside of a bend into account. A separate render-side regression samples 12,648 positions at ±6 m/centre. Against Three's actual spline the p95 centre error was 3.0 mm and the worst was 27.3 mm, not zero.
* SAT.js supplies the separating axis and penetration depth. Equal-mass normal impulses and positional corrections resolve the four bodies in stable order. Positional correction is not added to forward speed. Nitro increases restitution; a side impact briefly reduces available grip rather than disabling controls. That window is not renewed by continuous rubbing. On a fence hit, the physical footprint hits the 7.32 m inner face, rebounds, and loses a bounded fraction of forward speed. A floor prevents a moving car being reversed by an extreme contact.
* Each pair/wall has its own re-arm time. A shared event ID follows the original fixed frame and stable team slots; the sides receive opposite world impulses in their respective frames. A pileup may replace one car’s most recent event on a single tick; the solver still resolves all pairs. Existing suspension consumes lateral/yaw/acceleration telemetry; sound/visual consumers can additionally use the event. The simulation is an arcade 2-D hull solver, not a suspension or rollover rigid-body replacement.
* Tests exercise genuine rear transfer across start/finish, enhanced nitro, door-to-door contact, releasing a blocked merge, steering from an ordinary racing lane to push a rival into the fence, a three-car chain, four-body traffic, sparse room slots, and a full three-lap solo replay with actual impacts. The no-intersection tests now examine the oriented footprints rather than the old rectangular headway. The scripted driver is allowed to strike a barricade **only** if a real side contact is still affecting grip or sliding it towards the barrier, and a fork without rivals clears that same gate after the same button presses.

### Engine choice

Reviewed [Planck](https://github.com/piqnt/planck.js), [SAT.js](https://github.com/jriecken/sat-js), [Matter.js](https://github.com/liabru/matter-js), [cannon-es](https://github.com/pmndrs/cannon-es) and [CarPhysics2D](https://github.com/spacejack/carphysics2d). Planck is feasible, not rejected as slow: its polygon manifold identified the same 30,000 overlaps in 60,000 queries as SAT, and in the saved run Planck was faster (0.537 vs 0.643 µs median). A full Planck/Matter world would introduce a second velocity/angle integrator alongside the established tyre and route model; cannon-es adds unnecessary 3-D rigid bodies; CarPhysics2D models steering, not this contact narrow phase. Adopted SAT.js 0.9.0 (MIT, npm distribution includes its LICENSE) for manifolds and retained the existing race authority. On the tested esbuild browser import the isolated minified gzip was **2,739 B for SAT, 45,539 B for the Planck narrow-phase exports, and 45,521 B for the Planck world exports**. These isolate the libraries, not the whole game. Planck was only installed outside the project for comparison.

Five 12,000-tick runs of the four-car CPU model measured 13.2–40.3 µs/tick (median 18.3 µs) on this shared cloud worker. This does not measure FPS, GPU work, networking or Mac hardware. Full raw measurements and checksums are in [physics-profile.json](physics-profile.json). To reproduce:
```sh
node --import tsx scripts/gameplay/profile-almaty-contact.cjs
# Optional isolated research comparison, not needed to build or play:
npm install --prefix /tmp/planck-trial --no-save --ignore-scripts planck@1.5.1 sat@0.9.0
node --import tsx scripts/gameplay/profile-almaty-contact.cjs /tmp/planck-trial
# Re-bake only when the actual client circuit changes, then run the render-side survey:
node --import tsx scripts/gameplay/bake-almaty-contact-road.cjs
pnpm exec vitest run games/almaty-rush/src apps/web/src/rush-contact-road.test.ts
```

### Entry-point proofs

- [Stock four-team, three-lap Game SDK trace](stock-room-replay.json): rear rows boost at race +100 ms, all four aim for centre at +600 ms; four distinct contacts from all four slots in about 83 ms. No synthetic car placement. Regenerate: `node --import tsx scripts/gameplay/replay-almaty-contact.cjs`.
- [Four independent foreground/mobile Chromium sessions' observed snapshots](four-phone-observations.json): the real phone button and stock production server produced an equal contact ID, partner slot and signed normals on all four phone sessions in the successful take. The host was used to create the room; this file does not assert host delivery. Under shared software rendering, one of two consecutive runs missed the 15 s observation window. The live evidence probe is opt-in rather than a mandatory deterministic CI gate:
  `JAMZO_CONTACT_PROOF=1 CAPTURE_PORT=3297 CHROMIUM=/path/to/chromium SOFTWARE=1 pnpm exec playwright test --config=apps/web/e2e/native-capture.config.ts almaty-contact.e2e.ts` after `pnpm build`. A passed probe is not proof of a physical phone, every network, or smooth GPU playback.
- The bundled MIT notice ships in `apps/web/public/rush-art/sat-LICENSE.txt`.
