# The spoken lines of the trailer: one file each, then a radio on top. Prints length, so the picture can be cut to them.
from kokoro_onnx import Kokoro; import soundfile as sf, numpy as np, os
k=Kokoro('kokoro-v1.0.onnx','voices-v1.0.bin'); os.makedirs('lines',exist_ok=True); SR=24000
hale=k.get_voice_style('bf_emma')*.65+k.get_voice_style('af_heart')*.35; mag=k.get_voice_style('am_puck')*.6+k.get_voice_style('am_michael')*.4
ny=k.get_voice_style('am_michael')*.8+k.get_voice_style('am_fenrir')*.2
L=[('ny1',hale,'New York.',.84,'en-gb'),('ny2',hale,'The lights are going out.',.84,'en-gb'),('ny3',hale,'Block, by block.',.84,'en-gb'),('storm',hale,'Something is hiding in the storm.',.86,'en-gb'),('street',hale,'It is as long as a street.',.88,'en-gb'),
('four',hale,'Four cities. One pilot.',.86,'en-gb'),('mag',mag,'I was told to stay on the ground. I did not!',1.0,'en-us'),('size',hale,'Look at the size of it.',.84,'en-gb'),('now',hale,'Comet. Now!',.92,'en-gb'),('here',ny,'This is New York.',.9,'en-us'),('left',ny,'We left the lights on, for you.',.84,'en-us')]
def band(x,lo,hi):
    S=np.fft.rfft(x,len(x)+SR); f=np.fft.rfftfreq(len(x)+SR,1/SR); g=1/(1+(lo/np.maximum(f,1))**6)*1/(1+(f/hi)**8); g*=1+.7*np.exp(-((f-2300)/900)**2); return np.fft.irfft(S*g)[:len(x)]
rng=np.random.default_rng(4)
for n,v,t,s,l in L:
    a,sr=k.create(t,voice=v,speed=s,lang=l); a=np.trim_zeros(a); e=np.abs(a)>.012; i=np.where(e)[0]; a=a[max(0,i[0]-240):i[-1]+2600]; a=a/np.abs(a).max()*.8; sf.write(f'lines/{n}.dry.wav',a,SR)
    x=np.concatenate([np.zeros(int(.07*SR)),a,np.zeros(int(.12*SR))]); r=band(x,260,4300); env=np.sqrt(np.convolve(r**2,np.ones(480)/480,'same')); r=r/(.08+env)**.45; r=np.tanh(r/np.abs(r).max()*2.1)*.7; w=.62*r+.38*np.interp(np.arange(len(x)),np.arange(len(x)),x)*.9
    hiss=band(rng.normal(size=len(x)),900,4200); hiss=hiss/np.abs(hiss).max()*.022; click=np.exp(-np.arange(len(x))/90)*rng.normal(size=len(x))*.05; tail=np.exp(-(len(x)-1-np.arange(len(x)))/110)*rng.normal(size=len(x))*.04; w=w+hiss+band(click+tail,500,4200)
    w/=np.abs(w).max()/.85; sf.write(f'lines/{n}.wav',w,SR); print(n.ljust(7),f'{len(a)/SR:.2f} s',t)
