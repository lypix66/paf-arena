"""Arme glTF (séparé) -> format du jeu : key.txt (parties par matériau, uv), key_lod.txt (couleurs par sommet), textures key_N_{c,n,m}.jpg
Normalisation : canon vers -Z, haut +Y, longueur 1 (z dans [-.5,.5]), centré en x.
Usage : python3 -I wconv.py config.json clé dossier_sortie"""
import sys,json,os,struct,base64,re,urllib.parse
import numpy as np
from PIL import Image
cfg=json.load(open(sys.argv[1]))[sys.argv[2]];key=sys.argv[2];out=sys.argv[3];TS=cfg.get('ts',1024)
src=cfg['src'];sd=os.path.dirname(src);G=json.load(open(src))
bins=[open(os.path.join(sd,urllib.parse.unquote(b['uri'])),'rb').read() for b in G['buffers']]
CT={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8,5122:np.int16,5120:np.int8};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def acc(i):
    a=G['accessors'][i];bv=G['bufferViews'][a['bufferView']];dt=np.dtype(CT[a['componentType']]);nc=NC[a['type']];off=bv.get('byteOffset',0)+a.get('byteOffset',0);st=bv.get('byteStride',dt.itemsize*nc)
    if st==dt.itemsize*nc:r=np.frombuffer(bins[bv['buffer']],dtype=dt,count=a['count']*nc,offset=off).reshape(-1,nc)
    else:r=np.array([np.frombuffer(bins[bv['buffer']],dtype=dt,count=nc,offset=off+k*st) for k in range(a['count'])])
    return r.astype(np.float64)
def qm(q):
    x,y,z,w=q;return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def trs(n):
    if 'matrix' in n:return np.array(n['matrix']).reshape(4,4).T
    M=np.eye(4);M[:3,:3]=qm(n.get('rotation',[0,0,0,1]))*np.array(n.get('scale',[1,1,1]));M[:3,3]=n.get('translation',[0,0,0]);return M
drop=re.compile(cfg['drop']) if cfg.get('drop') else None
items=[]
def walk(ni,P):
    n=G['nodes'][ni];M=P@trs(n);nm=n.get('name','')
    if 'mesh' in n and not (drop and drop.search(nm)):
        for pr in G['meshes'][n['mesh']]['primitives']:
            if pr.get('mode',4)!=4:continue
            A=pr['attributes'];p=acc(A['POSITION']);nr=acc(A['NORMAL']) if 'NORMAL' in A else np.zeros_like(p);uv=acc(A['TEXCOORD_0']) if 'TEXCOORD_0' in A else np.zeros((len(p),2))
            ix=acc(pr['indices']).ravel().astype(np.int64) if 'indices' in pr else np.arange(len(p))
            p=(np.c_[p,np.ones(len(p))]@M.T)[:,:3];N3=np.linalg.inv(M[:3,:3]).T;nr=nr@N3.T
            if np.linalg.det(M[:3,:3])<0:ix=ix.reshape(-1,3)[:,::-1].ravel()
            items.append((nm,pr.get('material',-1),p,nr,uv,ix))
    for c in n.get('children',[]):walk(c,M)
for r in G['scenes'][G.get('scene',0)]['nodes']:walk(r,np.eye(4))
# rotation de correction (degrés, ordre X puis Y puis Z)
rx,ry,rz=[np.radians(v) for v in cfg.get('rot',[0,0,0])]
Rx=np.array([[1,0,0],[0,np.cos(rx),-np.sin(rx)],[0,np.sin(rx),np.cos(rx)]]);Ry=np.array([[np.cos(ry),0,np.sin(ry)],[0,1,0],[-np.sin(ry),0,np.cos(ry)]]);Rz=np.array([[np.cos(rz),-np.sin(rz),0],[np.sin(rz),np.cos(rz),0],[0,0,1]])
R=Rz@Ry@Rx
allp=np.concatenate([it[2] for it in items])@R.T
mn,mx=allp.min(0),allp.max(0);L=mx[2]-mn[2];c=(mn+mx)/2;sc=1/L
def norm(p):return (p@R.T-np.array([c[0],mx[1],c[2]]))*sc+np.array([0,cfg.get('top',.1),0])
# textures
def img(ti):
    if ti is None:return None
    return os.path.join(sd,urllib.parse.unquote(G['images'][G['textures'][ti]['source']]['uri']))
def opn(f,mode='RGB'):return Image.open(f).convert(mode).resize((TS,TS),Image.LANCZOS)
def solid(rgb):return Image.new('RGB',(16,16),tuple(int(max(0,min(255,v))) for v in rgb))
ov=cfg.get('tex',{})
def matTex(mi,partName):
    o=ov.get(partName) or ov.get('*') or {}
    m=G['materials'][mi] if mi>=0 else {};pb=m.get('pbrMetallicRoughness',{})
    bcf=pb.get('baseColorFactor',[.5,.5,.5,1]);fc=[(v**(1/2.2))*255 for v in bcf[:3]]
    cf=o.get('c') or img(pb.get('baseColorTexture',{}).get('index'))
    C=opn(cf) if cf else solid(o.get('col',fc))
    if cf and not o.get('c') and any(abs(v-1)>.02 for v in bcf[:3]):C=Image.fromarray(np.clip(np.asarray(C)*np.array([v**(1/2.2) for v in bcf[:3]]),0,255).astype(np.uint8))
    nf=o.get('n') or img(m.get('normalTexture',{}).get('index'));Nm=opn(nf) if nf else None
    if Nm is not None and o.get('ny'):a=np.asarray(Nm).copy();a[:,:,1]=255-a[:,:,1];Nm=Image.fromarray(a)
    # ARM : R=ao G=rugosité B=métal
    ts=TS//2
    rough=pb.get('roughnessFactor',1 if 'metallicRoughnessTexture' in pb else .55);metal=pb.get('metallicFactor',1 if 'metallicRoughnessTexture' in pb else .3)
    if 'rough' in o:rough=o['rough']
    if 'metal' in o:metal=o['metal']
    A=np.full((ts,ts),255.);Rg=np.full((ts,ts),rough*255.);Mt=np.full((ts,ts),metal*255.)
    mr=o.get('mr') or img(pb.get('metallicRoughnessTexture',{}).get('index'))
    if mr:a=np.asarray(Image.open(mr).convert('RGB').resize((ts,ts)),dtype=float);Rg=a[:,:,1]*rough;Mt=a[:,:,2]*metal
    if o.get('r'):Rg=np.asarray(Image.open(o['r']).convert('L').resize((ts,ts)),dtype=float)*(o.get('rk',1))
    if o.get('gloss'):Rg=255-np.asarray(Image.open(o['gloss']).convert('L').resize((ts,ts)),dtype=float)
    if o.get('m'):Mt=np.asarray(Image.open(o['m']).convert('L').resize((ts,ts)),dtype=float)
    ao=o.get('ao') or img(m.get('occlusionTexture',{}).get('index'))
    if ao:A=np.asarray(Image.open(ao).convert('RGB').resize((ts,ts)),dtype=float)[:,:,0]
    Mm=Image.fromarray(np.clip(np.dstack([A,Rg,Mt]),0,255).astype(np.uint8))
    return C,Nm,Mm
os.makedirs(out,exist_ok=True)
groups={}
merge=cfg.get('merge',False)
for it in items:groups.setdefault(items[0][1] if merge else it[1],[]).append(it)
names=cfg.get('names',{})
blob=bytearray();meta=[];tris=0;texmap={};lodsrc=[]
def pad():
    while len(blob)%4:blob.append(0)
for k,(mi,L) in enumerate(sorted(groups.items(),key=lambda x:x[0])):
    p=np.concatenate([norm(a[2]) for a in L]);nr=np.concatenate([a[3] for a in L])@R.T;nr/=np.linalg.norm(nr,axis=1,keepdims=True)+1e-9
    uv=np.concatenate([a[4] for a in L]);ix=[];o=0
    for a in L:ix.append(a[5]+o);o+=len(a[2])
    ix=np.concatenate(ix);tris+=len(ix)//3
    mname=(G['materials'][mi].get('name','') if mi>=0 else '')
    name=names.get(mname,'p%d'%k);pmin=p.min(0);pd=np.maximum(p.max(0)-pmin,1e-6)
    q=np.clip(np.round((p-pmin)/pd*65535)-32768,-32768,32767).astype('<i2');qn=np.clip(np.round(nr*127),-127,127).astype('i1')
    u=uv.astype('<f4').copy();u[:,1]=1-u[:,1];i32=1 if len(p)>65535 else 0
    pad();op=len(blob);blob+=q.tobytes();pad();on=len(blob);blob+=qn.tobytes();pad();ou=len(blob);blob+=u.tobytes();pad();oi=len(blob);blob+=ix.astype('<u4' if i32 else '<u2').tobytes()
    meta.append(dict(name=name,n=len(p),ni=len(ix),i32=i32,pmin=pmin.tolist(),pd=pd.tolist(),op=op,on=on,oi=oi,ou=ou))
    C,Nm,Mm=matTex(mi,name);tk=f'w_{key}_{k}';texmap[name]=tk
    C.save(os.path.join(out,tk+'_c.jpg'),quality=84);Mm.save(os.path.join(out,tk+'_m.jpg'),quality=82)
    if Nm is not None:Nm.save(os.path.join(out,tk+'_n.jpg'),quality=84)
    else:Image.new('RGB',(8,8),(128,128,255)).save(os.path.join(out,tk+'_n.jpg'),quality=90)
    # couleur par sommet pour la version allégée
    a=np.asarray(C.convert('RGB'),dtype=float)/255;h,w=a.shape[:2];uu=np.mod(uv,1);px=np.clip((uu[:,0]*(w-1)).astype(int),0,w-1);py=np.clip((uu[:,1]*(h-1)).astype(int),0,h-1)
    lodsrc.append((p,nr,a[py,px],ix))
js=json.dumps({'parts':meta}).encode();hdr=struct.pack('<I',len(js))+js
while len(hdr)%4:hdr+=b' '
open(os.path.join(out,key+'.txt'),'w').write(base64.b64encode(hdr+bytes(blob)).decode())
# ---- LOD : regroupement de sommets sur une grille
P=np.concatenate([l[0] for l in lodsrc]);Nn=np.concatenate([l[1] for l in lodsrc]);Cc=np.concatenate([l[2] for l in lodsrc]);I=[];o=0
for l in lodsrc:I.append(l[3]+o);o+=len(l[0])
I=np.concatenate(I).reshape(-1,3)
def cluster(cell):
    g=np.floor(P/cell).astype(np.int64);nk=(np.round(Nn*1.4)).astype(np.int64)  # sépare les faces opposées
    keyv=np.c_[g,nk];_,lab,cnt=np.unique(keyv,axis=0,return_inverse=True,return_counts=True);lab=lab.ravel();K=len(cnt)
    Pp=np.zeros((K,3));np.add.at(Pp,lab,P);Pp/=cnt[:,None];Nc=np.zeros((K,3));np.add.at(Nc,lab,Nn);Nc/=np.linalg.norm(Nc,axis=1,keepdims=True)+1e-9
    Ccl=np.zeros((K,3));np.add.at(Ccl,lab,Cc);Ccl/=cnt[:,None]
    T=lab[I];ok=(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2]);T=T[ok];T=np.unique(np.sort(T,axis=1),axis=0,return_index=True)[1];T=lab[I][ok][np.sort(T)]
    return Pp,Nc,Ccl,T
cell=.004
while True:
    Pp,Nc,Ccl,T=cluster(cell)
    if len(T)<=cfg.get('lod',1800) or cell>.05:break
    cell*=1.25
used=np.unique(T);remap=-np.ones(len(Pp),dtype=np.int64);remap[used]=np.arange(len(used));Pp,Nc,Ccl,T=Pp[used],Nc[used],Ccl[used],remap[T]
pmin=Pp.min(0);pd=np.maximum(Pp.max(0)-pmin,1e-6);blob=bytearray()
q=np.clip(np.round((Pp-pmin)/pd*65535)-32768,-32768,32767).astype('<i2');qn=np.clip(np.round(Nc*127),-127,127).astype('i1');cc=np.clip(np.round(Ccl**(2.2)**0*255),0,255).astype(np.uint8)
# couleur stockée en sRGB, convertie en linéaire au chargement (pow 2.2)
pad();op=len(blob);blob+=q.tobytes();pad();on=len(blob);blob+=qn.tobytes();pad();oc=len(blob);blob+=cc.tobytes();pad();oi=len(blob);blob+=T.astype('<u2').ravel().tobytes()
js=json.dumps({'parts':[dict(name='lod',n=len(Pp),ni=T.size,i32=0,pmin=pmin.tolist(),pd=pd.tolist(),op=op,on=on,oi=oi,oc=oc)]}).encode();hdr=struct.pack('<I',len(js))+js
while len(hdr)%4:hdr+=b' '
open(os.path.join(out,key+'_lod.txt'),'w').write(base64.b64encode(hdr+bytes(blob)).decode())
allp=np.concatenate([norm(a[2]) for a in items])
print(json.dumps({'key':key,'tris':tris,'lod':len(T),'parts':[m['name'] for m in meta],'tex':texmap,'min':allp.min(0).round(3).tolist(),'max':allp.max(0).round(3).tolist(),'kb':os.path.getsize(os.path.join(out,key+'.txt'))//1024}))
