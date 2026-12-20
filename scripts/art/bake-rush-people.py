"""Blender 4.3+: blender -b -P scripts/art/bake-rush-people.py -- /path/to/man.glb /path/to/woman.glb
Original CC0 provider URLs and SHA256 are in art/reports/vegetation-recovery.md.
Only the licensed Walk cycle and static topology ship. No live skeleton or external texture.
"""
import bpy, sys, json, struct, math, hashlib
from pathlib import Path
import numpy as np
from mathutils import Vector
root=Path(__file__).resolve().parents[2]; paths=sys.argv[sys.argv.index('--')+1:]
files=(('man',1.77,'dad8fa3ca2bc7760892f9ff47f544941179e50acb2aa772cf9f035154a37fc58'),('woman',1.67,'99c4df0aaabd19022809facc68f5fb5f564d35df3a9893c273a31fdaacf68e96'))
g={'asset':{'version':'2.0','generator':'Quaternius CC0; JAMZO rig bake in Blender'},'scenes':[{'nodes':[]}],'scene':0,'nodes':[],'meshes':[],'materials':[{'name':'Crowd / vertex palette','pbrMetallicRoughness':{'roughnessFactor':.9,'metallicFactor':0}}],'buffers':[],'bufferViews':[],'accessors':[]};blob=bytearray()
def accessor(a,kind,ctype,dt,norm=False,bounds=False):
 global blob
 while len(blob)%4:blob.append(0)
 a=np.array(a,dtype=dt); idx=len(g['bufferViews']);b=a.tobytes()
 g['bufferViews'].append({'buffer':0,'byteOffset':len(blob),'byteLength':len(b)});blob.extend(b)
 ac={'bufferView':idx,'componentType':ctype,'count':len(a),'type':kind}
 if norm:ac['normalized']=True
 if bounds:ac.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
 g['accessors'].append(ac);return len(g['accessors'])-1
for path,(label,height,digest) in zip(paths,files,strict=True):
 assert hashlib.sha256(Path(path).read_bytes()).hexdigest()==digest
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=path)
 arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
 mesh=next(o for o in bpy.context.scene.objects if o.type=='MESH' and any(m.type=='ARMATURE' for m in o.modifiers))
 # Weld UV-split positions before decimating in bind pose. Keep the skin weights
 # on the result; the fixed topology is then evaluated at six gait phases.
 bpy.ops.object.select_all(action='DESELECT');mesh.select_set(True);bpy.context.view_layer.objects.active=mesh
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
 bpy.ops.mesh.remove_doubles(threshold=0.000001);bpy.ops.object.mode_set(mode='OBJECT')
 dec=mesh.modifiers.new('Distant pedestrian topology','DECIMATE');dec.ratio=.56;dec.use_collapse_triangulate=True
 bpy.ops.object.modifier_move_to_index(modifier=dec.name,index=0);bpy.ops.object.modifier_apply(modifier=dec.name)
 act=next(a for a in bpy.data.actions if '_Walk_' in a.name);arm.animation_data.action=act
 samples=[]; norm0=[]; indices=[]; colors=[]; keys=[]
 # Sculpted mouths, eyes and face keep their original proportions; a single
 # vertex palette replaces the imported six/eight independently drawn slots.
 for si in range(6):
  frame=si*float(act.frame_range[1])/6;bpy.context.scene.frame_set(int(frame),subframe=frame%1)
  obj=mesh.evaluated_get(bpy.context.evaluated_depsgraph_get()); ev=obj.to_mesh();ev.calc_loop_triangles()
  if not si:
   keys0={}; 
   for face in ev.loop_triangles:
    for v in face.vertices:
     loc=ev.vertices[v].co; normal=ev.vertices[v].normal
     # Exposed UV seams are harmless after deleting material textures.
     # Include deformer weights before welding positions that touch at joints.
     weights=tuple((grp.group,round(grp.weight,4)) for grp in ev.vertices[v].groups)
     key=(tuple(round(f,6) for f in loc),tuple(round(f,3) for f in normal),face.material_index,weights)
     if key not in keys0:
      keys0[key]=len(keys);keys.append((v,face.material_index))
     indices.append(keys0[key])
  pts=[]; norm=[]
  for j,mi in keys:
   v=ev.vertices[j];p=obj.matrix_world @ v.co; n=(obj.matrix_world.to_3x3().inverted().transposed() @ v.normal).normalized()
   pts.append([p.x,p.z,-p.y]);norm.append([n.x,n.z,-n.y])
   if not si:
    mat=mesh.data.materials[mi];pbr=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    col=list(pbr.inputs['Base Color'].default_value[:3])
    if mat.name=='Shirt':col=[.055,.25,.30] if label=='man' else [.45,.14,.085]
    colors.append([max(0,min(255,round(c*255))) for c in col]+[255])
  pose=np.array(pts); pose[:,1]-=pose[:,1].min()
  if not si: scale=height/pose[:,1].max();norm0=norm
  samples.append(pose*scale);obj.to_mesh_clear()
 prim={'attributes':{'POSITION':accessor(samples[0],'VEC3',5126,'<f4',bounds=True),'NORMAL':accessor(norm0,'VEC3',5126,'<f4'),'COLOR_0':accessor(colors,'VEC4',5121,'u1',True)},'indices':accessor(indices,'SCALAR',5123,'<u2'),'material':0,'targets':[]}
 for p in samples[1:]:prim['targets'].append({'POSITION':accessor(p-samples[0],'VEC3',5126,'<f4',bounds=True)})
 idx=len(g['meshes']);g['meshes'].append({'name':label,'primitives':[prim],'weights':[0]*5});g['nodes'].append({'name':label,'mesh':idx});g['scenes'][0]['nodes'].append(idx)
 print('BAKED',label,len(indices)//3,'triangles',len(keys),'vertex samples',height)
while len(blob)%4:blob.append(0)
g['buffers'].append({'byteLength':len(blob)});j=json.dumps(g,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
total=28+len(j)+len(blob);out=root/'apps/web/public/rush-art/promenade-walkers.glb'
out.write_bytes(struct.pack('<4sII',b'glTF',2,total)+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(blob),b'BIN\0')+blob)
