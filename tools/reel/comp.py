# comp.py <out.mp4> [from] [to] [still.png frame,frame,...] : puts the film together, picture by picture
import sys, os, glob, subprocess, numpy as np
from PIL import Image
from plan import *
W,H=map(int,os.environ.get('SIZE','1920x1080').split('x')); FIN=os.environ.get('FIN','fin'); CUT=T['opera'][0]; yy,xx=np.mgrid[0:H,0:W].astype(np.float32); D=np.hypot(xx-W/2,yy-H/2+4); FAR=1.07*np.hypot(W,H)/2
names={n:sorted(glob.glob(('oldg' if n=='old' else f'{FIN}/{n}')+'/*.jpg')) for n in T}; cards={}
if os.environ.get('ALT'):
    for n in names:
        if not names[n]: names[n]=sorted(glob.glob(f"{os.environ['ALT']}/{n}/*.jpg"))
def card(n):
    if n not in cards: cards[n]=np.asarray(Image.open(f'cards/{n}.png').convert('RGBA')).astype(np.float32)/255
    return cards[n]
def pic(n,i):
    L=names[n]
    if not L: return np.full((H,W,3),.2,np.float32)
    a=Image.open(L[max(0,min(len(L)-1,i))]).convert('RGB'); a=a if a.size==(W,H) else a.resize((W,H)); return np.asarray(a).astype(np.float32)/255
S=lambda x:(lambda t:t*t*(3-2*t))(max(0.,min(1.,x)))
def put(o,n,k,dx=0):                                                                                  # a caption, k = how much of it, dx = still to slide
    if k<=0: return o
    c=card(n); c=np.roll(c,int(round(dx)),1) if dx else c; a=c[...,3:]*k; return o*(1-a)+c[...,:3]*a
CAP=[('old',T['old'][0]+8,CUT-24),('new',CUT+11,CUT+53),('opera',CUT+57,CUT+100),('bridge',CUT+104,T['bridge'][1]-3)]+[(n,T[n][0]+4,T[n][1]-3) for n in ('melbourne','gate','pyramid','liberty','brooklyn','empire','cockpit','nova')]
R0,R1=CUT-3,CUT+15                                                                                    # the ring opens round the ship
def frame(i):
    n=[k for k in T if T[k][0]<=i][-1]; o=pic(n,i-T[n][0]-(n=='cockpit'))
    if R0<=i<R1:
        k=(i-R0)/(R1-R0-1); r=30+FAR*k**1.9; new=pic('opera',max(0,i-CUT)); q=pic('old',i); m=np.clip((r-D)/5+.5,0,1)[...,None]
        # just outside the ring the old picture is pushed outwards, like glass
        o=q*(1-m)+new*m; w=16+46*k; glow=np.exp(-((D-r)/w)**2)[...,None]*(1-.55*k); line=np.exp(-((D-r)/3.2)**2)[...,None]*(1-.4*k); o=1-(1-np.clip(o,0,1))*(1-glow*np.array([.25,.62,1.],np.float32)*.85)*(1-line*.95); f=max(0,1-abs(i-CUT)/4)*.38*np.exp(-(D/520)**2)[...,None]; o=1-(1-o)*(1-f*np.array([.8,.93,1.],np.float32))
    for c,a,b in CAP:
        if a<=i<b: x=S((i-a)/9); o=put(o,c,min(x,S((b-i)/7)),-34*(1-x))
    if n=='end':
        a=T['end'][0]+31; k=S((i-a)/9)
        if k>0: o=put(o*(1-.28*k),'end',k)
        left=T['end'][1]-1-i; o=o*S(left/12) if left<12 else o
    return (np.clip(o,0,1)*255+.5).astype(np.uint8)
if len(sys.argv)>4:
    F=[int(x) for x in sys.argv[4].split(',')]; c=4; w=640*W//max(W,H); h=w*H//W; s=Image.new('RGB',(c*w,-(-len(F)//c)*h))
    for j,i in enumerate(F): s.paste(Image.fromarray(frame(i)).resize((w,h),3),((j%c)*w,j//c*h))
    s.save(sys.argv[1]); sys.exit()
a=int(sys.argv[2]) if len(sys.argv)>2 else 0; b=int(sys.argv[3]) if len(sys.argv)>3 else TOTAL
p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-crf','14','-preset','veryfast','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709:out_range=tv',sys.argv[1]],stdin=subprocess.PIPE)
for i in range(a,b): p.stdin.write(frame(i).tobytes())
p.stdin.close(); p.wait(); print(sys.argv[1],b-a,'pictures')
