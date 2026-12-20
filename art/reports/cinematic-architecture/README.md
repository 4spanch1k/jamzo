# Almaty Rush • architecture and return-quarter review

Baseline: `9b58b688`. Scope: existing ARQA and ARBAT street frontages and
lower city only. No touring route, server/authority, track, collision volumes,
vehicles, other games, network or QR changes.

**I1**. Sculpted a continuous convex bronze ribbon and a real barrel-vaulted
glass clerestory for ARQA; ARBAT now has an offset occupied restaurant above
the arcade, a viewing terrace, café windows and copper louvres. New original
retail images sit at the backs of physical rooms; check photo provenance in
[authoring source](../../source/cinematic-architecture/README.md). Replaced
neither the eight archived source images nor the runtime mountain panorama.
The low Almaly quarter uses twenty placed two-wing residential courts: hip
roofs, turned entries, inset rear windows and projecting balconies. The homes
use a single cheap, frustum-culled instanced draw with 380 triangles per
paired structure. Hero roof changes stay on the original sites. All court
bases are checked against the ground datum and all road edges against the
actual GLB extents on 1,600 spline samples.

**I2**. The live 227.305 m comparison showed the bare left-hand lot was
occupied in I1, but the houses still looked like painted boxes. Mapped the
actual archived apartment windows/balcony recesses onto the two wings, using
the existing shared 1024×512 interior atlas: no extra texture, material slot
at runtime, geometry or draw for the houses. Soft cast shadows of the
placement-specific roof volumes, grounded paths and compound gardens are baked
into the existing 1024² district ground; no new render pass or runtime light.

[I1 matched camera pairs](architecture-review.jpg) •
[Actual image hashes, lens and frame counts](inspection.json).
The 227 m view is gameplay; the mall closeup is a labelled inspection lens.
The previous reverse inspection clipped objects to the forward camera,
so we rejected it as a measure of visible emptiness. Integrated QA verifies
the corrected look-back via the normal visibility update for its chosen lens.

The film is not a surveyed reconstruction of Almaty. It still has limited
pedestrian-scale geometry, repeated residential wings and no live reflection
probe in these inexpensive blocks. Ground shadows are a static golden-hour
approximation. The fixed 1080p poses are not a GPU or FPS benchmark.
