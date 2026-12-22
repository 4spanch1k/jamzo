"""Use actual model timestamps for the edit: 3x slow motion, no frame interpolation."""
import argparse,json,subprocess
from pathlib import Path
ap=argparse.ArgumentParser();ap.add_argument('frames',type=Path);ap.add_argument('out',type=Path);ap.add_argument('mode',choices=['side','rear','pack'])
a=ap.parse_args();d=(a.frames/a.mode).resolve();frames=json.loads((d/'capture.json').read_text())['frames'];a.out.mkdir(parents=True,exist_ok=True)
if len(frames)<18 or frames[-1]['frame']<100:raise ValueError('Incomplete capture')
timeline=[]
for n,r in enumerate(frames):
 dt=(frames[n+1]['ms']-r['ms'])/1000 if n+1<len(frames) else (frames[n]['ms']-frames[n-1]['ms'])/1000
 if dt<=0:raise ValueError('Frame order')
 timeline+=[f"file '{(d/r['name']).as_posix()}'",f'duration {3*dt:.6f}']
timeline+=[f"file '{(d/frames[-1]['name']).as_posix()}'"]
edit=d/'poses.ffconcat';edit.write_text('\n'.join(timeline)+'\n')
names={'side':'side-contact','rear':'rear-nitro','pack':'four-car-contact'}
target=a.out/('Almaty-V5-'+names[a.mode]+'-replay.mp4')
subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-f','concat','-safe','0','-i',str(edit),'-an','-vf','fps=30','-pix_fmt','yuv420p','-c:v','libx264','-crf','18','-movflags','+faststart','-metadata','comment=Controlled room-model replay at 1/3 speed; actual production WebGL rasters; not a wall-clock recording',str(target)],check=True)
subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(target),'-f','null','-'],check=True)
print(target)

