"""Offline helper for bake-hero-road.py. Blender mathutils BVH; no runtime dependency."""

import json
import sys
from pathlib import Path

import bpy
import numpy as np
from math import cos, sin, sqrt
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

stage, glb = map(Path, sys.argv[sys.argv.index("--") + 1 :])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(glb), import_pack_images=False)
locations = json.loads((stage / "locations.json").read_text())
vertices, triangles, leaf_uv, diffuse = [], [], {}, []
retail_emitters = []
leaf_map = stage / "foliage.npy"
alpha = np.load(leaf_map) if leaf_map.exists() else None
for name, px, py, pz, yaw, scale in locations:
    root = bpy.data.objects[name]
    co, si = np.cos(yaw), np.sin(yaw)
    for obj in (root, *root.children_recursive):
        if obj.type != "MESH":
            continue
        mesh = obj.data
        mesh.calc_loop_triangles()
        base = len(vertices)
        for v in mesh.vertices:
            bx, by, bz = obj.matrix_world @ v.co
            # glTF +Y up/+Z front ↔ Blender +Z up/−Y front.
            x, y, z = bx * scale, bz * scale, -by * scale
            vertices.append((px + co * x + si * z, py + y, pz - si * x + co * z))
        for tri in mesh.loop_triangles:
            material = mesh.materials[tri.material_index].name
            if material == "Lit retail interior":
                # Actual textured showroom triangles, not a guessed line of new point lights.
                a, b, c = (np.asarray(vertices[base + k]) for k in tri.vertices)
                cross = np.cross(b - a, c - a)
                area = np.linalg.norm(cross) / 2
                if area > 0.08:
                    retail_emitters.append(((a + b + c) / 3, cross / (2 * area), area))
            if material in {"Low iron shopfront", "Lit retail interior", "Architectural light"}:
                continue  # optically thin clear glazing is not a solid wall
            ids = tuple(base + i for i in tri.vertices)
            colors = mesh.color_attributes.active_color
            if colors is not None:
                i = tri.loops[0] if colors.domain == "CORNER" else tri.vertices[0]
                albedo = list(colors.data[i].color[:3])
            else:
                albedo = [0.36, 0.29, 0.22]
            diffuse.append(albedo)
            if (
                alpha is not None
                and mesh.materials[tri.material_index].name == "Elm leaf sprays"
            ):
                uv = mesh.uv_layers.active.data
                leaf_uv[len(triangles)] = [Vector((*uv[l].uv, 0)) for l in tri.loops]
            triangles.append(ids)

tree = BVHTree.FromPolygons(vertices, triangles, all_triangles=True)
surface = np.load(stage / "samples.npy")
sun = Vector((41, 15, -55)).normalized()


def first_hit(point, direction, reach=200):
    origin = Vector(point)
    limit = origin + direction * reach
    while True:
        remaining = (limit - origin).dot(direction)
        if remaining <= 0:
            return None
        hit, normal, index, _ = tree.ray_cast(origin, direction, remaining)
        if hit is None:
            return None
        if index not in leaf_uv:
            return hit, normal, index
        a, b, c = (Vector(vertices[k]) for k in triangles[index])
        uv = barycentric_transform(hit, a, b, c, *leaf_uv[index])
        ix = int(np.clip(uv.x * (alpha.shape[1] - 1), 0, alpha.shape[1] - 1))
        iy = int(np.clip((1 - uv.y) * (alpha.shape[0] - 1), 0, alpha.shape[0] - 1))
        if alpha[iy, ix] >= 255 * 0.35:
            return hit, normal, index
        origin = hit + direction * 0.005


blocked = np.fromiter(
    (first_hit(p, sun) is not None for p in surface.reshape(-1, 3)),
    count=surface.shape[0] * surface.shape[1],
    dtype=bool,
)
np.save(stage / "occlusion.npy", blocked.reshape(surface.shape[:2]))
print(
    f"Shadow casters: {len(locations)} placed models, {len(triangles)} triangles; {len(blocked)} sun rays."
)

# Low-frequency sky occlusion / one diffuse bounce. At ~0.9 m spacing we sample
# twenty cosine-weighted hemisphere directions, gathering sunlight on the first
# actual visible facade. Store linear irradiance; sky visibility stays separate.
GI_STEP = 8
directions = [
    Vector((sqrt(t) * cos(i * 2.39996), sqrt(1 - t), sqrt(t) * sin(i * 2.39996)))
    for i in range(20) for t in [(i + 0.5) / 20]
]
coarse = surface[GI_STEP // 2::GI_STEP, GI_STEP // 2::GI_STEP]
gi = np.zeros((*coarse.shape[:2], 4), dtype=np.float32)
for row, samples in enumerate(coarse):
    for col, p in enumerate(samples):
        for d in directions:
            result = first_hit(p, d, 55)
            if result is None:
                gi[row, col, 3] += 1
                continue
            point, normal, index = result
            if normal.dot(d) > 0:
                normal = -normal
            n_dot_l = max(0, normal.dot(sun))
            if n_dot_l > 0 and first_hit(point + normal * 0.015, sun) is None:
                gi[row, col, :3] += np.asarray(diffuse[index]) * n_dot_l
gi /= len(directions)
np.save(stage / "indirect.npy", gi)
print(f"Diffuse gather: {coarse.shape[0]*coarse.shape[1]*len(directions)} sky rays, mean sky visibility {gi[:,:,3].mean():.3f}, reflected RGB energy {gi[:,:,:3].mean():.4f}")

# Project luminous displays onto the coarse receiving chart. Actual walls and
# trees occlude the finite light patches; clear facade glass transmits them.
receivers = coarse.reshape(-1, 3)
irradiance = np.zeros(len(receivers))
for center, normal, area in retail_emitters:
    ray = center - receivers
    dist = np.linalg.norm(ray, axis=1)
    direction = ray / np.maximum(dist[:, None], 0.01)
    cosine = np.maximum(0, direction[:, 1]) * np.abs(direction @ normal)
    solid_angle = area * cosine / (dist * dist + area * 0.25)
    for i in np.flatnonzero((solid_angle > 0.00025) & (dist < 35)):
        if first_hit(receivers[i], Vector(direction[i]), dist[i] - 0.04) is None:
            irradiance[i] += solid_angle[i]
np.save(stage / "retail.npy", irradiance.reshape(coarse.shape[:2]).astype(np.float32))
print(f"Visible showroom irradiance: {len(retail_emitters)} luminous patches, max {irradiance.max():.5f}, {np.count_nonzero(irradiance)} receivers")
