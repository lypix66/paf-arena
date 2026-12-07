// Test de la caméra « bodycam » CAMF (Phase 2).
// Priorité vérifiée : le point affiché (centre en visée, réticule projeté à la hanche) correspond toujours
// à la direction réelle du tir (eyePos + aimDir), quelle que soit l'intensité des effets.
// Simulation déterministe : la boucle du jeu est en pause (G.state='test') et on appelle updCamera
// avec un pas fixe. Le ressenti (nausée, lisibilité) se valide à la main sur Android.
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www');
const TYPES = {'.html':'text/html','.js':'application/javascript','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.mp3':'audio/mpeg','.txt':'text/plain'};
const srv = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
});
const SHOTS = process.env.CAM_SHOTS;

// ---- outils injectés dans la page ----
function tools() {
  const A = window.__paf, G = A.G, P = A.P(), cam = A.camera, CF = A.CAMF;
  const V = cam.position.constructor;
  const o = new V(), dv = new V(), pt = new V(), fw = new V();
  window.T = {
    // état de départ propre
    init(opt = {}) {
      const PL = A.PL();
      G.state = 'test'; P.set.camfx = opt.fx == null ? 50 : opt.fx; P.set.breath = !!opt.breath; P.set.optic = opt.optic !== false; P.set.mblur = !!opt.mblur;
      PL.alive = true; PL.vel.set(0, 0, 0); PL.ground = true; PL.slideT = 0; PL.adsT = opt.ads || 0; PL.yaw = 0; PL.pitch = 0; PL.prot = 1e9;
      A.IN.sprinting = false; A.vm.bob = 0; A.vm.land = 0; G.shake = 0; G.vp = G.vpv = G.vr = G.vrv = 0; G.fovP = 0; G.roll = 0;
      A._pcR.t = 20; CF.lt = -1; G.t = 100; return PL;
    },
    // un pas de simulation (reproduit ce que updVM fait pour la phase de pas)
    step(dt, s = {}) {
      const PL = A.PL();
      G.t += dt;
      if (s.vx != null || s.vz != null) PL.vel.set(s.vx || 0, 0, s.vz || 0);
      if (s.yawRate) PL.yaw += s.yawRate * dt;
      if (s.pitchRate) PL.pitch += s.pitchRate * dt;
      if (s.ads != null) PL.adsT = s.ads;
      A.IN.sprinting = !!s.sprint;
      const hv = Math.hypot(PL.vel.x, PL.vel.z); A.vm.bob += dt * hv * 1.6; A.vm.land = Math.max(0, A.vm.land - dt);
      A.updCamera(dt);
    },
    // écart angulaire entre l'axe de la caméra et la direction du tir
    axisErr() {
      const PL = A.PL(); cam.updateMatrixWorld(); cam.getWorldDirection(fw);
      const d = A.PL && null; const ad = (function (y, p) { return dv.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)) })(PL.yaw, PL.pitch);
      return fw.angleTo(ad);
    },
    // écart (px) entre le réticule affiché et la projection écran du point touché par le tir
    xhErr() {
      const PL = A.PL(); cam.updateMatrixWorld();
      o.set(PL.pos.x, PL.pos.y + PL.eyeH, PL.pos.z);
      dv.set(-Math.sin(PL.yaw) * Math.cos(PL.pitch), Math.sin(PL.pitch), -Math.cos(PL.yaw) * Math.cos(PL.pitch));
      pt.copy(o).addScaledVector(dv, A._pcR.t).project(cam);
      let u = pt.x * .5, v = pt.y * .5; const dk = A.POST.mat.uniforms.dk.value;
      if (dk > 0) { const r2 = u * u + v * v, sc = 1 + dk * r2 * r2 * 8; u /= sc; v /= sc }
      const ex = u * innerWidth, ey = -v * innerHeight;
      const m = (document.getElementById('xh').style.transform || '').match(/translate3d\(([-\d.]+)px, ?([-\d.]+)px/);
      const sx = m ? +m[1] : 0, sy = m ? +m[2] : 0;
      return Math.hypot(ex - sx, ey - sy);
    },
    off() { return {op: CF.op, oyw: CF.oyw, or: CF.or, ox: CF.ox, oy: CF.oy} },
    camEye() { const PL = A.PL(); return Math.hypot(cam.position.x - PL.pos.x, cam.position.y - PL.pos.y - PL.eyeH, cam.position.z - PL.pos.z) },
  };
  return true;
}

(async () => {
  await new Promise(o => srv.listen(0, o));
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const ctx = await b.newContext({viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true});
  await ctx.addInitScript(() => { Element.prototype.requestFullscreen = function () { return Promise.resolve() } });
  const pg = await ctx.newPage();
  const errs = [], glErr = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (/shader|WebGLProgram|GL_INVALID|ERROR: 0:/i.test(m.text())) glErr.push(m.text().slice(0, 300)) });
  await pg.goto(url);
  await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  const E = (f, a) => pg.evaluate(f, a);
  const res = []; let fail = 0;
  const ok = (name, cond, info) => { res.push((cond ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!cond) fail++ };
  const start = async (mode, hc) => {
    await E(([m, h]) => { const A = window.__paf, P = A.P(); P.mode = m; P.hc = h; P.map = 'ville'; P.set.gfx = 'real'; A.startMatch() }, [mode, hc]);
    await pg.waitForFunction(() => window.__paf.G.state === 'play', null, {timeout: 60000});
    await pg.waitForTimeout(1500);
    await E(tools);
  };

  // ====== ARCADE ======
  await start('tdm', false);
  const DT = 1 / 60;

  // 1. marche puis arrêt
  let r = await E(dt => { const PL = T.init({fx: 50}); let mx = 0, my = 0;
    for (let i = 0; i < 120; i++) { T.step(dt, {vx: 0, vz: -5}); const o = T.off(); mx = Math.max(mx, Math.abs(o.oy)); my = Math.max(my, Math.abs(o.or)) }
    for (let i = 0; i < 120; i++) T.step(dt, {vx: 0, vz: 0}); const o = T.off();
    return {mx, my, rest: Math.max(Math.abs(o.op), Math.abs(o.oyw), Math.abs(o.or), Math.abs(o.ox), Math.abs(o.oy))} }, DT);
  ok('01 marche : balancement présent', r.mx > .01 && r.my > .002, `haut ${(r.mx * 100).toFixed(1)} cm, roulis ${(r.my * 57.3).toFixed(2)}°`);
  ok('01 arrêt : retour au repos (respiration coupée)', r.rest < 2e-4, `résidu ${r.rest.toExponential(1)}`);

  // 2. sprint plus ample que la marche
  r = await E(dt => { const amp = sp => { T.init({fx: 50}); let m = 0; for (let i = 0; i < 150; i++) { T.step(dt, {vz: sp ? -7.5 : -5, sprint: sp}); if (i > 30) m = Math.max(m, Math.abs(T.off().oy)) } return m };
    return {w: amp(false), s: amp(true)} }, DT);
  ok('02 sprint : amplitude > marche', r.s > r.w * 1.3, `marche ${(r.w * 100).toFixed(2)} cm · sprint ${(r.s * 100).toFixed(2)} cm`);

  // 3. changements de direction : inclinaison + traînée bornées, retour à zéro
  r = await E(dt => { T.init({fx: 50}); let ml = 0, mlag = 0, sgn = 0;
    for (let i = 0; i < 40; i++) { T.step(dt, {yawRate: 4}); ml = Math.max(ml, Math.abs(T.off().or)); mlag = Math.max(mlag, Math.abs(T.off().oyw)) }
    sgn = Math.sign(T.off().or);
    for (let i = 0; i < 40; i++) { T.step(dt, {yawRate: -4}) } const s2 = Math.sign(T.off().or);
    for (let i = 0; i < 90; i++) T.step(dt, {}); const o = T.off();
    return {ml, mlag, sgn, s2, rest: Math.max(Math.abs(o.or), Math.abs(o.oyw))} }, DT);
  ok('03 virage : inclinaison dans le sens du virage', r.sgn > 0 && r.s2 < 0 && r.ml < .06, `max ${(r.ml * 57.3).toFixed(2)}°`);
  ok('03 virage : traînée de la vue bornée', r.mlag > 0 && r.mlag < .02, `max ${(r.mlag * 57.3).toFixed(2)}°`);
  ok('03 virage : retour à zéro', r.rest < 2e-4, r.rest.toExponential(1));

  // 4. saut / atterrissage
  r = await E(dt => { const PL = T.init({fx: 50}); PL.lastVy = -9; T.step(dt, {}); window.__paf.vm.land = .12; let mn = 0, t = 0, back = -1;
    for (let i = 0; i < 90; i++) { T.step(dt, {}); const y = T.off().oy; if (y < mn) mn = y; t += dt; if (back < 0 && i > 5 && Math.abs(y) < .003) back = t }
    return {mn, back} }, DT);
  ok('04 atterrissage : affaissement puis retour', r.mn < -.02 && r.back > 0 && r.back < .6, `creux ${(r.mn * 100).toFixed(1)} cm, retour en ${r.back.toFixed(2)} s`);

  // 5-6. visée immobile / en marchant (intensité max) : axe caméra = axe du tir, aucune parallaxe
  r = await E(dt => { T.init({fx: 100, breath: true, ads: 1}); let ea = 0, ep = 0, er = 0;
    for (let i = 0; i < 120; i++) { T.step(dt, {}); ea = Math.max(ea, T.axisErr()); ep = Math.max(ep, T.camEye()) }
    for (let i = 0; i < 120; i++) { T.step(dt, {vx: 2, vz: -2, yawRate: Math.sin(i * .1) * 2}); ea = Math.max(ea, T.axisErr()); ep = Math.max(ep, T.camEye()); er = Math.max(er, Math.abs(T.off().or)) }
    return {ea, ep, er} }, DT);
  ok('05 visée immobile : axe caméra = axe du tir', r.ea < 1e-6, `écart ${r.ea.toExponential(1)} rad`);
  ok('06 visée en marchant : pas de parallaxe, axe exact', r.ea < 1e-6 && r.ep < 1e-9, `axe ${r.ea.toExponential(1)} rad, œil ${r.ep.toExponential(1)} m, roulis ${(r.er * 57.3).toFixed(3)}°`);

  // 7-9. tir hanche / visée / rafale : RCL identique quelle que soit l'intensité, réticule = trajectoire
  const fireRun = async (fx, ads, comp) => E(([dt, fx, ads, comp]) => {
    const A = window.__paf, G = A.G, PL = T.init({fx, ads}); PL.weapons[PL.wi] = A.mkW('ar'); const W = A.cw(PL), d = A.WD.ar; W.ammo = 999; A.RCL.reset();
    let next = G.t, n = 0, tr = [], xe = 0, ae = 0;
    for (let i = 0; i < 150; i++) {
      if (n < 20 && G.t >= next) { W.cool = 0; W.bl = 0; A.tryFire(PL); n++; next = G.t + 60 / d.rpm }
      PL.pitch -= comp; if (A.RCL.on()) A.RCL.update(PL, W, d, dt, 0, comp);
      T.step(dt, {vx: ads ? 0 : 1.5, vz: ads ? 0 : -3});
      tr.push(+PL.pitch.toFixed(9)); xe = Math.max(xe, T.xhErr()); if (ads) ae = Math.max(ae, T.axisErr());
    }
    return {tr: tr.join(','), xe, ae, vp: G.vp} }, [DT, fx, ads, comp]);
  const h0 = await fireRun(0, 0, 0), h50 = await fireRun(50, 0, 0), h100 = await fireRun(100, 0, 0);
  ok('07 tir hanche : recul RCL identique (0/50/100 %)', h0.tr === h50.tr && h50.tr === h100.tr, 'la caméra ne touche pas la visée');
  ok('07 tir hanche : réticule = point visé', Math.max(h0.xe, h50.xe, h100.xe) < .6, `écart max ${Math.max(h0.xe, h50.xe, h100.xe).toFixed(2)} px`);
  const a0 = await fireRun(0, 1, 0), a100 = await fireRun(100, 1, 0);
  ok('08 tir en visée : axe caméra = axe du tir pendant la rafale', a100.ae < 1e-6 && a0.ae < 1e-6, `écart ${a100.ae.toExponential(1)} rad`);
  ok('09 rafale : recul identique avec et sans effets', a0.tr === a100.tr);
  const c0 = await fireRun(0, 1, .0012), c100 = await fireRun(100, 1, .0012), c0b = await fireRun(0, 1, .0012);
  { const x = c0.tr.split(','), y = c100.tr.split(','), z = c0b.tr.split(','); const i = x.findIndex((v, k) => v !== y[k]), j = x.findIndex((v, k) => v !== z[k]);
    ok('10 compensation au doigt : trajectoire identique', c0.tr === c100.tr, i < 0 ? '' : `diff image ${i}: ${x[i]} / ${y[i]} ; rejouée même intensité : ${j}`) }

  // 11. entrée / sortie de visée : continu, et nul dès adsT ≥ .87
  r = await E(dt => { T.init({fx: 100, breath: true}); for (let i = 0; i < 60; i++) T.step(dt, {vz: -4, yawRate: 1.5});
    let jump = 0, prev = T.off(), z = 0;
    const go = a => { T.step(dt, {vz: -4, yawRate: 1.5, ads: a}); const o = T.off(); jump = Math.max(jump, Math.abs(o.op - prev.op), Math.abs(o.oyw - prev.oyw), Math.abs(o.or - prev.or)); prev = o; if (a >= .87) z = Math.max(z, Math.abs(o.op), Math.abs(o.oyw), Math.abs(o.ox), Math.abs(o.oy)) };
    for (let i = 0; i <= 15; i++) go(i / 15); for (let i = 0; i < 20; i++) go(1); for (let i = 15; i >= 0; i--) go(i / 15);
    return {jump, z} }, DT);
  ok('11 entrée/sortie de visée : transition continue', r.jump < .004, `saut max ${(r.jump * 57.3).toFixed(3)}°/image`);
  ok('11 visée ≥ 87 % : tangage/lacet/position nuls', r.z === 0);

  // 12. intensité 0 → 100 : croissante, 0 = stable
  r = await E(dt => { const out = []; for (const fx of [0, 25, 50, 75, 100]) { T.init({fx, breath: true}); let m = 0;
      for (let i = 0; i < 150; i++) { T.step(dt, {vz: -5, yawRate: Math.sin(i * .08) * 3}); const o = T.off(); m = Math.max(m, Math.abs(o.op) + Math.abs(o.oyw) + Math.abs(o.or) + Math.abs(o.oy)) } out.push(m) }
    return out }, DT);
  ok('12 intensité : 0 = stable', r[0] === 0, 'aucun décalage à 0 %');
  ok('12 intensité : croissante 0→100', r.every((v, i) => i === 0 || v > r[i - 1]), r.map(v => v.toFixed(4)).join(' < '));

  // 16. pas de dérive : 20 s de mouvements aléatoires puis immobile → retour exact
  r = await E(dt => { const PL = T.init({fx: 100}); let s = 1;
    const rn = () => (s = (s * 16807) % 2147483647) / 2147483647 - .5;
    for (let i = 0; i < 1200; i++) T.step(dt, {vx: rn() * 8, vz: rn() * 8, yawRate: rn() * 6, pitchRate: rn() * 2, sprint: i % 300 > 200});
    PL.pitch = 0;
    for (let i = 0; i < 180; i++) T.step(dt, {vx: 0, vz: 0}); return {e: T.axisErr(), p: T.camEye()} }, DT);
  ok('16 aucune dérive après 20 s de mouvement', r.e < 1e-4 && r.p < 1e-4, `axe ${r.e.toExponential(1)} rad, œil ${r.p.toExponential(1)} m`);

  // 18. secousse : continue (plus de tirage aléatoire par image), nulle sur l'axe en visée
  r = await E(dt => { const A = window.__paf, G = A.G; T.init({fx: 50}); let mx = 0, j = 0, prev = 0, ae = 0;
    G.shake = 1; for (let i = 0; i < 30; i++) { T.step(dt, {}); const v = A.camera.rotation.x - A.PL().pitch; mx = Math.max(mx, Math.abs(v)); if (i) j = Math.max(j, Math.abs(v - prev)); prev = v }
    T.init({fx: 50, ads: 1}); G.shake = 1; for (let i = 0; i < 30; i++) { T.step(dt, {}); ae = Math.max(ae, T.axisErr()) }
    return {mx, j, ae} }, DT);
  ok('18 secousse : bornée et continue', r.mx < .12 && r.j < r.mx * .7, `max ${(r.mx * 57.3).toFixed(2)}°, saut/image ${(r.j * 57.3).toFixed(2)}°`);
  ok('18 pas de double secousse en visée (axe exact)', r.ae < 1e-6);

  // 19. indépendance aux FPS : mêmes décalages à 30, 60 et 120 images/s
  r = await E(() => { const run = fps => { T.init({fx: 50, breath: true}); const dt = 1 / fps; const n = Math.round(1.5 * fps); for (let i = 0; i < n; i++) T.step(dt, {vz: -5, yawRate: 2}); return T.off() };
    const a = run(30), b = run(60), c = run(120); const d = (x, y) => Math.max(Math.abs(x.or - y.or), Math.abs(x.op - y.op), Math.abs(x.oy - y.oy) / 3);
    return {ab: d(a, b), bc: d(b, c)} });
  ok('19 indépendant des FPS (30/60/120)', r.ab < .0025 && r.bc < .0015, `écart 30↔60 ${r.ab.toExponential(1)}, 60↔120 ${r.bc.toExponential(1)}`);

  // 20. coût mesuré (machine de test, pas un téléphone)
  r = await E(() => { T.init({fx: 100, breath: true, mblur: true}); const t0 = performance.now(); for (let i = 0; i < 20000; i++) T.step(1 / 60, {vz: -5, yawRate: 2}); return (performance.now() - t0) / 20000 * 1000 });
  ok('20 coût updCamera+CAMF mesuré', r < 50, `${r.toFixed(1)} µs/image sur la machine de test (headless, CPU)`);

  // rendu réel : shader compilé, effets optiques + flou actifs
  await E(() => { const A = window.__paf, P = A.P(), G = A.G; P.set.camfx = 100; P.set.optic = true; P.set.mblur = true; G.state = 'play'; A.CAMF.lt = -1 });
  await pg.waitForTimeout(800);
  r = await E(() => { const U = window.__paf.POST.mat.uniforms; return {dk: U.dk.value, vg: U.vg.value} });
  ok('optique : uniforms actifs en Arcade', r.dk > 0 && r.vg > 0);
  if (SHOTS) await pg.screenshot({path: path.join(SHOTS, 'cam_arcade.png')});
  ok('shader post-traitement compilé sans erreur', glErr.length === 0, glErr.join(' | '));

  // 13. persistance des réglages (via le panneau Réglages puis rechargement)
  await E(() => { const A = window.__paf; A.G.state = 'menu' });
  await E(() => { const A = window.__paf; document.querySelector('[data-nav="pSet"]').click() });
  await pg.waitForTimeout(300);
  await E(() => { const i = document.getElementById('sCam'); i.value = 75; i.dispatchEvent(new Event('input'));
    const P = window.__paf.P(); if (P.set.breath) document.getElementById('tBreath').click(); if (!P.set.mblur) document.getElementById('tMblur').click(); if (P.set.optic) document.getElementById('tOptic').click() });
  await pg.reload(); await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  r = await E(() => { const s = window.__paf.P().set; return {fx: s.camfx, br: s.breath, mb: s.mblur, op: s.optic, out: document.getElementById('oCam') ? 1 : 0} });
  ok('13 réglages conservés après redémarrage', r.fx === 75 && r.br === false && r.mb === true && r.op === false, JSON.stringify(r));
  await E(() => { const s = window.__paf.P().set; s.camfx = 50; s.breath = true; s.mblur = false; s.optic = true; localStorage.setItem('__x', '1') });

  // 14-15. HUD et modes : Zombies et Hardcore gardent la caméra d'origine
  for (const [mode, hc, nm] of [['zomb', false, 'Zombies'], ['tdm', true, 'Hardcore']]) {
    await start(mode, hc);
    r = await E(() => { const A = window.__paf, G = A.G; T.init({fx: 100, breath: true}); const lt = A.CAMF.lt;
      for (let i = 0; i < 60; i++) T.step(1 / 60, {vz: -5, yawRate: 2});
      return {lt0: lt, lt: A.CAMF.lt, tr: document.getElementById('xh').style.transform || '', dk: A.POST.mat.uniforms.dk.value, ey: Math.abs(A.camera.position.y - A.PL().pos.y - A.PL().eyeH)} });
    ok(`15 ${nm} : caméra d'origine (CAMF inactif)`, r.lt === r.lt0 && r.tr === '' && r.dk === 0, JSON.stringify(r));
    if (SHOTS) { await E(() => { window.__paf.G.state = 'play' }); await pg.waitForTimeout(500); await pg.screenshot({path: path.join(SHOTS, 'cam_' + nm + '.png')}) }
  }
  ok('14 HUD : réticule seul déplacé, aucune erreur page', errs.length === 0, errs.join(' | '));

  console.log(res.join('\n'));
  console.log(fail ? `\n${fail} ÉCHEC(S)` : '\nOK : caméra bodycam conforme');
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
