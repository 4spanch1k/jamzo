"""Rebuild the JAMZO GT on top of the tracked, CC0 base coupe.

blender -b -t 1 -P docs/art-pipeline/style-almaty-coupe.py -- base.glb coupe.glb
Input: coupe.glb at JAMZO commit 291658f. Use real chase coordinates here:
+z rearward, +y up. Blender exports Y-up and the game turns the car 180°.
"""

import math
import sys
from pathlib import Path

import bpy

src, dst = map(lambda p: str(Path(p).resolve()), sys.argv[-2:])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for obj in list(bpy.context.scene.objects):
    if obj.name in {"car_cabin", "rear_diffuser", "taillight_bar"} or obj.name.startswith(
        ("exhaust_tip_", "headlight_")
    ):
        bpy.data.objects.remove(obj, do_unlink=True)

def part(name, material, vertices, faces, smooth=False):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(-x, z, y) for x, y, z in vertices], [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(bpy.data.materials[material])
    for face in mesh.polygons:
        face.use_smooth = smooth
    return obj

def loft(name, material, rings, smooth=False):
    count = len(rings[0])
    faces = [(j * count + i, (j + 1) * count + i,
              (j + 1) * count + (i + 1) % count, j * count + (i + 1) % count)
             for j in range(len(rings) - 1) for i in range(count)]
    faces += [tuple(range(count)), tuple(reversed(range((len(rings) - 1) * count, len(rings) * count)))]
    return part(name, material, [v for ring in rings for v in ring], faces, smooth)

# Beltline follows the wider rear haunch; a continuous shoulder gives the glass
# its coupe silhouette without screen-space outlines or decals painted onto glass.
# (distance along car, half-width at belt, half-width of roof, belt / crown height)
stations = [
    (-1.06,.61,.53,.766,.777), (-.98,.67,.58,.772,.822),
    (-.63,.735,.575,.783,1.105), (-.34,.741,.574,.799,1.274),
    (-.27,.744,.574,.8,1.301), (.02,.751,.576,.804,1.337),
    (.13,.754,.58,.812,1.342), (.20,.757,.583,.815,1.341),
    (.48,.766,.589,.823,1.312), (.55,.766,.59,.824,1.294),
    (.94,.746,.576,.834,1.157), (1.31,.688,.55,.838,.962),
    (1.48,.63,.5,.84,.857),
]
rings=[]
for z, w, r, belt, crown in stations:
    side=[(r*.52, crown-.009), (r*.94, crown-.028),
          (r, crown-.049), (r+.019, crown-.062),
          (w-.012, belt+.028), (w, belt+.014), (w-.025,belt-.014)]
    if crown-belt < .10:
        side=[(x,belt+(crown-belt)*v) for (x,_),v in zip(side,[.96,.9,.82,.72,.43,.32,.05])]
    # Swept glass boundaries avoid a rectangular opening across the rear deck.
    sweep = .17 * max(0, min(1, (z-.15)/.78))
    rings.append([(-x,y,z-sweep*(x/w)**2) for x,y in reversed(side)] + [(0,crown,z)]
                 + [(x,y,z-sweep*(x/w)**2) for x,y in side])

# Surface patches share the same boundary curves. Upward normals: +Z cross +X.
regions={}
for j in range(len(rings)-1):
    middle=(stations[j][0]+stations[j+1][0])*.5
    for i in range(len(rings[j])-1):
        edge=min(i, len(rings[j])-2-i)
        if edge==0: material='BlackTrim'
        elif edge==1: material='Chrome' # narrow beltline
        elif edge==2: material='BlackTrim' if .13<middle<.20 else (
                'Glass' if -.58<middle<.97 else 'Paint_Red')
        elif edge in (3,4): material='Paint_Red' # continuous roof rail / pillars
        else: material='Paint_Red' if -.34<middle<.55 else 'Glass'
        quad=[rings[j][i],rings[j+1][i],rings[j+1][i+1],rings[j][i+1]]
        regions.setdefault(material,[]).append(quad)
for mat,quads in regions.items():
    verts=list(dict.fromkeys(v for quad in quads for v in quad))
    ids={v:i for i,v in enumerate(verts)}
    part('fastback_'+mat, mat, verts, [tuple(ids[v] for v in q) for q in quads], True)

# Dark parcel shelf and seat crowns seen through smoked glass.
# The base model has paint under the entire greenhouse. A dark tub masks that
# surface so the hood's white race stripes cannot appear inside the cockpit.
loft('cockpit_tub','BlackTrim',[
    [(-w,h-.030,z),(-w,h,z),(-w*.8,h+.009,z),(w*.8,h+.009,z),(w,h,z),(w,h-.030,z)]
    for z,w,h in ((-.93,.54,.821),(-.58,.674,.85),(.34,.686,.868),
                  (.90,.65,.873),(1.33,.544,.874))])
for side in (-1,1):
    x=side*.307
    rings=[]
    for y,rx,rz,z in ((.865,.185,.092,-.12),(.985,.17,.08,-.07),
                       (1.049,.118,.061,-.04),(1.134,.104,.057,-.025),
                       (1.158,.06,.036,-.02)):
        rings.append([(x+rx*math.cos(t),y,z+rz*math.sin(t))
                      for t in (2*math.pi*i/12 for i in range(12))])
    loft('bucket_crown','Rubber',rings,True)

# Undertray is a shallow open diffuser with vanes, not a chrome rectangle.
loft('venturi_valance','BlackTrim',[
    [(-w,.248,z),(-w,.353,z),(-w*.82,.405,z),(w*.82,.405,z),(w,.353,z),(w,.248,z)]
    for z,w in ((1.97,.76),(2.23,.73))])
for x in (-.57,-.19,.19,.57):
    loft('venturi_fin','RimDark', [
        [(x-.013,h,z),(x-.013,.365,z),(x+.013,.365,z),(x+.013,h,z)]
        for z,h in ((1.94,.245),(2.28,.205))])

for side in (-1,1):
    x=side*.38
    # Cant the metal lip and leave the centre genuinely recessed.
    def rim(radius_x,radius_y,z):
        return [(x+radius_x*math.cos(t),.338+radius_y*math.sin(t),z+.014*math.sin(t))
                for t in (2*math.pi*i/16 for i in range(16))]
    rings=[rim(.077,.061,2.232),rim(.078,.062,2.32),rim(.060,.045,2.322),rim(.055,.041,2.25)]
    for i, material in enumerate(('Chrome','Alloy','BlackTrim')):
        two=rings[i:i+2]
        faces=[(k,(k+1)%16,16+(k+1)%16,16+k) for k in range(16)]
        part('rolled_exhaust_'+str(i),material,two[0]+two[1],faces, i!=1)
    # Real channels are inset from a slim porcelain LED ribbon.
    for material, y, height, depth in [('BlackTrim',.617,.051,0),('Headlight',.638,.012,-.014)]:
        led=[]
        for dx,z,h in ((.42,-2.138,0),(.60,-2.133,.026),(.74,-2.066,.047),(.83,-1.944,.069)):
            led.append([(side*dx,y+h-height,z+depth),(side*dx,y+h+height,z+depth),
                        (side*dx,y+h+height+.012,z+.055),(side*dx,y+h-height,z+.055)])
        if side>0: led=[list(reversed(q)) for q in led]
        loft('led_signature',material,led)

bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_yup=True,
    export_copyright='Sports Coupe by WillItBlender, CC0 1.0. JAMZO original fastback coachwork, glazing, diffuser and lights.')
