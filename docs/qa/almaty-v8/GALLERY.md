# Almaty Rush | native Full HD capture

[Before: original PNG](before/opening-1920x1080.png) · [After: original PNG](after/opening-1920x1080.png) · [Side-by-side](after/before-after.jpg) · [Six views](after/six-views.jpg) · [Real gameplay MP4](after/gameplay.mp4) · [Native WebGL proof](after/native-proof.json).

![Six real gameplay and art inspection frames](after/six-views.jpg)

Four views use the ordinary game camera: grid, opening straight, active nitro, and turn. Bottom row is labelled inspection: alternate cameras looking at the same real car and shopping center, with their HUD hidden. Each original PNG was independently asserted at 1920×1080 drawing buffer, canvas and screenshot header; both openings follow the real blue car at 7.623611m. The sheet is reduced in size for viewing. Session build 22bc2c41, baseline dd887e54. The uncut selected real-time software-rendered excerpt is 3.44 s, H.264 768×432, not 60-FPS evidence.

**Visual preview, not a release.** On the actual fullscreen host plus four independent controller sockets and SwiftShader, fixed 1920×1080: baseline 2.15 FPS, final 1.23 in one short 6.5s trial each; p50/p95 439/868 vs 778/1484 ms. No real Mac GPU benchmark, total GPU memory or physical-device test. Four browser controllers joined the production server, rejoined with the same player, received scores 292/623/578/623 verified on each, and the rendered QR was decoded. Full project checks: 104 tests passed. Lighting and the parallax streetscape improved, but the city is still sparse and the vehicles/trees visibly stylized compared with the supplied reference: no photorealism or 60-FPS claim.
