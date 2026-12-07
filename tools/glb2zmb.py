"""Zombie skinné (glb Mixamo) + animations -> zmb.txt (base64).
Usage : python3 -I glb2zmb.py mesh.glb out.txt lod1.glb lod2.glb -- nom=anim.glb ...
Format : [u32 jsonLen][JSON][pad4][blobs]. Os réduits (doigts -> main), unités en mètres, avant = +Z (Mixamo)."""
import sys,json,struct,base64,numpy as np
args=sys.argv[1:];k=args.index('--');head,anims=args[:k],args[k+1:]
mesh_f,out_f,lods=head[0],head[1],head[2:]
KEEP=['Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand',
 'LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','RightUpLeg','RightLeg','RightFoot','RightToeBase']
CT={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8,5122:np.int16,5120:np.int8};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(f):
    b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);bn=b[20+n+8:]
    def acc(i):
        a=j['accessors'][i];bv=j['bufferViews'][a['bufferView']];dt=np.dtype(CT[a['componentType']]);nc=NC[a['type']]
        st=bv.get('byteStride',dt.itemsize*nc);off=bv.get('byteOffset',0)+a.get('byteOffset',0)
        if st==dt.itemsize*nc:r=np.frombuffer(bn,dtype=dt,count=a['count']*nc,offset=off).reshape(-1,nc)
        else:r=np.array([np.frombuffer(bn,dtype=dt,count=nc,offset=off+i*st) for i in range(a['count'])])
        r=r.astype(np.float64)
        if a.get('normalized'):r/=float(np.iinfo(dt).max)
        return r
    return j,acc
short=lambda s:s.split(':')[-1]
def qmat(q):
    x,y,z,w=q;return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def trs(t,q,s=(1,1,1)):
    M=np.eye(4);M[:3,:3]=qmat(q)*np.array(s);M[:3,3]=t;return M
# ---- squelette du modèle
J,acc=load(mesh_f);N=J['nodes'];sk=J['skins'][0];joints=sk['joints']
name2node={short(N[i]['name']):i for i in range(len(N))}
parent={c:i for i,nd in enumerate(N) for c in nd.get('children',[])}
def keptParent(ni):
    p=parent.get(ni)
    while p is not None and short(N[p]['name']) not in KEEP:p=parent.get(p)
    return p
bones=[]
for nm in KEEP:
    ni=name2node[nm];nd=N[ni];p=keptParent(ni)
    pi=KEEP.index(short(N[p]['name'])) if p is not None else -1
    t=np.array(nd.get('translation',[0,0,0]))*.01;q=nd.get('rotation',[0,0,0,1])
    bones.append({'n':nm,'p':pi,'t':[round(x,5) for x in t],'q':[round(x,6) for x in q]})
# rest monde (mètres)
W=[]
for b in bones:
    L=trs(b['t'],b['q']);W.append(L if b['p']<0 else W[b['p']]@L)
# vérifie : IBM du glb (en tenant compte de l'Armature à l'échelle .01) ~ inverse(W)
ibm=acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
def wnode(ni):
    nd=N[ni];M=trs(nd.get('translation',[0,0,0]),nd.get('rotation',[0,0,0,1]),nd.get('scale',[1,1,1]))
    return M if ni not in parent else wnode(parent[ni])@M
for nm in ['Hips','Head','LeftHand','RightFoot']:
    ji=[short(N[x]['name']) for x in joints].index(nm);M=wnode(joints[ji])@ibm[ji]
    print('check',nm,'glb world*ibm diag',np.round(np.diag(M),3),'pos',np.round(wnode(joints[ji])[:3,3],3),'mine',np.round(W[KEEP.index(nm)][:3,3],3))
# joint du skin -> os gardé
jmap=[]
for x in joints:
    ni=x
    while ni is not None and short(N[ni]['name']) not in KEEP:ni=parent.get(ni)
    jmap.append(KEEP.index(short(N[ni]['name'])) if ni is not None else 0)
mats=[m['name'] for m in J['materials']]
def parts_of(j,acc,jm):
    out=[]
    for pr in j['meshes'][0]['primitives']:
        A=pr['attributes'];p=acc(A['POSITION']);nr=acc(A['NORMAL']);uv=acc(A['TEXCOORD_0']);ix=acc(pr['indices']).ravel().astype(np.int64)
        jn=acc(A['JOINTS_0']).astype(np.int64);wt=acc(A['WEIGHTS_0'])
        nb=len(KEEP);acc_w=np.zeros((len(p),nb))
        for c in range(4):np.add.at(acc_w,(np.arange(len(p)),np.array(jm)[jn[:,c]]),wt[:,c])
        top=np.argsort(-acc_w,axis=1)[:,:4];tw=np.take_along_axis(acc_w,top,1);tw/=tw.sum(1,keepdims=True)+1e-9
        wq=np.round(tw*255).astype(np.int64);wq[:,0]+=255-wq.sum(1)
        out.append((j['materials'][pr['material']]['name'],p,nr,uv,ix,top.astype(np.uint8),wq.astype(np.uint8)))
    return out
blob=bytearray();meta={'bones':bones,'geo':{},'clips':[]}
def put(a):
    while len(blob)%4:blob.append(0)
    o=len(blob);blob.extend(a.tobytes());return o
PN={'City_Infected_Man_Body1':'body','City_Man_Infected_Outfit1':'cloth'}
def addGeo(key,j,acc):
    jt=j['skins'][0]['joints'];nn=j['nodes'];par={c:i for i,nd in enumerate(nn) for c in nd.get('children',[])}
    jm=[]
    for x in jt:
        ni=x
        while ni is not None and short(nn[ni]['name']) not in KEEP:ni=par.get(ni)
        jm.append(KEEP.index(short(nn[ni]['name'])) if ni is not None else 0)
    L=[];tri=0
    for mn,p,nr,uv,ix,si,sw in parts_of(j,acc,jm):
        pmin=p.min(0);pd=np.maximum(p.max(0)-pmin,1e-6);qp=np.round((p-pmin)/pd*65535-32768).astype(np.int16)
        qn=np.round(nr/(np.linalg.norm(nr,axis=1,keepdims=True)+1e-9)*127).astype(np.int8)
        u=np.c_[uv[:,0],1-uv[:,1]].astype(np.float32)
        i32=len(p)>65535;ii=ix.astype(np.uint32 if i32 else np.uint16)
        L.append({'name':PN.get(mn,'eyes'),'n':len(p),'ni':len(ix),'i32':i32,'pmin':[float(x) for x in pmin],'pd':[float(x) for x in pd],
          'op':put(qp),'on':put(qn),'ou':put(u),'os':put(si),'ow':put(sw),'oi':put(ii)});tri+=len(ix)//3
        print(key,mn,len(p),'verts',len(ix)//3,'tris','uv',np.round(uv.min(0),2),np.round(uv.max(0),2))
    meta['geo'][key]=L;print(key,'total tris',tri)
addGeo('hi',J,acc)
for i,f in enumerate(lods):
    j2,a2=load(f);addGeo('l%d'%(i+1),j2,a2)
# ---- animations
FPS=30
def slerpq(a,b,t):
    d=np.dot(a,b)
    if d<0:b=-b;d=-d
    r=a*(1-t)+b*t;return r/np.linalg.norm(r)
for spec in anims:
    nm,f=spec.split('=',1);j,ac=load(f);nn=j['nodes'];an=j['animations'][0]
    ch={}
    for c in an['channels']:
        s=an['samplers'][c['sampler']];ch[(short(nn[c['target']['node']]['name']),c['target']['path'])]=(ac(s['input']).ravel(),ac(s['output']))
    dur=max(v[0][-1] for v in ch.values());nf=int(round(dur*FPS))+1
    Q=np.zeros((nf,len(KEEP),4));H=np.zeros((nf,3))
    def samp(key,t,dflt):
        if key not in ch:return np.array(dflt,dtype=float)
        ti,vo=ch[key]
        if t<=ti[0]:return vo[0]
        if t>=ti[-1]:return vo[-1]
        k=np.searchsorted(ti,t)-1;u=(t-ti[k])/(ti[k+1]-ti[k])
        return slerpq(vo[k],vo[k+1],u) if key[1]=='rotation' else vo[k]*(1-u)+vo[k+1]*u
    for fi in range(nf):
        t=fi/FPS
        for bi,bn in enumerate(KEEP):
            nd=nn[[short(x['name']) for x in nn].index(bn)]
            q=samp((bn,'rotation'),t,nd.get('rotation',[0,0,0,1]))
            if fi and np.dot(q,Q[fi-1,bi])<0:q=-q
            Q[fi,bi]=q
        H[fi]=samp(('Hips','translation'),t,[0,0,0])*.01
    # coupe les images figées de fin
    mv=np.abs(np.diff(Q,axis=0)).sum((1,2));act=np.where(mv>0.004)[0];end=min(nf,int(act.max())+2) if len(act) else nf
    Q=Q[:end];H=H[:end].copy();nf=end
    # recale au sol : orteils au plus bas à 6 cm (comme au repos)
    def fkp(q,hp,names):
        P=[None]*len(bones);R=[None]*len(bones)
        for i,b in enumerate(bones):
            r=qmat(q[i]/np.linalg.norm(q[i]));t=np.array(hp if i==0 else b['t'])
            if b['p']<0:R[i]=r;P[i]=t
            else:R[i]=R[b['p']]@r;P[i]=P[b['p']]+R[b['p']]@t
        return [P[KEEP.index(n)] for n in names]
    toes=np.array([[p[1] for p in fkp(Q[f],H[f],['LeftToeBase','RightToeBase'])] for f in range(nf)])
    if nm!='die':H[:,1]+=.06-toes.min()
    else:
        k=np.linspace(0,1,nf)[:,None];H[:,[0,2]]-=(H[:,[0,2]]-H[0,[0,2]])*.7
    qq=np.round(Q*32767).astype(np.int16)
    meta['clips'].append({'name':nm,'fps':FPS,'nf':nf,'oq':put(qq),'oh':put(H.astype(np.float32))})
    print('clip',nm,nf,'frames','hips y',round(H[:,1].min(),2),round(H[:,1].max(),2),'xz drift',np.round(H[-1]-H[0],2))
js=json.dumps(meta,separators=(',',':')).encode();jl=len(js);pad=(4-(jl+4)%4)%4
raw=struct.pack('<I',jl)+js+b'\0'*pad+bytes(blob)
open(out_f,'w').write(base64.b64encode(raw).decode());print('out',len(raw),'bytes raw')
