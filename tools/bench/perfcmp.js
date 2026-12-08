// Comparatif avant/après sur ordinateur (SwiftShader = GPU émulé par le CPU ; valeurs RELATIVES uniquement).
// Même scénario pour les deux versions : la boucle du jeu tourne normalement, on mesure l'intervalle entre images (rAF).
const {chromium}=require('playwright');const serve=require('./srv');
(async()=>{const dir=process.argv[2],label=process.argv[3],cfgs=process.argv[4].split(';'),dur=+(process.argv[5]||6);const srv=await serve(dir);
 const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info','--autoplay-policy=no-user-gesture-required']});
 const pg=await b.newPage({viewport:{width:780,height:360},deviceScaleFactor:3,hasTouch:true,isMobile:true});pg.on('pageerror',e=>console.log('ERR',e.message));
 await pg.route('**/fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));const t0=Date.now();
 await pg.goto('http://127.0.0.1:'+srv.address().port+'/index.html');await pg.waitForFunction(()=>window.__paf&&window.__paf.SOL&&window.__paf.SOL.ok,null,{timeout:120000});
 for(const c of cfgs){const [mode,map,q,fire]=c.split(':');const r=await pg.evaluate(async([mode,map,q,fire,dur])=>{const A=window.__paf,P=A.P();P.set.gfx='real';
   if(A.GPT){P.set.gp=['perf','bal','real'][+q];A.applyGP(false)}else P.set.q=+q;P.mode=mode;P.hc=false;if(mode==='zomb')P.zmap=map;else P.map=map;
   const tl=performance.now();A.startMatch();while(A.G.state!=='play')await new Promise(r=>setTimeout(r,20));const load=performance.now()-tl;
   const R=A.renderer;if(!R._spr)R._spr=R.setPixelRatio;R.setPixelRatio=()=>{};R._spr.call(R,[.75,1.25,2][+q]);R.setSize(innerWidth,innerHeight,false);
   const PL=A.PL();let rec=false;const ft=[];let lt=0;const drv=t=>{if(A.G.state!=='play'&&A.G.state!=='dead')return;requestAnimationFrame(drv);PL.prot=A.G.t+999;PL.hp=PL.maxHp;PL.yaw+=.006;PL.pitch=-.03;const w=A.cw(PL);if(w){if(w.ammo<3)w.ammo=3;w.res=999}A.IN.mouseFire=fire==='1';if(rec&&lt)ft.push(t-lt);lt=t};requestAnimationFrame(drv);
   if(mode==='zomb'&&A.ZM){A.ZM.wave=7}
   await new Promise(r=>setTimeout(r,2500));rec=true;await new Promise(r=>setTimeout(r,dur*1000));rec=false;A.IN.mouseFire=false;
   const s=ft.slice().sort((a,b)=>a-b),n=s.length,sum=s.reduce((a,b)=>a+b,0),k=Math.max(1,Math.ceil(n*.01));
   const out={fps:+(n*1000/sum).toFixed(2),low1:+(1000/(s.slice(n-k).reduce((a,b)=>a+b,0)/k)).toFixed(2),ft50:+s[n>>1].toFixed(0),n,load:Math.round(load),heap:Math.round(performance.memory.usedJSHeapSize/1048576),gpuTex:A.renderer.info.memory.textures,buf:A.renderer.domElement.width+'x'+A.renderer.domElement.height};
   R.setPixelRatio=R._spr;A.G.state='menu';return out},[mode,map,q,fire,dur]);console.log(label,c,JSON.stringify(r))}
 await b.close();srv.close()})();
