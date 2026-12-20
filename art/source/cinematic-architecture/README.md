# Mall interiors • source and usage

**Original generated art, 2026-12-20.** OpenAI ImageGen, 1254×1254 sRGB PNG,
SHA-256 `63715d403a95f8b89c65c6a8efc90744bbf1c8f44da9fab392a8138d7587abac`.
No stock photography, logos or third-party models. This is not one of the
eight archived art inputs. Their bytes and production uses are retained.
The PNG is an authoring original: the client serves only a 1024×512 WebP
atlas. Running `python3 scripts/art/recover-street-materials.py` puts
the new rooms in the left 512×512 tile, with the original recovered
apartment input unchanged on the right. The inner display walls use these
rooms *behind* separate GLB panes, low iron glass, shaded furniture and doors.
The upper café and the ARQA gallery use the same material, no extra texture
binding or inside-out panorama. The lower city, vault, signage, façade
structure and roof geometry are original model work in Blender.

## ImageGen prompt

Production texture atlas for a real-time 3D model: make one square image containing four almost orthographic front elevations of distinct interiors, edge-to-edge in an exact 2-by-2 grid. Each quarter is one complete space seen through an entire missing street wall; NO exterior glass, exterior frames, outer architectural facade, camera perspective exaggerated, typography, letters, logos, border, dividers or gutters. Upper left: a double-height contemporary Almaty department-store lobby, two staggered warm floors with set-back golden bridge, internally lit displays and espresso wood. Upper right: sophisticated dark-teal athletic clothing boutique with tailored red ochre and ivory garments, rail fixtures, tightly controlled warm spotlit cabinets and pale stone. Lower left: full-height modern café, cooking counter behind, brass cylindrical pendants and rich green tile, warm paper lamps. Lower right: calm KZ artisan gallery with amber stone, grouped ceramics, understated bronze contemporary lamps and handwoven indigo rugs. Each square shows genuine room depth, interior beyond, dark ceilings, crisp columns, shadows and softly illuminated bright shelves. Photoreal architectural photography, very detailed and believable, elegant golden-hour commercial interior with a good midtone range, realistic people not necessary. Render only flat albedo/emissive texture image, not a composed game screen or a building exterior.
