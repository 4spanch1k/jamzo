"""Author three independent coachbuilt silhouettes in Blender, keeping JAMZO mechanical hardpoints.
blender -b -t 1 -P docs/art-pipeline/build-v5-coachwork.py -- /tmp/v5-trims.glb
Coordinates here are chase-space metres: X right, Y up, Z behind. No textures/dependencies.
"""
import bpy, bmesh, math, sys
from mathutils import Vector
from math import pi, sin, cos, sqrt
bpy.ops.wm.read_factory_settings(use_empty=True)
materials = {}
for name, col, metal, rough, emission in [
    ("Paint_Red",(.12,.04,.025),.55,.24,0), ("Glass",(.035,.075,.11),.25,.12,0),
    ("BlackTrim",(.012,.017,.023),.20,.37,0), ("Chrome",(.46,.49,.52),.88,.22,0),
    ("RimDark",(.061,.079,.095),.66,.32,0), ("Headlight",(.9,.97,1.),.1,.24,1.3),
    ("TailOptic",(.86,.015,.026),.1,.24,1.5), ("AmberOptic",(1.,.29,.01),.1,.24,1.)]:
    m=bpy.data.materials.new(name); m.use_nodes=True; bs=m.node_tree.nodes.get('Principled BSDF')
    for k,v in [('Base Color',(*col,1)),('Metallic',metal),('Roughness',rough),
                ('Emission Color',(*col,1)),('Emission Strength',emission)]: bs.inputs[k].default_value=v
    materials[name]=m

def mesh(name,mat,verts,faces,smooth=False,bevel=0):
    data=bpy.data.meshes.new(prefix+name); data.from_pydata([(-x,z,y) for x,y,z in verts],[],faces); data.update()
    bm=bmesh.new(); bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); bm.to_mesh(data); bm.free()
    obj=bpy.data.objects.new(prefix+name,data); bpy.context.collection.objects.link(obj)
    data.materials.append(materials[mat])
    for f in data.polygons:f.use_smooth=smooth
    if bevel:
        mod=obj.modifiers.new("milled edges","BEVEL");mod.width=bevel;mod.segments=2
        mod=obj.modifiers.new("weighted normals","WEIGHTED_NORMAL");mod.keep_sharp=True
    return obj
def loft(name,mat,rings,smooth=False,bevel=0):
    n=len(rings[0]); flat=sum(rings,[]); faces=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(len(rings)-1) for j in range(n)]
    return mesh(name,mat,flat,faces+[tuple(reversed(range(n))),tuple(range(len(flat)-n,len(flat)))],smooth,bevel)
def box(name,mat,x,y,z,w,h,length,b=.01):
    return loft(name,mat,[[(x+a*w/2,y+c*h/2,z+t*length/2) for a,c in [(-1,-1),(-1,1),(1,1),(1,-1)]] for t in [-1,1]],False,b)
def line(name,mat,points,r=.015,n=7):
    rings=[]
    for i,p in enumerate(points):
        d=(Vector(points[min(i+1,len(points)-1)])-Vector(points[max(i-1,0)])).normalized()
        a=d.cross(Vector((0,1,0)) if abs(d.y)<.9 else Vector((1,0,0))).normalized();b=d.cross(a)
        rings.append([tuple(Vector(p)+r*(a*cos(2*pi*j/n)+b*sin(2*pi*j/n))) for j in range(n)])
    return loft(name,mat,rings,True)
def val(z,points):
    if z<=points[0][0]:return points[0][1]
    for i,(end,y) in enumerate(points[1:],1):
        if z<=end:
            start,x=points[i-1];t=(z-start)/(end-start)
            return x+(y-x)*t*t*(3-2*t)
    return points[-1][1]
def samples(lo,hi,step,extra=()):
    return sorted({round(lo+(hi-lo)*i/math.ceil((hi-lo)/step),5) for i in range(math.ceil((hi-lo)/step)+1)} | set(extra))
# Individual studio profiles: (front/rear stations, widths, deck height, glasshouse dimensions).
styles={
'red': ([-2.19,-1.83,-1.39,-.82,-.15,.73,1.44,1.87,2.18],[.71,.86,.93,.90,.81,.88,.97,.94,.83],[.42,.62,.69,.59,.68,.73,.79,.73,.63],
        [(-1.28,.61,.62,.46),(-.97,.74,.73,.52),(-.46,1.08,.76,.53),(-.24,1.145,.76,.55),(.19,1.16,.76,.54),(.57,1.09,.74,.52),(.91,.82,.69,.48),(1.06,.75,.58,.43)]),
'yellow': ([-2.17,-1.94,-1.42,-.73,.04,.76,1.41,1.91,2.19],[.79,.88,.91,.86,.86,.88,.94,.90,.83],[.65,.74,.81,.785,.79,.80,.85,.79,.76],
        [(-.79,.786,.68,.52),(-.62,.88,.72,.55),(-.26,1.24,.75,.58),(-.10,1.33,.75,.60),(.58,1.35,.76,.62),(.72,1.32,.76,.62),(.99,1.10,.77,.62),(1.23,.82,.71,.56)]),
'green': ([-2.14,-1.91,-1.39,-.78,-.05,.78,1.45,1.91,2.15],[.74,.88,.93,.85,.84,.85,.945,.89,.8],[.535,.645,.75,.72,.73,.76,.795,.73,.685],
        [(-.97,.723,.69,.55),(-.81,.81,.70,.54),(-.42,1.205,.72,.54),(-.25,1.27,.73,.55),(.44,1.28,.74,.56),(.61,1.25,.74,.55),(.94,1.05,.72,.54),(1.23,.755,.66,.48)])}
for team,(zs,ws,hs,cabin) in styles.items():
    prefix='v5_'+team+'_'
    W=lambda z:val(z,list(zip(zs,ws))); H=lambda z:val(z,list(zip(zs,hs)))
    def bottom(z):
        # Holes are in the body cross-section, not black paint in front of the tyres.
        dz=min(abs(z+1.4),abs(z-1.442));r=.38 if team=='red' else .385
        return max(.205,.311+sqrt(max(r*r-dz*dz,0))) if dz<=r else .205+.106*max(0,1-(dz-r)/.07)
    rings=[]
    for z in samples(zs[0],zs[-1],.065,zs+[-1.4,1.442]):
        w,h=W(z),H(z); lo=bottom(z)
        arch=math.exp(-((z+1.4)/.43)**2)+math.exp(-((z-1.442)/.48)**2)
        shoulder=max(h+.026+.070*arch,lo+.065)
        # Genuine deck crown, fender peaks, tyre openings, shoulder & sill creases.
        half=[(.55*w,.205),(.69*w,lo),(.96*w,lo),(.99*w,lo+.022),(w,shoulder-.035),
            (.987*w,shoulder),(.88*w,shoulder+.012),(.69*w,h+.014),(.43*w,h+.024)]
        rings.append([(-x,y,z) for x,y in half]+[(0,h+.031,z)]+[(x,y,z) for x,y in reversed(half)])
    loft('shell','Paint_Red',rings,True)
    # Stepped cabin, with glazing following the same curved cross-sections as the metal roof rails.
    cr=[]; cks=[k[0] for k in cabin];cprofile=lambda j,z:val(z,[(k[0],k[j]) for k in cabin])
    for z in samples(cks[0],cks[-1],.11,cks):
        y,w,r=[cprofile(j,z) for j in (1,2,3)];belt=H(z)+.022;y=max(y,belt+.027);dy=y-belt
        side=[(w,belt-.008),(w,belt+.06*dy),(.99*w,belt+.14*dy),(r+.015,belt+.86*dy),(r,belt+.92*dy),
              (.86*r,belt+.975*dy),(.58*r,belt+.995*dy)]
        cr.append(([(-x,h,z) for x,h in side]+[(0,y,z)]+[(x,h,z) for x,h in reversed(side)],z))
    roof_ranges={'red':(-.43,.33),'yellow':(-.23,.69),'green':(-.38,.50)}
    lo,hi=roof_ranges[team]
    quads={}
    for k in range(len(cr)-1):
        a,za=cr[k];b,zb=cr[k+1];z=(za+zb)*.5
        for i in range(len(a)-1):
            edge=min(i,len(a)-i-2)
            mat='Glass'
            if edge<2:mat='BlackTrim'
            elif edge in (3,4):mat='Paint_Red'
            elif edge==2:
                if z<lo-.32 or z>hi+.28:mat='Paint_Red'
                if team!='red' and abs(z-.22)<.065: mat='BlackTrim'
            elif lo<z<hi:mat='Paint_Red' if team!='red' else 'BlackTrim'
            quads.setdefault(mat,[]).append((a[i],b[i],b[i+1],a[i+1]))
    for mat,qs in quads.items():
        vs=list(dict.fromkeys(v for q in qs for v in q));idx={v:i for i,v in enumerate(vs)}
        o=mesh('canopy_'+mat,mat,vs,[tuple(idx[v] for v in q) for q in qs],True)
        # Open surface, explicitly orient windscreen/roof outward instead of relying on manifold normal inference.
        for p in o.data.polygons:
            center=p.center; outward=Vector((center.x*2, -center.y*.1, 1.65))
            if p.normal.dot(outward)<0:p.flip()
    box('dash','BlackTrim',0,H(-.1)+.05,.02,1.24,.10,1.48,.045)
    for s in [-1,1]:
        box('seat','BlackTrim',s*.31,H(.0)+.235,.19,.26,.26,.18,.06)
        # Recessed door cutline and rocker run, separate side inlet scoop on the supercar.
        line('sill','BlackTrim',[(s*.88,.258,-.91),(s*.895,.24,0),(s*.895,.285,.95)],.032)
        line('shutline','BlackTrim',[(s*(W(z)+.002),y,z) for z,y in [(-.74,H(-.74)-.006),(-.67,.44),(-.52,.33),(.46,.34),(.65,.47),(.58,H(.58))]],.007,5)
        if team=='red':
            loft('side_intake','BlackTrim', [[(s*(W(z)+.003),y,z),(s*(W(z)+.014),y+.015,z),(s*(W(z)+.019),up,z),(s*(W(z)+.007),up+.012,z)] for z,y,up in [(.34,.41,.43),(.65,.42,.59),(.91,.46,.69)]],True)
    # Scrape lip / center grille, with signature-specific hood treatment.
    box('splitter','BlackTrim',0,.25,zs[0]+.055,ws[0]*1.96,.075,.20,.025)
    box('mouth','BlackTrim',0,(.395 if team=='red' else .45),zs[0]-.007,1.15,.14,.055,.035)
    for s in [-1,1]:
        if team=='yellow':
            # Long power-bulge hood and overlaid copper-black pinline; round quad headlamps.
            for x in [.48,.71]:
                line('halogen','Headlight',[(s*(x+.075*cos(j*pi/9)),.646+.071*sin(j*pi/9),zs[0]-.029) for j in range(19)],.014)
            line('hood_ridge','Paint_Red',[(s*x,H(z)+.042,z) for x,z in [(.19,-2.0),(.25,-1.69),(.31,-1.30),(.35,-.84)]],.025)
        else:
            z=zs[0]-.015;y=.453 if team=='red' else .575
            line('drl','Headlight',[(s*.38,y,z),(s*.58,y+.021,z),(s*.72,y+.048,z+.013),(s*.806,y+.092,z+.16)],.016)
            if team=='red':line('inner_drl','Headlight',[(s*.60,y-.035,z),(s*.70,y-.018,z+.009),(s*.77,y+.025,z+.048)],.01)
    if team=='red':
        for s in [-1,1]:
            line('flying_buttress','Paint_Red',[(s*.535,1.075,.55),(s*.61,1.044,.81),(s*.70,.956,1.24),(s*.78,.844,1.59)],.059)
        # Vented engine deck louvers independent of the tinted cabin.
        for i in range(8):
            z=.98+i*.085;box('engine_louver','BlackTrim',0,H(z)+.046,z,.72-.13*i/7,.036,.044,.012)
    if team=='yellow':
        box('ducktail','Paint_Red',0,.86,1.972,1.62,.105,.28,.04)
        box('hood_scoop','Paint_Red',0,.868,-1.32,.46,.105,.73,.045)
        box('scoop_opening','BlackTrim',0,.863,-1.681,.33,.058,.02,.012)
    if team=='green':
        for s in [-1,1]:
            line('wing_stay','RimDark',[(s*.49,.77,1.61),(s*.48,1.015,1.89),(s*.48,1.06,1.99)],.037)
            box('endplate','BlackTrim',s*.935,1.082,1.94,.049,.17,.38,.023)
        box('rear_wing','Paint_Red',0,1.075,1.945,1.83,.060,.313,.020)
        for s in [-1,1]:
            for i in range(4):
                z=-1.31+i*.098;box('hood_gill','BlackTrim',s*.48,H(z)+.040,z,.24,.022,.038,.009)
    rear=zs[-1]+.015; yc=H(rear)-.096
    box('tail_mask','BlackTrim',0,yc,rear,ws[-1]*1.85,.17,.055,.034)
    box('tag','RimDark',0,yc-.016,rear+.033,.275,.075,.012,.006)
    for s in [-1,1]:
        if team=='green':
            for x,rad in [(.40,.064),(.642,.084)]:
                line('double_halo','TailOptic',[(s*(x+rad*cos(j*pi/12)),yc+rad*sin(j*pi/12),rear+.036) for j in range(25)],.012)
        elif team=='yellow':
            for i in range(3):
                x=.37+i*.136;line('triple_slash','TailOptic',[(s*x,yc-.040,rear+.036),(s*(x+.036),yc+.046,rear+.037)],.023)
        else:
            line('arrow_tail','TailOptic',[(s*.15,yc+.030,rear+.037),(s*.56,yc+.039,rear+.037),(s*.73,yc+.059,rear+.035),(s*.65,yc-.03,rear+.037),(s*.52,yc-.04,rear+.037)],.015)
    # Shadowed undertray with slots: retained donor twin exhausts align with gameplay VFX.
    box('undertray','BlackTrim',0,.27,1.98,1.51,.13,.43,.035)
    for x in [-.65,-.20,0,.20,.65]:box('diffuser','RimDark',x,.251,2.081,.026,.137,.36,.009)
bpy.ops.export_scene.gltf(filepath=sys.argv[-1],export_format='GLB',export_yup=True,export_apply=True,
export_copyright='JAMZO original fictional vehicles: red mid-engine, yellow muscle, green tuner. No OEM marks.')
