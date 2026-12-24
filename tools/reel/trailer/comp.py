# comp.py <out.mp4 | sheet.jpg> [picture,picture,...]   KIND=wide|up FILM=folder of the filmed shots
import sys, os, glob, subprocess, numpy as np
from PIL import Image, ImageFilter
from plan import *
W,H=map(int,os.environ['SIZE'].split('x')) if 'SIZE' in os.environ else SIZE; FILM=os.environ.get('FILM',KIND); SRC=float(os.environ.get('SRC',FPS))      # SRC: pictures a second in the film
names={n:sorted(glob.glob(f'{FILM}/{n}/*.jpg')) for n in T}; cards={}; pics={}
def card(n):
    if n not in cards: im=Image.open(f'cards_{KIND}/{n}.png').convert('RGBA'); im=im if im.size==(W,H) else im.resize((W,H),3); cards[n]=np.asarray(im).astype(np.float32)/255
    return cards[n]
def pic(n,i):
    L=names[n]
    if not L: return np.full((H,W,3),.08,np.float32)
    j=max(0,min(len(L)-1,int(round(i*SRC/FPS)))); im=Image.open(L[j]).convert('RGB'); lay=L[j][:-3]+'png'; lay=Image.open(lay).convert('RGBA').resize((W,H),Image.LANCZOS) if os.path.exists(lay) else None      # the game's display is filmed as a layer of its own
    if im.size!=(W,H): im=im.resize((W,H),Image.LANCZOS); im=im.filter(ImageFilter.UnsharpMask(1.1,38,2)) if W>=1080 else im
    if lay and n=='arcade' and KIND=='wide': lay.paste((0,0,0,0),(0,int(H*.74),int(W*.2),H))      # the caption stands where the radar is
    if lay: im=im.convert('RGBA'); im.alpha_composite(lay); im=im.convert('RGB')
    return np.asarray(im).astype(np.float32)/255
NIGHT={'dark':.5,'relight':.55,'end':.45,'jet':.3,'siphon':.3,'brooklyn':.2}
def glow(o,k):                                                                                                            # city lights bleed a little into the air, as through a real lens
    s=np.clip(o-.30,0,1)*1.45; im=Image.fromarray((s*255).astype(np.uint8)).resize((W//4,H//4),Image.BOX); f=H/1080
    a=np.asarray(im.filter(ImageFilter.GaussianBlur(3*f)).resize((W,H),Image.BICUBIC)).astype(np.float32)/255; b=np.asarray(im.filter(ImageFilter.GaussianBlur(13*f)).resize((W,H),Image.BICUBIC)).astype(np.float32)/255
    return 1-(1-o)*(1-k*a*np.array([1.05,.95,.80],np.float32)*.8)*(1-k*b*np.array([1.1,.92,.72],np.float32)*.9)
S=lambda x:(lambda t:t*t*(3-2*t))(max(0.,min(1.,x)))
def put(o,n,k):
    if k<=0: return o
    c=card(n); a=c[...,3:]*k; return o*(1-a)+c[...,:3]*a
SUB=[]
for nm,sh,o in SAY:
    import wave; w=wave.open(f'lines/{nm}.wav'); a=T[sh][0]+int(o*FPS); SUB.append([f'say_{nm}',a,a+int(w.getnframes()/w.getframerate()*FPS)+8])
for i in range(len(SUB)-1): SUB[i][2]=min(SUB[i][2],SUB[i+1][1]-1)
CAP=[(f'cap_{c}',T[a][0]+int(o*FPS),T[b][1]-2) for c,a,o,b,_ in CAPS]
BAR=round((H-W/2.39)/2) if KIND=='wide' else 0; BOOM=T['nova'][0]
def frame(i):
    n=[k for k in T if T[k][0]<=i][-1]; f=i-T[n][0]; left=T[n][1]-1-i
    if n.startswith('black'): o=np.zeros((H,W,3),np.float32)
    else: o=pic(n,f)
    if n in NIGHT: o=np.clip(glow(np.clip(1.24*np.power(o,1.2),0,1),NIGHT[n]),0,1)
    if n=='dark': o=o*S(i/14)
    if n in ('siphon','storm','serpent','manta') or n=='obsidian': o=1-(1-o)*(1-max(0,1-f/5)*.10)                      # a hard cut with a little light in it
    if n=='jet' and KIND=='wide': o=o*S((f+1)/22)
    if n=='bridge' and f<5: o=1-(1-o)*(1-(1-f/5)*.55*np.array([.8,.93,1.],np.float32))
    if BOOM<=i<BOOM+7: o=1-(1-o)*(1-(1-(i-BOOM)/7)*.8*np.array([.8,.93,1.],np.float32))
    if n=='nova' and left<9: o=o+(1-o)*S(1-left/9)*.9
    if n=='black2': k=max(0,1-f/13); o=pic('nova',T['nova'][1]-T['nova'][0]-1); w=.9*k**1.6; o=(o*(1-w)+w)*np.array([k**.9,k**2.1,k**4.2],np.float32)          # the flash dies like an ember
    if n=='relight': o=o*S(f/20)
    if n=='end':
        a=T['end'][0]+(30 if KIND=='wide' else 20); k=S((i-a)/16); o=o*(1-.30*k); o=put(o,'end1',k); o=put(o,'end2',S((i-a-24)/14)); o=o*S(left/16) if left<16 else o
    if BAR:                                                                                                               # cinema bars, gone with the drop, back for the lights
        k=1. if i<DROP else 1-S((i-DROP)/8) if i<T['nova'][1] else S((i-T['black2'][0])/3) if i<T['end'][0] else 1-S((i-T['end'][0])/24); b=int(round(BAR*k))
        if b>0: o=o.copy(); o[:b]=0; o[H-b:]=0
    for c,a,b in CAP:
        if a<=i<=b: o=put(o,c,min(S((i-a+1)/5),S((b-i+1)/4)))
    for c,a,b in SUB:
        if a<=i<b: o=put(o,c,min(S((i-a+1)/5),S((b-i)/5)))
    return (np.clip(o,0,1)*255+.5).astype(np.uint8)
out=sys.argv[1]
if out.endswith('.jpg'):
    F=[int(x) for x in sys.argv[2].split(',')]; c=4 if KIND=='wide' else 6; w=480 if KIND=='wide' else 300; h=w*H//W; s=Image.new('RGB',(c*w,-(-len(F)//c)*h))
    for j,i in enumerate(F): s.paste(Image.fromarray(frame(i)).resize((w,h),3),((j%c)*w,j//c*h))
    s.save(out,quality=90); sys.exit()
p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-crf',os.environ.get('CRF','14'),'-preset',os.environ.get('PRESET','veryfast'),'-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709:out_range=tv',out],stdin=subprocess.PIPE)
for i in range(TOTAL): p.stdin.write(frame(i).tobytes())
p.stdin.close(); p.wait(); print(out,TOTAL,'pictures')
