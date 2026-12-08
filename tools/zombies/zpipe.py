"""Pipeline zombies Phase 6 : lecture glb, squelettes, retarget d'animations (delta monde aligné), décimation QEM, export format zmb."""
import json,struct,base64,heapq,numpy as np

# ---------------- quaternions (x,y,z,w)
def qmul(a,b):
    ax,ay,az,aw=np.moveaxis(a,-1,0);bx,by,bz,bw=np.moveaxis(b,-1,0)
    return np.stack([aw*bx+ax*bw+ay*bz-az*by,aw*by-ax*bz+ay*bw+az*bx,aw*bz+ax*by-ay*bx+az*bw,aw*bw-ax*bx-ay*by-az*bz],-1)
def qinv(q):r=np.array(q,dtype=float).copy();r[...,:3]*=-1;return r
def qrot(q,v):
    u=q[...,:3];w=q[...,3:4];t=2*np.cross(u,v);return v+w*t+np.cross(u,t)
def qnorm(q):return q/np.linalg.norm(q,axis=-1,keepdims=True)
def m2q(m):
    t=np.trace(m)
    if t>0:s=np.sqrt(t+1)*2;return np.array([(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s,.25*s])
    i=np.argmax(np.diag(m))
    if i==0:s=np.sqrt(1+m[0,0]-m[1,1]-m[2,2])*2;return np.array([.25*s,(m[0,1]+m[1,0])/s,(m[0,2]+m[2,0])/s,(m[2,1]-m[1,2])/s])
    if i==1:s=np.sqrt(1+m[1,1]-m[0,0]-m[2,2])*2;return np.array([(m[0,1]+m[1,0])/s,.25*s,(m[1,2]+m[2,1])/s,(m[0,2]-m[2,0])/s])
    s=np.sqrt(1+m[2,2]-m[0,0]-m[1,1])*2;return np.array([(m[0,2]+m[2,0])/s,(m[1,2]+m[2,1])/s,.25*s,(m[1,0]-m[0,1])/s])
def q2m(q):
    x,y,z,w=q;return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def qbetween(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);c=np.cross(a,b);d=np.dot(a,b)
    if d<-0.9999:
        ax=np.cross(a,[1,0,0]);ax=ax if np.linalg.norm(ax)>1e-3 else np.cross(a,[0,1,0]);ax/=np.linalg.norm(ax);return np.array([*ax,0.])
    q=np.array([*c,1+d]);return q/np.linalg.norm(q)
def slerp(a,b,t):
    d=np.dot(a,b)
    if d<0:b=-b
    r=a*(1-t)+b*t;return r/np.linalg.norm(r)
def trs(t,q,s=(1,1,1)):
    M=np.eye(4);M[:3,:3]=q2m(q)*np.array(s);M[:3,3]=t;return M

# ---------------- glb
CT={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8,5122:np.int16,5120:np.int8};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class GLB:
    def __init__(s,f):
        b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];s.j=json.loads(b[20:20+n]);s.bin=b[20+n+8:];N=s.j['nodes']
        s.N=N;s.par={c:i for i,nd in enumerate(N) for c in nd.get('children',[])}
    def acc(s,i):
        j=s.j;a=j['accessors'][i];bv=j['bufferViews'][a['bufferView']];dt=np.dtype(CT[a['componentType']]);nc=NC[a['type']]
        st=bv.get('byteStride',dt.itemsize*nc);off=bv.get('byteOffset',0)+a.get('byteOffset',0)
        if st==dt.itemsize*nc:r=np.frombuffer(s.bin,dtype=dt,count=a['count']*nc,offset=off).reshape(-1,nc)
        else:r=np.array([np.frombuffer(s.bin,dtype=dt,count=nc,offset=off+i*st) for i in range(a['count'])])
        r=r.astype(np.float64)
        if a.get('normalized'):r/=float(np.iinfo(dt).max)
        return r
    def local(s,i):nd=s.N[i];return trs(nd.get('translation',[0,0,0]),nd.get('rotation',[0,0,0,1]),nd.get('scale',[1,1,1]))
    def world(s,i):M=s.local(i);return M if i not in s.par else s.world(s.par[i])@M
    def image(s,k=0):
        im=s.j['images'][k];bv=s.j['bufferViews'][im['bufferView']];o=bv.get('byteOffset',0);return s.bin[o:o+bv['byteLength']]

class Skel:
    """os : noms, parents (index, -1 racine), rest local t (m) et q ; repère monde Y haut, avant +Z"""
    def __init__(s,names,par,t,q):s.n=list(names);s.p=list(par);s.t=np.array(t,float);s.q=qnorm(np.array(q,float))
    def idx(s,nm):return s.n.index(nm)
    def fk(s,Q,rootT=None):
        """Q (F,N,4) local ; rootT (F,3) : position locale de la racine 0. -> rot monde (F,N,4), pos monde (F,N,3)"""
        F=Q.shape[0];N=len(s.n);R=np.zeros((F,N,4));P=np.zeros((F,N,3))
        for i in range(N):
            t=np.broadcast_to(s.t[i],(F,3)).copy()
            if i==0 and rootT is not None:t=rootT
            if s.p[i]<0:R[:,i]=Q[:,i];P[:,i]=t
            else:pp=s.p[i];R[:,i]=qmul(R[:,pp],Q[:,i]);P[:,i]=P[:,pp]+qrot(R[:,pp],t)
        return R,P
    def rest(s):return s.fk(s.q[None],s.t[0][None])

def glb_skeleton(g,joint_nodes,rename=None,keep=None):
    """squelette à partir des nœuds (ordre parent avant enfant), racines : transformation monde complète (Armature incluse)"""
    rename=rename or (lambda x:x);sel=[i for i in joint_nodes if keep is None or rename(g.N[i]['name']) in keep]
    # tri topologique
    order=[];seen=set()
    def visit(i):
        if i in seen:return
        p=g.par.get(i)
        while p is not None and p not in sel:p=g.par.get(p)
        if p is not None:visit(p)
        seen.add(i);order.append(i)
    for i in sel:visit(i)
    names=[rename(g.N[i]['name']) for i in order];par=[];T=[];Qs=[]
    for i in order:
        p=g.par.get(i)
        while p is not None and p not in order:p=g.par.get(p)
        Wi=g.world(i)
        L=Wi if p is None else np.linalg.inv(g.world(p))@Wi
        sc=np.linalg.norm(L[:3,:3],axis=0);T.append(L[:3,3]);Qs.append(m2q(L[:3,:3]/sc));par.append(order.index(p) if p is not None else -1)
    return order,Skel(names,par,T,Qs)

def glb_clip(g,ai,order,sk,fps=30,dur=None):
    """échantillonne l'animation ai -> Q local (F,N,4), T racine (F,3), avec les transformations des parents non squelettiques des racines"""
    an=g.j['animations'][ai];ch={}
    for c in an['channels']:
        sm=an['samplers'][c['sampler']];ch[(c['target']['node'],c['target']['path'])]=(g.acc(sm['input']).ravel(),g.acc(sm['output']))
    D=max(v[0][-1] for v in ch.values()) if dur is None else dur;nf=int(round(D*fps))+1
    def samp(node,path,t):
        nd=g.N[node];dflt={'rotation':nd.get('rotation',[0,0,0,1]),'translation':nd.get('translation',[0,0,0]),'scale':nd.get('scale',[1,1,1])}[path]
        if (node,path) not in ch:return np.array(dflt,float)
        ti,vo=ch[(node,path)]
        if t<=ti[0]:return vo[0]
        if t>=ti[-1]:return vo[-1]
        k=np.searchsorted(ti,t)-1;u=(t-ti[k])/(ti[k+1]-ti[k])
        return slerp(vo[k],vo[k+1],u) if path=='rotation' else vo[k]*(1-u)+vo[k+1]*u
    N=len(order);Q=np.zeros((nf,N,4));T=np.zeros((nf,N,3))
    for f in range(nf):
        t=f/fps
        def W(i):
            M=trs(samp(i,'translation',t),samp(i,'rotation',t),samp(i,'scale',t))
            return M if i not in g.par else W(g.par[i])@M
        for k,i in enumerate(order):
            p=sk.p[k]
            if p<0:
                M=W(i);sc=np.linalg.norm(M[:3,:3],axis=0);Q[f,k]=m2q(M[:3,:3]/sc);T[f,k]=M[:3,3]
            else:
                q=samp(i,'rotation',t);Q[f,k]=q/np.linalg.norm(q);T[f,k]=samp(i,'translation',t)
            if f and np.dot(Q[f,k],Q[f-1,k])<0:Q[f,k]*=-1
    return Q,T

def correct(sk,Q,T,C,s):
    """applique rotation C (quat) et échelle s au repère monde : racines tournées, translations mises à l'échelle"""
    sk2=Skel(sk.n,sk.p,sk.t*s,sk.q.copy())
    for i in range(len(sk.n)):
        if sk.p[i]<0:sk2.q[i]=qmul(C,sk.q[i]);sk2.t[i]=qrot(C,sk.t[i])*s
    out=[]
    for (q,t) in ([(Q,T)] if Q is not None else []):
        q=q.copy();t=t.copy()*s
        for i in range(len(sk.n)):
            if sk.p[i]<0:q[:,i]=qmul(np.broadcast_to(C,q[:,i].shape),q[:,i]);t[:,i]=qrot(np.broadcast_to(C,(len(t),4)),t[:,i])
        out=(q,t)
    return sk2,out

# ---------------- retarget : delta monde, repos aligné par directions d'os
def retarget(src,Qs,Ts0,tgt,mp,hipscale=None):
    """src/tgt : Skel (même repère monde) ; Qs (F,Ns,4) ; Ts0 (F,3) position racine source ; mp {tgt_nom: src_nom}"""
    F=Qs.shape[0];Rs,Ps=src.fk(Qs,Ts0);Rs0,Ps0=src.rest();Rt0,Pt0=tgt.rest();Rs0=Rs0[0];Ps0=Ps0[0];Rt0=Rt0[0];Pt0=Pt0[0]
    Nt=len(tgt.n);kids_t={i:[j for j in range(Nt) if tgt.p[j]==i] for i in range(Nt)}
    A=np.tile([0,0,0,1.],(Nt,1));Wt=np.zeros((F,Nt,4))
    def mapped_child(i):
        for j in kids_t[i]:
            if tgt.n[j] in mp:return j
        for j in kids_t[i]:
            c=mapped_child(j)
            if c is not None:return c
        return None
    for i in range(Nt):
        nm=tgt.n[i]
        if nm in mp:
            c=mapped_child(i);si=src.idx(mp[nm])
            if c is not None:
                sc=src.idx(mp[tgt.n[c]]);ds=Ps0[sc]-Ps0[si];dt=Pt0[c]-Pt0[i]
                A[i]=qbetween(ds,dt) if np.linalg.norm(ds)>1e-6 and np.linalg.norm(dt)>1e-6 else (A[tgt.p[i]] if tgt.p[i]>=0 else A[i])
            else:A[i]=A[tgt.p[i]] if tgt.p[i]>=0 else A[i]
    for i in range(Nt):
        nm=tgt.n[i]
        if nm in mp:
            si=src.idx(mp[nm])
            # T(t) = S(t) S0^-1 A^-1 T0
            Wt[:,i]=qmul(qmul(qmul(Rs[:,si],qinv(Rs0[si])[None]),qinv(A[i])[None]),Rt0[i][None])
        else:
            pp=tgt.p[i];Wt[:,i]=qmul(Wt[:,pp] if pp>=0 else np.tile([0,0,0,1.],(F,1)),np.broadcast_to(tgt.q[i],(F,4)))
    Qt=np.zeros((F,Nt,4))
    for i in range(Nt):
        pp=tgt.p[i];Qt[:,i]=Wt[:,i] if pp<0 else qmul(qinv(Wt[:,pp]),Wt[:,i])
        for f in range(1,F):
            if np.dot(Qt[f,i],Qt[f-1,i])<0:Qt[f,i]*=-1
    # racine : déplacement relatif mis à l'échelle de la hauteur des hanches
    r_s=src.idx(mp[tgt.n[0]]);hs=Ps0[r_s][1];ht=Pt0[0][1];k=hipscale or ht/max(hs,1e-6)
    d=Ps[:,r_s]-Ps0[r_s];Tt=Pt0[0][None]+d*k
    return Qt,Tt

def ground(sk,Q,T,contacts,y0):
    """recale en hauteur : point de contact le plus bas -> y0 (contacts : [(os, point local)])"""
    R,P=sk.fk(Q,T);lows=[]
    for (b,pl) in contacts:
        i=sk.idx(b);lows.append(P[:,i,1]+qrot(R[:,i],np.broadcast_to(pl,(len(Q),3)))[:,1])
    m=np.min(np.stack(lows,1),1);T=T.copy();T[:,1]+=y0-m;return T

# ---------------- décimation QEM (effondrement demi-arête, sommets de bord/couture verrouillés)
def simplify(P,I,target,flip=.3,maxerr=None,nm_lock=True):
    V=len(P);I=I.copy().astype(np.int64);T=len(I);alive=np.ones(T,bool)
    v0,v1,v2=P[I[:,0]],P[I[:,1]],P[I[:,2]];n=np.cross(v1-v0,v2-v0);ar=np.linalg.norm(n,axis=1)+1e-12;n=n/ar[:,None];d=-(n*v0).sum(1)
    pl=np.c_[n,d];Kf=(pl[:,:,None]*pl[:,None,:])*ar[:,None,None]*.5
    Qv=np.zeros((V,4,4))
    for k in range(3):np.add.at(Qv,I[:,k],Kf)
    vt=[[] for _ in range(V)]
    for t in range(T):
        for k in range(3):vt[I[t,k]].append(t)
    vt=[set(x) for x in vt]
    # arêtes de bord (une seule face) -> verrou
    ec={}
    for t in range(T):
        a,b,c=I[t]
        for e in ((a,b),(b,c),(c,a)):
            k=(min(e),max(e));ec[k]=ec.get(k,0)+1
    lock=np.zeros(V,bool)
    for (a,b),c in ec.items():
        if c==1 or (nm_lock and c>2):lock[a]=lock[b]=True
    ver=np.zeros(V,np.int64);H=[]
    def cost(u,v):
        q=Qv[u]+Qv[v];x=np.array([*P[v],1.]);return float(x@q@x)
    def push(u):
        if lock[u]:return
        nb=set()
        for t in vt[u]:nb.update(I[t])
        nb.discard(u)
        for v in nb:heapq.heappush(H,(cost(u,v),u,v,ver[u],ver[v]))
    for u in range(V):push(u)
    cnt=int(alive.sum())
    while cnt>target and H:
        c,u,v,su,sv=heapq.heappop(H)
        if ver[u]!=su or ver[v]!=sv or lock[u]:continue
        if maxerr is not None and c>maxerr:break
        ok=True;rem=[];chg=[]
        for t in vt[u]:
            tri=I[t]
            if v in tri:rem.append(t);continue
            a,b,cc=P[tri[0]],P[tri[1]],P[tri[2]];n0=np.cross(b-a,cc-a)
            nt=[P[v] if x==u else P[x] for x in tri];n1=np.cross(nt[1]-nt[0],nt[2]-nt[0])
            l0=np.linalg.norm(n0);l1=np.linalg.norm(n1)
            if l1<1e-12 or np.dot(n0,n1)<flip*l0*l1:ok=False;break
            chg.append(t)
        if not ok or not rem:continue
        # refuse les effondrements qui créent des arêtes non-manifold (lien)
        nu=set();nv=set()
        for t in vt[u]:nu.update(I[t])
        for t in vt[v]:nv.update(I[t])
        common=(nu&nv)-{u,v}
        if len(common)>2:continue
        for t in rem:
            alive[t]=False;cnt-=1
            for x in I[t]:vt[x].discard(t)
        for t in chg:
            I[t][I[t]==u]=v;vt[v].add(t)
        vt[u]=set();Qv[v]+=Qv[u];ver[u]+=1;ver[v]+=1;lock[u]=True
        push(v)
        nbs=set()
        for t in vt[v]:nbs.update(I[t])
        for x in nbs:
            if x!=v:ver[x]+=1;push(x)
    I=I[alive];used=np.unique(I);remap=-np.ones(V,np.int64);remap[used]=np.arange(len(used))
    return used,remap[I]

# ---------------- export format zmb (identique au chargeur du jeu)
class Pack:
    def __init__(s,sk):s.sk=sk;s.blob=bytearray();s.meta={'bones':[{'n':sk.n[i],'p':sk.p[i],'t':[round(float(x),5) for x in sk.t[i]],'q':[round(float(x),6) for x in sk.q[i]]} for i in range(len(sk.n))],'geo':{},'clips':[]}
    def put(s,a):
        while len(s.blob)%4:s.blob.append(0)
        o=len(s.blob);s.blob.extend(a.tobytes());return o
    def geo(s,key,parts):
        L=[]
        for (name,p,nr,uv,ix,si,sw) in parts:
            pmin=p.min(0);pd=np.maximum(p.max(0)-pmin,1e-6);qp=np.round((p-pmin)/pd*65535-32768).astype(np.int16)
            qn=np.round(nr/(np.linalg.norm(nr,axis=1,keepdims=True)+1e-9)*127).astype(np.int8)
            i32=len(p)>65535;ii=ix.astype(np.uint32 if i32 else np.uint16)
            L.append({'name':name,'n':len(p),'ni':len(ix),'i32':i32,'pmin':[float(x) for x in pmin],'pd':[float(x) for x in pd],
              'op':s.put(qp),'on':s.put(qn),'ou':s.put(uv.astype(np.float32)),'os':s.put(si.astype(np.uint8)),'ow':s.put(sw.astype(np.uint8)),'oi':s.put(ii)})
        s.meta['geo'][key]=L
    def clip(s,name,Q,T,fps=30):
        qq=np.round(qnorm(Q)*32767).astype(np.int16);s.meta['clips'].append({'name':name,'fps':fps,'nf':len(Q),'oq':s.put(qq),'oh':s.put(T.astype(np.float32))})
    def save(s,f):
        js=json.dumps(s.meta,separators=(',',':')).encode();jl=len(js);pad=(4-(jl+4)%4)%4
        raw=struct.pack('<I',jl)+js+b'\0'*pad+bytes(s.blob);open(f,'w').write(base64.b64encode(raw).decode());return len(raw)

def read_zmb(f):
    """relit un pack zmb : Skel + clips {nom:(Q,T)} + géométries brutes"""
    b=base64.b64decode(open(f).read());jl=struct.unpack('<I',b[:4])[0];M=json.loads(b[4:4+jl]);h=(jl+4+3)//4*4
    sk=Skel([x['n'] for x in M['bones']],[x['p'] for x in M['bones']],[x['t'] for x in M['bones']],[x['q'] for x in M['bones']])
    nb=len(sk.n);clips={}
    for c in M['clips']:
        q=np.frombuffer(b,np.int16,c['nf']*nb*4,h+c['oq']).reshape(c['nf'],nb,4)/32767.;t=np.frombuffer(b,np.float32,c['nf']*3,h+c['oh']).reshape(-1,3).astype(float)
        clips[c['name']]=(qnorm(q),t)
    geo={}
    for k,parts in M['geo'].items():
        L=[]
        for p in parts:
            N=p['n'];qp=np.frombuffer(b,np.int16,N*3,h+p['op']).reshape(-1,3).astype(float);pos=np.array(p['pmin'])+(qp+32768)/65535*np.array(p['pd'])
            nr=np.frombuffer(b,np.int8,N*3,h+p['on']).reshape(-1,3)/127.;uv=np.frombuffer(b,np.float32,N*2,h+p['ou']).reshape(-1,2)
            si=np.frombuffer(b,np.uint8,N*4,h+p['os']).reshape(-1,4);sw=np.frombuffer(b,np.uint8,N*4,h+p['ow']).reshape(-1,4)
            ix=np.frombuffer(b,np.uint32 if p['i32'] else np.uint16,p['ni'],h+p['oi']).astype(np.int64)
            L.append((p['name'],pos,nr,uv.copy(),ix,si.copy(),sw.copy()))
        geo[k]=L
    return sk,clips,geo,M

def ref_pose(tgt,Q0,T0,src,mp,chain_child=None):
    """pose de référence de la cible : part de Q0 (pose naturelle) et oriente chaque os mappé comme dans le repos source"""
    Rs0,Ps0=src.rest();Ps0=Ps0[0];Q=Q0.copy();N=len(tgt.n)
    kids={i:[j for j in range(N) if tgt.p[j]==i] for i in range(N)}
    def mchild(i):
        if chain_child and tgt.n[i] in chain_child:return tgt.idx(chain_child[tgt.n[i]])
        for j in kids[i]:
            if tgt.n[j] in mp:return j
        return None
    for i in range(N):
        nm=tgt.n[i];c=mchild(i)
        if nm not in mp or c is None:continue
        R,P=tgt.fk(Q[None],T0[None]);R=R[0];P=P[0]
        dcur=P[c]-P[i];ds=Ps0[src.idx(mp[tgt.n[c]])]-Ps0[src.idx(mp[nm])]
        if np.linalg.norm(dcur)<1e-6:continue
        rot=qbetween(dcur,ds);Wn=qmul(rot,R[i]);pp=tgt.p[i]
        Q[i]=Wn if pp<0 else qmul(qinv(R[pp]),Wn)
    return Q
