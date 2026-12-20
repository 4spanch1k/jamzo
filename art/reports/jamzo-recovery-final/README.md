# Almaty Rush recovery · release candidate

Baseline gameplay was `a782981`. The eight recovered source PNGs are preserved
byte-for-byte at [25ed08a](https://github.com/4spanch1k/jamzo/commit/25ed08a5b115f3f19ccfe9296be075a530276e96).
None were regenerated. This pass does not modify game physics, server authority,
protocol, vehicle models or either repaired asphalt seam. Runtime assets stay in
`apps/web/public/rush-art/`; the artwork originals are outside Vite's public tree.

## Four actual integration passes

| Iteration | Exact source-tree checkpoint | What was changed / noticed |
| --- | --- | --- |
| I1: recovered scenery | [a911a4d](https://github.com/4spanch1k/jamzo/commit/a911a4d6619bf74fb4786e9f7dd700571a4466e7) | Restored two world-fixed skyline layers, foundation walks, granite, planted beds. QA showed camera-independent tower behaviour; its initial placement was too close to the right edge. |
| I2: key, practicals and VFX | [09011ec](https://github.com/4spanch1k/jamzo/commit/09011ec7650c91b04035e44ea4a72a1c326ef8e5) | Warm practical lighting, reconstituted haze/nitro/pad textures, real pickup and contact cues. QA found a luminaire entering the widened camera at 39.395 m. |
| I3: grounding and habitable city | [e92fa91](https://github.com/4spanch1k/jamzo/commit/e92fa91bcc50608eca10d0c4879581330dc916f3) | Corrected Kök-Töbe/hill relationship, grounded lower ARQA entrance, added low-cost walkers. |
| I4: targeted polish and gate | [1369c34](https://github.com/4spanch1k/jamzo/commit/1369c348b00e2cddfb55c40a1f084639782b0867) | Cleared the near-camera lamp, cut wasted skyline fragment work, tuned foliage batches and contact sparks. Final shipping runtime is the same as the I4 gallery tree; only a callback in a test was adjusted for lint. |

Views include grid, retail straight, skyline, bend, active nitro, lap line, car
detail, street architecture, Kök-Töbe, far sector and reverse; both sides of the
asphalt seam are captured. QA cross-checked all thirteen poses against the baseline,
including camera and car matrices, FOV, true 1920×1080 WebGL buffer, and PNG hashes.
The exact nitro frame's 450×90 sky region went from 58.84% black in I2 to 0% in I4.
These are genuine WebGL images. The private supplied reference is not checked in.

The main remaining visual gaps versus the illustrated reference are density of
the far streets and foliage, surface detail and warmth of facades, and peak/skyline
composition at the opening; the result is not photorealistic 1:1. The new trees
use the previous baked static shadow shapes; the accepted seam is retained.

## Production pack

`pnpm check`: 137 tests, lint/typecheck and web/server production builds.
The standalone package includes Node dependencies, production server and client,
no source raster files. Started from the archive layout, `/health` returned OK,
`/rush` and all accepted assets served, Socket.IO polling handshake worked.
Node.js 22+; run `node apps/server/dist/index.js` then open
`http://localhost:3001/rush?lang=en`. Archive SHA-256:
`db71b6d8741cc20f7e384ac415f8ab94e9193e258aa9aed3d9f787cf1fcfd746`.

## Full circuit footage

The attached review video is a continuous frame export of the real production
solo renderer and gameplay HUD playing a full lap: 0–243.305 m, 129 sequential
images, 960×540, 8.60 seconds at 15 encoded frames per second, no interpolation or
montage. It is not an uninterrupted wall-time GPU capture and does not establish
runtime FPS. Raw gallery and camera metadata are in [recovery-qa](../recovery-qa/).

## Paired performance

Quiet ordered A1 → B1 → B2 → A2 at actual 1920×1080, adaptive resolution disabled,
all effects enabled, 30 warm-up frames and 120 measured per trial, same controls
and four-car pose fingerprint `c13de8f2`, finish 243.304524 m. Chromium SwiftShader
software renderer, not Apple GPU. Milliseconds are completed-render intervals;
CPU/GPU columns are medians from the instrumented loop/software device.

| Run | FPS | Mean ms | p95 ms | p99 ms | CPU ms | GPU ms | Median draws | Median triangles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A1 | 1.48 | 677.05 | 1440.60 | 2233.96 | 3.25 | 531.81 | 96 | 70,540 |
| B1 | 1.30 | 771.08 | 1183.40 | 1594.57 | 3.50 | 690.49 | 103.5 | 73,548 |
| B2 | 1.38 | 726.77 | 1084.43 | 1277.84 | 3.45 | 631.95 | 103.5 | 73,548 |
| A2 | 1.55 | 645.23 | 951.17 | 1225.45 | 3.35 | 548.36 | 96 | 70,540 |

Mean frame time regressed by 13.89% and 12.64%; p95 direction differed.
Neither the added artwork nor these measurements justify a 60 FPS claim.
The art recovery is on the requested performance branch only, not an approval to
merge to develop or main. Next performance check: identical foreground-approved
settings on actual Apple GPU, then target the extras with the highest verified
cost instead of globally turning off shadows or reflections.

On the Mac run `pnpm benchmark:almaty --all-on --through-lap --modes=1080p --warmup=30 --frames=120 --repeats=3`
on both revisions, without `--software`.

Independent native QA: [final visual gallery and pose audit](https://github.com/4spanch1k/jamzo/tree/b1614cea090e0a3b483c09033aa054aa7ebbc607/art/reports/recovery-qa). Keyboard and touch/retry passed. In the independent room run, four controllers decoded the QR and drove, but the full disconnect/reconnect assertion failed in the initial browser harness. This is not a claim of a clean network pass; server, shared protocol and rules are byte-identical to the accepted version. Verification of a complete room finish remains separate.
