# Almaty Rush V5: vehicle provenance & runtime contract

All four models are fictional. No automaker name, badge or sponsor mark is included. A car choice is a visual team assignment, not a different class of handling.

| Team | Car and silhouette | Author / source |
|---|---|---|
| Blue | Low two-seat GT fastback, flowing roof, twin ivory deck stripes, full-width rear light guide, original venturi trim | WillItBlender, **Sports Coupe (red)**, [source asset](https://willitblender.dev/assets/fdfb85f7-0b50-43f7-a1a4-4e38ffccedce), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/); existing JAMZO GT rebody and rear fascia retained. |
| Red | Cab-forward mid-engine wedge, flying buttresses, stepped engine louvers, dark side intakes, asymmetrical pinlines and arrow tail lamps | Original JAMZO Blender coachwork; CC0 WillItBlender mechanical wheel cores and exhausts as above; JAMZO split forged rims, bespoke mirrors and rear aperture. |
| Yellow | Long-hood, wide-shouldered muscle notchback, induction scoop, charcoal hood stripes, ducktail, quad round heads and three rear slashes per side | Original JAMZO Blender coachwork; same CC0 running gear. |
| Green | Upright tuner coupe, flared arches, hood gills, twin-pylon rear wing, raised sill pinlines and four round LED rings | Original JAMZO Blender coachwork; same CC0 running gear. |

[Quaternius Cars](https://quaternius.com/packs/cars.html), [Sports Car on Poly Pizza](https://poly.pizza/m/1mkmFkAz5v), [Racing Car on Poly Pizza](https://poly.pizza/m/EMcTJiXibv) and [Kenney Car Kit](https://kenney.nl/assets/car-kit) were considered, **not redistributed**. Existing detailed CC0 mechanicals fit the tuned tyre contacts and already include individual discs, calipers, separate tyres, barrels, spoke and hub geometry. Retaining them also avoids four unrelated axle conventions. New coachwork has its own mesh topology, light clusters and body architecture, rather than scaling a single mesh or recolouring four models. Original V5 geometry contains no third-party textures or downloaded models. The existing GT fascia and material history are recorded in [SCENE-ASSETS.md](apps/web/public/rush-art/SCENE-ASSETS.md).

## Rebuild

From the repository root with Blender 4.3.2 and Python 3:

```sh
blender -b -t 1 -P docs/art-pipeline/build-v5-coachwork.py -- /tmp/v5-coach.glb
python3 docs/art-pipeline/pack-v5-garage.py /tmp/v5-coach.glb apps/web/public/rush-art/coupe.glb
```

The packer reads the tracked donor from immutable commit `b50043aa2fdedefe8dec65068d5b13caf2169385` (fetch it first in shallow clones). One GLB contains the donor and three new bodies; wheel vertex data is stored only once in the file. Blender source and build tools are not shipped with the web client.

## Rendering and physics

- Materials are batched per car, PBR enamel/clearcoat with one shared livery shader, trimmed glazing, emissive light guides and the existing environment reflections. Blue's rear panel retains its existing baked lamp atlas.
- Native Three.js distance LOD begins at 53 m (12% hysteresis). The outer body, colour, glass, tail signature and wheel silhouettes persist; small brake/spoke/trim geometry is dropped. Diagnostic switches remain independent.
- Render-space forward is −Z; all use the same axle positions, 0.311 m nominal tyre radius, independent road contacts, front steering, visual body suspension and twin exhaust anchors (X ±0.38 m, Y 0.338 m, Z 2.18 m). Shadow/contact rig is unchanged. Meshes are visual only: no server, network, mass, collider or collision policy lives in this module.


## Review captures and UI bakes

The [grid and four rear three-quarter photographs](art/reports/almaty-v5/vehicles/) are 768 × 432 WebGL frames from the actual `/rush` route. The close images use explicitly labelled inspection cameras on the live starting grid. The capture waits for every body and the city panorama to appear before shooting. The [mesh inventory](art/reports/almaty-v5/vehicles/mesh-facts.json) reports submitted model triangles/material batches separately from whole-scene counts; neither is an FPS measurement.

The four 360 × 144 alpha WebPs in `apps/web/public/rush-art/fleet-v5/` are UI portraits baked from the same geometry and materials, isolated under studio lighting. They are not gameplay evidence. Reproduce both outputs with `BAKE_ICONS=1 CHROMIUM=/path/to/chrome node apps/web/evidence/vehicle-garage.mjs art/reports/almaty-v5/vehicles`. Pass `SOFTWARE=1` only when intentionally using SwiftShader. To recalculate geometry counts: `node --import tsx apps/web/evidence/vehicle-inventory.mts`.

Remaining art limits: these are bespoke arcade vehicles, not photogrammetry assets. Reflections are the existing environment maps, not real-time mirrored surroundings. All teams deliberately share the same axle and tyre contact geometry; variation comes from coachwork, rim faces, optics, paint and trim.
