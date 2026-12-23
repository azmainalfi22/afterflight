import json, subprocess, os, wave, numpy as np
from plan import *
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../..'); at=lambda n:T[n][0]/FPS; os.makedirs('snd/out',exist_ok=True)
LEAD=.12                                                  # the score's first bar starts this long after it is asked for
M=[[0,'music',['threat']],[at('opera')-.6,'music',['finale']],[at('nova')-.6,'music',['nova']],[at('end')-.3,'music',['win']]]
X=[]; play=lambda t,n,**o:X.append([t,'play',[n,o]])
c=at('opera'); play(c-.95,'whoosh',gain=.8,rate=.6); play(c-.02,'bigboom',gain=1.1,rate=.8); play(c,'sonic',gain=1); play(c+1.0,'whoosh',gain=1.1,rate=.7); play(c+1.75,'whoosh',gain=.8,rate=.9)
for n in ('bridge','melbourne','gate','pyramid','liberty','brooklyn','empire','cockpit','end'): play(at(n)-.09,'whoosh',gain=.7,rate=1.05)
play(at('bridge')+1.55,'sonic',gain=.55); play(at('bridge')+1.45,'whoosh',gain=1.3,rate=.8); play(at('gate')+2.35,'whoosh',gain=1,rate=.75); play(at('liberty')+.02,'whoosh',gain=1.2,rate=.8); play(at('brooklyn')+.3,'whoosh',gain=1.2,rate=.8); play(at('empire')+2.55,'whoosh',gain=1,rate=.75); play(at('end')+.35,'whoosh',gain=1.3,rate=.75)
for n in ('cockpit','nova'):
    for t,k,a in json.load(open(f'snd/{n}.json')):
        if k!='play' or a[0] in ('inhale','exhale','light','upgrade') or t>(T[n][1]-T[n][0])/FPS-.05: continue
        X.append([at(n)+t,k,a])
play(at('nova')+.25,'nova',gain=1)
out={'opera':1,'melbourne':1,'gate':1,'pyramid':1,'empire':1,'nova':1,'cockpit':0}
t=0
while t<SECS:
    n=[k for k in T if T[k][0]/FPS<=t+1e-6][-1]; o=t-at(n)
    if n in out: X.append([t,'engine',[dict(throttle=1,burner=True,speed=250,mach=.8,g=2,aoa=3,inside=not out[n],hp=1)]])
    else: X.append([t,'engine',[dict(throttle=.35 if n!='old' else 0,burner=False,speed=60,mach=.3,g=1,aoa=0,inside=False,hp=1,muted=n=='old')]])
    t+=1/15
for n,H in (('music',M),('fx',X)):
    H=sorted([[h[0]+LEAD,h[1],h[2]] if h[0]>0 or n=='fx' else h for h in H],key=lambda h:h[0]); os.makedirs(f'snd/{n}',exist_ok=True); json.dump({'seconds':SECS+1.5,'heard':H},open(f'snd/{n}/film.json','w'))
print(subprocess.run(['node','test/audio-mix.cjs',os.path.abspath('snd/out'),os.path.abspath('snd/music/film.json'),os.path.abspath('snd/fx/film.json')],cwd=R,capture_output=True,text=True).stdout[-900:]); print(os.listdir('snd/out'))
