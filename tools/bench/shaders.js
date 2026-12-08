// Programmes de shader compilés PENDANT la partie (après le chargement) = saccades potentielles sur mobile
const {chromium}=require('playwright');const serve=require('./srv');
(async()=>{const srv=await serve(process.argv[2]);const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
 const pg=await b.newPage({viewport:{width:780,height:360},deviceScaleFactor:3,hasTouch:true,isMobile:true});await pg.route('**/fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 await pg.goto('http://127.0.0.1:'+srv.address().port+'/index.html');await pg.waitForFunction(()=>window.__paf&&window.__paf.SOL&&window.__paf.SOL.ok,null,{timeout:120000});
 for(const [mode,map] of process.argv[3].split(',').map(s=>s.split(':')))console.log(mode,map,await pg.evaluate(async([mode,map])=>{const A=window.__paf,P=A.P();P.mode=mode;P.hc=false;if(mode==='zomb')P.zmap=map;else P.map=map;P.set.gfx='real';
  A.startMatch();while(A.G.state!=='play')await new Promise(r=>setTimeout(r,20));const R=A.renderer;const p0=R.info.programs.length;await new Promise(r=>setTimeout(r,4000));const p1=R.info.programs.length;
  A.G.state='test';const PL=A.PL();PL.prot=1e9;const w=A.cw(PL);A.IN.mouseFire=true;const news=[];let prev=R.info.programs.length;const seen=new Set();A.scene.traverse(o=>{if(o.material)seen.add(o.uuid)});
  for(let i=0;i<900;i++){PL.yaw+=.01;if(w.ammo<3)w.ammo=30;if(w.cool<=0&&!w.reload)A.tryFire(PL);A.upd(1/60);A.updCamera(1/60);A.updVM(1/60);A.updShells(1/60);
   const t=performance.now();R.setRenderTarget(A.postRT());R.render(A.scene,A.camera);R.clearDepth();R.render(A.vmScene,A.vmCam);R.setRenderTarget(null);R.render(A.POST.sc,A.POST.cam);const dt=performance.now()-t;
   const n=R.info.programs.length;if(n!==prev){const objs=[];A.scene.traverse(o=>{if(o.material&&!seen.has(o.uuid)){seen.add(o.uuid);objs.push((o.name||'')+':'+o.type+':'+(o.material.type||'')+':'+(o.parent&&o.parent.type)+':'+(o.geometry&&o.geometry.type))}});news.push({frame:i,ms:Math.round(dt),add:n-prev,names:R.info.programs.slice(prev).map(p=>p.name).join('/'),objs:objs.slice(0,6)});prev=n}else A.scene.traverse(o=>{if(o.material)seen.add(o.uuid)})}
  A.IN.mouseFire=false;A.G.state='menu';return JSON.stringify({auDemarrage:p0,apres4s:p1,pendantJeu:news})},[mode,map]));
 await b.close();srv.close()})();
