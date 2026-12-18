# Bomb Party stage art

midway.webp is original generated scenery, made for JAMZO with OpenAI image generation. It depicts a twilight miniature fairground with a Ferris wheel on the right and illuminated tents on the left. The asset is bundled locally and no external asset service is contacted at runtime.

It is only the distant environment. The contestants, reaction poses, orbiting star, platforms, lighting and confetti are rendered as three-dimensional geometry and driven by game state.

The floor, gallery and scalloped fascia use original JAMZO enamel artwork from `bomb-party-midway.ts`. It is painted into one shared sRGB atlas at stage construction (not per frame); the print follows the real cylinder caps and side walls, with no extra decal geometry or draw pass. Motifs take inspiration from the rounding-board tradition documented in the [Library of Congress Dentzel carousel survey](https://tile.loc.gov/storage-services/master/pnp/habshaer/md/md1300/md1366/data/md1366data.pdf). No historical artwork or external image was copied. Texture setup follows [Three.js color management](https://threejs.org/manual/en/color-management.html).
