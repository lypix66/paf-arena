import numpy as np,sys
from zpipe import *
import ual
OUT=sys.argv[1]
ms,mc,_,_=read_zmb('/home/user/paf-arena-repo/www/models/zmb.txt')
LIST=[(2,'Zombie_Walk_Fwd_Loop','walk3'),(2,'Zombie_Scratch','atk3'),(2,'Zombie_Idle_Loop','idle3'),(2,'Hit_Knockback','hitk'),(2,'LayToIdle','rise'),
      (1,'Hit_Head','hith'),(1,'Hit_Chest','hitc'),(1,'Death01','die2'),(1,'Sprint_Loop','sprint'),(1,'Crouch_Fwd_Loop','stalk'),(1,'Punch_Cross','atk4')]
cont=[('LeftToeBase',np.zeros(3)),('RightToeBase',np.zeros(3)),('LeftFoot',np.zeros(3)),('RightFoot',np.zeros(3))]
mp={n:n for n in ms.n}
pk=Pack(ms);done={}
for w,src,dst in LIST:
    us,Q,T=ual.clip(w,src);Qt,Tt=retarget(us,Q,T,ms,mp)
    if dst not in('die2','rise'):Tt=ground(ms,Qt,Tt,cont,.06)
    else:
        R,P=ms.fk(Qt,Tt);lo=min(P[0,ms.idx('LeftToeBase'),1],P[0,ms.idx('RightToeBase'),1]) if dst=='die2' else min(P[-1,ms.idx('LeftToeBase'),1],P[-1,ms.idx('RightToeBase'),1]);Tt=Tt.copy();Tt[:,1]+=.06-lo
    # boucles : le déplacement racine horizontal est retiré (in place)
    if dst in('walk3','sprint','stalk','idle3'):Tt=Tt.copy();Tt[:,[0,2]]=Tt[0,[0,2]]
    done[dst]=(Qt,Tt);pk.clip(dst,Qt,Tt);print(dst,len(Qt),'frames',round(len(Qt)/30,2),'s','drift',np.round(Tt[-1]-Tt[0],2))
print('bytes',pk.save(OUT+'/zmbx.txt'))
import pickle;pickle.dump(done,open('extra_mcz.pkl','wb'))
