# Street architecture recovery

Baseline: 25ed08a (asset-only commit over a782981). Nothing in the car,
road, racing rules, or network layer was changed.

* The archived apartment facade (02-street-materials) supplies the 512 px
  apartment skin and the right half of the 1024×512 shop-window atlas. The
  left half retains the original retail interiors. Both malls share their
  existing interior material slot; the inset side windows, sills, sun fins
  and bronze trim are geometry from the Blender source, not billboards.
* The archived granite (04-pavement) is cropped to six staggered courses,
  downsized, mipmapped and repeated in metres on the four curved public
  walks. Their eight previously open ends and the inward faces now reach
  the actual lower city datum. ARQA's end lease has a stairway and landing
  tied to model coordinates. The existing lower-city plane now has service
  lanes, planting courts, curbs and marked rear parking instead of a flat
  mauve fill. No runtime lights, reflection passes or city draw per tenant.
* Rebuild textures: `python3 scripts/art/recover-street-materials.py`.
  Rebuild GLB: `blender -b -t 2 --python scripts/art/build-rush-hero-city.py`.
  Both archived PNGs are unchanged; SHA-256 and origin are in the source
  manifest. No third-party or newly generated imagery.

## Second visual pass

The matching 1920×1080 street inspection revealed an unprotected stair edge,
over-contrasting stone courses and dark, nearly empty lower tenant windows.
The second pass adds proper post-supported handrails, a grounded continuous
lower arcade, varied illuminated retail back walls behind the existing stock
and projecting entry lanterns. The granite keeps its scale and stagger; the
contrast reduction is baked into the image. No additional light, shadow
caster or transparent glazing material was introduced. Both passes passed
`pnpm check` (128 tests, typecheck and production client/server builds).

Manual scope: this is the ARQA/ARBAT demo district, not a citywide upgrade.
Existing mannequins and far silhouettes are still stylized. Smooth water-like
reflections and new car geometry are not part of this recovery.

## Native visual verification

The capture build advances the real solo simulation by 40 ticks (16.195833 m)
and renders the production scene. One output is the unmodified race camera;
the other is a labelled architectural inspection using a fixed camera beside
the street barrier. Both baseline and final were captured after three explicit
settling redraws to exclude asynchronous shadow-map compilation/update.
CSS, PNG and WebGL drawing buffer are 1920×1080, DPR 1; the integral positions
and lens settings are unchanged by revision. No generated illustration has
been used as evidence. Browser was run with the SwiftShader flag; these are
counts and screenshots, *not an FPS or hardware-performance claim*.

| View | Draw calls, before → final | Triangles, before → final |
|---|---:|---:|
| race | 107 → 107 | 82,729 → 84,531 |
| street | 67 → 67 | 50,175 → 51,663 |

[Race: before](architecture-recovery/before-race.webp) · [after](architecture-recovery/refined-race.webp)
[Street inspection: before](architecture-recovery/before-street.webp) · [first pass](architecture-recovery/after-street.webp) · [final](architecture-recovery/refined-street.webp)

Compact images are full-resolution WebP transcodes of browser screenshots.
Uncompressed PNG hashes and actual camera coordinates, draw counts, load
failures and JavaScript exceptions are in [capture.json](architecture-recovery/capture.json).
To render new PNGs, from repository root:
`CHROMIUM=/path/to/chrome node apps/web/bench/almaty-street-views.mjs /tmp/almaty-street-views`.
Use the same script on the asset-only baseline if regenerating the comparison.
