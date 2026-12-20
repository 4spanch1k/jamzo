Baseline `9b58b6883d159363a012695b4e3ce337fb38d8cf`; candidate `1dc77af389c03f93e3238d855f8303a7a585ff54`. Sequence A1 B1 B2 A2 A3 B3, three independent matched pairs. Actual native canvas 1920×1080. Browser 158.0.8127.0, ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). 12 warmup + 36 measured full-lap frames per trial, fresh page and run each time; no adaptive scaling; all eight features enabled. Deterministic replay fingerprint `7d9a7811`, ends at 243.304524 m. All camera/physical states matched.

| Pair | B vs A mean frame time | B vs A p95 |
|---|---:|---:|
| 1 | +3.7% | -29.6% |
| 2 | +16.1% | +63.2% |
| 3 | -4.5% | -14.8% |

| Run | FPS | Mean ms | p50 | p95 | p99 | Max | CPU median ms | GL-timer median ms | Draws | Triangles | >1s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A1 | 1.14 | 875.08 | 761.10 | 1,681.23 | 2,107.49 | 2,172.20 | 6.70 | 667.22 | 103.50 | 74,083.00 | 8.00 |
| B1 | 1.10 | 907.84 | 874.05 | 1,183.53 | 2,191.04 | 2,733.50 | 5.75 | 756.56 | 106.50 | 73,982.00 | 8.00 |
| B2 | 0.99 | 1,012.44 | 913.75 | 1,841.62 | 2,614.08 | 3,016.40 | 4.50 | 815.50 | 106.50 | 73,982.00 | 14.00 |
| A2 | 1.15 | 872.26 | 824.85 | 1,128.20 | 1,883.06 | 2,254.30 | 5.40 | 732.57 | 103.50 | 74,083.00 | 8.00 |
| A3 | 1.21 | 824.47 | 810.70 | 1,230.72 | 1,594.85 | 1,699.60 | 6.60 | 706.13 | 103.50 | 74,083.00 | 5.00 |
| B3 | 1.27 | 786.97 | 776.05 | 1,048.42 | 1,574.24 | 1,833.10 | 4.30 | 688.07 | 106.50 | 73,982.00 | 3.00 |

Median of three relative changes to mean frame time: +3.7% (positive is slower). The software GPU timer and SwiftShader do not predict Apple GPU performance; no hardware 60 FPS result. For hardware, run `pnpm benchmark:almaty` on Mac with installed Chrome and all headless/software overrides removed. Confirm actual WebGL renderer and drawingBuffer.
