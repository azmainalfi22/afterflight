# Puts music, sounds and voices together. KIND=wide|up python3 mix.py  ->  snd_KIND/track.wav
import sys; sys.argv.append('--mix')
from sound import *
def rd(p):
    a,sr=sf.read(p); a=a if a.ndim>1 else np.stack([a,a],1)
    if sr!=SR: t=np.arange(0,len(a)/sr,1/SR); a=np.stack([np.interp(t,np.arange(len(a))/sr,a[:,i]) for i in range(2)],1)
    return a
def put(d,a,t,g=1):
    i=int(round(t*SR)); j=max(0,-i); m=min(len(a)-j,len(d)-max(0,i)); d[max(0,i):max(0,i)+m]+=a[j:j+m]*g
def low(a,fc,order=6):
    S=np.fft.rfft(np.pad(a,((0,SR),(0,0))),axis=0); f=np.fft.rfftfreq(len(a)+SR,1/SR); return np.fft.irfft(S*(1/(1+(f/fc)**order))[:,None],axis=0)[:len(a)]
t=np.arange(n)/SR; M=np.zeros((n,2)); rms=lambda a:20*np.log10(np.sqrt((a**2).mean())+1e-9)
GAIN=dict(threat=1.05,finale=1.06,boss=1.05,nova=1.15,saved=1.15,win=1.3)
for st,a,b in PIECES:
    L0=.30 if st in ('win',) else .12; p=rd(f'{D}/out/m_{st}.wav')[int((LEAD+dict(nova=.56,finale=.1,boss=.1).get(st,0))*SR):]; L=b-a; k=np.arange(len(p))/SR; tail=.05 if st in ('threat',) else .22 if st!='win' else 1.6; f=np.clip(1-(k-L)/tail,0,1); p=p*f[:,None]*GAIN[st]
    if st=='threat': dk=low(p,300); o=np.interp(k,[0,2,min(6,L*.6),L],[0,.25,.75,1])[:,None]; p=dk*(1-o)+p*o; p*=np.interp(k,[0,1.5,L-.6,L],[.0,1,1,1])[:,None]
    put(M,p,a)
fx=rd(f'{D}/out/fx.wav')[int(LEAD*SR):][:n]; fx=np.pad(fx,((0,n-len(fx)),(0,0)))
HT=np.zeros((n,2)); put(HT,rd(f'{D}/out/hit.wav')[int((LEAD+.53)*SR):],boom-.02,1.12); HT*=np.interp(t,[boom,end('nova'),end('nova')+.35],[1,.9,0])[:,None]; SW=np.zeros((n,2)); put(SW,rd(f'{D}/out/hit.wav')[int(LEAD*SR):int((LEAD+.53)*SR)],boom-.55,.8)
gf=np.ones(n)*.62
def seg(a,b,v,r=.06):
    global gf; k=np.clip((t-a)/r+1,0,1)*np.clip((b-t)/r+1,0,1); gf=gf*(1-k)+v*k
seg(0,quiet,.55); seg(at('dark'),end('dark'),.36) if 'dark' in T else None; seg(at('siphon'),end('siphon'),.5); seg(at('jet'),end('jet'),.42); seg(at('bridge'),end('bridge'),.85); seg(at('beams'),end('beams'),.46); seg(at('nova'),end('nova'),.95); seg(at('relight'),end('relight'),.8); seg(at('end'),SECS+2,.42)
if 'magpie' in T: seg(at('magpie'),end('magpie'),.42)
if 'cockpit' in T: seg(at('cockpit'),end('arcade'),.7)
V=np.zeros((n,2)); lines={}
for nm,sh,o in SAY: a=rd(f'lines/{nm}.wav'); lines[nm]=(at(sh)+o,at(sh)+o+len(a)/SR); put(V,a,at(sh)+o,1.0)
# a hall behind the voice, very little, so that it sits in the picture
rng=np.random.default_rng(1); ir=rng.normal(size=(int(1.4*SR),2))*np.exp(-np.arange(int(1.4*SR))/SR/.28)[:,None]; N=len(V)+len(ir); H=np.fft.irfft(np.fft.rfft(V,N,axis=0)*np.fft.rfft(ir,N,axis=0),axis=0)[:n]; H*=.09*np.abs(V).max()/np.abs(H).max(); V=V+H
duck=np.ones(n)
for a,b in lines.values(): duck=np.minimum(duck,1-.62*np.clip((t-a+.12)/.12,0,1)*np.clip((b+.05-t)/.3+1,0,1)*(t<b+.35))
if 'magpie' in T:                                                      # the music steps back, as if heard through the canopy
    a,b=at('magpie'),end('magpie'); k=(np.clip((t-a)/.12,0,1)*np.clip((b-.1-t)/.25,0,1))[:,None]; M=M*(1-k)+low(M,520)*1.25*k
# a breath before each big moment
hush=np.ones(n)
for c,w in ((at('bridge'),.10),(boom,.14)): hush*=1-np.clip((t-c+w)/.03,0,1)*(t<c-.02)
if 'black2' in T: a,b=at('black2'),end('black2'); hush*=1-np.clip((t-a)/.05,0,1)*(t<b+.2)
# rising noise into the drop, into Nova and out of the dark
R1=np.zeros((n,2))
for c,w,g in ((at('bridge')-.1,2.3,.16),(boom-.09,1.7,.17)):
    k=np.clip((t-c+w)/w,0,1)*(t<c); x=rng.normal(size=(n,2)); i0,i1=int((c-w)*SR),int(c*SR); seglen=i1-i0; y=x[i0:i1]; q=np.linspace(0,1,seglen); out=np.zeros_like(y); W=2048
    for s in range(0,seglen,W//2):
        z=y[s:s+W]; 
        if len(z)<W: break
        S=np.fft.rfft(z*np.hanning(W)[:,None],axis=0); f=np.fft.rfftfreq(W,1/SR); fc=300*(24**q[s]); out[s:s+W]+=np.fft.irfft(S*np.exp(-(np.log2(np.maximum(f,1)/fc)/.8)**2)[:,None],axis=0)
    R1[i0:i1]+=out/np.abs(out).max()*(q**2.2)[:,None]*g*2.2
o=(M*duck[:,None]*.80+fx*gf[:,None]*(1-(1-duck[:,None])*.7)+R1+SW)*hush[:,None]+HT+V*np.where(t<at('bridge'),.62,.92)[:,None]
o*=np.interp(t,[0,.4,SECS-1.8,SECS-.05],[0,1,1,0])[:,None]; o=o[:int(SECS*SR)]; o=np.tanh(o*1.12)*.95; sf.write(f'{D}/track.wav',o,SR)
for q in T: a,b=int(at(q)*SR),int(end(q)*SR); print(q.ljust(10),'all',round(rms(o[a:b]),1),'music',round(rms((M*duck[:,None]*.8*hush[:,None])[a:b]),1),'fx',round(rms((fx*gf[:,None]*hush[:,None])[a:b]),1))
