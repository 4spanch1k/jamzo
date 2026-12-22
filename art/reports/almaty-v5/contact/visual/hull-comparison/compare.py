import argparse,json,subprocess
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
p=argparse.ArgumentParser();p.add_argument('old',type=Path);p.add_argument('new',type=Path);p.add_argument('out',type=Path);p.add_argument('sha');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
old={f['frame']:f for f in json.loads((a.old/'capture.json').read_text())['frames']}
new=json.loads((a.new/'capture.json').read_text())['frames']
if len(new)<6:raise Exception('Incomplete comparison')
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',15); bold=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',19)
def write_pair(left,right,ol,ne,labels,zoom=False):
 w,h=704,396
 if zoom:
  # Exact same source-coordinate, nearest pixel bounding region; bicubic display only.
  region=(220,190,505,325)
  left=left.crop(region).resize((570,270),Image.Resampling.BICUBIC);right=right.crop(region).resize((570,270),Image.Resampling.BICUBIC);w,h=570,270
 im=Image.new('RGB',(w*2,h+80),(14,21,34));draw=ImageDraw.Draw(im)
 for k,(img,first,second) in enumerate([(left,'ДО  ·  f0b36b2',ol),(right,'ПОСЛЕ  ·  '+a.sha[:7],ne)]):
  x=k*w;draw.text((x+14,9),first,font=bold,fill='#eef4ff');im.paste(img,(x,40));draw.text((x+14,h+49),second,font=font,fill='#e2e9f4')
 draw.line((w-1,0,w-1,h+80),fill='#60708b',width=2)
 return im
frames=[]
for i,r in enumerate(new):
 n=r['frame'];l=old[n];left=Image.open(a.old/l['name']);right=Image.open(a.new/r['name'])
 img=write_pair(left,right,f"Время гонки: {l['ms']/1000:.3f} c",f"Та же команда, камера и время: {r['ms']/1000:.3f} c",True)
 f=a.out/f'pair-{i:03}.png';img.save(f);frames.append((f,r['ms']))
def msrow(d,n):return next(i for i in d if i['frame']==n)
orow=old[38];nrow=msrow(new,39)
im=write_pair(Image.open(a.old/orow['name']),Image.open(a.new/nrow['name']),'Первый контакт: 0,633 с  ·  зазор 0,629 м','Первый контакт: 0,650 с  ·  зазор 0,080 м',True,True)
im.save(a.out/'Almaty-V5-side-contact-before-after.jpg',quality=95)
edit=a.out/'paired.ffconcat'
lines=[]
for i,(f,ms) in enumerate(frames):
 dt=(frames[i+1][1]-ms)/1000 if i+1<len(frames) else .1
 lines.extend([f"file '{f.resolve()}'",f'duration {4*dt:.6f}'])
lines.append(f"file '{frames[-1][0].resolve()}'");edit.write_text('\n'.join(lines)+'\n')
mp4=a.out/'Almaty-V5-side-contact-hull-comparison.mp4'
subprocess.run(['ffmpeg','-nostdin','-y','-loglevel','error','-f','concat','-safe','0','-i',str(edit),'-vf','fps=30','-an','-pix_fmt','yuv420p','-c:v','libx264','-crf','18','-movflags','+faststart',str(mp4)],check=True);subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(mp4),'-f','null','-'],check=True)

