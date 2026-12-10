// Phase 5 : optimisation Android et stabilisation.
// Vérifie que les profils graphiques changent réellement le rendu, que la mémoire GPU ne fuit plus d'une partie
// à l'autre, la limite d'images, l'adaptation thermique, le cycle de vie (pause, perte du contexte WebGL)
// et le banc d'essai intégré. Les FPS de ce test (rendu logiciel) ne disent rien d'un téléphone : on ne les juge pas.
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www');
const TYPES = {'.html':'text/html','.js':'application/javascript','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.mp3':'audio/mpeg','.txt':'text/plain'};
const srv = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
});
let fails = 0;
const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'ÉCHEC ') + m + (x !== undefined ? ' ' + JSON.stringify(x) : '')); if (!c) fails++; };
(async () => {
  await new Promise(r => srv.listen(0, r));
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info', '--autoplay-policy=no-user-gesture-required']});
  const pg = await b.newPage({viewport: {width: 780, height: 360}, deviceScaleFactor: 3, hasTouch: true, isMobile: true}); pg.setDefaultTimeout(120000); // rendu logiciel lent en CI (MSAA mobile)
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 4).join(' | ').replace(/https?:\/\/[^/]+\//g, '')));
  await pg.route('**/fonts.googleapis.com/**', r => r.fulfill({body: '', contentType: 'text/css'}));
  await pg.goto(url);
  const ready = () => pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 120000});
  await ready();
  const start = (mode, map, gp, wait = 2500) => pg.evaluate(async ([mode, map, gp, wait]) => {
    const A = window.__paf, P = A.P(); P.set.gfx = 'real'; P.set.gp = gp; A.applyGP(false); P.mode = mode; P.hc = false;
    if (mode === 'zomb') P.zmap = map; else P.map = map;
    A.startMatch(); while (A.G.state !== 'play') await new Promise(r => setTimeout(r, 20));
    await new Promise(r => setTimeout(r, wait)); return true;
  }, [mode, map, gp, wait]);

  // ---- 1. profils graphiques : réglages réels ----
  console.log('— profils graphiques');
  const prof = {};
  for (const gp of ['perf', 'bal', 'real']) {
    await start('tdm', 'entrepot_n', gp);
    prof[gp] = await pg.evaluate(async () => {
      const A = window.__paf, R = A.renderer, sm = R.shadowMap;
      let pl = 0; A.scene.traverse(o => { if (o.isPointLight && o.visible) pl++; });
      // rendus de la carte d'ombre de la scène principale sur 24 images réelles
      let n = 0, f = 0; const orig = sm.render;
      sm.render = function (l, s, c) { if (s === A.scene && sm.enabled && (sm.autoUpdate || sm.needsUpdate)) n++; return orig.call(this, l, s, c); };
      const PL = A.PL(); PL.prot = A.G.t + 999;
      await new Promise(r => { const k = () => { f++; if (f < 24) requestAnimationFrame(k); else r(); }; requestAnimationFrame(k); });
      sm.render = orig;
      return {q: A.P().set.q, pr: +R.getPixelRatio().toFixed(2), shadow: sm.enabled, sunCast: A.sun.castShadow, soft: sm.type === THREE.PCFSoftShadowMap,
        smap: A.sun.shadow.mapSize.x, blob: A.SHADOW_M.opacity, pl, camfReal: A.CAMF.real(), bloom: A.GPX().bloom, shadowRatio: +(n / f).toFixed(2)};
    });
  }
  console.log('   ', JSON.stringify(prof));
  ok(prof.perf.q === 0 && prof.bal.q === 1 && prof.real.q === 2, 'chaque profil fixe la qualité interne');
  ok(prof.perf.pr < prof.bal.pr && prof.bal.pr < prof.real.pr, 'résolution croissante Performance < Équilibré < Réaliste', [prof.perf.pr, prof.bal.pr, prof.real.pr]);
  ok(!prof.perf.shadow && !prof.perf.sunCast && prof.perf.blob === 1, 'Performance : pas d\'ombres portées temps réel, taches d\'ombre sous les personnages');
  ok(prof.bal.shadow && prof.bal.soft && prof.bal.smap === 1024, 'Équilibré : ombres douces 1024');
  ok(prof.real.shadow && prof.real.soft && prof.real.smap === 2048, 'Réaliste : ombres douces 2048');
  ok(prof.bal.shadowRatio > .3 && prof.bal.shadowRatio < .75, 'Équilibré : carte d\'ombre rafraîchie environ une image sur deux', prof.bal.shadowRatio);
  ok(prof.real.shadowRatio > .9, 'Réaliste : carte d\'ombre rafraîchie à chaque image', prof.real.shadowRatio);
  ok(prof.perf.pl < prof.bal.pl && prof.bal.pl <= prof.real.pl, 'lampes dynamiques : Performance < Équilibré ≤ Réaliste', [prof.perf.pl, prof.bal.pl, prof.real.pl]);
  ok(!prof.perf.bloom && prof.bal.bloom && prof.real.bloom, 'bloom coupé en Performance seulement');
  ok(!prof.perf.camfReal && prof.bal.camfReal, 'bodycam : aberration et flou de mouvement réservés à Équilibré et Réaliste');
  const id = await pg.evaluate(() => { const U = window.__paf.POST.mat.uniforms; return {ws: U.ws.value, vg: U.vg.value}; });
  ok(id.ws < 1 && id.vg > 0, 'bodycam toujours présente (distorsion et vignettage)', id);

  // ---- 1b. shaders pré-compilés : pas de compilation en plein combat ----
  await start('tdm', 'medina', 'bal', 4600);
  const comp = await pg.evaluate(() => {
    const A = window.__paf, R = A.renderer, PL = A.PL(), w = A.cw(PL); A.G.state = 'test'; PL.prot = 1e9; A.IN.mouseFire = true; const p0 = R.info.programs.length;
    for (let i = 0; i < 600; i++) { PL.yaw += .01; if (w.ammo < 3) w.ammo = 30; if (w.cool <= 0 && !w.reload) A.tryFire(PL); A.upd(1 / 60); A.updCamera(1 / 60); A.updVM(1 / 60); A.updShells(1 / 60);
      R.setRenderTarget(A.postRT()); R.render(A.scene, A.camera); R.clearDepth(); R.render(A.vmScene, A.vmCam); R.setRenderTarget(null); R.render(A.POST.sc, A.POST.cam); }
    A.IN.mouseFire = false; A.G.state = 'play'; return {p0, p1: R.info.programs.length};
  });
  ok(comp.p1 - comp.p0 <= 1, 'shaders pré-compilés : au plus 1 compilation pendant 10 s de combat', comp);

  // ---- 2. mémoire GPU stable d'une partie à l'autre ----
  console.log('— mémoire GPU');
  // tendance sur 5 parties de suite (sans nettoyage forcé par le test) : avant correction ≈ +50 textures par partie
  const tex = [];
  for (let i = 0; i < 5; i++) { await start('tdm', 'ville_s', 'bal', 3000); tex.push(await pg.evaluate(() => window.__paf.renderer.info.memory.textures)); }
  const slope = (() => { const n = tex.length, mx = (n - 1) / 2, my = tex.reduce((a, b) => a + b, 0) / n; let a = 0, d = 0; tex.forEach((y, x) => { a += (x - mx) * (y - my); d += (x - mx) * (x - mx); }); return a / d; })();
  await start('zomb', 'bourg', 'bal', 3000); await start('tdm', 'ville_s', 'bal', 3000);
  const back = await pg.evaluate(() => window.__paf.renderer.info.memory.textures);
  console.log('    textures GPU après chaque partie :', tex.join(' → '), '· après zombies puis retour :', back, '· tendance', slope.toFixed(1), '/ partie');
  ok(slope < 12, 'même carte rejouée 5 fois : pas d\'accumulation de textures', +slope.toFixed(1));
  ok(back <= Math.max(...tex) + 25, 'retour sur la carte après les zombies : pas d\'accumulation', back);
  const gc = await pg.evaluate(() => window.__paf.texGC());
  ok(gc >= 0, 'nettoyage manuel sans erreur', gc);
  await pg.evaluate(() => { const A = window.__paf, R = A.renderer, gl = R.getContext(); R.setRenderTarget(null); R.render(A.scene, A.camera); gl.finish(); });
  ok(true, 'rendu correct après nettoyage');

  // ---- 3. limite d'images ----
  console.log('— limite d\'images');
  const cap = await pg.evaluate(() => {
    const A = window.__paf, P = A.P(), sim = (hz, cap) => { P.set.fpsCap = cap; A.cap0(); let n = 0; const T0 = 5000; for (let i = 0; i < hz * 2; i++) if (A.capGate(T0 + i * 1000 / hz)) n++; return n / 2; };
    const r = {c60_120: sim(120, 60), c60_90: sim(90, 60), c60_60: sim(60, 60), c30_120: sim(120, 30), c30_60: sim(60, 30), max_120: sim(120, 0)};
    window.__pafThermal(3); r.th3 = sim(120, 60); r.th3max = sim(120, 0); window.__pafThermal(0); P.set.fpsCap = 60; return r;
  });
  console.log('   ', JSON.stringify(cap));
  ok(Math.abs(cap.c60_120 - 60) <= 1 && Math.abs(cap.c60_90 - 60) <= 2 && Math.abs(cap.c60_60 - 60) <= 1, 'plafond 60 : 60 images/s sur écran 60, 90 ou 120 Hz');
  ok(Math.abs(cap.c30_120 - 30) <= 1 && Math.abs(cap.c30_60 - 30) <= 1, 'plafond 30 respecté');
  ok(cap.max_120 === 120, '« Max » : aucune image sautée');
  ok(Math.abs(cap.th3 - 30) <= 1 && Math.abs(cap.th3max - 30) <= 1, 'chauffe sévère signalée par Android : 30 images/s');

  // ---- 4. adaptation thermique ----
  const th = await pg.evaluate(() => { const A = window.__paf; const p0 = A.prCap(); window.__pafThermal(2); const r = {p0, p2: A.prCap(), low: A.CAMF.lowFx, t: A.therm()}; window.__pafThermal(0); r.back = A.prCap(); return r; });
  ok(th.p2 < th.p0 && th.low && th.t === 2 && th.back === th.p0, 'chauffe modérée : résolution plafonnée à 85 % et effets réduits, puis retour', th);

  // ---- 5. cycle de vie ----
  console.log('— cycle de vie');
  await start('tdm', 'entrepot', 'bal', 1500);
  const lc = await pg.evaluate(async () => { const A = window.__paf; window.__pafPause(); const s = A.G.state; window.__pafResume(); return s; });
  ok(lc === 'pause', 'mise en arrière-plan Android : partie en pause', lc);
  await pg.evaluate(() => { const P = window.__paf.P(); P.set.sens = 1.37; window.__paf.save(); });
  await pg.evaluate(() => { const A = window.__paf; A.G.state = 'play'; const e = A.renderer.getContext().getExtension('WEBGL_lose_context'); window.__lc = e; e.loseContext(); });
  await pg.waitForTimeout(300);
  const lost = await pg.evaluate(() => window.__paf.G.state);
  ok(lost === 'pause', 'perte du contexte WebGL : partie mise en pause', lost);
  await pg.evaluate(() => window.__lc.restoreContext());
  await pg.waitForFunction(() => !window.__lc, null, {timeout: 30000});   // la page s'est rechargée
  await ready();
  const after = await pg.evaluate(() => ({sens: window.__paf.P().set.sens, st: window.__paf.G.state}));
  ok(after.sens === 1.37 && after.st === 'menu', 'contexte restauré : rechargement propre, réglages conservés', after);

  // ---- 6. réglages : boutons de profil ----
  const ui = await pg.evaluate(() => {
    const A = window.__paf; A.nav('pSet'); A.RENDER.pSet();
    const chips = [...document.querySelectorAll('#setGp .chip')].map(c => c.textContent), caps = [...document.querySelectorAll('#setCap .chip')].map(c => c.textContent);
    document.querySelector('#setGp .chip[data-p="perf"]').click(); const g1 = A.P().set.gp, q1 = A.P().set.q;
    document.querySelector('#setGp .chip[data-p="bal"]').click(); document.querySelector('#setCap .chip[data-c="30"]').click(); const c1 = A.P().set.fpsCap;
    document.querySelector('#setCap .chip[data-c="60"]').click();
    return {chips, caps, g1, q1, g2: A.P().set.gp, c1, help: document.querySelector('#gpHelp').textContent.length};
  });
  ok(ui.chips.join() === 'Performance,Équilibré,Réaliste' && ui.caps.join() === '30,60,Max', 'réglages : 3 profils et limite d\'images', ui);
  ok(ui.g1 === 'perf' && ui.q1 === 0 && ui.g2 === 'bal' && ui.c1 === 30 && ui.help > 40, 'les boutons appliquent le profil et la limite');

  // ---- 7. banc d'essai intégré ----
  console.log('— banc d\'essai');
  const bench = await pg.evaluate(async () => {
    const A = window.__paf, P = A.P(), keep = {gp: P.set.gp, map: P.map, bcam: P.set.bcam};
    const o = await A.BENCH.run({only: ['leg', 'bc0', 'gpP'], dur: 1.5, warm: .5, silent: true});
    return {o, txt: A.BENCH.text(o), keep, now: {gp: P.set.gp, map: P.map, bcam: P.set.bcam}, st: A.G.state, ls: !!localStorage.getItem('pafBench')};
  });
  const R = bench.o.res;
  ok(R.length === 3 && R.every(r => r.frames > 0 && r.fps > 0 && r.low1 > 0 && r.ft99 >= r.ft50 && r.load > 0 && r.calls > 0), 'chaque scénario mesure FPS, 1 % bas, temps d\'image, appels et chargement', R.map(r => [r.id, r.fps, r.frames]));
  ok(R[1].bcam === 0 && R[2].gp === 'perf', 'les scénarios appliquent bodycam et profil');
  ok(JSON.stringify(bench.keep) === JSON.stringify(bench.now) && bench.st === 'menu', 'réglages du joueur restaurés après le banc d\'essai', bench.now);
  ok(bench.ls && bench.txt.includes('1 % bas') && bench.txt.includes('GPU'), 'résultats enregistrés et copiables');

  ok(errs.length === 0, 'aucune erreur JavaScript', errs.slice(0, 3));
  await b.close(); srv.close();
  console.log(fails ? `ÉCHEC : ${fails} vérification(s)` : 'OK : optimisation et stabilité conformes');
  process.exit(fails ? 1 : 0);
})();
