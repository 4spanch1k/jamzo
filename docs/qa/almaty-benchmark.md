# Almaty Rush: local GPU benchmark

On the MacBook Air use the performance branch, Node 24, the repository's pnpm and installed Google Chrome (stable, with graphics acceleration on). From a clean checkout install project dependencies with `pnpm install --frozen-lockfile` once. Then run:

```sh
pnpm benchmark:almaty
```

The command builds the dedicated diagnostic variant in production mode into a temporary directory, serves only on loopback, launches Chrome without software/GPU overrides and writes `artifacts/almaty-benchmark/<timestamp>/index.html`, raw `results.json`, and held-frame PNGs. No production API, live network room or macOS screen-recording permission is needed. Keep Chrome in the foreground on the main display, the laptop on power, avoid heat/background load, and repeat under comparable conditions. Native reads the macOS main display's reported physical pixel dimensions, not the desktop's scaled UI size. On a multi-display Mac put Chrome on the primary display. Exact physical backbuffer dimensions, actual renderer, all switches and a pose/camera fingerprint must match within each resolution for a result to count; unknown or software rendering fails the normal run. Frame rates describe this controlled replay, not panel scanout or four live phones.

Default covers three repetitions at 1280×720, 1920×1080 and native. Each block includes full quality and all eight single-off variants in seeded varying order. A second block re-runs all four combinations of the two highest observed frame-time savings. Positive standalone savings mean fewer milliseconds per frame, negative values can reflect noise; the interaction is a paired difference of differences, not a sum. Report test resolution, renderer, frame-time spread, and between-repeat variation with any recommendation. Check GPU time per frame only when supported and valid; a null isn't zero. Keep graphics unchanged if gains are within repeat variability. A separate full-quality Chromium trace clips JS/GC to the measurement interval. The matrix never traces or takes screenshots in that interval.

Useful commands:
```sh
pnpm benchmark:almaty --modes=1080p
pnpm benchmark:almaty --all-on --through-lap --modes=1080p --frames=120 --warmup=30 --repeats=3
pnpm benchmark:almaty --smoke
pnpm benchmark:almaty --modes=720p,1080p --frames=180 --repeats=5
pnpm benchmark:almaty --help
```
For cloud debugging only: `pnpm benchmark:almaty --software --chrome=/path/to/chromium --quick-matrix --cpu-trace`. Software and short runs are diagnostic, never Mac performance evidence. If macOS cannot identify the primary panel the native mode fails instead of guessing. A failed run retains completed trials and its error in the report. Do not compare outputs across different aspect ratios as if they were the same camera.
