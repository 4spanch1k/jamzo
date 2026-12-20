# Recovery baseline: Almaty Rush

Runtime and authored scene are exactly `a782981`; archival checkpoint `25ed08a` introduced the eight original source assets and ledger, not rendering changes. The local QA-only checkout recorded in `gallery.json` (`c9f32ca`) has **identical Git tree** `4568dce2ce40c6fac6a9c4ca8190b35a8d03b5ca` to remote commit `13976722`. This is NOT the final integration.

- 13 actual native PNGs (10 normal driver views and three labelled diagnostic lenses). Chromium 158, Linux SwiftShader, DPR 1, 1920×1080 canvas/CSS/actual WebGL buffer, adaptive resolution off. Measured at a frozen single frame before & after every screenshot. No JavaScript, console, or HTTP errors; all scene assets loaded.
- Production race physics and inputs, not a mocked lineup. Nitro: 39.395 m; road join captured at 157.303 m and 164.303 m. The line is crossed at 242.805 m; an entire lap is 240 m. Per-image SHA-256, positions, camera/vehicle matrices, draw calls, triangles, and scene texture estimate included in accompanying JSON. These are not timing results.
- Before/after film comparison must use these exact poses. Full-size PNGs are archived in the owner's two **Almaty-Rush-baseline-native** ZIPs. The GitHub JPEG contact sheet is only a navigation aid; the owner’s reference is not in Git.
- Fixed scenery defect reproduced: at 67.178 m a horizontally reversed lens makes **no pixel difference** to 190,000 sky pixels (x=420..1419, y=120..309); mean absolute channel difference [0,0,0]. These pixels should show a different view when the camera turns. The reference also has a layered city and planted hills between the mountains and mall; baseline leaves an almost vacant gap and a flat retail roof plane. Wheels, recognizable team paint and translucent optics are already present. Subsequent iterations should not trade these for a brighter image.

Reproduction from repository root with a locally installed browser (omit SOFTWARE on hardware):
```sh
CHROMIUM=/path/to/chromium SOFTWARE=1 node apps/web/evidence/recovery-gallery.mjs /tmp/almaty-before
python3 apps/web/evidence/compare-recovery.py /tmp/almaty-before /tmp/almaty-after /tmp/almaty-pairs
CHROMIUM=/path/to/chromium SOFTWARE=1 node apps/web/evidence/full-lap.mjs /tmp/almaty-film
```
No private reference, CSS sky, or AI-generated frame was substituted for a gameplay screenshot.
