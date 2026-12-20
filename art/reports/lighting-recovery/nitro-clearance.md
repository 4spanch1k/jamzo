# The lamp crossing at 39.395 m

[The same native screenshot crop before (left) and after (right)](nitro-clearance.webp). No retouch or generated imagery: x=1300…1919, y=0…269 from two actual 1920×1080 screenshots, DPR 1.

While boosting, the simulated camera passed 0.497 m from one diffuser. Pixel ray at (1550,30) hit that 48-instance batch's lens #4 at 0.442 m and the 24-instance housing #2 at 0.629 m. This explained why the old cap edge was black and appeared white when we first made the emitters wider. Building or skyline changes weren't the cause.

Only camera-near luminaire casings and diffusers smoothly contract in the vertex stage, between 3.5 m (full size) and 1.45 m (clearance). Beyond this distance they are mathematically unchanged. No point lights, shadow changes, CPU update loop or changes to the camera, car, pole positions, or baked practical lighting. On both A/B captures: real game 39.394877699 m, 1.466667 s, FOV 51.29158°, 101 draws, 80,527 submitted triangles, 23 renderer textures; zero browser errors. In the upper-right 620×140 crop the fixed frame was pixel-identical to the diagnostic control with the casings hidden. Other lamps remain in the world. `pnpm check` passed (127 tests and both builds).

Native PNG SHA256: before `306c4a4e21ec3d9e000cf2b389de78a2549b61f3ff626e518c4a5d822ab05b96`; after `081c98eac5e0c822189c43d152300b1feebb6934eb960ead593645355fc70d03`.
