// Tests de la carte « Parking Central » (2 niveaux) : chargement, collisions, rampes, escaliers, tirs, apparitions,
// navigation des bots, visibilité et mesures de rendu. Lancé avec : node tests/parking.js [--shots] [--perf]
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www');
const SHOTS = process.argv.includes('--shots'), PERF = process.argv.includes('--perf');
const OUT = process.env.PK_OUT || path.join(__dirname, 'out-parking');
const TYPES = {'.html':'text/html','.js':'application/javascript','.glb':'model/gltf-binary','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.bin':'application/octet-stream','.mp3':'audio/mpeg'};
const srv = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
});
let okN = 0, ko = [];
const check = (name, cond, info) => { if (cond) okN++; else { ko.push(name + (info !== undefined ? ' → ' + JSON.stringify(info) : '')); console.log('  ✗', name, info !== undefined ? JSON.stringify(info) : ''); } };
(async () => {
  await new Promise(ok => srv.listen(0, ok));
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing', '--autoplay-policy=no-user-gesture-required']});
  const pg = await b.newPage({viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true});
  const errs = [];
  pg.on('pageerror', e => errs.push('JS: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
  await pg.route('**/fonts.googleapis.com/**', r => r.fulfill({body: '', contentType: 'text/css'}));
  await pg.goto(url);
  await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  if (SHOTS) fs.mkdirSync(OUT, {recursive: true});
  const start = async (mode, real) => {
    await pg.evaluate(([m, r]) => { const A = window.__paf, P = A.P(); P.mode = m; P.map = 'parking'; P.set.gfx = r ? 'real' : 'perf'; A.startMatch(); }, [mode, real]);
    await pg.waitForFunction(() => window.__paf.G.state === 'play', null, {timeout: 60000});
  };
  const T = Date.now();
  await start('tdm', true);
  console.log('chargement de la carte :', Date.now() - T, 'ms');
  const shot = async (name, x, y, z, yaw, pitch) => {
    await pg.evaluate(([x, y, z, yaw, pitch]) => { const A = window.__paf, p = A.PL(); p.pos.set(x, y, z); p.vel.set(0, 0, 0); p.yaw = yaw; p.pitch = pitch; p.prot = 99; A.G.ents.forEach(e => { if (e !== p) e.pos.set(200, 0, 200) }); }, [x, y, z, yaw, pitch]);
    await pg.waitForTimeout(700);
    if (SHOTS) await pg.screenshot({path: path.join(OUT, name + '.png')});
  };

  // ---- 1. structure de la carte ----
  const S = await pg.evaluate(() => { const A = window.__paf, M = A.MAP(); let out = 0, nr = 0, nm = 0;
    for (let i = 0; i < M.cb.length; i++) for (const b of M.cb[i]) { const c = i % M.cols, r = Math.floor(i / M.cols), x0 = (c - M.cols / 2) * 3, z0 = (r - M.rows / 2) * 3;
      if (b.min.x < x0 - 1e-3 || b.max.x > x0 + 3 + 1e-3 || b.min.z < z0 - 1e-3 || b.max.z > z0 + 3 + 1e-3) out++; if (b.nr) nr++; if (b.nm) nm++ }
    return {id: M.id, boxes: M.boxes.length, out, nr, nm, spawnA: M.spawns[1].length, spawnB: M.spawns[2].length, cells: M.cells.length, ceil: M.ceilY, lv: M.levels, hasNav: !!M.nav, minis: M.minis && M.minis.length} });
  console.log('carte :', JSON.stringify(S));
  check('la carte parking est chargée', S.id === 'parking');
  check('chaque boîte reste dans sa cellule', S.out === 0, S.out);
  check('12 apparitions par équipe (6 sur P-1 + 6 sur P-2)', S.spawnA === 12 && S.spawnB === 12, [S.spawnA, S.spawnB]);
  check('deux cartes de niveau', S.minis === 2);

  // ---- 2. gravité, sol, plafond, rampes ----
  const R = await pg.evaluate(() => { const A = window.__paf, p = A.PL(), M = A.MAP(), res = {};
    const place = (x, y, z) => { p.pos.set(x, y, z); p.vel.set(0, 0, 0); p.ground = false; for (let i = 0; i < 90; i++) A.moveBody(p, 1 / 60); return +p.pos.y.toFixed(3) };
    res.p2 = place(-21, 0.5, -15); res.p1 = place(-21, 3.9, -15); res.rampMid = place(-19.5, 4, -3); res.rampTop = place(-9.5, 4, -3); res.rampLow = place(-29.5, 1, -3);
    res.rampR2 = place(19.5, 4, 3);
    // sauter au plafond de P-2 : la tête s'arrête sous la dalle (2,9)
    p.pos.set(-21, 0, -15); p.vel.set(0, 8, 0); let hm = 0; for (let i = 0; i < 40; i++) { A.moveBody(p, 1 / 60); hm = Math.max(hm, p.pos.y + 1.75) } res.headP2 = +hm.toFixed(2);
    p.pos.set(-21, 3.2, -15); p.vel.set(0, 12, 0); hm = 0; for (let i = 0; i < 40; i++) { A.moveBody(p, 1 / 60); hm = Math.max(hm, p.pos.y + 1.75) } res.headP1 = +hm.toFixed(2);
    return res });
  console.log('sol/rampes :', JSON.stringify(R));
  check('sol P-2 = 0', R.p2 === 0, R.p2);
  check('sol P-1 = 3,2', Math.abs(R.p1 - 3.2) < .01, R.p1);
  check('rampe R1 milieu ≈ 1,6', Math.abs(R.rampMid - 3.2 * 10.5 / 21) < .06, R.rampMid);
  check('rampe R1 haut ≈ 3,2', Math.abs(R.rampTop - 3.2 * 20.5 / 21) < .06, R.rampTop);
  check('rampe R1 bas ≈ 0', R.rampLow < .1, R.rampLow);
  check('rampe R2 milieu ≈ 1,6', Math.abs(R.rampR2 - 3.2 * (30 - 19.5) / 21) < .06, R.rampR2);
  check('la tête bute sous la dalle de P-2 (2,9)', R.headP2 > 2.85 && R.headP2 <= 2.91, R.headP2);
  check('la tête bute sous le plafond de P-1 (6,1)', R.headP1 > 6.05 && R.headP1 <= 6.11, R.headP1);

  // ---- 3. marche : monter R1 et R2, escaliers S1/S3 ----
  const W = await pg.evaluate(() => { const A = window.__paf, p = A.PL(), res = {};
    const walk = (x, y, z, tx, tz, n, sp) => { p.pos.set(x, y, z); p.vel.set(0, 0, 0); p.ground = true; let minY = 99, maxStep = 0, last = y; for (let i = 0; i < n; i++) { const dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz); if (d < .1) break; p.vel.x = dx / d * sp; p.vel.z = dz / d * sp; A.moveBody(p, 1 / 60); maxStep = Math.max(maxStep, Math.abs(p.pos.y - last)); last = p.pos.y; minY = Math.min(minY, p.pos.y) } return {x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), step: +maxStep.toFixed(3)} };
    res.up1 = walk(-33, 0, -3, -4, -3, 400, 6);                 // P-2 -> bas de R1 -> haut -> P-1
    res.dn1 = walk(-7, 3.2, -3, -34, -3, 400, 6);               // P-1 -> R1 en descente -> P-2
    res.up2 = walk(33, 0, 3, 4, 3, 400, 6);
    res.s1up = walk(-34.5, 0, -16.5, -34.5, -18.9, 40, 5);     // jusqu'à la porte de la cage
    return res });
  console.log('marche :', JSON.stringify(W));
  check('R1 : on arrive sur P-1 en la montant', W.up1.y > 3.1 && W.up1.x > -9, W.up1);
  check('R1 : marche lisse (saut vertical < 0,08 m par image)', W.up1.step < .08, W.up1.step);
  check('R1 : on redescend sur P-2', W.dn1.y < .15 && W.dn1.x < -30, W.dn1);
  check('R2 : on arrive sur P-1', W.up2.y > 3.1 && W.up2.x < 9, W.up2);

  // ---- 4. cloisons, portes, voitures, dalles : collisions réelles ----
  const Cn = await pg.evaluate(() => { const A = window.__paf, p = A.PL(), res = {};
    const go = (x, y, z, tx, tz, n) => { p.pos.set(x, y, z); p.vel.set(0, 0, 0); p.ground = true; for (let i = 0; i < n; i++) { const dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz); if (d < .05) break; p.vel.x = dx / d * 6; p.vel.z = dz / d * 6; A.moveBody(p, 1 / 60) } return [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)] };
    res.hallWall = go(-34, 3.2, -4.5, -31, -4.5, 90);              // mur est du hall, rangée 7 (pas de porte)
    res.hallDoor = go(-34, 3.2, -1.5, -30, -1.5, 90);              // double porte, rangée 8
    res.core = go(-8, 0, -1.5, 0, -1.5, 120);                      // porte du noyau puis cage
    res.car = go(-30, 3.2, -15, -30, -23, 120);                    // traverse une place occupée ?
    res.border = go(-37, 0, -15, -45, -15, 120);                   // mur d'enceinte
    return res });
  console.log('collisions :', JSON.stringify(Cn));
  check('mur est du hall bloque (x < -33)', Cn.hallWall[0] < -33.3, Cn.hallWall);
  check('la porte du hall laisse passer (x > -32)', Cn.hallDoor[0] > -32, Cn.hallDoor);
  check('le mur d\'enceinte bloque', Cn.border[0] > -39.1, Cn.border);

  // ---- 5. tirs : voiture / dalle / rambarde / sol ----
  const Sh = await pg.evaluate(() => { const A = window.__paf, V = A.camera.position.constructor, res = {};
    const ray = (o, d) => { const h = A.rayWorld(new V(...o), new V(...d).normalize(), 100); return h ? {t: +h.t.toFixed(2), type: h.box ? h.box.type : 'sol', ny: h.n.y} : null };
    res.floorP2 = ray([-21, 1.5, -15], [0, -1, 0]);             // tir vers le sol de P-2
    res.slabUp = ray([-21, 1.5, -15], [0, 1, 0]);               // tir vers la dalle depuis P-2
    res.floorP1 = ray([-21, 4.7, -15], [0, -1, 0]);             // P-1 : le tir touche la dalle (pas le sol de P-2)
    res.ceilP1 = ray([-21, 4.7, -15], [0, 1, 0]);               // plafond de P-1
    res.throughVoid = ray([-19.5, 5, -3], [0, -1, 0]);          // tir dans la trémie : touche la rampe
    res.rail = ray([-27, 4.3 + 0.3, -9], [0, 0, 1]);             // passe par-dessus ? (au-dessus de la rambarde)
    res.railLow = ray([-27, 3.2 + 0.6, -9], [0, 0, 1]);          // à travers la rambarde (balles libres)
    res.car = ray([-34, 3.8, -21], [1, 0, 0]);                  // rangée de places P-1
    return res });
  console.log('tirs :', JSON.stringify(Sh));
  check('tir vers le sol de P-2', Sh.floorP2 && Math.abs(Sh.floorP2.t - 1.5) < .02, Sh.floorP2);
  check('tir vers la dalle depuis P-2 (y=2,9)', Sh.slabUp && Math.abs(Sh.slabUp.t - 1.4) < .05, Sh.slabUp);
  check('depuis P-1 le tir vers le bas touche la dalle (1,5 m)', Sh.floorP1 && Math.abs(Sh.floorP1.t - 1.5) < .05, Sh.floorP1);
  check('plafond de P-1 touché à 1,4 m', Sh.ceilP1 && Math.abs(Sh.ceilP1.t - 1.4) < .05 && Sh.ceilP1.ny < 0, Sh.ceilP1);
  check('trémie : le tir touche la rampe (pas le sol plat)', Sh.throughVoid && Sh.throughVoid.t < 4.6, Sh.throughVoid);

  // ---- 6. apparitions / bots : positions, hauteurs, pas de blocage ----
  const Sp = await pg.evaluate(() => { const A = window.__paf, M = A.MAP(), res = {tdm: [], solid: 0}, V = A.camera.position.constructor;
    const e = A.G.ents.find(x => x.isBot && x.team === 0), f = A.G.ents.find(x => x.isBot && x.team === 1);
    for (let i = 0; i < 24; i++) { const p = A.pickSpawn(e); res.tdm.push([+p.x.toFixed(1), +p.y.toFixed(2)]) }
    const inBox = p => { let hit = false; for (const b of M.boxes) if (!b.nm && !b.nr && p.x > b.min.x + .05 && p.x < b.max.x - .05 && p.z > b.min.z + .05 && p.z < b.max.z - .05 && p.y + .1 > b.min.y && p.y + .1 < b.max.y) hit = true; return hit };
    for (const t of [1, 2]) for (const p of M.spawns[t]) if (inBox(p)) res.solid++;
    for (const p of M.cells) if (inBox(p)) res.solid++;
    res.cells = M.cells.length; return res });
  check('apparitions TDM équipe A dans le hall ouest, sur les deux niveaux', Sp.tdm.every(q => q[0] < -33) && Sp.tdm.some(q => q[1] > 3) && Sp.tdm.some(q => q[1] < 1), Sp.tdm.slice(0, 6));
  check('aucune apparition ni cellule dans un solide', Sp.solid === 0, Sp.solid);

  // ---- 7. navigation : chemins entre tous les couples de zones, deux étages ----
  const Nv = await pg.evaluate(() => { const A = window.__paf, V = A.camera.position.constructor, M = A.MAP(), res = {fail: [], lens: [], lk: 0, tests: 0};
    const pts = [[-37.5, 3.2, -4.5], [37.5, 3.2, 4.5], [-21, 3.2, -15], [21, 3.2, 15], [-21, 0, -15], [21, 0, 15], [-36, 0, 0], [36, 0, 0], [0, 0, -15], [0, 3.2, 15], [-34.5, 0, -16.5], [34.5, 3.2, 16.5], [-20, 0, 3], [20, 0, -3], [-4.5, 0, 1.5], [4.5, 3.2, 1.5], [37.5, 0, -19.5], [-37.5, 3.2, 19.5]];
    for (const a of pts) for (const b of pts) { if (a === b) continue; res.tests++; const p = A.navPath(new V(...a), new V(...b)); if (!p) { res.fail.push([a, b]); continue } res.lens.push(p.length); res.lk += p.filter(q => q.lk).length }
    return res });
  console.log('navigation :', Nv.tests, 'trajets,', Nv.fail.length, 'échecs, points verrouillés', Nv.lk);
  check('tous les trajets entre zones existent', Nv.fail.length === 0, Nv.fail.slice(0, 4));

  // ---- 8. simulation de bots : 3 minutes simulées en accéléré, détection de blocages ----
  const Si = await pg.evaluate(async () => { const A = window.__paf, G = A.G, res = {stuck: 0, lv: [0, 0], kills: 0, falls: 0, maxStill: 0}, bots = G.ents.filter(e => e.isBot), last = new Map();
    A.PL().prot = 999; A.PL().pos.set(-21, 3.23, -15);
    for (let i = 0; i < 60 * 150; i++) { A.update(1 / 60); for (const e of bots) { if (!e.alive) { last.delete(e); continue } const L = e.pos.y > 3.15 ? 1 : 0; if (i % 20 === 0) res.lv[L]++; if (e.pos.y < -1) res.falls++;
      const s = last.get(e) || {x: e.pos.x, z: e.pos.z, t: G.t}; if (Math.hypot(e.pos.x - s.x, e.pos.z - s.z) > .8) { s.x = e.pos.x; s.z = e.pos.z; s.t = G.t } res.maxStill = Math.max(res.maxStill, G.t - s.t); last.set(e, s) } }
    res.kills = bots.reduce((a, e) => a + e.kills, 0); res.alive = bots.filter(e => e.alive).length; return res });
  console.log('bots :', JSON.stringify(Si));
  check('aucun bot sous la carte', Si.falls === 0, Si.falls);
  check('les bots se battent (éliminations > 0)', Si.kills > 0, Si.kills);
  check('les bots utilisent les deux niveaux (≥ 25 % sur P-2)', Si.lv[0] / (Si.lv[0] + Si.lv[1]) > .25, Si.lv);
  check('aucun bot immobile plus de 12 s', Si.maxStill < 12, Si.maxStill);

  // ---- captures et mesures de rendu ----
  if (SHOTS) {
    await shot('p1-hall', -37.5, 3.2, 0, -Math.PI / 2, 0);
    await shot('p1-aisle', -36, 3.2, -15, -Math.PI / 2, 0);
    await shot('p1-aisle-west', 36, 3.2, 15, Math.PI / 2, 0);
    await shot('p2-aisle', -36, 0, -15, -Math.PI / 2, 0);
    await shot('p2-bands', -20, 0, -9, -Math.PI / 2, -.05);
    await shot('ramp-top', -12, 3.2, -3, Math.PI / 2, -.25);
    await shot('ramp-bottom', -29, 0, -3, -Math.PI / 2, .15);
    await shot('core-p2', -4.5, 0, 1.5, -Math.PI / 2, 0);
    await shot('stair-s1', -34.5, 0, -17, 0, .1);
    await shot('p1-void-view', -20, 3.2, -9.5, 0, -.5);
  }
  if (PERF) {
    for (const [lbl, real] of [['perf', false], ['real', true]]) {
      await start('tdm', real);
      for (const [nm, x, y, z, yaw] of [['P-1 allée', -36, 3.2, -15, -Math.PI / 2], ['P-2 allée', -36, 0, -15, -Math.PI / 2], ['rampe', -12, 3.2, -3, Math.PI / 2]]) {
        await shot('perf', x, y, z, yaw, 0);
        const m = await pg.evaluate(async () => { const A = window.__paf, r = A.renderer; r.info.autoReset = false; r.info.reset(); await new Promise(res => { let n = 0; const f = () => { if (++n >= 10) res(); else requestAnimationFrame(f) }; requestAnimationFrame(f) });
          const i = r.info; const o = {calls: Math.round(i.render.calls / 10), tris: Math.round(i.render.triangles / 10), geos: i.memory.geometries, tex: i.memory.textures, progs: i.programs.length}; r.info.autoReset = true; return o });
        console.log('mesure', lbl, nm, JSON.stringify(m));
      }
    }
  }
  console.log('erreurs JS :', errs.length); errs.slice(0, 8).forEach(e => console.log('  ', e));
  check('aucune erreur JavaScript', errs.length === 0, errs.slice(0, 3));
  await b.close(); srv.close();
  console.log(ko.length ? `ÉCHEC : ${ko.length} contrôles en défaut / ${okN + ko.length}` : `OK : ${okN} contrôles réussis`);
  process.exit(ko.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
