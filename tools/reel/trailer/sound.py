# Music, sounds and voices for the trailer, all from the game's own synthesizer (the voices from a free speech model).  KIND=wide|up python3 sound.py
import json, subprocess, os, sys, numpy as np, soundfile as sf
from plan import *
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'); D=os.path.abspath(f'snd_{KIND}'); SR=44100; LEAD=.12; os.makedirs(D+'/out',exist_ok=True)
FILM=os.environ.get('FILM',KIND); at=lambda n:T[n][0]/FPS; end=lambda n:T[n][1]/FPS; n=int((SECS+1.5)*SR)
boom=at('nova'); quiet=at('black') if 'black' in T else at('jet')
PIECES=[('threat',0,quiet+.05),('finale',at('bridge'),at('obsidian')+.02),('boss',at('obsidian'),boom+.02),('nova',boom,end('nova')+.02),('saved',at('relight')+.35,at('end')+.02),('win',at('end'),SECS)]
X=[]; play=lambda t,name,**o:X.append([round(max(0,t),3),'play',[name,o]])
# --- the lights go out: a dull blow for each district
if 'dark' in T:
    for i,t in enumerate([1.15,1.95,2.7,3.4,4.05,4.65,5.2,5.7]):
        if t<end('dark')-at('dark')-.1: play(at('dark')+t,'bigboom',gain=.34+.03*i,rate=.5); play(at('dark')+t,'lost',gain=.5,rate=.6)
if 'siphon' in T:                                                                                                          # the last tower goes out on the beat
    s=at('siphon'); H=[1,2,3] if KIND=='wide' else [3,4,5,6]; O=(4 if KIND=='wide' else 7)*B
    if KIND=='wide': play(s,'bigboom',gain=.9,rate=.55)
    else: play(s+.05,'bigboom',gain=.7,rate=.45)
    for i,q in enumerate(H): play(s+q*B,'bigboom',gain=.55+.07*i,rate=.5); play(s+q*B,'lost',gain=.55,rate=.62-.03*i)
    play(s+O-.95,'inhale',gain=1.0,rate=.55); play(s+O,'bigboom',gain=1.25,rate=.42); play(s+O,'lost',gain=.9,rate=.42); play(s+O+.07,'crack',gain=.35,rate=1.3); play(s+O+.18,'crack',gain=.3,rate=1.1)
if 'storm' in T:
    s=at('storm')
    for t,g in ((.32,1),(1.72,.8),(2.57,1.25)): play(s+t,'thunder',gain=g); play(s+t+.02,'crack',gain=.5,rate=.6)
s=at('serpent'); play(s,'bigboom',gain=.9,rate=.6); play(s+.1,'alarm',gain=.35,rate=.45); play(s+.9,'whoosh',gain=.9,rate=.55)
s=at('manta'); play(s,'bigboom',gain=.8,rate=.7); play(s+.25,'flare',gain=1,rate=.6); play(s+.5,'whoosh',gain=.9,rate=.6)
s=at('jet'); play(s+.02,'whoosh',gain=.5,rate=.6)
# --- the drop
c=at('bridge'); play(c-.95,'whoosh',gain=.8,rate=.6); play(c,'bigboom',gain=1.1,rate=.8); play(c+.42,'whoosh',gain=1.2,rate=.75); play(c+.93,'sonic',gain=1); play(c+.97,'splash',gain=1); play(c+1.0,'whoosh',gain=1.3,rate=.9)
s=at('under'); play(s+1.04,'core',gain=.9); play(s+.82,'whoosh',gain=1.2,rate=.8)
for q in ('melbourne','pyramid','towers','brooklyn','cockpit','arcade','breaks','pearls'):
    if q in T: play(at(q)-.08,'whoosh',gain=.75,rate=1+.06*(len(q)%4))
if 'brooklyn' in T: play(at('brooklyn')+.95,'whoosh',gain=1.1,rate=.8)
if 'magpie' in T: play(at('magpie')+.9,'whoosh',gain=1.1,rate=.7)
s=at('obsidian'); play(s,'bigboom',gain=1.1,rate=.6); play(s+.4,'whoosh',gain=.8,rate=.5)
s=at('beams'); bl=end('beams')-s; play(s,'whoosh',gain=.8,rate=.6); play(s+.1,'inhale',gain=1.3,rate=.5)
for i in range(4): play(s+bl*(.03+i*.17)+.26,'lance',gain=.34+.07*i,rate=[.75,.84,1.,1.12][i]); play(s+bl*(.03+i*.17)+.28,'core',gain=.6,rate=[.75,.84,1.,1.12][i])
HIT=[[LEAD,'play',['nova',{'gain':1.2}]]]+[[LEAD+.53+t,'play',[n,{'gain':g,'rate':r}]] for t,n,g,r in ((0,'sonic',1,.8),(.05,'bigboom',1.2,.6),(.34,'bigboom',.7,1.05),(.66,'bigboom',.8,.85),(.98,'bigboom',.9,.75),(1.5,'bigboom',1.25,.55))]   # the one big blow has the limiter to itself
s=at('relight')+(T['relight'][1]-T['relight'][0])/FPS/6.2*.75; play(s,'relight',gain=.95)
s=at('end'); play(s+.35,'whoosh',gain=1.3,rate=.75); play(s+.6,'sonic',gain=.4)
# --- what the game itself played while it was filmed
for q in ('cockpit','arcade','breaks','pearls'):
    f=f'{FILM}/{q}.json'
    if q in T and os.path.exists(f):
        for t,k2,a in json.load(open(f)):
            if k2=='play' and a[0] not in ('inhale','exhale','light','upgrade','pull','warn','saymissile','saybingo','radio','radioend','sonic','wave') and .02<t<end(q)-at(q)-.05: X.append([round(at(q)+t,3),'play',a])
# --- engines
BIG=dict(jet=.95,bridge=1,under=1,melbourne=1,pyramid=1,towers=1,brooklyn=1,cockpit=1,arcade=1,magpie=.7,breaks=1,pearls=1,obsidian=.9,beams=.8,nova=1,end=.8); t=0
while t<SECS+1:
    q=[k3 for k3 in T if T[k3][0]/FPS<=t+1e-6][-1]; g=BIG.get(q,0); X.append([round(t,3),'engine',[dict(throttle=g,burner=g>.9,speed=250 if g else 0,mach=.8 if g else 0,g=2 if g else 1,aoa=3 if g else 0,inside=q=='cockpit',hp=1,muted=not g)]]); t+=1/15
X=sorted(([h[0]+LEAD,h[1],h[2]] for h in X),key=lambda h:h[0]); jobs=[]
def job(name,secs,heard): os.makedirs(f'{D}/{name}',exist_ok=True); json.dump({'seconds':secs,'heard':heard},open(f'{D}/{name}/x.json','w')); jobs.append(f'{D}/{name}/x.json')
job('fx',SECS+1.6,X); job('hit',4.2,sorted(HIT,key=lambda h:h[0]))
for st,a,b in PIECES: job('m_'+st,b-a+2.5,[[0,'heat',[.35 if st=='threat' else 1]],[0,'music',[st]]])
if '--mix' not in sys.argv: print(subprocess.run(['node','test/audio-mix.cjs',D+'/out',*jobs],cwd=R,capture_output=True,text=True).stdout[-1500:])
