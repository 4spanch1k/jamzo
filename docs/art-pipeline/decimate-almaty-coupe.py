import bpy, re, sys
src,dst=sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in list(bpy.context.scene.objects):
 if o.type!='MESH': continue
 if re.match(r'^(spoiler_|seat_|dashboard|steering_wheel)',o.name):
  bpy.data.objects.remove(o,do_unlink=True);continue
 n=o.name
 ratio=0.13 if ('_tire' in n or '_rim_lip' in n) else 0.30 if ('spoke' in n or 'headlight' in n or 'mirror' in n) else 0.50 if (n.startswith('wheel_') or n.startswith('door_handle') or n.startswith('exhaust')) else 1
 if ratio<1:
  m=o.modifiers.new('Runtime LOD','DECIMATE');m.ratio=ratio;m.use_collapse_triangulate=True
  if o.data.users>1:o.data=o.data.copy()
  bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=m.name)
bpy.ops.export_scene.gltf(filepath=dst,export_format='GLB',export_yup=True,export_copyright='Sports Coupe by WillItBlender, CC0 1.0. Optimized runtime derivative for JAMZO.')
