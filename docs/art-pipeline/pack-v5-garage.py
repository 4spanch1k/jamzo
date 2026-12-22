"""Pack Blender coachwork + exact original CC0 GT into one GLB; share wheel meshes, avoid a second fetch.
python docs/art-pipeline/pack-v5-garage.py /tmp/v5-trims.glb apps/web/public/rush-art/coupe.glb
"""
import json, struct, subprocess, sys
from pathlib import Path
def unpack(b):
    n=struct.unpack_from('<I',b,12)[0];return json.loads(b[20:20+n]),b[28+n:]
dst=Path(sys.argv[2])
base,binary=unpack(subprocess.check_output(['git','show','b50043aa2fdedefe8dec65068d5b13caf2169385:apps/web/public/rush-art/coupe.glb']))
plus,blob=unpack(Path(sys.argv[1]).read_bytes())
mats={m['name']:i for i,m in enumerate(base['materials'])}
materialids=[]
for m in plus['materials']:
    ident=mats.get(m['name'])
    if ident is None:
        ident=len(base['materials']);base['materials'].append(m);mats[m['name']]=ident
    materialids.append(ident)
nodes=len(base['nodes']); meshes=len(base['meshes']); attrs=len(base['accessors']); views=len(base['bufferViews'])
for v in plus['bufferViews']:v['byteOffset']=v.get('byteOffset',0)+len(binary)
for a in plus['accessors']:a['bufferView']+=views
for m in plus['meshes']:
    for p in m['primitives']:
        p['material']=materialids[p['material']];p['indices']+=attrs;p['attributes']={k:v+attrs for k,v in p['attributes'].items()}
for n in plus['nodes']:
    if 'mesh' in n:n['mesh']+=meshes
    if 'children' in n:n['children']=[i+nodes for i in n['children']]
for key in ('bufferViews','accessors','meshes','nodes'):base[key].extend(plus[key])
base['scenes'][0]['nodes'].extend(n+nodes for n in plus['scenes'][0]['nodes'])
base['extensionsUsed']=sorted(set(base.get('extensionsUsed',[]))|set(plus.get('extensionsUsed',[])))
base['asset']['copyright']+=' | JAMZO original red mid-engine, yellow muscle, green tuner. Shared CC0 running gear.'
binary+=blob;base['buffers'][0]['byteLength']=len(binary)
doc=json.dumps(base,separators=(',',':')).encode();doc+=b' '*(-len(doc)%4)
dst.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(doc)+len(binary))+struct.pack('<I4s',len(doc),b'JSON')+doc+struct.pack('<I4s',len(binary),b'BIN\0')+binary)
