# sh.py <folder/shot> <out.jpg> <n> <cols> [w h]: a contact sheet, with the display layer
import glob,os,sys
from PIL import Image
d,out,n,c=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]); W,H=(int(sys.argv[5]),int(sys.argv[6])) if len(sys.argv)>5 else (384,216)
L=[]; k=d.split(',')
for q in k: F=sorted(glob.glob(q+'/*.jpg')); L+=[F[int(i*(len(F)-1)/max(1,n-1))] for i in range(n)] if F else []
o=Image.new('RGB',(W*c,H*-(-len(L)//c)))
for i,f in enumerate(L):
    a=Image.open(f).convert('RGBA'); p=f[:-3]+'png'
    if os.path.exists(p): a.alpha_composite(Image.open(p).convert('RGBA'))
    o.paste(a.convert('RGB').resize((W,H)),((i%c)*W,(i//c)*H))
o.save(out,quality=88)
