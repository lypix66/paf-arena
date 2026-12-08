import numpy as np,time,sys
from zpipe import *
from glbmesh import *
from PIL import Image
OUT=sys.argv[1]
g=GLB('dl/x_giant_mutant/Giant Mutant.glb')
J=g.j['skins'][0]['joints'];rn=lambda x:x.replace('mixamorig','')
order,sk=glb_skeleton(g,J,rn)
S=.5;C=np.array([0,0,0,1.])
sk2,_=correct(sk,None,None,C,S)
names=[a['name'] for a in g.j['animations']]
clips={}
for src,dst in [('idle','idle'),('Giant Run','run'),('Left Punch','atk1'),('Right Punch','atk2'),('Jump Slam','slam'),('Death','die')]:
    Q,T=glb_clip(g,names.index(src),order,sk);_,(Q,T)=correct(sk,Q,T,C,S);clips[dst]=(Q[:,:,:],T[:,0])
# pose de référence (type T-pose) pour recevoir les clips du zombie de base
ms,mc,_,_=read_zmb('/home/user/paf-arena-repo/www/models/zmb.txt')
mp={n:n for n in ms.n}
qi,ti=clips['idle'][0][0],clips['idle'][1][0]
qref=ref_pose(sk2,qi,ti,ms,mp)
ref=Skel(sk2.n,sk2.p,sk2.t.copy(),qref);ref.t[0]=ti
for n,(Qs,Ts) in mc.items():
    if n in ('walk','walk2','hit','scream','atk2'):
        Qt,Tt=retarget(ms,Qs,Ts,ref,mp);clips[{'atk2':'grab'}.get(n,n)]=(Qt,Tt)
# sol
R0,P0=sk2.fk(clips['idle'][0][:1],clips['idle'][1][:1]);toe=min(P0[0,sk2.idx('LeftToeBase'),1],P0[0,sk2.idx('RightToeBase'),1])
cont=[('LeftToeBase',np.zeros(3)),('RightToeBase',np.zeros(3)),('LeftFoot',np.zeros(3)),('RightFoot',np.zeros(3))]
pk=Pack(sk2)
for n,(Q,T) in clips.items():
    if n!='die':T=ground(sk2,Q,T,cont,.05)
    else:T=T.copy();T[:,1]+=.05-toe
    mv=np.abs(np.diff(Q,axis=0)).sum((1,2));act=np.where(mv>.004)[0];end=min(len(Q),int(act.max())+2) if len(act) else len(Q)
    pk.clip(n,Q[:end],T[:end]);print('clip',n,end,'frames',round(end/30,2),'s')
parts=mesh_rest(g,order,J,C,S)
name,p,nr,uv,ix,si,sw=parts[0];uv=np.c_[uv[:,0],1-uv[:,1]].astype(np.float32)
print('bind bbox',p.min(0).round(2),p.max(0).round(2),'tris',len(ix)//3)
base=weld(['body',p,nr,uv,ix,si,sw]);print('welded',len(base[1]))
t0=time.time()
for key,nt in [('hi',14000),('l1',6500),('l2',2600)]:
    d=decimate2(base,nt);pk.geo(key,[tuple(d)]);print(key,len(d[1]),'verts',len(d[4])//3,'tris',round(time.time()-t0),'s')
    base=d
print('bytes',pk.save(OUT+'/zgiant.txt'))
im=Image.open(g.__dict__.get('x','dl/x_giant_mutant/Giant Mutant.glb.png')).convert('RGB');im.save(OUT+'/zgiant_c.jpg',quality=88)
