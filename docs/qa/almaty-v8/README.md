# Almaty Rush | native 1080p visual evidence

[Before: untouched 1080p gameplay PNG](before/opening-1920x1080.png) · [Six labelled views](before/six-views.jpg) · [Per-frame measurements](before/native-proof.json)

The baseline game is develop dd887e548d4bc87a0aca9b6f2d4f62f503d59941. Real /rush loads the shipped track, meshes and HUD. The opt-in instrument disables the adaptive renderer-quality sampler only in a disposable capture build, and reads back the actual WebGL drawing buffer. It is never enabled in the normal Vite build. During every screenshot the real game clock is paused, the draw counter is confirmed unchanged, and drawingBuffer, canvas backing store, CSS and PNG header must all equal 1920×1080 at DPR 1. The comparison shot follows blue at 7.62 m after pressing Start. The separate car-detail and architecture images inspect those same loaded assets with alternate cameras and no HUD; they are not driver views. Neither these controlled-clock captures nor the measured draw count imply a frame rate on a real GPU.

## Reproduce

In a disposable checkout: install the locked dependencies, compile the workspaces, then run the explicit capture build (do not deploy its dist).

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm -C apps/web exec vite build --config vite.capture.config.ts
BUILD_REV=$(git rev-parse HEAD) JAMZO_NATIVE_CAPTURE=1 pnpm exec playwright test --config apps/web/e2e/native-capture.config.ts almaty-native.e2e.ts --output=test-results/native
```

For Chromium+SwiftShader, additionally set CHROMIUM to the Chromium executable and SOFTWARE=1. Set CAPTURE_PORT for an unused localhost port. Run a fresh, normal pnpm build before any deployment. Four-client integration and hardware performance must be evaluated separately from this controlled capture.
