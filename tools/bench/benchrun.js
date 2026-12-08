// Lance le banc d'essai intégré (BENCH) dans Chromium sans écran : FPS = rendu logiciel, à NE PAS comparer à un téléphone.
const {chromium}=require('playwright');const serve=require('./srv');
(async()=>{const dir=process.argv[2],only=process.argv[3]?process.argv[3].split(','):null,dur=+(process.argv[4]||3);const srv=await serve(dir);
 const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info','--autoplay-policy=no-user-gesture-required']});
 const pg=await b.newPage({viewport:{width:780,height:360},deviceScaleFactor:3,hasTouch:true,isMobile:true});const errs=[];
 pg.on('pageerror',e=>errs.push(e.message));await pg.route('**/fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 await pg.goto('http://127.0.0.1:'+srv.address().port+'/index.html');await pg.waitForFunction(()=>window.__paf&&window.__paf.SOL&&window.__paf.SOL.ok,null,{timeout:120000});
 const out=await pg.evaluate(([only,dur])=>window.__paf.BENCH.run({only,dur,warm:1,silent:true}),[only,dur]);
const T=await pg.evaluate(o=>window.__paf.BENCH.text(o),out);console.log(T);
 console.log('state',await pg.evaluate(()=>window.__paf.G.state),'gp',await pg.evaluate(()=>window.__paf.P().set.gp),'erreurs',errs.length?errs:'aucune');
 await b.close();srv.close()})();
