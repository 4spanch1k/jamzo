Baseline `9b58b6883d159363a012695b4e3ce337fb38d8cf`; candidate `a4ff29ffcbecbc2f01bb7844a133db89a9a8f034`. Sequence A1 B1 B2 A2 A3 B3, three independent matched pairs. Actual native canvas 1920×1080. Browser 158.0.8127.0, ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). 24 warmup + 72 measured full-lap frames per trial, fresh page and run each time; no adaptive scaling; all eight features enabled. Deterministic replay fingerprint `a145dd18`, ends at 243.304524 m. All camera/physical states matched.

| Pair | B vs A mean frame time | B vs A p95 |
|---|---:|---:|
| 1 | +4.9% | +9.1% |
| 2 | +1.1% | -11.4% |
| 3 | -2.0% | -18.4% |

| Run | FPS | Mean ms | p50 | p95 | p99 | Max | CPU median ms | GL-timer median ms | Draws | Triangles | >1s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A1 | 1.03 | 969.40 | 924.35 | 1,569.74 | 2,329.67 | 2,933.10 | 6.95 | 822.76 | 103.50 | 73,873.00 | 26.00 |
| B1 | 0.98 | 1,016.93 | 924.80 | 1,713.20 | 1,978.25 | 2,116.20 | 5.15 | 853.00 | 106.50 | 74,058.00 | 32.00 |
| B2 | 1.22 | 820.73 | 771.90 | 1,206.06 | 1,749.89 | 2,283.10 | 3.70 | 686.31 | 106.50 | 74,058.00 | 9.00 |
| A2 | 1.23 | 811.53 | 744.65 | 1,361.14 | 1,599.99 | 1,883.00 | 3.65 | 636.00 | 103.50 | 73,873.00 | 14.00 |
| A3 | 1.24 | 809.22 | 783.45 | 1,266.38 | 1,470.07 | 1,597.30 | 4.20 | 684.15 | 103.50 | 73,873.00 | 8.00 |
| B3 | 1.26 | 793.23 | 749.05 | 1,033.20 | 1,416.86 | 2,233.50 | 3.70 | 663.77 | 106.50 | 74,058.00 | 9.00 |

Median of three relative changes to mean frame time: +1.1% (positive is slower). The software GPU timer and SwiftShader do not predict Apple GPU performance; no hardware 60 FPS result. For hardware, run `pnpm benchmark:almaty` on Mac with installed Chrome and all headless/software overrides removed. Confirm actual WebGL renderer and drawingBuffer.

One extra A2 setup was explicitly rejected because the asset-loading activity counter changed during its sample. No FPS from the invalid sample were used. A fresh independent A2 was used in the three valid pairs.
