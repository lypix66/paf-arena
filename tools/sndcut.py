import sys,subprocess,numpy as np,os
SR=44100;R=sys.argv[1];O=sys.argv[2];os.makedirs(O,exist_ok=True)
F='ffl_Prepared_SFX_Library_'
# clé : (fichier, début s, durée max s, gain cible crête)
P={
 'g_ar':(F+'AR-15_D_24P',.549,1.0),'g_m4':(F+'AR-15_D_24P',3.906,1.0),'g_ak':(F+'AK-47_C_29P',1.342,1.2),'g_rak':(F+'AK-47_C_36P',1.167,1.1),
 'g_smg':(F+'Carl_Gustav_M45_G_24P',1.267,.9),'g_sten':(F+'PPSh_P_34P',1.651,.8),'g_smgb':(F+'PPSh_P_22P',1.626,.85),
 'g_sg':(F+'Mossberg_N_26P',4.57,1.1),'g_sg2':(F+'Nova_O_17P',.69,1.0),'g_dbs':(F+'Model_12_K_17P',.90,1.1),
 'g_lmg':(F+'SKS_U_19P',2.61,1.0),'g_m60':(F+'1917_B_16P',.60,1.2),'g_dmr':(F+'Arisaka_E_18P',4.48,1.1),'g_sn2':(F+'Arisaka_E_18P',.38,1.2),
 'g_sn':(F+'Tikka_W_24P',.75,1.6),'g_lee':(F+'Mosin_Nagant_M_26P',1.13,1.4),'g_hunt':(F+'Marlin_336_I_17P',.60,1.3),
 'g_pi':(F+'Bersa_F_41P',.43,.9),'g_de':(F+'1911_A_34P',1.54,1.2),'g_rev':(F+'Smith___Wesson_642_V_22P',.67,1.2),'g_det':(F+'Ruger_Single_Six_S_11P',4.91,.9),'g_mp':(F+'CD_H_16P',.60,.9),
 # outils
 'r_rifle':('rl1_src_assaultriflereload1_0',0,1.6),'r_pistol':('rl1_src_gunreload1',0,1.6),'r_smg':('rl3_gun_reload.2',0,1.4),'r_gen':('rl5_src_reload',0,1.6),
 'r_shell':('rl4_src_singlebullet1',0,.3),'r_pump':('rl1_src_shotguncock_0',0,.5),'r_rack':('rl2_ShotgunSounds_Rack',.55,.6),'r_bolt':('rl3_gun_reload.1',.15,.85),
 'r_mag':('rl4_src_clipload1',0,.26),'r_dry':('clk_src_equipment_clicks3',.19,.16),'r_swap':('clk_src_equipment_clicks3',.86,.22),
}
def dec(f):
    r=subprocess.run(['ffmpeg','-v','quiet','-i',f,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(r,np.float32).astype(np.float64)
for k,(f,t,L) in P.items():
    x=dec(os.path.join(R,f+'.mp3'));a=max(0,int((t-.006)*SR));y=x[a:a+int(L*SR)].copy()
    if k.startswith('g_'):
        # recale l'attaque : démarre 3 ms avant le premier échantillon fort
        thr=np.abs(y).max()*.25;i0=max(0,int(np.argmax(np.abs(y)>thr))-int(.003*SR));y=y[i0:]
        n=len(y);tail=int(n*.45);y[n-tail:]*=np.linspace(1,0,tail)**2
    else:
        n=len(y);tail=min(int(.04*SR),n//3);y[n-tail:]*=np.linspace(1,0,tail)
    y[:64]*=np.linspace(0,1,64);y-=0 ;pk=np.abs(y).max()+1e-9;y=y/pk*.89
    tmp=os.path.join(O,k+'.raw');y.astype(np.float32).tofile(tmp)
    subprocess.run(['ffmpeg','-v','quiet','-y','-f','f32le','-ar',str(SR),'-ac','1','-i',tmp,'-b:a','96k',os.path.join(O,k+'.mp3')]);os.remove(tmp)
    print(k,round(len(y)/SR,2),'s')
