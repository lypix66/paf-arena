import numpy as np,glob
from zpipe import *
Z='../assets/zdl/'
U1=glob.glob(Z+'x_universal_animation_librarystandard/*/Godot/*.glb')[0];U2=glob.glob(Z+'x_universal_animation_library_2standard/*/Unreal-Godot/*.glb')[0]
M2={'pelvis':'Hips','spine_01':'Spine','spine_02':'Spine1','spine_03':'Spine2','neck_01':'Neck','Head':'Head'}
M1={'DEF-hips':'Hips','DEF-spine.001':'Spine','DEF-spine.002':'Spine1','DEF-spine.003':'Spine2','DEF-neck':'Neck','DEF-head':'Head'}
for s,S in (('l','Left'),('r','Right')):
    M2.update({f'clavicle_{s}':S+'Shoulder',f'upperarm_{s}':S+'Arm',f'lowerarm_{s}':S+'ForeArm',f'hand_{s}':S+'Hand',f'thigh_{s}':S+'UpLeg',f'calf_{s}':S+'Leg',f'foot_{s}':S+'Foot',f'ball_{s}':S+'ToeBase'})
    T=s.upper();M1.update({f'DEF-shoulder.{T}':S+'Shoulder',f'DEF-upper_arm.{T}':S+'Arm',f'DEF-forearm.{T}':S+'ForeArm',f'DEF-hand.{T}':S+'Hand',f'DEF-thigh.{T}':S+'UpLeg',f'DEF-shin.{T}':S+'Leg',f'DEF-foot.{T}':S+'Foot',f'DEF-toe.{T}':S+'ToeBase'})
_cache={}
def lib(which):
    if which in _cache:return _cache[which]
    f,mp=(U1,M1) if which==1 else (U2,M2);g=GLB(f);J=g.j['skins'][0]['joints']
    order,sk=glb_skeleton(g,J,lambda x:mp.get(x,x),keep=set(mp.values()))
    R,P=sk.rest();P=P[0]
    up=P[sk.idx('Head')]-(P[sk.idx('LeftFoot')]+P[sk.idx('RightFoot')])/2;left=P[sk.idx('LeftUpLeg')]-P[sk.idx('RightUpLeg')]
    up/=np.linalg.norm(up);left-=up*np.dot(left,up);left/=np.linalg.norm(left);fwd=np.cross(left,up)
    C=m2q(np.array([left,up,fwd]));s=1/np.linalg.norm(P[sk.idx('Head')]-(P[sk.idx('LeftFoot')]+P[sk.idx('RightFoot')])/2)*1.5
    sk2,_=correct(sk,None,None,C,s);_cache[which]=(g,order,sk,sk2,C,s);return _cache[which]
def clip(which,name):
    g,order,sk,sk2,C,s=lib(which);names=[a['name'] for a in g.j['animations']]
    Q,T=glb_clip(g,names.index(name),order,sk);_,(Q,T)=correct(sk,Q,T,C,s);return sk2,Q,T[:,0]
