# Rocket Rush art

- `steppe-dawn.webp`: original generated matte of a dawn sky over distant steppe foothills.
- `orbital-earth.webp`: original generated matte of the atmospheric rim and cloud cover of Earth from low orbit.
- Both 1536×864 WebP plates are packaged locally. Neither contains the rockets, the cosmodrome, HUD or players. Only the distant sky/horizon crossfades with altitude; rockets, their paint and curved materials, foreground effects, gantries, deck and camera move/render in Three.js.
- The airframes, decals, metallic reflectance, airfield, tiled ground and vapor atlas are made in code. No external texture service is required.

The four original observation-racer liveries share one UV atlas, drawn at startup. Their champagne metal pinlines, wrapped colored saddles and dark panoramic glazing take their visual cues from [the Smithsonian’s Streamline design history](https://airandspace.si.edu/stories/editorial/airplane-and-streamlined-design). No third-party art is embedded. The numbers follow the curved hull rather than a floating decal. [Three.js texture atlases](https://threejs.org/manual/en/textures.html) and [MatCap lighting](https://threejs.org/docs/pages/MeshMatcapMaterial.html) keep the appearance inexpensive.

The launch-apron number boards, concrete panels, team wayfinding and lane paint are original artwork baked together into `grid-apron.webp` (1024×768, RGB). Edit with `python games/rocket-rush/tools/bake_apron.py` (offline, Pillow only). These four signs use the existing apron mesh, not separate transparent planes. They borrow the idea of an event identity shared by the venue and teams from [the IOC's environmental graphics overview](https://www.olympics.com/ioc/news/a-truly-iconic-look); no sports or stock assets were copied. This is a color map rather than lighting data; it uses [Three.js sRGB tagging](https://threejs.org/docs/pages/Texture) and oblique texture filtering.
