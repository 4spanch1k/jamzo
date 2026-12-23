# Almaty V6 contact QA

Use `/rush?physics=1` for a live road-plane diagnostic inset. Select a car (1–4). The outline is the physics hull, not an artist's rectangle. White is the centre of mass; mint points along the measured world velocity (0.22 seconds); amber marks the recent physical contact patch and onset impulse (0.45 metres per kN·s). The inspector shows signed yaw rate and slip in degrees plus the solver's active tyre-grip multiplier. It is absent by default. Reference the recipient's local road axes for normals; VFX, camera and contact authority remain independent.

```sh
node --import tsx apps/web/evidence/v6-contact-audit.mts --gate-v6
node --import tsx apps/web/evidence/v5-contact-cost.mts
CHROMIUM=/path/to/chrome node apps/web/evidence/v6-physics-inspector-smoke.mjs artifacts/physics-debug
CHROMIUM=/path/to/chrome node apps/web/evidence/contact-v6/capture.mjs artifacts/contact rear corner rub jets
CHROMIUM=/path/to/chrome node apps/web/evidence/v6-wait-race.mjs artifacts/full-race
```

The corpus reuses the same 1,280 seeded fixtures on both revisions. The V5 baseline SHA is `9d4c1fda93e56b5be5baa275ed9c25f8eb0e4c33`. The energy statistic is for **one isolated solver invocation**; it does not attempt to enforce energy conservation on a powered car. Mass/inertia are explicit in each JSON. For baseline V5, which has no mass calibration exports, the values are documented normalization proxies; relative restitution is independent from that choice.

Controlled contact clips use recorded poses from the real 60 Hz fleet solver and screenshots from the actual game renderer. A controlled initial grid is not a natural matchmaking start. Time is paced at **one quarter simulation speed** to inspect the impact; this is not an FPS video. Full-race footage instead uses the unmodified normal solo game, browser compositor and native wall-clock timestamps. Software-rendered benchmarks cannot certify a physical Mac GPU.
