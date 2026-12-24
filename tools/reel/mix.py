# music.wav + fx.wav -> track.wav : muffled under the old game, full from the change on
import wave, numpy as np
from plan import *
def rd(p): w=wave.open(p); a=np.frombuffer(w.readframes(w.getnframes()),np.int16).reshape(-1,w.getnchannels()).astype(np.float64)/32768; return a,w.getframerate()
m,sr=rd('snd/out/music.wav'); f,_=rd('snd/out/fx.wav'); L0=int(LEAD*sr) if 'LEAD' in globals() else int(.12*sr); m=m[L0:]; f=f[L0:]; n=int(SECS*sr); m=m[:n]; f=f[:n]; t=np.arange(n)/sr; c=T['opera'][0]/FPS
# a steep low pass, opening quickly in the last tenth before the change
S=np.fft.rfft(np.pad(m,((0,sr),(0,0))),axis=0); fr=np.fft.rfftfreq(n+sr,1/sr); lo=np.fft.irfft(S*(1/(1+(fr/420)**6))[:,None],axis=0)[:n]
k=np.clip((t-(c-.05))/.05,0,1)[:,None]; g=np.where(t<c,.62,1.0)[:,None]; mm=lo*(1-k)*1.05+m*k*g; hush=np.where((t>c-.34)&(t<c),np.clip((c-t)/.34,.05,1),1)[:,None]; mm*=hush
gf=np.interp(t,[0,c-1,c,c+5,T['cockpit'][0]/FPS-.1,T['cockpit'][0]/FPS,T['nova'][0]/FPS,SECS],[.8,.9,.95,.6,.5,.62,.72,.5])[:,None]
o=mm*1.0+f*gf; fade=np.interp(t,[0,.25,SECS-1.6,SECS],[0,1,1,0])[:,None]; o*=fade; pk=np.abs(o).max(); o=np.tanh(o*1.15/max(1,pk*.9))*.92
w=wave.open('snd/track.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(o,-1,1)*32767).astype(np.int16).tobytes()); w.close()
# where do the big hits fall?
e=np.abs(np.diff(m.mean(1),prepend=0)); h=sr//100; E=e[:n//h*h].reshape(-1,h).mean(1); d=np.maximum(0,np.diff(np.log(E+1e-4)));
for q in ('opera','nova','end'):
    s=T[q][0]/FPS; a=int((s-.3)*100); z=int((s+2.3)*100); i=np.argsort(d[a:z])[::-1][:6]+a; print(q,round(s,3),sorted(round((x+1)/100-s,2) for x in i))
for a,b,l in [(0,3.6,'old'),(4.2,9,'opera'),(9.4,27,'cities'),(28,34,'fight'),(35,38,'end')]: q=slice(int(a*sr),int(b*sr)); print(l,'music',round(20*np.log10(np.sqrt((mm[q]**2).mean())+1e-9),1),'fx',round(20*np.log10(np.sqrt(((f*gf)[q]**2).mean())+1e-9),1),'all',round(20*np.log10(np.sqrt((o[q]**2).mean())+1e-9),1))
