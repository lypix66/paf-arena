import numpy as np
from PIL import Image,ImageFilter,ImageDraw
N=512;rng=np.random.default_rng(42)
def nz(cell,seed,n=N):
    r=np.random.default_rng(seed);return np.array(Image.fromarray((r.random((max(2,n//cell),max(2,n//cell)))*255).astype(np.uint8)).resize((n,n),Image.BICUBIC),np.float32)/255
def tile(a):return a  # bruit bicubique non périodique : on masque les jointures par un fondu
def seamless(a):
    # fondu croisé avec la version décalée d'une demi-période
    b=np.roll(np.roll(a,N//2,0),N//2,1);y=np.abs(np.linspace(-1,1,N));w=np.clip(np.maximum(y[:,None],y[None,:])*1.6-.6,0,1)
    if a.ndim==3:w=w[...,None]
    return a*(1-w)+b*w
def fbm(seed,cells=(128,64,32,16,8),amp=(.35,.25,.18,.12,.1)):
    return sum(nz(c,seed+i)*a for i,(c,a) in enumerate(zip(cells,amp)))/sum(amp)
def normal(h,s=3.):
    gx=np.roll(h,-1,1)-np.roll(h,1,1);gy=np.roll(h,-1,0)-np.roll(h,1,0);n=np.dstack([-gx*s,gy*s,np.ones_like(h)]);n/=np.linalg.norm(n,axis=2,keepdims=True)
    return Image.fromarray(((n*.5+.5)*255).astype(np.uint8))
def save(k,c,h,rough):
    Image.fromarray(np.clip(c,0,255).astype(np.uint8)).save(f'tex/{k}_c.jpg',quality=86)
    normal(h).save(f'tex/{k}_n.jpg',quality=88)
    Image.fromarray(np.clip(rough*255,0,255).astype(np.uint8)).convert('RGB').save(f'tex/{k}_m.jpg',quality=86)
Y=np.linspace(0,1,N)[:,None]*np.ones((1,N))
# --- mur de bunker : béton coffré, soubassement peint vert-gris (v=0 en bas, 1 m30 / 3 m50), traînées d'humidité
f=seamless(fbm(1));pores=(nz(2,3)>.82).astype(np.float32)*nz(4,4)
plank=(np.abs(((Y*3.5/0.5)%1)-.5)<.012).astype(np.float32)*.6   # joints de coffrage tous les 50 cm
con=np.dstack([f*60+110,f*58+108,f*54+102])
paint=np.dstack([f*18+70,f*20+86,f*18+78])
band=(Y[::-1]<1.3/3.5).astype(np.float32)   # image : ligne 0 = haut (v=1)
chip=(nz(3,9)>.9).astype(np.float32)*band
pa=band*(1-chip*.8)
c=con*(1-pa[...,None])+paint*pa[...,None]
stripe=(np.abs(Y[::-1]-1.3/3.5)<.006).astype(np.float32);c=c*(1-stripe[...,None])+np.array([30,32,28])*stripe[...,None]
streak=np.clip(nz(4,12)*(nz(16,13)>.6),0,1)*(1-band)*.25
c*=(1-streak[...,None]*.5)
c*=(1-plank[...,None]*.35)*(1-pores[...,None]*.4)
h=f*.5+pores*-.4+plank*-.5+pa*.1
save('bwall',c,h,np.clip(.88-pa*.35+f*.08,0,1))
# --- sol : dalle béton tachée, joints de dilatation, traces d'huile
f=seamless(fbm(21));stain=seamless(nz(48,22))
c=np.dstack([f*40+82,f*38+80,f*36+76])*(1-np.clip(stain-.6,0,1)[...,None]*.9)
X=np.linspace(0,1,N)[None,:]*np.ones((N,1));jt=((np.abs(X-.5)<.004)|(np.abs(Y-.5)<.004)).astype(np.float32)
c*=(1-jt[...,None]*.5);h=f*.4-jt*.8
save('bfloor',c,h,np.clip(.8-np.clip(stain-.55,0,1)*1.5+f*.1,.2,1))
# --- carrelage médical blanc cassé (8x8 carreaux), joints sales, fissures
T=8;u=(X*T)%1;v=(Y*T)%1;gr=((u<.04)|(v<.04)).astype(np.float32)
ti=np.floor(X*T)+np.floor(Y*T)*T;var=(np.sin(ti*12.9898)*43758.5)%1
f=seamless(fbm(31,(64,32,16),(.4,.3,.3)))
base=np.dstack([196+var*14,198+var*12,190+var*10])*(0.92+f[...,None]*.12)
grout=np.dstack([70+f*30,66+f*28,58+f*26])
c=base*(1-gr[...,None])+grout*gr[...,None]
dirt=np.clip(seamless(nz(32,33))-.55,0,1)*1.2;c*=(1-dirt[...,None]*.3)
bevel=np.minimum(np.minimum(u,1-u),np.minimum(v,1-v));h=np.clip(bevel*12,0,1)
save('tiles',c,h,np.clip(.25+gr*.6+dirt*.4,0,1))
# --- tôle rivetée (portes, machines) peinte gris-vert, écaillée, rouille
P=4;pu=(X*P)%1;pv=(Y*P)%1;seam=((pu<.012)|(pv<.012)).astype(np.float32)
riv=np.zeros((N,N),np.float32);
for k in np.linspace(.06,.94,7):
    for e in (.05,.95):
        riv+=np.exp(-(((pu-k)**2+(pv-e)**2)/.0006));riv+=np.exp(-(((pu-e)**2+(pv-k)**2)/.0006))
riv=np.clip(riv,0,1);f=seamless(fbm(41));rust=np.clip(seamless(nz(24,42))*1.6-.9+riv*.4,0,1)
paint=np.dstack([f*20+82,f*22+92,f*20+84]);rc=np.dstack([f*40+100,f*25+52,f*15+28])
c=paint*(1-rust[...,None])+rc*rust[...,None];c*=(1-seam[...,None]*.5)
h=riv*.8-seam*.6+f*.2
save('metalp',c,h,np.clip(.55+rust*.4,0,1))
print('ok')
