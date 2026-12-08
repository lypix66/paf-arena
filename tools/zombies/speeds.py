import numpy as np,json
from zpipe import *
def speeds(f,extra=None,feet=('LeftFoot','RightFoot')):
    sk,clips,_,_=read_zmb(f)
    if extra:clips.update(read_zmb(extra)[1])
    out={}
    for n,(Q,T) in clips.items():
        R,P=sk.fk(Q,T);fi=[sk.idx(x) for x in feet if x in sk.n]
        if len(fi)<2:fi=[sk.idx('LeftLeg'),sk.idx('RightLeg')]
        rel=P[:,fi]-P[:,0:1];rel[...,1]=P[:,fi,1]
        low=np.argmin(P[:,fi,1],axis=1);v=[]
        for k in range(1,len(Q)):
            j=low[k]
            if low[k-1]!=j:continue
            d=rel[k,j,[0,2]]-rel[k-1,j,[0,2]];v.append(np.hypot(*d)*30)
        out[n]=round(float(np.median(v)),2) if v else 0
    return out
R={'base':speeds('/home/user/paf-arena-repo/www/models/zmb.txt','out/zmbx.txt'),'giant':speeds('out/zgiant.txt'),'exp':speeds('out/zexp.txt')}
print(json.dumps(R))
