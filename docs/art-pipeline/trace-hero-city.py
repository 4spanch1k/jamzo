"""Offline helper for bake-hero-road.py. Blender mathutils BVH; no runtime dependency."""

import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

stage, glb = map(Path, sys.argv[sys.argv.index("--") + 1 :])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(glb), import_pack_images=False)
locations = json.loads((stage / "locations.json").read_text())
vertices, triangles, leaf_uv = [], [], {}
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
            ids = tuple(base + i for i in tri.vertices)
            if (
                alpha is not None
                and mesh.materials[tri.material_index].name == "Elm leaf sprays"
            ):
                uv = mesh.uv_layers.active.data
                leaf_uv[len(triangles)] = [Vector((*uv[l].uv, 0)) for l in tri.loops]
            triangles.append(ids)

tree = BVHTree.FromPolygons(vertices, triangles, all_triangles=True)
surface = np.load(stage / "samples.npy")
sun = Vector((41, 25, -55)).normalized()


def in_shadow(point):
    origin = Vector(point)
    while True:
        hit, _, index, _ = tree.ray_cast(origin, sun, 200)
        if hit is None:
            return False
        if index not in leaf_uv:
            return True
        a, b, c = (Vector(vertices[k]) for k in triangles[index])
        uv = barycentric_transform(hit, a, b, c, *leaf_uv[index])
        ix = int(np.clip(uv.x * (alpha.shape[1] - 1), 0, alpha.shape[1] - 1))
        iy = int(np.clip((1 - uv.y) * (alpha.shape[0] - 1), 0, alpha.shape[0] - 1))
        if alpha[iy, ix] >= 255 * 0.35:
            return True
        origin = hit + sun * 0.005


blocked = np.fromiter(
    (in_shadow(p) for p in surface.reshape(-1, 3)),
    count=surface.shape[0] * surface.shape[1],
    dtype=bool,
)
np.save(stage / "occlusion.npy", blocked.reshape(surface.shape[:2]))
print(
    f"Shadow casters: {len(locations)} placed models, {len(triangles)} triangles; {len(blocked)} sun rays."
)
