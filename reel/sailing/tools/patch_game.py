# Build a local, capture-ready copy of the game (run/index.html) from the untouched download.
import sys,re
src,dst=sys.argv[1],sys.argv[2]
s=open(src,encoding='utf8').read()
def rep(a,b,count=1):
    global s
    n=s.count(a)
    assert n==count, (a[:60],n)
    s=s.replace(a,b)
rep("import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.183.0/build/three.module.js';","import * as THREE from '/run/node_modules/three/build/three.module.js';")
# local fonts instead of Google Fonts
s=re.sub(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/css2[^"]*">','',s)
fonts='''<style>
@font-face{font-family:'LXGW WenKai TC';font-weight:400;src:url(/fonts/f1.ttf) format('truetype')}
@font-face{font-family:'LXGW WenKai TC';font-weight:700;src:url(/fonts/f2.ttf) format('truetype')}
@font-face{font-family:'Huninn';font-weight:400;src:url(/fonts/f3.ttf) format('truetype')}
@font-face{font-family:'Fraunces';font-weight:600;src:url(/fonts/f4.ttf) format('truetype')}
</style>'''
rep('<title>航進人海</title>','<title>航進人海</title>'+fonts)
rep("window.__booted=1;\nrequestAnimationFrame(frame);","window.__ev=function(__c){return eval(__c);};\nwindow.__booted=1;\nrequestAnimationFrame(frame);")
rep("clayTick();dcGuard();idleTick();c4Tick();fxRender(dt);","clayTick();dcGuard();idleTick();c4Tick();if(window.__camHook)window.__camHook(camera,T,dt);fxRender(dt);")
# capture can ask scenery not to fade out when it stands between the camera and the focus point
rep("const tg=hide()?low:1;","const tg=(!window.__noFade&&hide())?low:1;")
open(dst,'w',encoding='utf8').write(s)
print('patched ->',dst,len(s))
