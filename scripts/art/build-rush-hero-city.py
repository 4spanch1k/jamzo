"""Original, texture-free Almaty Rush architecture library. Run from the repo root:
blender -b -t 2 --python scripts/art/build-rush-hero-city.py
Authoring coordinates below are game axes: +Y up, +Z street-facing, units metres.
"""
import math
import random
from pathlib import Path

import bpy
from mathutils import Vector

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
        mat("Architectural light", 0, .56), mat("Elm leaf sprays",0,.9)]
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

    def face(self, verts, color, slot=0, gradients=None, uv=None):
        first = len(self.verts)
        self.verts.extend((x, -z, y) for x, y, z in verts)
        self.faces.append(tuple(range(first, first + len(verts))))
        self.slots.append(slot)
        edge1=Vector(verts[1])-Vector(verts[0])
        normal=edge1.cross(Vector(verts[2])-Vector(verts[0]))
        self.uvs.extend(uv or [((x if abs(normal.z)>=abs(normal.x) else z)/16+.53,y/14+.07) for x,y,z in verts])
        rgb = col(color)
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

    def shop(self,x,z,w,h,accent):
        """Open, physically recessed shop; display shelves, lit niches and mannequins."""
        self.box(x,h/2,z-1.35,w,h,.13,accent)
        self.box(x,h-.2,z-.55,w,.22,1.8,"ffc98b",2)
        self.box(x,.16,z-.42,w,.28,2.22,STONE)
        for side in (-1,1):
            self.box(x+side*(w/2-.1),h*.5,z-.48,.18,h,1.84,"b7927b")
        design = round(x/(3.18 if w<3.3 else 3.8)+3.53) % 4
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
        # High ribbon in alternating shop bays catches actual street reflections.
        if design in (1,2):
            self.box(x,h*.81,z+.31,w*.90,h*.24,.08,"c2bcbc",1)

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

    def save(self):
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
    # Full side/back volume; curved front has real depth, no billboard glazing.
    m.box(0,4.35,-2.45,25,8.7,6.7,"736c70")
    m.box(0,.48,0,26.25,.96,11.65,"a48c82")
    for i in range(8):
        x=(i-3.5)*3.18
        mid=3.45+1.38*(1-(x/13)**2)
        m.shop(x,mid,3.12,3.68,["b46f50","e3bc87","957574","b27259"][i%4])
        m.box(x,4.04,mid-.16,3.20,.39,1.56,BRONZE)
        m.box(x,4.27,mid-.19,3.21,.12,1.61,"ffddae",2)
        if i in (1,5,6):
            # A second-floor gallery, visible from the elevated road, sits behind the mullions.
            m.box(x,6.0,mid-2.6,3.14,3.6,.21,["c4a081","ab7c69","bb9876"][i%3])
            m.box(x,4.55,mid-1.42,3.18,.23,2.71,STONE)
            m.box(x,7.57,mid-1.48,2.83,.11,2.31,"ffcf89",2)
            for j in range(2):
                xx=x+(j-.5)*1.51
                m.rod((xx,4.70,mid-1.25),(xx,5.42,mid-1.25),.065,DARK)
                m.box(xx,5.42,mid-1.25,.76,.09,.56,BRONZE)
                m.rod((xx,7.56,mid-1.15),(xx,7.1,mid-1.15),.024,DARK)
                m.box(xx,7.02,mid-1.15,.39,.15,.33,"ffbc6e",2)
            m.box(x,5.0,mid-.44,3.13,.75,.09,"9db2af",1)
        else:
          for j in range(2):
            m.box(x+(j-.5)*1.56,6.09,mid-.86,1.46,3.46,.15,
                  ["597983","809498","456875","92766f"][(i+j)%4],1)
        m.box(x-1.58,4.23,mid+.13,.135,7.96,.25,DARK)
        m.box(x,7.97,mid-.07,3.22,.33,.74,"c29c86")
        # Sloping folded roof with cut silhouette and brass soffit.
        h=8.22+1.75*math.cos((i-3.5)*.45)
        m.face([(x-1.60,8.14,mid-.55),(x+1.60,8.14,mid-.55),
                (x+1.60,h,-.25),(x-1.60,h,-.25)],"a39a99")
        m.face([(x-1.60,h,-.25),(x+1.60,h,-.25),
                (x+1.60,8.45,-6),(x-1.60,8.45,-6)],"837d83")
    # Prominent tenant name and mountain skyline emblem above independent shops.
    m.box(1.9,6.52,4.40,10,2.19,.22,"354650")
    m.text("ARQA",-1.45,5.91,4.59,1.23)
    for a,b in zip([(-2.55,6.0),(-2.12,6.78),(-1.8,6.30)],[(-2.12,6.78),(-1.8,6.30),(-1.61,6.48)]):
        m.rod((*a,4.57),(*b,4.57),.05,"ffbe79",2)
    # End walls face opening camera in the oblique approach.
    for side in (-1,1):
        for j in range(4):
            m.box(side*12.56,5.48,-4.62+j*2.29,.20,4.68,2.14,
                  ["496370","897e82","a49286","506d78"][j],1)
            m.box(side*12.69,4.35,-5.74+j*2.29,.23,8.11,.17,BRONZE)
        m.box(side*12.63,3.98,-.7,.26,.12,9.90,"efbe83",2)
    m.save()


def arcade():
    m=Building("ArbatArcade")
    m.box(0,3.2,-1.57,19.5,6.4,4.3,"a06e61")
    for i in range(5):
        x=(i-2)*3.8
        m.shop(x,3.1,3.51,4.55,["e1a761","ca7a52","c7a578","b47460","cea577"][i])
        m.box(x,5.44,2.70,3.81,1.18,.84,STONE)
        m.box(x,5.03,3.14,3.81,.12,.22,"ffe2b0",2)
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
elm()
bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',export_yup=True,
                          export_texcoords=True,export_normals=True,export_vertex_color="ACTIVE",
                          export_cameras=False,export_lights=False,export_animations=False)
print("Created", OUT, OUT.stat().st_size)
