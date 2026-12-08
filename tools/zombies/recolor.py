import numpy as np,sys
from PIL import Image,ImageFilter
def noise(sh,cell,seed):
    r=np.random.default_rng(seed);return np.array(Image.fromarray((r.random((max(2,sh[0]//cell),max(2,sh[1]//cell)))*255).astype(np.uint8)).resize((sh[1],sh[0]),Image.BICUBIC),np.float32)/255
def ramp(L,stops):
    xs=[s[0] for s in stops];out=np.zeros(L.shape+(3,),np.float32)
    for k in range(3):out[...,k]=np.interp(L,xs,[s[1][k] for s in stops])
    return out
def veins(sh,seed,cell=24,w=.035):
    n=noise(sh,cell,seed)*.6+noise(sh,cell//3,seed+1)*.4;return np.clip(1-np.abs(n-.5)/w,0,1)
if __name__=='__main__':
    src,dst,mode=sys.argv[1:4];a=np.array(Image.open(src).convert('RGB'),np.float32);L=(a[...,0]*.3+a[...,1]*.59+a[...,2]*.11)/255
    red=np.clip((a[...,0]-a[...,1])/255*2.2-.15,0,1)
    if mode=='exp':
        Ln=(L-L.min())/(np.percentile(L,99.5)-L.min()+1e-6)
        base=ramp(Ln,[(0,(18,20,18)),(.35,(70,78,68)),(.6,(122,128,110)),(.85,(170,168,148)),(1,(205,200,182))])
        flesh=ramp(Ln,[(0,(30,6,6)),(.5,(110,28,26)),(1,(170,70,60))])
        o=base*(1-red[...,None]*.7)+flesh*red[...,None]*.7
        v=veins(L.shape,5)*(.5+.5*noise(L.shape,64,9));o=o*(1-v[...,None]*.45)+np.array([40,20,46])*v[...,None]*.45
        mot=noise(L.shape,40,11);o*=(.82+.3*mot)[...,None]
    if mode=='sol':   # drap de laine olive (tenue de campagne), crasse, sang conservé
        Ln=np.clip(L/np.percentile(L,99),0,1)
        base=ramp(Ln,[(0,(14,15,10)),(.3,(44,46,30)),(.6,(78,78,52)),(1,(128,124,90))])
        blood=ramp(Ln,[(0,(20,3,3)),(1,(90,14,12))]);rb=np.clip(red*1.2,0,1)[...,None]*.85
        o=base*(1-rb)+blood*rb;o*=(.8+.35*noise(L.shape,6,3)*.6+.25*noise(L.shape,50,4))[...,None]
        dirt=noise(L.shape,30,8);o=o*(1-.35*(dirt>.6)[...,None]*(dirt[...,None]-.6)*2.5)
    if mode=='run':   # maillot de corps / blouse de détenu grisâtre, maculé
        Ln=np.clip(L/np.percentile(L,99),0,1)
        base=ramp(Ln,[(0,(26,25,22)),(.35,(92,90,82)),(.7,(150,146,132)),(1,(190,186,170))])
        blood=ramp(Ln,[(0,(30,3,3)),(1,(120,16,14))]);rb=np.clip(red*1.4,0,1)[...,None]*.9
        o=base*(1-rb)+blood*rb;o*=(.75+.35*noise(L.shape,40,5))[...,None]
    if mode=='runbody':  # peau exsangue, bleutée, veines
        Ln=np.clip(L/np.percentile(L,99),0,1)
        base=ramp(Ln,[(0,(20,22,26)),(.4,(96,100,104)),(.75,(158,158,152)),(1,(196,192,182))])
        flesh=ramp(Ln,[(0,(30,4,4)),(1,(130,30,26))]);rb=np.clip(red*1.3,0,1)[...,None]*.8
        o=base*(1-rb)+flesh*rb;v=veins(L.shape,7,20,.03);o=o*(1-v[...,None]*.4)+np.array([50,36,70])*v[...,None]*.4
    if mode=='solbody':  # teint cireux grisâtre
        o=a*np.array([.86,.9,.86]);o=o*.92+(L[...,None]*255)*.08
    Image.fromarray(o.clip(0,255).astype(np.uint8)).save(dst,quality=88)
