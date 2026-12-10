// Test Phase 6 : Zombies « Bodycam Horror » sur la carte Bunker Lazare.
// Vérifie : chargement des packs (humain, colosse, expérimentation), apparition de chaque type,
// zones de tir qui suivent l'os de tête animé, synchronisation réticule / distorsion grand-angle
// (le point affiché correspond à la direction réelle du tir, hanche et visée) et une partie sans erreur JS.
// Le ressenti, la peur et les FPS réels se valident à la main sur Android.
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www');
const TYPES = {'.html':'text/html','.js':'application/javascript','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.mp3':'audio/mpeg','.txt':'text/plain'};
const srv = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
});
const fails = [];
const check = (ok, msg) => { console.log((ok ? 'OK   ' : 'ECHEC') + ' ' + msg); if (!ok) fails.push(msg); };

(async () => {
  await new Promise(ok => srv.listen(0, ok));
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']});
  const pg = await b.newPage({viewport: {width: 960, height: 450}, hasTouch: true, isMobile: true}); pg.setDefaultTimeout(120000); // rendu logiciel lent en CI (MSAA mobile)
  const errs = [];
  pg.on('pageerror', e => errs.push('JS: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  pg.on('response', r => { if (r.status() >= 400 && !r.url().includes('fonts.g')) errs.push(r.status() + ' ' + r.url()); });
  await pg.route('**/fonts.googleapis.com/**', r => r.fulfill({body: '', contentType: 'text/css'}));
  await pg.goto('http://127.0.0.1:' + srv.address().port + '/index.html');
  await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  await pg.evaluate(() => { const A = window.__paf, P = A.P(); P.mode = 'zomb'; P.zmap = 'bunker'; A.startMatch(); });
  await pg.waitForFunction(() => { const A = window.__paf; return A.G.state === 'play' && A.ZMB.ok && A.ZPK.giant.ok && A.ZPK.exp.ok; }, null, {timeout: 90000});
  await pg.evaluate(() => { const p = window.__paf.PL(); window._p0 = [p.pos.x, p.pos.z]; });   // point d'apparition (secteur ouvert)
  const info = await pg.evaluate(() => { const M = window.__paf.MAP(); return {id: M.id, lamps: M.bk && M.bk.lamps.length, doors: M.doors ? M.doors.length : null}; });
  check(info.id === 'bunker' && info.lamps > 8, 'carte Bunker Lazare chargée (' + JSON.stringify(info) + ')');

  // ---- zones de tir de chaque type ----
  for (const ty of ['giant', 'exp', 'run', 'walk', 'brute']) {
    const r0 = await pg.evaluate(ty => {
      const A = window.__paf, p = A.PL(), V = A.camera.position.constructor;
      p.prot = 1e9; p.hp = p.maxHp = 1e6;
      if (!window._sp) for (let i = 0; i < 6000 && !window._sp; i++) {
        const x = -40 + Math.random() * 80, z = -28 + Math.random() * 56; let ok = true;
        for (const y of [.3, 1.2, 3.2]) if (A.traceShot(p, new V(x, y, z), new V(0, 0, -1), 9).wall) { ok = false; break; }
        if (ok) window._sp = [x, z];
      }
      if (!window._sp) return {err: 'aucune zone dégagée'};
      p.pos.set(window._sp[0], 0, window._sp[1]); p.yaw = 0; p.pitch = 0;
      A.G.ents.filter(e => e.isZ).forEach(e => { e.alive = false; if (e.model) e.model.g.visible = false; });
      A.ZM.spawnT = 99; A.ZM.pause = 1e9; A.ZM.left = 0; // vagues gelées pendant la mesure
      if (!(A.zSpawn(p.pos, ty) || A.zSpawn(null, ty))) return {err: 'apparition impossible'};
      const e = A.G.ents[A.G.ents.length - 1]; e.pos.set(p.pos.x, 0, p.pos.z - 6); e.rise = 0; e.roar = 999; e.yaw = 0; window._e = e;
      return {ty: e.ty};
    }, ty);
    if (r0.err) { check(false, ty + ' : ' + r0.err); continue; }
    await pg.waitForTimeout(1000);
    const r = await pg.evaluate(() => {
      const A = window.__paf, p = A.PL(), e = window._e, C = A.camera, o = C.position.clone();
      A.G.ents.forEach(z => { if (z.isZ && z !== e) z.alive = false; });
      const hd = e.pos.clone().add(e.hoff);
      const sh = t => { const d = t.clone().sub(o).normalize(), h = A.traceShot(p, o, d, 200); return h.ent === e ? (h.head ? 'tete' : 'corps') : 'rate'; };
      const body = e.pos.clone(); body.y += e.hoff.y * .55;
      const above = hd.clone(); above.y += (e.hr || .27) + .2;
      let bone = null; e.model.g.traverse(b => { if (b.isBone && /head/i.test(b.name) && !bone) bone = b; });
      const bp = bone ? bone.getWorldPosition(o.clone()) : null;
      return {ty: e.ty, head: sh(hd), body: sh(body), above: sh(above), bone: bp ? bp.distanceTo(hd) : -1, tol: 1.6 * (e.hr || .27)};
    });
    check(r.ty === ty && r.head === 'tete' && r.body === 'corps' && r.above !== 'tete' && r.bone >= 0 && r.bone < r.tol,
      `type ${ty} : tête=${r.head}, corps=${r.body}, au-dessus=${r.above}, écart os de tête ${r.bone.toFixed(3)} m (tolérance ${r.tol.toFixed(2)})`);
    await pg.screenshot({path: path.join(__dirname, 'zomb6-' + ty + '.png')});
  }

  // ---- réticule / distorsion grand-angle ----
  for (const ads of [0, 1]) {
    await pg.evaluate(ads => { const A = window.__paf, p = A.PL(); p.adsT = ads; p.yaw += .4; p.pitch = -.08; }, ads);
    await pg.waitForTimeout(500);
    const s = await pg.evaluate(ads => {
      const A = window.__paf, G = A.G, p = A.PL(), C = A.camera, CF = A.CAMF, U = A.POST.mat.uniforms;
      G.state = 'test'; p.adsT = ads; for (let i = 0; i < 30; i++) A.updCamera(1 / 60);
      C.updateMatrixWorld();
      const V = C.position.constructor, eye = new V(p.pos.x, p.pos.y + p.eyeH, p.pos.z);
      const d = new V(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch));
      const q = eye.addScaledVector(d, Math.exp(CF.dS)).project(C), u = q.x * .5, v = q.y * .5;
      const ws = U.ws.value, a2 = C.aspect * C.aspect, sx = CF.xhX / innerWidth, sy = -CF.xhY / innerHeight;
      const f = ws + (1 - ws) * (sx * sx * a2 + sy * sy) / (.25 * a2 + .25);
      const err = Math.hypot((sx * f - u) * innerWidth, (sy * f - v) * innerHeight);
      G.state = 'play'; p.adsT = 0;
      return {ws, err, xh: [CF.xhX, CF.xhY]};
    }, ads);
    check((ads ? s.ws > .99 : s.ws < .99) && s.err < 1.5, `réticule ${ads ? 'visée' : 'hanche'} : distorsion ws=${s.ws.toFixed(3)}, écart affiché/tir ${s.err.toFixed(2)} px`);
  }

  // ---- partie libre : vagues, IA, événements ----
  await pg.evaluate(() => { const A = window.__paf; A.G.ents.filter(e => e.isZ).forEach(e => { e.alive = false; }); A.ZM.spawnT = 0; A.ZM.pause = .3; const p = A.PL(); p.pos.set(window._p0[0], 0, window._p0[1]); p.vel.set(0, 0, 0); });
  await pg.waitForTimeout(20000);
  // rendu logiciel lent (CI) : l'horloge du jeu avance par images plafonnées ; on attend la condition, pas une durée fixe
  await pg.waitForFunction(() => { const A = window.__paf; return A.G.ents.some(e => e.isZ && e.alive); }, null, {timeout: 90000}).catch(() => {});
  const st = await pg.evaluate(() => { const A = window.__paf; return {wave: A.ZM.wave, alive: A.G.ents.filter(e => e.isZ && e.alive).length, state: A.G.state, pl: A.PL().alive, pause: A.ZM.pause, left: A.ZM.left, won: A.ZM.won}; });
  check(st.wave >= 1 && st.alive > 0, 'partie : vague ' + st.wave + ', ' + st.alive + ' zombies actifs ' + JSON.stringify(st));
  await pg.screenshot({path: path.join(__dirname, 'zomb6-partie.png')});

  check(errs.length === 0, 'aucune erreur JS / réseau' + (errs.length ? ' : ' + errs.slice(0, 5).join(' | ') : ''));
  await b.close(); srv.close();
  if (fails.length) { console.log(fails.length + ' échec(s)'); process.exit(1); }
  console.log('Phase 6 zombies : tout est vert');
})().catch(e => { console.error(e); process.exit(1); });
