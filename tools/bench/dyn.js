// Profil dynamique en combat : temps JS par image (simulation + soumission du rendu), allocations, GC.
const {chromium}=require('playwright');const serve=require('./srv');
(async()=>{const dir=process.argv[2],scen=(process.argv[3]||'tdm:ville_s,tdm:entrepot_n,zomb:bourg').split(','),q=+(process.argv[4]??1);const srv=await serve(dir);
 const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info','--js-flags=--expose-gc']});
 const pg=await b.newPage({viewport:{width:780,height:360},deviceScaleFactor:3,hasTouch:true,isMobile:true});
 pg.on('pageerror',e=>console.log('ERR',e.message));await pg.route('**/fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 await pg.goto('http://127.0.0.1:'+srv.address().port+'/index.html');await pg.waitForFunction(()=>window.__paf&&window.__paf.SOL&&window.__paf.SOL.ok,null,{timeout:120000});
 for(const sc of scen){const [mode,map]=sc.split(':');const r=await pg.evaluate(async([mode,map,q])=>{const A=window.__paf,P=A.P();P.mode=mode;if(mode==='zomb')P.zmap=map;else P.map=map;P.set.gfx='real';P.set.q=q;
  A.startMatch();while(A.G.state!=='play')await new Promise(r=>setTimeout(r,20));await new Promise(r=>setTimeout(r,5000));A.G.state='test';
  const R=A.renderer,PL=A.PL(),G=A.G;PL.hp=PL.maxHp=1e9;PL.prot=1e9;const w=A.cw(PL);w.ammo=1e6;w.res=1e6;A.IN.mouseFire=true;
  if(mode==='zomb'&&A.ZS){try{A.ZS.wave=Math.max(A.ZS.wave||1,8)}catch(e){}}
  const N=900,T={upd:[],cam:[],vm:[],hud:[],rnd:[]},heap=[];let gc=0,alloc=0,prev=performance.memory.usedJSHeapSize,calls=0;
  const step=(i)=>{PL.yaw+=Math.sin(i/40)*.02;if(w.cool<=0&&!w.reload)A.tryFire(PL);if(w.ammo<5)w.ammo=1e6;
   let a=performance.now();A.upd(1/60);let b2=performance.now();T.upd.push(b2-a);a=b2;A.updCamera(1/60);b2=performance.now();T.cam.push(b2-a);a=b2;A.updVM(1/60);A.updShells(1/60);b2=performance.now();T.vm.push(b2-a);a=b2;A.updHUD(1/60);b2=performance.now();T.hud.push(b2-a);a=b2;
   if(i%6===0){R.setRenderTarget(A.postRT());R.clear();R.render(A.scene,A.camera);calls+=R.info.render.calls;R.clearDepth();R.render(A.vmScene,A.vmCam);R.setRenderTarget(null);R.render(A.POST.sc,A.POST.cam);T.rnd.push(performance.now()-a)}
   const h=performance.memory.usedJSHeapSize;if(h<prev-262144)gc++;else if(h>prev)alloc+=h-prev;prev=h};
  for(let i=0;i<120;i++)step(i);for(const k in T)T[k].length=0;gc=0;alloc=0;calls=0;prev=performance.memory.usedJSHeapSize;
  for(let i=0;i<N;i++)step(i);A.IN.mouseFire=false;
  const st=a=>{const s=a.slice().sort((x,y)=>x-y);const m=s.reduce((x,y)=>x+y,0)/s.length;return {avg:+m.toFixed(3),p99:+s[Math.floor(s.length*.99)].toFixed(2),max:+s[s.length-1].toFixed(2)}};
  const ents=G.ents.filter(e=>e.alive).length;const out={ents,calls:Math.round(calls/T.rnd.length)};for(const k in T)out[k]=st(T[k]);out.allocKBperFrame=+(alloc/N/1024).toFixed(1);out.gcPer1000=+(gc*1000/N).toFixed(1);out.heapMB=Math.round(performance.memory.usedJSHeapSize/1048576);
  A.G.state='menu';return out},[mode,map,q]);console.log(sc,JSON.stringify(r))}
 await b.close();srv.close()})();
