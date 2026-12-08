import numpy as np,sys
from zpipe import *
from glbmesh import *
OUT=sys.argv[1];FACE=float(sys.argv[2]) if len(sys.argv)>2 else 0
g=GLB('dl/x_darsh/Darsh.glb');J=g.j['skins'][0]['joints']
RN={'Bone':'Hips','Bone.001':'Spine','Bone.002':'Neck','Bone.003':'Head','Bone.004':'RightShoulder','Bone.005':'RightArm','Bone.006':'RightForeArm','Bone.007':'RightHand',
 'Bone.008':'LeftShoulder','Bone.009':'LeftArm','Bone.010':'LeftForeArm','Bone.011':'LeftHand','Bone.012':'LeftHipX','Bone.013':'LeftUpLeg','Bone.014':'LeftLeg',
 'Bone.015':'RightHipX','Bone.016':'RightUpLeg','Bone.017':'RightLeg'}
if FACE:  # créature tournée vers -Z : gauche/droite inversés
    RN={k:(v.replace('Left','#').replace('Right','Left').replace('#','Right')) for k,v in RN.items()}
order,sk=glb_skeleton(g,J,lambda x:RN[x])
# hanches latérales rattachées au bassin
hi=sk.idx('Hips')
for n in ('LeftHipX','RightHipX'):sk.p[sk.idx(n)]=hi
# l'ordre doit rester parent avant enfant : Hips est en 0
assert sk.n[0]=='Hips'
S=.34;C=np.array([0,np.sin(FACE/2),0,np.cos(FACE/2)])
sk2,_=correct(sk,None,None,C,S)
# repos -> sol : pieds au plus bas du maillage
parts=mesh_rest(g,[order[sk.n.index(n)] for n in sk.n],J,C,S)
name,p,nr,uv,ix,si,sw=parts[0];ymin=p[:,1].min();print('mesh bbox',p.min(0).round(2),p.max(0).round(2))
sk2.t[0][1]-=ymin;p=p.copy();p[:,1]-=ymin
# points de contact : bout de jambe = plus bas sommet pondéré vers la jambe
cont=[]
for leg in ('LeftLeg','RightLeg'):
    li=sk2.idx(leg);m=si[:,0]==li;lowest=p[m][np.argmin(p[m][:,1])]
    R,P=sk2.rest();cont.append((leg,qrot(qinv(R[0,li]),lowest-P[0,li])))
print('contacts',cont)
ms,mc,_,_=read_zmb('/home/user/paf-arena-repo/www/models/zmb.txt')
mp={n:n for n in sk2.n if n in ms.n}
# pose de référence : repos de la créature redressée façon T-pose de la source
R0,P0=sk2.rest();qref=ref_pose(sk2,sk2.q.copy(),sk2.t[0].copy(),ms,mp)
ref=Skel(sk2.n,sk2.p,sk2.t.copy(),qref)
pk=Pack(sk2)
U1=GLB('dl/ual1.glb') if False else None
for n,(Qs,Ts) in mc.items():
    Qt,Tt=retarget(ms,Qs,Ts,ref,mp)
    if n!='die':Tt=ground(sk2,Qt,Tt,cont,.0)
    else:Tt=Tt.copy();Tt[:,1]+=0
    pk.clip(n,Qt,Tt);print('clip',n,len(Qt))
import ual
for w,src,dst in [(1,'Crouch_Fwd_Loop','stalk'),(2,'Zombie_Scratch','atk3'),(1,'Hit_Head','hith'),(1,'Death01','die2'),(2,'Hit_Knockback','hitk'),(2,'LayToIdle','rise')]:
    us,Q,T=ual.clip(w,src);mpu={n:n for n in sk2.n if n in us.n};Qt,Tt=retarget(us,Q,T,ref,mpu)
    if dst in ('stalk',):Tt=Tt.copy();Tt[:,[0,2]]=Tt[0,[0,2]]
    if dst not in ('die2','rise','hitk'):Tt=ground(sk2,Qt,Tt,cont,0)
    pk.clip(dst,Qt,Tt);print('clip',dst,len(Qt))
base=weld([name,p,nr,np.c_[uv[:,0],1-uv[:,1]].astype(np.float32),ix,si,sw]);print('weld',len(base[1]),'tris',len(base[4])//3)
pk.geo('hi',[tuple([base[0],base[1],smooth_normals(base[1],base[4]),*base[3:]])])
d=decimate2(base,9000);pk.geo('l1',[tuple(d)]);print('l1',len(d[4])//3)
d=decimate2(d,3500);pk.geo('l2',[tuple(d)]);print('l2',len(d[4])//3)
print('bytes',pk.save(OUT+'/zexp.txt'))
