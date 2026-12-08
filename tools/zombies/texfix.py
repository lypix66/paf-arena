import numpy as np,sys
from PIL import Image,ImageFilter
def inpaint(a,mask,it=60):
    a=a.astype(np.float32).copy();m=(~mask).astype(np.float32)
    for k in range(it):
        if m.min()>0:break
        acc=np.zeros_like(a);w=np.zeros(m.shape,np.float32)
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,-1),(1,-1),(-1,1)):
            acc+=np.roll(np.roll(a*m[...,None],dy,0),dx,1);w+=np.roll(np.roll(m,dy,0),dx,1)
        nw=(m==0)&(w>0);a[nw]=acc[nw]/w[nw][:,None];m[nw]=1
    return a
def pushpull(a,valid):
    a=a.astype(np.float32);w=valid.astype(np.float32)
    def down(c,w):
        H,W=w.shape;H2,W2=(H+1)//2,(W+1)//2;cp=np.zeros((H2*2,W2*2,3),np.float32);wp=np.zeros((H2*2,W2*2),np.float32);cp[:H,:W]=c*w[...,None];wp[:H,:W]=w
        cs=cp.reshape(H2,2,W2,2,3).sum((1,3));ws=wp.reshape(H2,2,W2,2).sum((1,3));c2=cs/np.maximum(ws,1e-6)[...,None];return c2,(ws>0).astype(np.float32)
    lv=[(a,w)]
    while min(lv[-1][1].shape)>1:lv.append(down(*lv[-1]))
    c=lv[-1][0]
    for (ci,wi) in reversed(lv[:-1]):
        H,W=wi.shape;up=np.dstack([np.array(Image.fromarray(c[...,k]).resize((W,H),Image.BILINEAR)) for k in range(3)]);c=np.where(wi[...,None]>0,ci,up)
    return c
def normal_from(a,strength=2.5):
    L=(a[...,0]*.3+a[...,1]*.59+a[...,2]*.11)/255.;L=np.array(Image.fromarray((L*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)),np.float32)/255
    gx=np.roll(L,-1,1)-np.roll(L,1,1);gy=np.roll(L,-1,0)-np.roll(L,1,0)
    n=np.dstack([-gx*strength,gy*strength,np.ones_like(L)]);n/=np.linalg.norm(n,axis=2,keepdims=True)
    return Image.fromarray(((n*.5+.5)*255).astype(np.uint8))
if __name__=='__main__':
    src,dst,key=sys.argv[1:4]
    im=np.array(Image.open(src).convert('RGB')).astype(int);r,g,b=im[...,0],im[...,1],im[...,2]
    L=r*.3+g*.59+b*.11
    if key=='teal':valid=(b<=r+8)&(L<175)
    else:valid=~((r>g+25)&(b>g+20))&(L<200)
    print('valid',valid.mean().round(3))
    a=pushpull(im,valid)
    rng=np.random.default_rng(3);nz=np.array(Image.fromarray((rng.random((a.shape[0]//4,a.shape[1]//4))*255).astype(np.uint8)).resize((a.shape[1],a.shape[0]),Image.BICUBIC),np.float32)/255-.5
    nz2=np.array(Image.fromarray((rng.random((a.shape[0]//16,a.shape[1]//16))*255).astype(np.uint8)).resize((a.shape[1],a.shape[0]),Image.BICUBIC),np.float32)/255-.5
    fill=~valid;a[fill]*=(1+.35*nz[fill]+.3*nz2[fill])[:,None]
    Image.fromarray(a.clip(0,255).astype(np.uint8)).save(dst+'_c.jpg',quality=88)
    normal_from(a).save(dst+'_n.jpg',quality=90)
