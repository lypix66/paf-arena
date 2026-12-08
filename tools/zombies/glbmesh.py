import numpy as np
from zpipe import *
def mesh_rest(g,order,joint_nodes,C,s,mesh_i=0):
    """sommets du maillage cuits dans la pose de repos (monde), puis corrigés C,s ; poids -> index du squelette 'order'"""
    sk=g.j['skins'][0];IB=g.acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1);J=sk['joints']
    Mj=np.array([g.world(J[k])@IB[k] for k in range(len(J))])
    jm=[]
    for x in J:
        ni=x
        while ni is not None and ni not in order:ni=g.par.get(ni)
        jm.append(order.index(ni) if ni is not None else 0)
    jm=np.array(jm);parts=[];Cm=q2m(C)
    for pr in g.j['meshes'][mesh_i]['primitives']:
        A=pr['attributes'];p=g.acc(A['POSITION']);nr=g.acc(A['NORMAL']);uv=g.acc(A['TEXCOORD_0']);ix=g.acc(pr['indices']).ravel().astype(np.int64)
        jn=g.acc(A['JOINTS_0']).astype(np.int64);wt=g.acc(A['WEIGHTS_0']);wt/=wt.sum(1,keepdims=True)+1e-9
        M=np.einsum('vc,vcij->vij',wt,Mj[jn]);ph=np.c_[p,np.ones(len(p))];pp=np.einsum('vij,vj->vi',M,ph)[:,:3];nn=np.einsum('vij,vj->vi',M[:,:3,:3],nr)
        pp=(Cm@pp.T).T*s;nn=(Cm@nn.T).T;nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9
        nb=len(order);aw=np.zeros((len(p),nb))
        for c in range(4):np.add.at(aw,(np.arange(len(p)),jm[jn[:,c]]),wt[:,c])
        top=np.argsort(-aw,axis=1)[:,:4];tw=np.take_along_axis(aw,top,1);tw/=tw.sum(1,keepdims=True)+1e-9
        wq=np.round(tw*255).astype(np.int64);wq[:,0]+=255-wq.sum(1)
        parts.append([pr.get('material',0),pp,nn,uv.copy(),ix,top.astype(np.uint8),wq.astype(np.uint8)])
    return parts
def weld_seams_count(p,ix):
    from collections import Counter
    ec=Counter()
    for t in ix.reshape(-1,3):
        for a,b in ((t[0],t[1]),(t[1],t[2]),(t[2],t[0])):ec[(min(a,b),max(a,b))]+=1
    return sum(1 for c in ec.values() if c==1)
def decimate(part,ntri):
    name,p,nr,uv,ix,si,sw=part
    used,I=simplify(p,ix.reshape(-1,3),ntri)
    return [name,p[used],nr[used],uv[used],I.ravel(),si[used],sw[used]]

def weld(part):
    name,p,nr,uv,ix,si,sw=part
    key=np.c_[p.round(5),uv.round(4)];_,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
    I=inv[ix];P=p[first]
    return [name,P,nr[first],uv[first],I,si[first],sw[first]]
def smooth_normals(p,ix):
    T=ix.reshape(-1,3);n=np.cross(p[T[:,1]]-p[T[:,0]],p[T[:,2]]-p[T[:,0]]);N=np.zeros_like(p)
    for k in range(3):np.add.at(N,T[:,k],n)
    return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
def decimate2(part,ntri):
    name,p,nr,uv,ix,si,sw=part
    used,I=simplify(p,ix.reshape(-1,3),ntri,nm_lock=False)
    P=p[used];return [name,P,smooth_normals(P,I.ravel()),uv[used],I.ravel(),si[used],sw[used]]
