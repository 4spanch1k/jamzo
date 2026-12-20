"""Original, texture-free Almaty Rush architecture library. Run from the repo root:
blender -b -t 2 --python scripts/art/build-rush-hero-city.py
Authoring coordinates below are game axes: +Y up, +Z street-facing, units metres.
"""
import math
import random
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

bpy.ops.wm.read_factory_settings(use_empty=True)
RNG = random.Random(523)
OUT = Path(__file__).resolve().parents[2] / "apps/web/public/rush-art/hero-city.glb"


def col(s):
    s = s.lstrip("#")
    def linear(v):
        return v / 12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4
    return tuple(linear(int(s[i:i+2], 16) / 255) for i in (0, 2, 4))


def mat(name, metal, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    bs.inputs["Metallic"].default_value = metal
    bs.inputs["Roughness"].default_value = rough
    vc = m.node_tree.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Surface"
    m.node_tree.links.new(vc.outputs["Color"], bs.inputs["Base Color"])
    return m


MATS = [mat("Mineral and oak", 0, .81), mat("Glazed ceramic and spandrel", .34, .23),
        mat("Architectural light", 0, .56), mat("Elm leaf sprays",0,.9),
        mat("Low iron shopfront", .14, .14), mat("Lit retail interior",0,.72),
        mat("Courtyard masonry and windows",0,.86)]
STONE = "cba693"
SAND = "e8c6a1"
BRONZE = "956a47"
DARK = "373b46"
GLASS = "66868a"
COPPER = "df9b62"
WHITE = "fff0ca"


class Building:
    def __init__(self, name):
        self.name, self.verts, self.faces, self.slots, self.colors = name, [], [], [], []
        self.uvs=[]
        self.practicals=[]

    def face(self, verts, color, slot=0, gradients=None, uv=None):
        if self.name == "AlmalyMews":
            slot=6
            if uv is None:
                # Reserve a small neutral island for painted roofs/balconies.
                # Windows use explicit UVs from the apartment half of the atlas.
                uv=[(.9902,.9805)]*len(verts)
        first = len(self.verts)
        self.verts.extend((x, -z, y) for x, y, z in verts)
        self.faces.append(tuple(range(first, first + len(verts))))
        self.slots.append(slot)
        edge1=Vector(verts[1])-Vector(verts[0])
        normal=edge1.cross(Vector(verts[2])-Vector(verts[0]))
        self.uvs.extend(uv or [((x if abs(normal.z)>=abs(normal.x) else z)/16+.53,y/14+.07) for x,y,z in verts])
        rgb = col(color)
        if slot == 1:  # enamelled backing behind opaque spandrel glazing
            rgb = tuple(.095 + .78*v for v in rgb)
        self.colors.extend(tuple(min(1., v * k) for v in rgb) + (1.,)
                           for k in (gradients or [1.] * len(verts)))

    def box(self, x, y, z, w, h, d, color, slot=0):
        a,b=x-w/2,x+w/2
        c,e=y-h/2,y+h/2
        f,g=z-d/2,z+d/2
        pts=[(a,c,f),(b,c,f),(b,e,f),(a,e,f),(a,c,g),(b,c,g),(b,e,g),(a,e,g)]
        for ix,k in [((4,5,6,7),1),((1,0,3,2),.76),((0,4,7,3),.87),((5,1,2,6),.94),
                     ((7,6,2,3),1.02),((0,1,5,4),.56)]:
            self.face([pts[i] for i in ix],color,slot,[k]*4)

    def rod(self, a, b, radius, color, slot=0, sides=6, r2=None):
        a,b=Vector(a),Vector(b)
        direction=(b-a).normalized()
        u=direction.cross(Vector((0,0,1)) if abs(direction.z)<.93 else Vector((1,0,0))).normalized()
        v=direction.cross(u)
        ring=[u*math.cos(2*math.pi*i/sides)+v*math.sin(2*math.pi*i/sides) for i in range(sides)]
        for i,n in enumerate(ring):
            k=ring[(i+1)%sides]
            self.face([a+n*radius,a+k*radius,b+k*(r2 or radius),b+n*(r2 or radius)],
                      color,slot,[.91,.91,1,1])

    def pane(self, x, y, z, w, h):
        # Single outward sheet; no rear face or doubled blending.
        self.face([(x-w/2,y-h/2,z),(x+w/2,y-h/2,z),
                   (x+w/2,y+h/2,z),(x-w/2,y+h/2,z)],"cadae2",4)

    def shop_display(self, x, y, z, w, h, ix):
        # Set the project-owned retail art into individual window recesses. Use
        # disjoint details rather than repeating an image of the whole facade.
        # Atlas quarters: atrium, fashion, ceramics, café. A half-texel
        # inset keeps adjacent room walls from bleeding into the mip chain.
        ix %= 4
        u0=.006+(ix%2)*.25; u1=u0+.238
        v0=.012+(ix//2)*.5; v1=v0+.474
        self.face([(x-w/2,y-h/2,z),(x+w/2,y-h/2,z),(x+w/2,y+h/2,z),(x-w/2,y+h/2,z)],
                  "fbdebf",5,[.81,.91,1,.96],[(u0,v0),(u1,v0),(u1,v1),(u0,v1)])

    def portal(self,x,z,w,h):
        # Two inset shop doors; the side panel and foreground reveal give parallax.
        post="47525a"
        for q in (-.45,0,.45):
            self.box(x+w*q,h*.49,z+.03,.042,h*.96,.09,post)
        self.box(x,h*.97,z+.03,.94*w,.065,.11,post)
        for q in (-1,1):
            self.pane(x+q*w*.222,h*.48,z,.43*w,h*.94)
            self.box(x+q*.13,h*.44,z+.075,.032,.38,.062,"d6ba9e")
        self.box(x,.18,z+.12,.96*w,.055,.33,"b2a398")

    def foundation(self, w, d, z=0):
        # Buildings flank an elevated road: model their lower occupied floors
        # down to the city datum instead of leaving a floating retail plinth.
        self.box(0,-4.46,z,w,8.9,d,"695e60")
        self.box(0,-.23,z,w+.22,.47,d+.25,"a7988a")
        for side in (-1,1):
            for j in range(5):
                x=(j-2)*w/5
                self.face([(x-w*.079,-5.65,z+side*(d/2+.02)),
                           (x+w*.079,-5.65,z+side*(d/2+.02)),
                           (x+w*.079,-1.12,z+side*(d/2+.02)),
                           (x-w*.079,-1.12,z+side*(d/2+.02))][::side],"5c737d",1)

    def shop(self,x,z,w,h,accent):
        """Open, physically recessed shop; display shelves, lit niches and mannequins."""
        self.box(x,h/2,z-1.35,w,h,.13,accent)
        self.box(x,h-.19,z-.55,w,.20,1.8,"69564d")
        # Recessed tungsten strips, not a solid slab of luminous ceiling.
        self.box(x,h-.302,z-.78,w*.82,.021,.087,"ffdb9e",2)
        self.box(x,h-.302,z-.07,w*.55,.021,.048,"fff0c5",2)
        self.practicals.append(Vector((x,-(z-.62),h-.53)))
        self.box(x,.16,z-.42,w,.28,2.22,STONE)
        for side in (-1,1):
            self.box(x+side*(w/2-.1),h*.5,z-.48,.18,h,1.84,"b7927b")
        design = round(x/(3.18 if w<3.3 else 3.8)+3.53) % 4
        # Small lit display walls sit behind real shop stock and internal frames.
        if design in (0,2):
            self.shop_display(x+.22*w,h*.51,z-1.25,.37*w,h*.79,round(x*1.9))
        if design==0:
            self.box(x-.16*w,h*.51,z-.98,.52*w,h*.7,.16,"634a40")
            for j in range(3):
                self.box(x-.16*w,h*(.28+j*.18),z-.70,.45*w,.075,.44,"dfbb94")
                for k in range(3):
                    self.box(x-.29*w+k*w*.122,h*(.32+j*.18),z-.70,.08*w,.19,.16,
                             ["ab5748","e8c997","44706a"][(j+k)%3])
        elif design==1:
            # Ceramic gallery: pierced dark timber screen, tall vases on stone plinths.
            for j in range(9):
                self.box(x-w*.39+j*w*.096,h*.56,z-1.2,.056,h*.76,.14,"83584a")
            for j in range(2):
                xx=x+(.24-j*.47)*w
                self.box(xx,.54,z-.35,.66,1.05,.65,STONE)
                self.rod((xx,1.08,z-.35),(xx,1.71+j*.33,z-.35),.17,"6b9f9a",r2=.29)
                self.rod((xx,1.71+j*.33,z-.35),(xx,2+j*.33,z-.35),.29,"6b9f9a",r2=.145)
        elif design==2:
            # Fashion window: silhouettes read behind a partial pane, not a painted shelf.
            self.box(x,h*.55,z-1.21,w*.78,h*.80,.13,"657578")
            self.box(x,.23,z-.35,w*.65,.46,1.24,"a18c84")
            for j in range(2):
                xx=x+(j-.5)*w*.33; zz=z-.30-j*.26; coat=["c98769","e8c8a4"][j]
                for dx in (-.095,.095):
                    self.rod((xx+dx,.45,zz),(xx+dx,1.32,zz),.063,DARK)
                self.rod((xx,1.12,zz),(xx,1.72,zz),.20,coat,r2=.29)
                self.rod((xx,1.72,zz),(xx,1.95,zz),.27,coat,r2=.095)
                self.box(xx,2.06,zz,.22,.29,.21,"c5a183")
        else:
            # Cafe: jewel-toned tiled wall, lit menu inset, hanging task lights.
            self.box(x,h*.57,z-1.22,w*.80,h*.76,.16,"527779")
            self.box(x-w*.16,h*.63,z-1.11,w*.45,.95,.12,"31464a")
            for j in range(3):
                self.box(x-w*.16,h*.60+.12*j,z-1.02,w*(.34-.045*j),.035,.055,"e7ce99",2)
            self.box(x,.7,z-.43,w*.73,1.39,.73,"b37857")
            self.box(x,1.44,z-.43,w*.78,.11,.86,SAND)
            for j in (-1,1):
                xx=x+j*w*.25
                self.rod((xx,h-.32,z-.33),(xx,h*.67,z-.33),.025,DARK)
                self.rod((xx,h*.62,z-.33),(xx,h*.70,z-.33),.22,"edc290",r2=.088)
        # Independent, illuminated tenant windows behind real counters, racks,
        # or doors. Use the original lower retail floor, not sky/reflection
        # details from the upper rows of the photograph.
        panel_y=.63*h
        rear=z-1.082 if design in (2,3) else z-1.255
        left,right=x-.43*w,x+.43*w
        u0=.006+(design%2)*.25; u1=u0+.238
        v0=.012+(design//2)*.5
        uv=[(u0,v0),(u1,v0),(u1,v0+.474),(u0,v0+.474)]
        self.face([(left,panel_y-.26*h,rear),(right,panel_y-.26*h,rear),
                   (right,panel_y+.25*h,rear),(left,panel_y+.25*h,rear)],
                  ("f3d3b0","e6ddd3","f0d2bd","ecd9b9")[design],5,[.80,.85,.98,.90],uv)
        # A small projecting blade light makes the entrance legible from an
        # oblique race camera without distant text, more transparent glass,
        # or point lights.
        if design in (1,3):
            xx=x-.4*w
            self.box(xx,h*.76,z+.38,.09,.13,.58,BRONZE)
            self.box(xx,h*.68,z+.57,.12,.52,.50,DARK)
            self.box(xx-.064,h*.68,z+.57,.017,.26,.26,"ffc782",2)
            self.box(xx+.064,h*.68,z+.57,.017,.26,.26,"ffcb8e",2)
        # High ribbon in alternating shop bays catches actual street reflections.
        if design == 3:
            self.portal(x,z+.27,w,h-.29)
        else:
            self.pane(x,h*.50,z+.25,w*.90,h-.42)
            self.box(x,h*.76,z+.28,w*.92,.044,.063,"697781")
            self.box(x+w*.19,h*.49,z+.28,.046,h*.88,.074,"57636b")

    def text(self,s,x,y,z,height):
        # Original monoline geometric sign, not an embedded/commercial font.
        paths = {
            'A': [[(0,0),(.48,1),(.96,0)],[(.19,.4),(.78,.4)]],
            'R': [[(0,0),(0,1),(.63,1),(.86,.81),(.86,.64),(.65,.51),(0,.51)],[(.52,.51),(.93,0)]],
            'Q': [[(.2,0),(0,.22),(0,.78),(.2,1),(.7,1),(.9,.79),(.9,.21),(.7,0),(.2,0)],[(.55,.31),(1,-.13)]],
            'B': [[(0,0),(0,1),(.61,1),(.83,.83),(.83,.66),(.62,.51),(0,.51)],[(.62,.51),(.88,.36),(.88,.17),(.66,0),(0,0)]],
            'T': [[(0,1),(.98,1)],[(.49,1),(.49,0)]],
        }
        for i,ch in enumerate(s):
            for path in paths[ch]:
                for a,b in zip(path,path[1:]):
                    self.rod((x+(a[0]+1.3*i)*height,y+a[1]*height,z),
                             (x+(b[0]+1.3*i)*height,y+b[1]*height,z),
                             .054*height,WHITE,2,sides=5)

    def bake_ambient(self):
        # Vertex AO in local model space: reusable on every rotated instance.
        # Directions weighted towards the face normal; no expensive runtime SSAO.
        opaque=[f for f,slot in zip(self.faces,self.slots) if slot in (0,1,6)]
        if not opaque: return
        bvh=BVHTree.FromPolygons(self.verts, opaque)
        probes=[]
        for i in range(12):
            z=(i+.5)/12
            angle=i*2.399963
            r=math.sqrt(1-z*z)
            probes.append((r*math.cos(angle),r*math.sin(angle),z))
        v=[Vector(p) for p in self.verts]
        for face,slot in zip(self.faces,self.slots):
            if slot not in (0,6): continue
            edge=v[face[1]]-v[face[0]]
            n=edge.cross(v[face[2]]-v[face[0]]).normalized()
            tangent=edge.normalized(); bitangent=n.cross(tangent)
            center=sum((v[i] for i in face),Vector())/len(face)
            dirs=[tangent*x+bitangent*y+n*z for x,y,z in probes]
            for i in face:
                # A small inward shift keeps neighboring coplanar faces from
                # randomly choosing opposite sides of their seam.
                pos=v[i].lerp(center,.032)+n*.018
                hits=0
                for d in dirs:
                    _,_,_,distance=bvh.ray_cast(pos,d,2.6)
                    if distance is not None: hits+=(1-distance/2.6)
                ao=1-.48*(hits/len(dirs))
                warmth=0.
                for lamp in self.practicals:
                    delta=lamp-pos; rr=delta.length_squared
                    if rr<12:
                        warmth+=max(0.,n.dot(delta.normalized()))*(1-rr/12)**2
                r,g,b,a=self.colors[i]
                self.colors[i]=(min(1,r*(ao+.73*warmth)),
                                min(1,g*(ao+.38*warmth)),
                                min(1,b*(ao+.10*warmth)),a)

    def save(self):
        if self.name!="SteppeElm": self.bake_ambient()
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts,[],self.faces)
        layer=mesh.uv_layers.new(name="facade")
        layer.data.foreach_set("uv",[v for uv in self.uvs for v in uv])
        for m in MATS: mesh.materials.append(m)
        attr=mesh.color_attributes.new(name="Surface",type="BYTE_COLOR",domain="POINT")
        attr.data.foreach_set("color",[v for rgba in self.colors for v in rgba])
        for poly,slot in zip(mesh.polygons,self.slots): poly.material_index=slot
        obj=bpy.data.objects.new(self.name,mesh)
        bpy.context.collection.objects.link(obj)


def mall():
    m=Building("ArqaAtrium")
    m.foundation(25.8,11.35,-.12)
    # Full side/back volume; curved front has real depth, no billboard glazing.
    m.box(0,4.35,-2.45,25,8.7,6.7,"736c70")
    m.box(0,.48,0,26.25,.96,11.65,"a48c82")
    for i in range(8):
        x=(i-3.5)*3.18
        mid=3.45+1.38*(1-(x/13)**2)
        m.shop(x,mid,3.12,3.68,["b46f50","e3bc87","957574","b27259"][i%4])
        m.box(x,4.04,mid-.16,3.20,.39,1.56,BRONZE)
        m.box(x,4.24,mid+.51,3.18,.042,.10,"f3c193",2)
        if i in (0,1,4,5,6,7):
            # A second-floor gallery, visible from the elevated road, sits behind the mullions.
            m.box(x,6.0,mid-2.6,3.14,3.6,.21,["c4a081","ab7c69","bb9876"][i%3])
            m.box(x,4.55,mid-1.42,3.18,.23,2.71,STONE)
            m.box(x,7.57,mid-1.46,2.93,.09,2.28,"7b685e")
            m.box(x,7.51,mid-1.86,2.80,.04,.06,"ffcf89",2)
            m.practicals.append(Vector((x,-(mid-1.67),7.36)))
            # Double-height internal arcade: warm leases behind the glazed
            # gallery rather than a single dark texture at the exterior.
            m.shop_display(x,6.13,mid-2.456,2.91,2.98,i)
            if i in (0,6,7):
                for n in range(4):
                    xx=x-.91+n*.59
                    m.box(xx,6.66,mid-1.98,.054,1.71,.17,"835d48")
            if i in (1,5):
                # The diagonal escalator and handrail share the gallery floor;
                # viewers can see between both rails when approaching the bend.
                for dz in (-.22,.22):
                    m.rod((x-1.26,4.76,mid-1.02+dz),(x+1.28,6.31,mid-1.48+dz),.085,
                          "5c6160",sides=4)
                    m.rod((x-1.26,5.20,mid-1.02+dz),(x+1.28,6.75,mid-1.48+dz),.039,
                          "c29a6b",sides=5)
                for n in range(7):
                    k=n/7
                    m.box(x-1.16+k*2.52,4.75+k*1.55,mid-1.02-k*.46,.34,.10,.54,"a69f8e")
            m.pane(x,6.14,mid-.19,3.05,3.52)
            m.box(x,5.40,mid-.14,3.09,.045,.072,"536471")
            for j in range(2):
                xx=x+(j-.5)*1.51
                m.rod((xx,4.70,mid-1.25),(xx,5.42,mid-1.25),.065,DARK)
                m.box(xx,5.42,mid-1.25,.76,.09,.56,BRONZE)
                m.rod((xx,7.56,mid-1.15),(xx,7.1,mid-1.15),.024,DARK)
                m.box(xx,7.02,mid-1.15,.39,.15,.33,"ffbc6e",2)
            m.box(x,4.87,mid-.55,3.13,.10,.09,"a7a49b")
            m.box(x,5.20,mid-.55,3.13,.045,.09,"858d92")
        else:
          for j in range(2):
            m.box(x+(j-.5)*1.56,6.09,mid-.86,1.46,3.46,.15,
                  ["597983","809498","456875","92766f"][(i+j)%4],1)
        m.box(x-1.58,4.23,mid+.13,.105,7.96,.23,DARK)
        # Angled bronze sun fins on alternate bays mark the curved footprint.
        if i%2==0:
            m.rod((x-1.39,4.42,mid+.41),(x-.62,7.88,mid+.22),.068,"918777",sides=4)
        m.box(x,7.72,mid+.25,3.18,.055,.25,"cdaf97")
        m.box(x,7.97,mid-.07,3.22,.33,.74,"c29c86")
    # A continuous warm-brass eyelid wraps the convex plan of the atrium.
    # The gallery reads as a single designed volume at race speed; each pane
    # has an actual recess and a view through to the amber clerestory.
    def edge(x):
        return 4.42+1.27*(1-(x/13)**2)
    def crown(x):
        return 8.08+.57*math.cos(x/9)
    for i in range(16):
        x=-12.8+1.6*i; xx=x+1.6
        z,zz=edge(x),edge(xx)
        h,hh=crown(x),crown(xx)
        for dz0,dy0,dz1,dy1,color,slot in [
            (.13,.08,.13,.43,"ab754b",0),(.13,.43,-.05,.54,"ecc395",0),
            (-.05,.54,-3.83,.63,"a59e98",0),(.10,.075,-.03,.02,"ffda9c",2),
            (-.03,.02,-1.9,-.21,"8e7463",0)]:
            m.face([(x,h+dy0,z+dz0),(xx,hh+dy0,zz+dz0),
                    (xx,hh+dy1,zz+dz1),(x,h+dy1,z+dz1)],color,slot)
        if i%2==0:
            m.rod((x,h-.20,z-1.05),(x+.33,h+.03,z-.05),.062,BRONZE,sides=4)
    # Barrel-vaulted clerestory with a low step-back and deep side reveals.
    # Opaque coloured insulated glass panels need no extra reflection pass.
    for j in range(8):
        z0=-4.73+j*.86; z1=z0+.86
        def roof(z): return 8.37+2.65*max(0,1-((z+1.29)/3.44)**2)
        for i in range(8):
            x=-11.6+i*2.9; xx=x+2.9
            a=(x,roof(z0),z0); b=(xx,roof(z0),z0)
            c=(xx,roof(z1),z1); d=(x,roof(z1),z1)
            m.face([d,c,b,a],("908f8e","727f89","a39688","798a90")[(i//2+j)%4],1)
            m.rod(a,d,.047,"c5aa88",sides=4)
            if i in (0,7):
                end=(-11.6 if i==0 else 11.6)
                wave=[(end,8.3,z0),(end,8.3,z1),(end,roof(z1),z1),(end,roof(z0),z0)]
                m.face(wave[::(1 if i==0 else -1)],"70818a",1)
                if j in (2,4,6):
                    m.rod((end,8.33,z0),(end,roof(z0),z0),.06,BRONZE,sides=4)
        if j in (0,3,6):
            m.rod((-11.61,roof(z0)+.018,z0),(11.61,roof(z0)+.018,z0),.046,"d4b395",sides=4)
    # Prominent tenant name and mountain skyline emblem above independent shops.
    m.box(1.6,6.49,4.405,8.28,1.68,.22,"354650")
    m.box(1.6,7.32,4.54,8.3,.046,.071,"bc9e73")
    m.box(1.6,5.67,4.54,8.3,.046,.071,"8b7563")
    m.text("ARQA",-1.45,5.91,4.59,1.23)
    for a,b in zip([(-2.55,6.0),(-2.12,6.78),(-1.8,6.30)],[(-2.12,6.78),(-1.8,6.30),(-1.61,6.48)]):
        m.rod((*a,4.57),(*b,4.57),.05,"ffbe79",2)
    # End walls face opening camera in the oblique approach.
    for side in (-1,1):
        for j in range(4):
            m.box(side*12.56,5.48,-4.62+j*2.29,.20,4.68,2.14,
                  ["496370","897e82","a49286","506d78"][j],1)
            m.box(side*12.69,4.35,-5.74+j*2.29,.23,8.11,.17,BRONZE)
            # Side elevations are the first to pass the camera. Build a deep
            # reveal and glazed inset rather than painting another whole facade.
            zz=-4.62+j*2.29
            xx=side*12.686
            for level in range(2):
                yy=4.38+level*2.07
                v0,v1=[(.12,.235),(.54,.635),(.69,.777),(.84,.925)][(j+level)%4]
                u0,u1=[(.033,.132),(.17,.318),(.375,.461),(.684,.826)][(2*j+level)%4]
                corners=[(xx,yy-.76,zz-.92),(xx,yy-.76,zz+.92),
                         (xx,yy+.76,zz+.92),(xx,yy+.76,zz-.92)]
                uvs=[(.5+u0*.5,v0),(.5+u1*.5,v0),(.5+u1*.5,v1),(.5+u0*.5,v1)]
                m.face(corners[::-side],"f1e7d4",5,[.70,.84,.88,.77],uvs[::-side])
                m.box(side*12.77,yy-.79,zz,.34,.11,1.97,"a29280")
                m.box(side*12.76,yy+.79,zz,.32,.084,1.97,BRONZE)
                m.box(side*12.72,yy,zz+.19,.10,1.51,.057,DARK)
                if (level+j)%2==0:
                    for edge in (-.54,.56):
                        m.box(side*12.81,yy,zz+edge,.43,1.48,.062,"a68e77")
        m.box(side*12.63,3.98,-.7,.26,.12,9.90,"efbe83",2)
    m.save()


def arcade():
    m=Building("ArbatArcade")
    m.foundation(19.5,7.1,0)
    m.box(0,3.2,-1.57,19.5,6.4,4.3,"a06e61")
    for i in range(5):
        x=(i-2)*3.8
        m.shop(x,3.1,3.51,4.55,["e1a761","ca7a52","c7a578","b47460","cea577"][i])
        m.box(x,5.44,2.70,3.81,1.18,.84,STONE)
        m.box(x,5.03,3.14,3.81,.043,.11,"ffd0a5",2)
        # Fabric marquees descend towards the pavement; alternating cloth not
        # random architecture. Stripes have separate sloping faces and valances.
        if i in (0,1,4):
            for j in range(7):
                x0=x-1.60+j*.455; x1=x0+.455
                color=("aa614e" if j%2==0 else "d3b698") if i!=1 else ("566f70" if j%2==0 else "abb8a8")
                m.face([(x0,3.72,4.68),(x1,3.72,4.68),(x1,4.11,3.32),(x0,4.11,3.32)],color)
                m.face([(x0,3.53,4.68),(x1,3.53,4.68),(x1,3.72,4.68),(x0,3.72,4.68)],color)
        for j in range(7):
            xx=x+(j-3)*.49
            m.box(xx,6.35,2.92,.21,.90,.41,"c89b7a")
        # Cantilevered arcade: shallow angled aluminium blades, rose travertine columns.
        m.box(x,4.69,3.42,3.90,.22,2.32,"d6b49a")
        m.box(x-1.82,2.29,3.62,.32,4.58,.41,STONE)
        m.box(x-1.82,.31,3.62,.48,.62,.56,"83675d")
        m.rod((x-1.79,3.54,3.60),(x-.98,4.56,3.60),.085,BRONZE)
    m.box(0,7.05,1.17,19.9,.31,7.74,"8f716a")
    m.box(0,6.05,3.67,6.41,1.43,.26,"795048")
    m.text("ARBAT",-2.89,5.60,3.84,.92)
    for side in (-1,1):
        for z in (-2.8,-1.1,.6,2.3):
            m.box(side*9.8,2.6,z,.22,3.8,1.3,"897973",1)
            xx=side*9.925
            pts=[(xx,1.14,z-.51),(xx,1.14,z+.51),(xx,3.88,z+.51),(xx,3.88,z-.51)]
            uv=[(.69,.55),(.738,.55),(.738,.65),(.69,.65)]
            m.face(pts[::-side],"d7cab9",5,[.69,.91,.92,.71],uv[::-side])
            m.box(side*9.98,.99,z,.30,.21,1.38,STONE)
            m.box(side*9.98,4.0,z,.34,.13,1.44,"977e6d")
    # An upper dining loggia makes the arcade a different building to
    # ARQA's low glass vault. The asymmetrical corner terrace has depth,
    # individually modelled shutters and a copper shade floating on posts.
    m.box(-3.35,7.27,-.62,11.4,.34,4.85,"b8a188")
    m.box(-3.35,8.55,-2.49,11.05,2.55,1.03,"665a53")
    for j in range(4):
        x=-7.48+j*2.71
        m.shop_display(x,8.57,-1.95,2.58,2.14,2+j)
        m.box(x-1.34,8.53,.94,.092,2.46,.11,"465053")
        m.pane(x,8.54,.88,2.62,2.28)
        m.box(x,8.98,.99,2.64,.052,.10,"c6ad8b")
    m.box(-3.35,9.88,-.60,11.64,.19,4.85,"cba58d")
    m.box(-3.35,9.73,1.83,11.68,.19,.14,"715f54")
    m.box(-3.35,9.66,1.85,11.65,.042,.13,"ffd294",2)
    for j in range(15):
        x=-8.92+j*.8
        m.rod((x,9.76,1.62),(x+.095,9.52,2.6),.073,"a67856",sides=4)
    for j in range(5):
        x=2.71+j*1.43
        m.box(x,7.78,.80,.07,1.13,.07,"6c7472")
    m.box(5.55,8.33,.8,5.80,.066,.068,"cbaf91")
    m.save()


def skyline(name, residence):
    m=Building(name)
    floors=7 if residence else 8
    for i in range(floors):
        w=12.5 if residence else 13.8-2.5*(i>=4)-1.8*(i>=7)
        h=2.38 if residence else 2.9
        x=0 if residence else -(13.8-w)*.27
        d=8.45 if residence else 9.15
        y=h*i
        m.box(x,y+h*.50,0,w,h,d,"9d8986" if residence else "596b77")
        for side in (-1,1):
            for j in range(6):
                xx=x+(j-2.5)*w/6
                m.box(xx,y+h*.54,side*(d/2+.04),w/6-.23,h*.66,.18,
                      ["496776","719398","a19087","d4ae8f","425764"][(i*3+j*7+side)%5],1)
            m.box(x,y+h*.12,side*(d/2+.3),w+.53,.22,.82,SAND if residence else BRONZE)
            if residence:
                for k in (-1,1):
                    m.box(x+k*w*.286,y+h*.32,side*(d/2+.67),w*.34,.42,.14,"9a8580")
        for j in range(3):
            for side in (-1,1):
                m.box(x+side*(w/2+.015),y+h*.57,(j-1)*d*.30,.14,h*.68,d*.22,"776f72",1)
    m.box(x,floors*h+.2,0,w+.35,.38,d+.25,BRONZE)
    m.box(x,floors*h+.68,-.61,w*.48,1.23,d*.48,"817774")
    m.save()


def courtyard():
    """Offset six-storey office, four-storey residential wing and stone podium.
    Midground glass/railings are single exterior faces rather than closed boxes."""
    b=Building("EsentaiCourt")
    b.box(0,.42,0,14.8,.84,9.25,"96877c")
    for x,z,w,d,n,stone in [(-2.05,-.4,8.5,7.8,6,"afa79c"),(4.04,1.05,4.5,6.5,4,"a3978b")]:
        b.box(x,n*1.36+.7,z,w,n*2.72,d,stone)
        for f in range(n):
            y=.75+f*2.72
            for side in (-1,1):
                front=z+side*(d/2+.025)
                # Two contrasting glazed bays, one warm occupied apartment per floor.
                for bay in range(3):
                    a=x-w*.43+bay*w*.29; width=w*.262
                    occupied=(bay+f+(1 if x>0 else 0))%5==0
                    c="b99064" if occupied else ("526874" if (f+bay)%3==0 else "73878e")
                    b.face([(a,y+.37,front),(a+width,y+.37,front),
                            (a+width,y+2.31,front),(a,y+2.31,front)][::side],c,1)
                b.box(x,y+.17,front+side*.23,w+.17,.19,.60,"95897f")
                if x>0 and f%2==0:
                    b.box(x,y+.72,front+side*.48,w*.77,.72,.12,"a89d8f")
            for side in (-1,1):
                xx=x+side*(w/2+.025)
                # The side faces read around the opening bend rather than blank boxes.
                q=[(xx,y+.47,z-d*.38),(xx,y+.47,z+d*.38),(xx,y+2.25,z+d*.38),(xx,y+2.25,z-d*.38)]
                b.face(q[::-side],"637983",1)
        top=.75+n*2.72
        b.box(x,top+.09,z,w+.36,.26,d+.31,"8c837f")
        b.box(x,top+.69,z-.6,w*.54,1.17,d*.56,"8b817a")
    b.save()


def microdistrict():
    """Two linked brick residences and a one-storey court. One opaque batch
    for the entire district: inset lodgia bands, separate sloped roofs and
    tree-lined gaps change the silhouette without glass passes per floor."""
    m=Building("AlmalyMews")
    def window_uv(bay,floor):
        # Unique crops of occupied units and recessed loggias in the recovered
        # apartment photograph. glTF export flips V once, as for the shop atlas.
        x0,x1=[(.025,.145),(.165,.329),(.359,.486),(.513,.634),(.672,.830),(.852,.968)][bay%6]
        y0,y1=[(.024,.129),(.159,.261),(.305,.404),(.459,.55),(.592,.7),(.734,.81)][floor%6]
        return [(.5+x0*.5,1-y1),(.5+x1*.5,1-y1),(.5+x1*.5,1-y0),(.5+x0*.5,1-y0)]
    for x,z,w,d,n,wall in [(-2.5,-.8,8.4,6.5,4,"b79479"),
                            (3.15,2.45,6.1,5.0,3,"a28f83")]:
        floor=2.56; wall_top=n*floor
        m.box(x,wall_top/2,z,w,wall_top,d,wall)
        # Each face is independent for natural baked shading on the return.
        for side in (-1,1):
            zz=z+side*(d/2+.018)
            for j in range(n):
                yy=.69+floor*j
                for k in range(4):
                    x0=x+w*(-.44+.225*k); x1=x0+w*.207
                    color=("efdfc7","d4dce1","ffebc9","d8d9d6")[(k+j)%4]
                    uv=window_uv(k+2*j+(3 if side==-1 else 0),j+k)
                    m.face([(x0,yy,zz),(x1,yy,zz),(x1,yy+1.48,zz),
                            (x0,yy+1.48,zz)][::side],color,uv=uv[::side])
                if (j+1)%2==0:
                    m.box(x+w*.18,yy-.18,zz+.22*side,w*.56,.21,.62,"d1b496")
                    m.box(x+w*.18,yy+.20,zz+.5*side,w*.56,.53,.08,"ad9684")
            for j in range(n):
                xx=x+side*(w/2+.018); yy=.80+floor*j
                panel=[(xx,yy,z-d*.36),(xx,yy,z+d*.35),(xx,yy+1.35,z+d*.35),(xx,yy+1.35,z-d*.36)]
                m.face(panel[::-side],"e8e3d7",uv=window_uv(j*2+1,j+2)[::-side])
        m.box(x,wall_top+.13,z,w+.28,.26,d+.28,"bda995")
        # Zinc hip roof; front/back slopes and warm lip remain visible
        # from above instead of a featureless flat rooftop.
        zz=z+1.08
        a=(x-w/2,wall_top+.26,z+d/2); b=(x+w/2,wall_top+.26,z+d/2)
        c=(x+w/2,wall_top+.26,z-d/2); e=(x-w/2,wall_top+.26,z-d/2)
        g=(x-w*.31,wall_top+1.04,zz); h=(x+w*.31,wall_top+1.04,zz)
        m.face([a,b,h,g],"82746b"); m.face([h,c,e,g],"68737a")
        m.face([a,g,e],"9f8974"); m.face([b,c,h],"767979")
        m.box(x+w*.19,wall_top+1.09,z-.94,.58,1.05,.62,"a78d75")
    m.box(-3,-.21,0,10.22,.42,10.64,"a29687")
    m.save()


def elm():
    e=Building("SteppeElm")
    e.rod((0,0,0),(.12,2.9,-.10),.21,"705e49",r2=.125)
    # True branch hierarchy carries fixed, bent sprays at differing depths and angles.
    # The foliage does not turn to face the camera.
    for i in range(12):
        t=i*2.39996
        r=1.47+1.05*(i%3)/2
        x,z=r*math.cos(t),r*math.sin(t)
        y=3.25+(i%4)*.47
        elbow=(x*.47,2.6+(i%3)*.22,z*.44)
        e.rod((.11,1.33+.15*(i%5),-.11),elbow,.102,"776652",r2=.065)
        e.rod(elbow,(x,y+.54,z),.068,"776652",r2=.027)
        for j in range(3):
            a=t+j*2.0+RNG.uniform(-.36,.36)
            cx=x+RNG.uniform(-.32,.32); cy=y+.89+RNG.uniform(-.26,.59)
            cz=z+RNG.uniform(-.32,.32); span=RNG.uniform(.97,1.40)
            cs,sn=math.cos(a),math.sin(a)
            def point(u,v):
                bow=.28*(1-u*u)
                return (cx+cs*u*span-sn*(bow+.19*v),
                        cy+.94*v-.20*abs(u)+.13*u,cz+sn*u*span+cs*(bow+.19*v))
            for a0,a1 in ((-1,0),(0,1)):
                e.face([point(a0,-1),point(a1,-1),point(a1,1),point(a0,1)],"eee7b3",3,
                       [.74,.82,1,1.06],[((a0+1)/2,0),((a1+1)/2,0),((a1+1)/2,1),((a0+1)/2,1)])
    e.save()


mall()
arcade()
skyline("BronzeTerraces",False)
skyline("BalconyHouse",True)
courtyard()
microdistrict()
elm()
bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',export_yup=True,
                          export_texcoords=True,export_normals=True,export_vertex_color="ACTIVE",
                          export_cameras=False,export_lights=False,export_animations=False)
print("Created", OUT, OUT.stat().st_size)
