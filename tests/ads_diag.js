// Test des viseurs et de la visée (ADS) : toutes les armes × toutes les optiques compatibles.
// Pour chaque combinaison, en visée complète :
//  - le centre optique (point rouge, holo, lunette, mire) se projette au centre de l'écran (< 1,5 px) ;
//  - le point d'impact (œil + direction de tir, sans dispersion) se projette aussi au centre : visée = trajectoire ;
//  - aucune pièce de l'arme (hors optique) n'est à moins de 16 cm de l'œil dans le cône central ;
//  - le centre de l'écran reste dégagé (couverture du disque central ≤ 32 %) ;
//  - les mires d'origine et les pistolets gardent leur distance de visée d'origine.
// Puis : modes Arcade (caméra corporelle), Hardcore, Zombies ; FOV 80 / 110 ; écrans 19,5:9, 20:9 et 4:3.
// Usage : node tests/ads.js [--shots]   (captures dans tests/out-ads/)
// Une simulation ne remplace pas un essai sur téléphone : la lisibilité se valide aussi à la main.
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), OUT = path.join(__dirname, 'out-ads'), SHOTS = process.argv.includes('--shots');
const TYPES = {'.html':'text/html','.js':'application/javascript','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.mp3':'audio/mpeg','.txt':'text/plain'};
const srv = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
});
const IDS = ['ar', 'ak', 'rak', 'm4', 'sten', 'smgb', 'dbs', 'm60', 'hunt', 'lee', 'sn', 'pi', 'de', 'det', 'webley', 'scorp'];
const OPTS = ['base', 'rds', 'holo', 'x3'];
// distances de visée d'origine (mires, pistolets) : elles ne doivent pas bouger
const LEGACY = {'ak|base': .48, 'm4|base': .287, 'sten|base': .487, 'dbs|base': .463, 'm60|base': .506, 'hunt|base': .517, 'lee|base': .284,
  'pi|base': .334, 'pi|rds': .399, 'de|base': .357, 'de|rds': .399, 'det|base': .429, 'webley|base': .402, 'scorp|base': .346, 'scorp|rds': .396};
let fails = 0;
const ok = (c, m, x) => { console.log((c ? '  ok  ' : '  ÉCHEC ') + m + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };

async function setup(b, W, H, mode, hc, fovH) {
  const pg = await b.newPage({viewport: {width: W, height: H}, hasTouch: true, isMobile: true});
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:' + srv.address().port + '/index.html');
  await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  await pg.evaluate(([m, hc, f]) => { const A = window.__paf, P = A.P(); P.mode = m; P.hc = hc; P.map = 'entrepot'; P.set.gfx = 'real'; if (f) P.set.fovH = f; A.startMatch(); }, [mode, hc, fovH || 0]);
  await pg.waitForFunction(() => window.__paf.G.state === 'play', null, {timeout: 60000});
  pg.on('console', m => { if (m.text().startsWith('DIAG')) console.log('   ', W + 'x' + H, m.text()); });
  await pg.evaluate(() => { const c = window.__paf.renderer.domElement; c.addEventListener('webglcontextlost', () => console.log('DIAG contexte perdu à ' + Math.round(performance.now()) + ' ms, état ' + window.__paf.G.state)); c.addEventListener('webglcontextrestored', () => console.log('DIAG contexte restauré')); });
  await pg.addStyleTag({content: '#hud *:not(#xh):not(#ret){visibility:hidden!important}'});
  return {pg, errs};
}
// équipe l'arme, passe en visée complète et mesure
async function measure(pg, id, o, W, H) {
  const can = await pg.evaluate(([id, o]) => {
    const A = window.__paf, PL = A.PL();
    if (!A.WD[id] || !A.attOk(id, 'optic', o)) return false;
    PL.hp = PL.maxHp = 1e6; A.G.ents.forEach(e => { if (e !== PL) e.pos.set(500, 0, 500); });
    PL.weapons[0] = A.mkW(id, {optic: o}); PL.wi = 0; PL.pitch = 0; PL.adsT = 0; PL.swT = 0;
    A.xmLoadW(id).then(() => A.setViewWeapon()); A.setViewWeapon(); A.IN.mouseAds = true; PL.ads = true; return true;
  }, [id, o]);
  if (!can) return null;
  await pg.waitForFunction(() => window.__paf.PL().adsT >= 1, null, {timeout: 8000}).catch(() => {});
  await pg.waitForTimeout(900);
  const r = await pg.evaluate(([W, H]) => {
    const A = window.__paf, g = A.vm.gun, U = g.userData, T = THREE, R = A.renderer, PL = A.PL();
    g.updateMatrixWorld(true); A.vmCam.updateMatrixWorld(true); A.camera.updateMatrixWorld(true);
    const toPx = p => [(p.x + 1) / 2 * W - W / 2, (1 - p.y) / 2 * H - H / 2];
    const sight = U.sR ? toPx(g.localToWorld(U.sR.clone()).project(A.vmCam)) : null;
    // point d'impact sans dispersion, vu par la caméra du monde
    const e = A.eyePos(PL), d = A.aimDir(PL.yaw, PL.pitch), hit = toPx(e.addScaledVector(d, 25).project(A.camera));
    // pièces proches de l'œil dans le cône central (hors groupe optique)
    const cam = A.vmCam, v = new T.Vector3(); let near = 9;
    g.traverse(m => { if (!m.isMesh || !m.visible || !m.geometry.attributes.position) return; for (let q = m; q && q !== g; q = q.parent) if (q.name === 'opt') return;
      const P = m.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); m.localToWorld(v); v.applyMatrix4(cam.matrixWorldInverse); const dd = -v.z; if (dd <= 0) continue;
        const q = v.clone().applyMatrix4(cam.projectionMatrix); if (Math.hypot(q.x * W / 2, q.y * H / 2) > .12 * H) continue; if (dd < near) near = dd; } });
    // couverture du disque central (rendu du modèle de vue seul)
    const rt = new T.WebGLRenderTarget(W, H), cc = R.getClearColor(new T.Color()), ca = R.getClearAlpha();
    R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(A.vmScene, A.vmCam);
    const px = new Uint8Array(W * H * 4); R.readRenderTargetPixels(rt, 0, 0, W, H, px); R.setRenderTarget(null); R.setClearColor(cc, ca); rt.dispose();
    let cen = 0, n = 0; const rr = .12 * H;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = x - W / 2, dy = y - H / 2; if (dx * dx + dy * dy > rr * rr) continue; n++; if (px[(y * W + x) * 4 + 3] > 200) cen++; }
    const D = {st: A.G.state, lost: R.getContext().isContextLost(), old: !!A.vm.old, wid: A.cw(PL).id, gpos: g.position.toArray().map(x => +x.toFixed(3))};
    return {D, adsT: +PL.adsT.toFixed(2), vis: A.vm.root.visible, sight: sight && sight.map(x => +x.toFixed(2)), hit: hit.map(x => +x.toFixed(2)),
      near: +near.toFixed(3), center: +(cen / n * 100).toFixed(1), eye: U.sR ? +(-g.localToWorld(U.sR.clone()).z).toFixed(3) : null, prof: U.adsK, E: U.adsE && +U.adsE.toFixed(3)};
  }, [W, H]);
  await pg.evaluate(() => { const A = window.__paf; A.IN.mouseAds = false; A.PL().ads = false; });
  await pg.waitForTimeout(300);
  return r;
}

(async () => {
  await new Promise(okk => srv.listen(0, okk));
  if (SHOTS) fs.mkdirSync(OUT, {recursive: true});
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing']});
  const allErr = [];

  console.log('== Arsenal complet (Arcade, 844×390 ≈ 19,5:9)');
  {
    const {pg, errs} = await setup(b, 844, 390, 'tdm', false);
    for (const id of IDS) for (const o of OPTS) {
      const r = await measure(pg, id, o, 844, 390); if (!r) continue;
      const tag = id + ' + ' + o, scoped = !r.vis;
      if (r.adsT < 1) { ok(false, tag + ' : visée complète non atteinte', r); continue; }
      ok(r.sight && Math.hypot(...r.sight) < 1.5, tag + ' : centre optique au centre de l\'écran', r.sight);
      ok(Math.hypot(...r.hit) < 1.5, tag + ' : point d\'impact au centre (visée = trajectoire)', r.hit);
      if (!scoped) {
        ok(r.near >= .16, tag + ' : aucune pièce à moins de 16 cm de l\'œil dans le cône central', r.near);
        ok(r.center <= 32, tag + ' : centre de l\'écran dégagé (≤ 32 %)', r.center);
      }
      const L = LEGACY[id + '|' + o]; if (L) ok(Math.abs(r.eye - L) < .006, tag + ' : distance de visée d\'origine conservée', [r.eye, L]);
      if (SHOTS) await (async () => { await pg.evaluate(() => { const A = window.__paf; A.IN.mouseAds = true; A.PL().ads = true; }); await pg.waitForFunction(() => window.__paf.PL().adsT >= 1); await pg.waitForTimeout(500); await pg.screenshot({path: path.join(OUT, `ads_${id}_${o}.png`)}); await pg.evaluate(() => { const A = window.__paf; A.IN.mouseAds = false; A.PL().ads = false; }); await pg.waitForTimeout(300); })();
    }
    allErr.push(...errs); await pg.close();
  }

  console.log('== Modes de jeu, FOV et formats d\'écran (AR-15 point rouge, AKM holo, P9)');
  const CASES = [
    ['Arcade + caméra corporelle 20:9', 880, 396, 'tdm', false, 0],
    ['Hardcore', 844, 390, 'tdm', true, 0],
    ['Zombies', 844, 390, 'zomb', false, 0],
    ['FOV 80', 844, 390, 'tdm', false, 80],
    ['FOV 110', 844, 390, 'tdm', false, 110],
    ['tablette 4:3', 1024, 768, 'tdm', false, 0],
  ];
  for (const [name, W, H, mode, hc, fov] of CASES) {
    const {pg, errs} = await setup(b, W, H, mode, hc, fov);
    for (const [id, o] of [['ar', 'rds'], ['ak', 'holo'], ['pi', 'base']]) {
      const r = await measure(pg, id, o, W, H); if (!r) { ok(false, name + ' ' + id + ' : arme indisponible'); continue; }
      const k = H / 390; // seuil en pixels proportionnel à la hauteur
      ok(r.adsT >= 1 && Math.hypot(...r.sight) < 1.5 * k && Math.hypot(...r.hit) < 1.5 * k, `${name} · ${id} + ${o} : optique et trajectoire au centre`, {sight: r.sight, hit: r.hit, adsT: r.adsT, D: r.D});
      ok(r.near >= .16 && r.center <= 32, `${name} · ${id} + ${o} : centre dégagé`, {near: r.near, center: r.center});
    }
    allErr.push(...errs); await pg.close();
  }
  ok(allErr.length === 0, 'aucune erreur JS', allErr.slice(0, 3));
  await b.close(); srv.close();
  console.log(fails ? `\n${fails} contrôle(s) en défaut` : '\nOK : viseurs et visée conformes');
  process.exit(fails ? 1 : 0);
})();
