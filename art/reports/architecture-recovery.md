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
