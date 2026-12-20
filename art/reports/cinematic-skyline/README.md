# Alatau on the return bend

[Matched in-game views, baseline left / cinematic right](matched-turn.webp) · [capture settings, exact transforms, counters and original PNG hashes](measurements.json).

The recovered skyline feathered two complete photographs over 17 degrees. On the return bend this put transparent pink sky **through** the mountain and buildings. The shoulder of the mountain now meets the sky along the original rock outline. An offline edge trace is guided through saddles on the existing southern photograph. The shoulders gradually recede into the plain, but the mountain itself stays opaque. The original Kok-Tobe tower, hill, residential roofline, and the separate 350 m city / 3.2 km mountain depths remain world-anchored. The photographic snow has greater angular height, more neutral sunlit snow and stronger local rock/snow contrast.

**Review and rework:** The first export ([1bed360](https://github.com/4spanch1k/jamzo/commit/1bed3605b4aa66841c7b1fe5ca93c96961171f8f)) removed the original feather. Reviewing the unwrapped atlas exposed another defect: the receding shoulder compressed apartment storeys below the city datum and stretched the last photograph row. In the reviewed version only terrain *above* that datum recedes; two independently shaped saddles break up the rounded silhouette. The lowest unobservable area blends into ground colour, not columns of the bottom scanline.

**Native pair:** Matched 1920×1080 WebGL drawing buffers, CSS viewports and PNGs; fixed DPR 1, real solo gameplay, no camera override. Three views recover the reported moment from the prior lap at 204.077, 215.989 and 227.805 m. The contact sheet contains upper crops to make the skyline readable. The opening verifies that preserving the tower and existing southern plate did not require a screen-fixed backdrop. No generated scenes are used.

**Cost:** Same production scene code, shell geometry, one batched draw, one sampled atlas, 1,220 horizon triangles, 5,592,464 bytes of native ETC2/EAC blocks (not total VRAM). Native gzip transfer: 1,325,137 → 1,349,212 bytes; 3K WebP fallback: 268,508 → 294,552 bytes. No runtime masking, new texture lookup, dynamic light or live reflection. This visual run does not measure Mac hardware FPS.

**Limits:** The two recovered panoramas are still depth layers, not a surveyed 3D reconstruction of the Alatau. Roads, nearby meshes and street-level voids belong to their respective scene passes. The southern sky does not have all the warm scattered clouds of the private reference.

Regenerate with the existing Pillow / NumPy / etcpak exporter: `python scripts/art/bake-rush-city-horizon.py`. The original images are unchanged; their existing provenance applies. The private target image is not embedded in this report.
