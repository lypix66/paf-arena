// Phase 11 : pipeline graphique modernisé (r128).
// Vérifie que chaque paramètre des profils Performance / Équilibré / Réaliste agit réellement : anticrénelage (MSAA ou FXAA),
// tone mapping, étalonnage, occlusion des textures PBR ; et que changer d opérateur modifie bien les pixels produits.
// Rendu logiciel : aucun jugement sur les FPS.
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
  await pg.evaluate(async () => { const A = window.__paf, P = A.P(); P.set.gfx = 'real'; P.mode = 'tdm'; P.map = 'site'; P.hc = false; A.startMatch();
    while (A.G.state !== 'play') await new Promise(r => setTimeout(r, 20)); await new Promise(r => setTimeout(r, 3000)); });
  const st = await pg.evaluate(async () => {
    const A = window.__paf, T = A.THREE || THREE;
    const out = {};
    for (const gp of ['perf', 'bal', 'real']) {
      const P = A.P(); P.set.gp = gp; A.applyGP(true);
      await new Promise(r => setTimeout(r, 900));
      const X = A.GPX(), U = A.POST.mat.uniforms;
      let ao = 0, aoTot = 0, noUv2 = 0;
      A.scene.traverse(o => { const m = o.material; if (m && m.userData && m.userData.aoT) { aoTot++; if (m.aoMap) ao++; if (m.aoMap && !o.geometry.attributes.uv2) noUv2++; } });
      out[gp] = {aa: A.POST.aa, fx: U.fx.value, tmo: U.tmo.value, gk: U.gk.value, ms: !!(A.POST.rt && A.POST.rt.isWebGLMultisampleRenderTarget), noMS: !!A.POST.noMS,
        X: {aa: X.aa, ao: X.ao, tm: X.tm, grade: X.grade}, ao, aoTot, noUv2, pr: A.renderer.getPixelRatio()};
    }
    // les opérateurs changent-ils réellement l'image ? même entrée, sorties comparées
    const R = A.renderer, U = A.POST.mat.uniforms, rt = new THREE.WebGLRenderTarget(64, 32);
    const grab = () => { R.setRenderTarget(rt); R.render(A.POST.sc || A.POST.scene, A.POST.cam); const b = new Uint8Array(64 * 32 * 4); R.readRenderTargetPixels(rt, 0, 0, 64, 32, b); R.setRenderTarget(null); return b; };
    const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
    const keep = [U.tmo.value, U.gk.value];
    U.tmo.value = 0; U.gk.value = 0; const a0 = grab(); U.tmo.value = 1; const a1 = grab(); U.tmo.value = 2; const a2 = grab(); U.tmo.value = 1; U.gk.value = 1; const a3 = grab();
    [U.tmo.value, U.gk.value] = keep; rt.dispose();
    out.px = {acesVsNeutral: diff(a0, a1), acesVsAgx: diff(a0, a2), grade: diff(a1, a3), hasSc: !!(A.POST.sc || A.POST.scene)};
    return out;
  });
  console.log(JSON.stringify(st));
  const gl2 = await pg.evaluate(() => window.__paf.renderer.capabilities.isWebGL2);
  for (const gp of ['perf', 'bal', 'real']) {
    const s = st[gp];
    ok(s.tmo === s.X.tm && s.gk === s.X.grade, gp + ' : opérateur et étalonnage appliqués au post-traitement', [s.tmo, s.gk]);
    if (s.X.aa === 'fxaa') ok(s.aa === 'fxaa' && s.fx === 1 && !s.ms, gp + ' : FXAA actif, pas de MSAA');
    else ok(gl2 && !s.noMS ? (s.aa === 'msaa' && s.ms && s.fx === 0) : (s.aa === 'fxaa' && s.fx === 1), gp + ' : MSAA x4 (ou repli FXAA vérifié)', [s.aa, s.noMS]);
    ok(s.aoTot > 0 && (s.X.ao ? s.ao === s.aoTot : s.ao === 0), gp + ' : occlusion PBR ' + (s.X.ao ? 'active sur tous' : 'retirée de tous') + ' les matériaux à carte ARM', [s.ao, s.aoTot]);
    ok(s.noUv2 === 0, gp + ' : toutes les géométries avec occlusion ont uv2');
  }
  ok(st.perf.pr < st.bal.pr && st.bal.pr <= st.real.pr, 'résolution croissante perf < équilibré <= réaliste', [st.perf.pr, st.bal.pr, st.real.pr]);
  ok(st.px.acesVsNeutral > 1 && st.px.acesVsAgx > 1, 'changer d’opérateur modifie les pixels', st.px);
  ok(st.px.grade > .3, 'l’étalonnage modifie les pixels', st.px.grade);
  ok(errs.length === 0, 'aucune erreur JS', errs.slice(0, 3));
  await b.close(); srv.close();
  console.log(fails ? fails + ' ÉCHEC(S)' : 'TOUT OK'); process.exit(fails ? 1 : 0);
})();
