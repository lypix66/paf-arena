// Audit statique + coûts par passe (headless SwiftShader : GPU émulé sur CPU, valeurs relatives seulement)
const {chromium}=require('playwright');const serve=require('./srv');
(async()=>{const dir=process.argv[2],gfx=process.argv[3]||'real',q=+(process.argv[4]??1);const srv=await serve(dir);
 const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info','--autoplay-policy=no-user-gesture-required']});
 const pg=await b.newPage({viewport:{width:780,height:360},deviceScaleFactor:3,hasTouch:true,isMobile:true});
 pg.on('pageerror',e=>console.log('ERR',e.message));await pg.route('**/fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 const t0=Date.now();await pg.goto('http://127.0.0.1:'+srv.address().port+'/index.html');
 await pg.waitForFunction(()=>window.__paf&&window.__paf.SOL&&window.__paf.SOL.ok,null,{timeout:120000});const tBoot=Date.now()-t0;
 const maps=await pg.evaluate(()=>Object.keys(window.__paf.MAPS));console.log('boot ms',tBoot,'cartes',maps.join(','));
 for(const map of (process.argv[5]?process.argv[5].split(','):maps)){
  const r=await pg.evaluate(async([map,gfx,q])=>{const A=window.__paf,P=A.P();P.mode=map==='bourg'||map==='night'?'zomb':'tdm';if(P.mode==='zomb')P.zmap=map;else P.map=map;P.set.gfx=gfx;P.set.q=q;
   const t=performance.now();A.startMatch();while(A.G.state!=='play')await new Promise(r=>setTimeout(r,20));const tStart=performance.now()-t;
   await new Promise(r=>setTimeout(r,1500));A.G.state='test';const R=A.renderer,gl=R.getContext(),px=new Uint8Array(4);const sync=()=>gl.finish();
   // inventaire de la scène
   let mesh=0,vis=0,inst=0,instN=0,tri=0,skin=0,pts=0;const geos=new Set(),mats=new Set(),texs=new Set(),lights=[];
   A.scene.traverse(o=>{if(o.isLight){lights.push(o.type[0]+(o.castShadow?'S'+(o.shadow.mapSize.x):''));return}
    if(o.isMesh||o.isPoints||o.isLine){mesh++;let v=true;for(let p=o;p;p=p.parent)if(!p.visible){v=false;break}if(v)vis++;if(o.isInstancedMesh){inst++;instN+=o.count}if(o.isSkinnedMesh)skin++;geos.add(o.geometry.uuid);
     const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>{mats.add(m.uuid);for(const k in m){const v=m[k];if(v&&v.isTexture)texs.add(v)}})}});
   let tb=0,tmax=0;texs.forEach(t=>{const i=t.image;if(i&&i.width){const b=i.width*i.height*4*(t.generateMipmaps!==false?1.33:1);tb+=b;tmax=Math.max(tmax,i.width)}});
   // coûts : 8 orientations
   const PL=A.PL(),C={calls:0,tris:0,upd:0,cam:0,vm:0,hud:0,scene:0,sceneNoSh:0,vmR:0,post:0,n:0};const U=A.POST.mat.uniforms;
   for(let k=0;k<8;k++){PL.yaw=k*Math.PI/4;PL.pitch=-.05;
    let a=performance.now();A.upd(1/60);let b2=performance.now();C.upd+=b2-a;a=b2;A.updCamera(1/60);b2=performance.now();C.cam+=b2-a;a=b2;A.updVM(1/60);b2=performance.now();C.vm+=b2-a;a=b2;
    sync();R.setRenderTarget(A.postRT());R.clear();a=performance.now();R.render(A.scene,A.camera);sync();b2=performance.now();C.scene+=b2-a;C.calls+=R.info.render.calls;C.tris+=R.info.render.triangles;
    a=performance.now();R.clearDepth();R.render(A.vmScene,A.vmCam);sync();b2=performance.now();C.vmR+=b2-a;
    a=performance.now();U.tB.value=A.bloomPass?A.bloomPass(A.POST.rt,A.POST.w,A.POST.h):U.tB.value;R.setRenderTarget(null);R.render(A.POST.sc,A.POST.cam);sync();C.post+=performance.now()-a;
    const sm=R.shadowMap.enabled;R.shadowMap.enabled=false;R.setRenderTarget(A.postRT());R.clear();a=performance.now();R.render(A.scene,A.camera);sync();C.sceneNoSh+=performance.now()-a;R.shadowMap.enabled=sm;C.n++}
   for(const k in C)if(k!=='n')C[k]=+(C[k]/C.n).toFixed(2);delete C.n;
   const mem=performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null;
   const out={tStart:Math.round(tStart),mesh,vis,inst,instN,skin,geos:geos.size,mats:mats.size,texs:texs.size,texMB:+(tb/1048576).toFixed(1),tmax,lights:lights.join(' '),progs:R.info.programs.length,gpuGeo:R.info.memory.geometries,gpuTex:R.info.memory.textures,heapMB:mem,buf:A.POST.w+'x'+A.POST.h,shadow:R.shadowMap.enabled,...C};
   A.G.state='menu';return out},[map,gfx,q]);
  console.log(map,JSON.stringify(r))}
 await b.close();srv.close()})();
