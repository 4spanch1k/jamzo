"""Capture actual headless Chromium rasters. Step the unmodified room model in simulation time; not a real-time FPS measurement."""
import argparse,io,json,time,threading,functools
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from PIL import Image,ImageStat
from playwright.sync_api import sync_playwright
ap=argparse.ArgumentParser()
ap.add_argument('destination',type=Path);ap.add_argument('--web',type=Path,required=True)
ap.add_argument('--chromium',default='/tmp/chromium');ap.add_argument('--modes',default='side,rear,pack,jets');ap.add_argument('--count',type=int)
a=ap.parse_args();a.destination.mkdir(parents=True,exist_ok=True)
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(a.web)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(server.server_address[1])
rows=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--hide-scrollbars','--disable-background-timer-throttling','--disable-renderer-backgrounding'])
 for mode in a.modes.split(','):
  d=a.destination/mode;d.mkdir(exist_ok=True);p=b.new_page(viewport={'width':704,'height':396},device_scale_factor=1)
  failures=[]
  p.on('pageerror',lambda exc: failures.append(str(exc)))
  p.on('console',lambda m: print('console:',m.text[:180],flush=True) if m.type in ('error',) else None)
  p.add_init_script('''{window.drawMark=0;for (const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){let old=WebGL2RenderingContext.prototype[name];WebGL2RenderingContext.prototype[name]=function(...args){window.drawMark++;return old.apply(this,args)}}}''')
  p.goto(url+'/contact-proof.html?mode='+mode+'&focus=2',wait_until='domcontentloaded',timeout=90000)
  try:p.wait_for_function("window.showContactFrame && window.drawMark>55",timeout=90000)
  except Exception as exc: print('FAILED',failures,p.locator('body').inner_text(),p.evaluate("({err:window.contactError,mark:window.drawMark})"),flush=True);raise
  p.wait_for_timeout(900)
  info=p.evaluate("""()=>{const c=document.querySelector('canvas');const gl=c.getContext('webgl2'), e=gl.getExtension('WEBGL_debug_renderer_info');return {renderer:e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight}}""")
  # Sample 20 poses per model second to show contact, before/after trajectory and nitro.
  seq=sorted(set(range(8,104,4))|({'side':{37,38,39,40},'rear':{60,61,62,63},'pack':{59,60,61,65},'jets':set()}[mode])) if mode!='jets' else [18,30,44]
  if a.count:seq=list(seq)[:a.count]
  for j,i in enumerate(seq):
   draw=p.evaluate('window.drawMark');ts=time.monotonic();s=p.evaluate('(i)=>window.showContactFrame(i)',i)
   p.wait_for_function('(n)=>window.drawMark>n',arg=draw,timeout=30000)
   # Read the browser compositor, not an offline geometry or a generated still.
   buf=p.screenshot(type='jpeg',quality=94,timeout=45000)
   im=Image.open(io.BytesIO(buf)).convert('RGB')
   # Plain CSS gradient has zero within-row horizontal variation. Reject it.
   probes=[sum(ImageStat.Stat(im.crop((0,int(im.height*r),im.width,int(im.height*r)+1))).stddev) for r in (.24,.50,.74)]
   if min(probes)<16:raise ValueError('Blank/gradient-only renderer: '+str(probes))
   (d/f'{j:03}.jpg').write_bytes(buf)
   stat={**s,'name':f'{j:03}.jpg','wallStart':ts,'wallEnd':time.monotonic(),'horizSigma':probes,'drawSubmitCount':p.evaluate('window.drawMark'),'actualBuffer':p.evaluate("(()=>{let c=document.querySelector('canvas');return [c.width,c.height]})()")}
   rows.append(stat);print(mode,j,i,stat['actualBuffer'],[round(x) for x in probes],flush=True)
   (d/'capture.json').write_text(json.dumps({'mode':mode,'browser':b.version,'context':info,'focus':'yellow','frames':rows,'pageErrors':failures,'clock':'held exact room poses, not wall-clock gameplay'},indent=2))
  if failures:raise RuntimeError(failures)
  rows=[];p.close()
 b.close()

