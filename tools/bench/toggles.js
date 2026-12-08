// Coût relatif de chaque fonction graphique : image complète synchronisée par readPixels sur le canevas.
const {chromium}=require('playwright');const serve=require('./srv');
(async()=>{const dir=process.argv[2],maps=(process.argv[3]||'entrepot_n,ville_s,bourg').split(','),q=+(process.argv[4]??1);const srv=await serve(dir);
 const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
 const pg=await b.newPage({viewport:{width:780,height:360},deviceScaleFactor:3,hasTouch:true,isMobile:true});
 pg.on('pageerror',e=>console.log('ERR',e.message));await pg.route('**/fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 await pg.goto('http://127.0.0.1:'+srv.address().port+'/index.html');await pg.waitForFunction(()=>window.__paf&&window.__paf.SOL&&window.__paf.SOL.ok,null,{timeout:120000});
 for(const map of maps){const r=await pg.evaluate(async([map,q])=>{const A=window.__paf,P=A.P();P.mode=map==='bourg'?'zomb':'tdm';if(P.mode==='zomb')P.zmap=map;else P.map=map;P.set.gfx='real';P.set.q=q;
  A.startMatch();while(A.G.state!=='play')await new Promise(r=>setTimeout(r,20));await new Promise(r=>setTimeout(r,5000));A.G.state='test';
  const R=A.renderer,gl=R.getContext(),px=new Uint8Array(4),PL=A.PL(),U=A.POST.mat.uniforms;
  const full=(o={})=>{R.setViewport(0,0,innerWidth,innerHeight);const PP=!o.noPost;if(PP){R.setRenderTarget(A.postRT());R.clear()}else{R.setRenderTarget(null);R.clear()}
   R.render(A.scene,A.camera);R.clearDepth();R.render(A.vmScene,A.vmCam);
   if(PP){const bl=!o.noBloom&&q>0&&A.BLOOM.str>0;U.bs.value=bl?A.BLOOM.str:0;if(bl)U.tB.value=A.bloomPass(A.POST.rt,A.POST.w,A.POST.h);R.setRenderTarget(null);R.render(A.POST.sc,A.POST.cam)}
   gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)};
  const yaws=[0,1.6,3.1,4.7];const meas=(o)=>{full(o);full(o);const ts=[];for(const y of yaws){PL.yaw=y;A.updCamera(1/60);for(let i=0;i<2;i++){const t=performance.now();full(o);ts.push(performance.now()-t)}}ts.sort((a,b)=>a-b);return +(ts[ts.length>>1]).toFixed(1)};
  const out={};const pr0=R.getPixelRatio();out.base=meas();
  const sm=R.shadowMap.enabled;R.shadowMap.enabled=false;A.scene.traverse(o=>{if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.needsUpdate=true)}});out.noShadow=meas();R.shadowMap.enabled=sm;A.scene.traverse(o=>{if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.needsUpdate=true)}});
  const ru=()=>A.scene.traverse(o=>{if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.needsUpdate=true)}});
  R.shadowMap.autoUpdate=false;R.shadowMap.needsUpdate=true;full();out.shadowFrozen=meas();R.shadowMap.autoUpdate=true;
  const st=R.shadowMap.type;R.shadowMap.type=THREE.PCFShadowMap;ru();out.pcf=meas();R.shadowMap.type=THREE.BasicShadowMap;ru();out.basic=meas();R.shadowMap.type=st;ru();
  const sun=[];A.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow)sun.push(o)});const ms=sun[0].shadow.mapSize.x;const rs=s=>{sun[0].shadow.mapSize.set(s,s);if(sun[0].shadow.map){sun[0].shadow.map.dispose();sun[0].shadow.map=null}};rs(2048);out.sm2048=meas();rs(512);out.sm512=meas();rs(ms);
  const cs=[];A.scene.traverse(o=>{if(o.isMesh&&o.castShadow){if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();const s=o.geometry.boundingSphere.radius*Math.max(o.scale.x,o.scale.y,o.scale.z);if(s<.6&&!o.isSkinnedMesh){cs.push(o);o.castShadow=false}}});out.smallNoCast=meas();out.nSmall=cs.length;cs.forEach(o=>o.castShadow=true);
  out.noBloom=meas({noBloom:1});out.noPost=meas({noPost:1});
  const ws=U.ws.value,ca=U.ca.value,mbx=U.mb.value.x,gr=U.gr.value;U.ws.value=1;U.ca.value=0;U.mb.value.set(0,0);U.gr.value=0;out.noBodycamPost=meas();U.ws.value=.9;U.ca.value=.004;U.mb.value.set(.002,.001);U.gr.value=.05;out.bodycamMax=meas();U.ws.value=ws;U.ca.value=ca;U.mb.value.x=mbx;U.gr.value=gr;
  const pls=[];A.scene.traverse(o=>{if(o.isPointLight||o.isSpotLight)pls.push(o)});pls.forEach(l=>l.visible=false);out.noPointLights=meas();pls.forEach(l=>l.visible=true);out.nPL=pls.length;
  R.setPixelRatio(pr0*.8);out.pr80=meas();R.setPixelRatio(pr0);out.pr=pr0;
  out.calls=R.info.render.calls;A.G.state='menu';return out},[map,q]);console.log(map,'q'+q,JSON.stringify(r))}
 await b.close();srv.close()})();
