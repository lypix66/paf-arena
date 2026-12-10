// Test de la caméra corporelle « bodycam » CAMF (Phase 2 / 2B+).
// Priorité vérifiée : le point affiché (centre en visée, réticule projeté à la hanche) correspond toujours
// à la direction réelle du tir (eyePos + aimDir), quels que soient les réglages bodycam.
// Simulation déterministe : la boucle du jeu est en pause (G.state='test') et on appelle updCamera
// avec un pas fixe. Le ressenti (confort, nausée, lisibilité) et les FPS se valident à la main sur Android.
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
    // état de départ propre ; réglages par défaut sauf indication
    init(opt = {}) {
      const PL = A.PL(), S = P.set;
      G.state = 'test'; S.bcam = opt.bcam == null ? 75 : opt.bcam; S.camfx = opt.fx == null ? 65 : opt.fx; S.dist = opt.dist == null ? 60 : opt.dist;
      S.grain = opt.grain == null ? 40 : opt.grain; S.adsK = opt.adsK == null ? 30 : opt.adsK; S.bprof = opt.prof || 'real';
      S.breath = !!opt.breath; S.mblur = !!opt.mblur;
      PL.alive = true; PL.vel.set(0, 0, 0); PL.ground = true; PL.slideT = 0; PL.adsT = opt.ads || 0; PL.yaw = 0; PL.pitch = 0; PL.prot = 1e9;
      A.IN.sprinting = false; A.vm.bob = 0; A.vm.land = 0; G.shake = 0; G.vp = G.vpv = G.vr = G.vrv = 0; G.fovP = 0; G.roll = 0;
      A._pcR.t = 20; CF.lt = -1; CF.lowFx = false; G.t = 100; return PL;
    },
    // un pas de simulation (reproduit ce que updVM fait pour la phase de pas)
    step(dt, s = {}) {
      const PL = A.PL();
      G.t += dt;
      if (s.vx != null || s.vz != null || s.vy != null) PL.vel.set(s.vx || 0, s.vy || 0, s.vz || 0);
      if (s.ground != null) PL.ground = s.ground;
      if (s.yawRate) PL.yaw += s.yawRate * dt;
      if (s.pitchRate) PL.pitch += s.pitchRate * dt;
      if (s.ads != null) PL.adsT = s.ads;
      A.IN.sprinting = !!s.sprint;
      const hv = Math.hypot(PL.vel.x, PL.vel.z); A.vm.bob += dt * hv * 1.6 * (PL.ground ? 1 : 0); A.vm.land = Math.max(0, A.vm.land - dt);
      A.updCamera(dt);
    },
    // écart angulaire entre l'axe de la caméra et la direction du tir
    axisErr() {
      const PL = A.PL(); cam.updateMatrixWorld(); cam.getWorldDirection(fw);
      dv.set(-Math.sin(PL.yaw) * Math.cos(PL.pitch), Math.sin(PL.pitch), -Math.cos(PL.yaw) * Math.cos(PL.pitch));
      return fw.angleTo(dv);
    },
    // écart (px) entre le réticule affiché et le point touché par le tir, vu à travers l'objectif (même formule que le shader)
    xhErr() {
      const PL = A.PL(); cam.updateMatrixWorld();
      o.set(PL.pos.x, PL.pos.y + PL.eyeH, PL.pos.z);
      dv.set(-Math.sin(PL.yaw) * Math.cos(PL.pitch), Math.sin(PL.pitch), -Math.cos(PL.yaw) * Math.cos(PL.pitch));
      pt.copy(o).addScaledVector(dv, A._pcR.t).project(cam);
      const qx = pt.x * .5, qy = pt.y * .5;                       // point réel dans l'image rendue (avant objectif)
      const m = (document.getElementById('xh').style.transform || '').match(/translate3d\(([-\d.]+)px, ?([-\d.]+)px/);
      const dx = (m ? +m[1] : 0) / innerWidth, dy = -(m ? +m[2] : 0) / innerHeight;   // réticule affiché
      const ws = A.POST.mat.uniforms.ws.value, a = cam.aspect, r = (dx * dx * a * a + dy * dy) / (.25 * a * a + .25), f = ws + (1 - ws) * r;
      return Math.hypot((dx * f - qx) * innerWidth, (dy * f - qy) * innerHeight);
    },
    off() { return {op: CF.op, oyw: CF.oyw, or: CF.or, ox: CF.ox, oy: CF.oy, oz: CF.oz} },
    // décalages hors poste fixe sur le torse (ce qui doit revenir à zéro)
    offR() { const PL = A.PL(), a = Math.max(0, Math.min(1, 1 - PL.adsT * 1.15)); return {op: CF.op, oyw: CF.oyw, or: CF.or, ox: CF.ox - CF.mx * a, oy: CF.oy - CF.my * a, oz: CF.oz - CF.mz * a} },
    mag(o) { return Math.max(...Object.values(o).map(Math.abs)) },
    camEye() { const PL = A.PL(); return Math.hypot(cam.position.x - PL.pos.x, cam.position.y - PL.pos.y - PL.eyeH, cam.position.z - PL.pos.z) },
    U() { const U = A.POST.mat.uniforms; return {ws: U.ws.value, vg: U.vg.value, gr: U.gr.value, bc: U.bc.value, ca: U.ca.value, ae: U.ae.value, mb: Math.abs(U.mb.value.x) + Math.abs(U.mb.value.y)} },
  };
  return true;
}

(async () => {
  await new Promise(o => srv.listen(0, o));
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const ctx = await b.newContext({viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true});
  await ctx.addInitScript(() => { Element.prototype.requestFullscreen = function () { return Promise.resolve() } });
  const pg = await ctx.newPage(); pg.setDefaultTimeout(120000); // rendu logiciel lent en CI (MSAA mobile)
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

  // 01. poste sur le torse + grand-angle actifs par défaut
  let r = await E(dt => { T.init(); for (let i = 0; i < 30; i++) T.step(dt, {}); const A = window.__paf;
    return {eye: T.camEye(), my: A.CAMF.my, fov: A.camera.fov, wide: A.CAMF.wide, U: T.U()} }, DT);
  ok('01 caméra portée : plus basse que les yeux, décalée', r.my < -.05 && r.eye > .06, `poste à ${(r.eye * 100).toFixed(1)} cm de l'œil`);
  ok('01 grand-angle réel : rendu élargi + objectif en barillet', r.wide > 1.15 && r.U.ws < .87 && r.U.vg > 0 && r.U.gr > 0, `×${r.wide.toFixed(2)} (fov vertical rendu ${r.fov.toFixed(1)}°), centre ×${(1 / r.U.ws).toFixed(2)}`);

  // 02. marche : mouvement irrégulier (pas tous différents), puis retour au repos
  r = await E(dt => { T.init(); const pk = []; let cur = 1, m = 0, mr = 0;
    for (let i = 0; i < 300; i++) { T.step(dt, {vz: -5}); const o = T.offR(); m = Math.max(m, Math.abs(o.oy)); mr = Math.max(mr, Math.abs(o.or));
      if (i > 30) { if (o.oy < cur) cur = o.oy; if (o.oy > -.002 && cur < -.005) { pk.push(cur); cur = 1 } } }
    for (let i = 0; i < 150; i++) T.step(dt, {vz: 0});
    const mean = pk.reduce((a, b) => a + b, 0) / pk.length, sd = Math.sqrt(pk.reduce((a, b) => a + (b - mean) ** 2, 0) / pk.length);
    return {m, mr, n: pk.length, cv: Math.abs(sd / mean), rest: T.mag(T.offR())} }, DT);
  ok('02 marche : balancement corporel marqué', r.m > .02 && r.mr > .008, `vertical ${(r.m * 100).toFixed(1)} cm, roulis ${(r.mr * 57.3).toFixed(2)}°`);
  ok('02 marche : appuis irréguliers (pas une sinusoïde)', r.n >= 4 && r.cv > .04, `${r.n} appuis, variation ${(r.cv * 100).toFixed(0)} %`);
  ok('02 arrêt : retour exact au repos', r.rest < 3e-4, `résidu ${r.rest.toExponential(1)}`);

  // 03. sprint plus ample que la marche
  r = await E(dt => { const amp = sp => { T.init(); let m = 0, l = 0; for (let i = 0; i < 180; i++) { T.step(dt, {vz: sp ? -7.5 : -5, sprint: sp}); if (i > 40) { const o = T.offR(); m = Math.max(m, Math.abs(o.oy)); l = Math.max(l, Math.abs(o.ox)) } } return {m, l} };
    return {w: amp(false), s: amp(true)} }, DT);
  ok('03 sprint : vertical et latéral plus amples', r.s.m > r.w.m * 1.3 && r.s.l > r.w.l * 1.3, `vertical ${(r.w.m * 100).toFixed(1)}→${(r.s.m * 100).toFixed(1)} cm, latéral ${(r.w.l * 100).toFixed(1)}→${(r.s.l * 100).toFixed(1)} cm`);

  // 04. accélération (le corps recule) puis freinage (bascule avant, rebond, stabilisation)
  r = await E(dt => { T.init(); const C = window.__paf.CAMF; let acc = 0, brk = 0, over = 0;
    for (let i = 0; i < 20; i++) { T.step(dt, {vz: -Math.min(5, i * .5)}); acc = Math.max(acc, -C.sF.x) }
    for (let i = 0; i < 80; i++) T.step(dt, {vz: -5});
    for (let i = 0; i < 90; i++) { T.step(dt, {vz: -Math.max(0, 5 - i * 1.2)}); brk = Math.max(brk, C.sF.x); over = Math.min(over, C.sF.x) }
    for (let i = 0; i < 120; i++) T.step(dt, {vz: 0});
    return {acc, brk, over, rest: Math.abs(C.sF.x)} }, DT);
  ok('04 accélération : retard du torse', r.acc > .004, `${(r.acc * 57.3).toFixed(2)}°`);
  ok('04 freinage : bascule avant puis léger retour', r.brk > .008 && r.over < -r.brk * .05, `avant ${(r.brk * 57.3).toFixed(2)}°, rebond ${(r.over * 57.3).toFixed(2)}°`);
  ok('04 arrêt brutal : stabilisation', r.rest < 1e-3, r.rest.toExponential(1));

  // 05. virages : inclinaison du torse + traînée de la vue, retour à zéro
  r = await E(dt => { T.init(); let ml = 0, mlag = 0;
    for (let i = 0; i < 40; i++) { T.step(dt, {yawRate: 4}); ml = Math.max(ml, Math.abs(T.off().or)); mlag = Math.max(mlag, Math.abs(T.off().oyw)) }
    const sgn = Math.sign(T.off().or); for (let i = 0; i < 40; i++) T.step(dt, {yawRate: -4}); const s2 = Math.sign(T.off().or);
    for (let i = 0; i < 150; i++) T.step(dt, {}); const o = T.offR();
    return {ml, mlag, sgn, s2, rest: Math.max(Math.abs(o.or), Math.abs(o.oyw))} }, DT);
  ok('05 virage : inclinaison du torse dans le virage', r.sgn > 0 && r.s2 < 0 && r.ml > .03 && r.ml < .12, `max ${(r.ml * 57.3).toFixed(1)}°`);
  ok('05 virage : la vue traîne derrière la visée (borné)', r.mlag > .005 && r.mlag < .035, `max ${(r.mlag * 57.3).toFixed(2)}°`);
  ok('05 virage : retour à zéro', r.rest < 3e-4, r.rest.toExponential(1));

  // 06. pas chassés : transfert de poids latéral
  r = await E(dt => { T.init(); let m = 0; for (let i = 0; i < 40; i++) { T.step(dt, {vx: Math.min(4, i * .6)}); m = Math.max(m, Math.abs(window.__paf.CAMF.sL.x)) } return m }, DT);
  ok('06 pas chassé : transfert de poids', r > .004, `${(r * 57.3).toFixed(2)}°`);

  // 07. saut / chute : réaction proportionnelle à la hauteur
  const fall = vy => E(([dt, vy]) => { T.init(); T.step(dt, {}); let mn = 0, back = -1, t = 0;
    T.step(dt, {ground: false, vy: 2}); T.step(dt, {ground: false, vy});
    for (let i = 0; i < 90; i++) { T.step(dt, {ground: true, vy: 0}); const y = T.offR().oy; if (y < mn) mn = y; t += dt; if (back < 0 && i > 5 && Math.abs(y) < .004) back = t }
    return {mn, back} }, [DT, vy]);
  const f0 = await fall(-1.5), f1 = await fall(-7), f2 = await fall(-14);
  ok('07 petit saut : pas de secousse inutile', Math.abs(f0.mn) < .006, `${(f0.mn * 100).toFixed(1)} cm`);
  ok('07 chute : réaction proportionnelle à la hauteur', f2.mn < f1.mn * 1.4 && f1.mn < -.02, `moyenne ${(f1.mn * 100).toFixed(1)} cm, haute ${(f2.mn * 100).toFixed(1)} cm, retour ${f2.back.toFixed(2)} s`);

  // 08. arme couplée au corps : même rythme, avec retard d'inertie
  r = await E(dt => { T.init(); const C = window.__paf.CAMF, cy = [], gy = [];
    for (let i = 0; i < 300; i++) { T.step(dt, {vz: -5}); if (i > 60) { cy.push(C.oy - C.my); gy.push(C.gwy) } }
    const n = cy.length, mc = cy.reduce((a, b) => a + b) / n, mg = gy.reduce((a, b) => a + b) / n; let best = -1e9, bl = 0;
    for (let l = 0; l <= 15; l++) { let s = 0; for (let i = 0; i + l < n; i++) s += (cy[i] - mc) * (gy[i + l] - mg); if (s > best) { best = s; bl = l } }
    const ga = Math.max(...gy.map((v, i) => Math.abs(v - cy[i])));
    for (let i = 0; i < 150; i++) T.step(dt, {vz: 0});
    return {lag: bl, ga, rest: Math.max(Math.abs(C.gx), Math.abs(C.gy), Math.abs(C.gr))} }, DT);
  ok('08 arme synchronisée au corps (retard d\'inertie)', r.lag >= 1 && r.lag <= 8 && r.ga > .002, `retard ${(r.lag / 60 * 1000).toFixed(0)} ms, écart arme/corps ${(r.ga * 100).toFixed(1)} cm`);
  ok('08 arme au repos à l\'arrêt', r.rest < 1e-4, r.rest.toExponential(1));

  // 09-10. visée immobile / en marchant (réglages max) : axe caméra = axe du tir, œil = point de tir
  r = await E(dt => { T.init({bcam: 100, fx: 100, dist: 100, adsK: 100, breath: true, ads: 1}); let ea = 0, ep = 0, er = 0, ws = 0;
    for (let i = 0; i < 120; i++) { T.step(dt, {}); ea = Math.max(ea, T.axisErr()); ep = Math.max(ep, T.camEye()) }
    for (let i = 0; i < 120; i++) { T.step(dt, {vx: 2, vz: -2, yawRate: Math.sin(i * .1) * 2, pitchRate: Math.cos(i * .07)}); ea = Math.max(ea, T.axisErr()); ep = Math.max(ep, T.camEye()); er = Math.max(er, Math.abs(T.off().or)); ws = Math.max(ws, Math.abs(1 - T.U().ws)) }
    return {ea, ep, er, ws} }, DT);
  ok('09 visée immobile : axe caméra = axe du tir', r.ea < 1e-6, `écart ${r.ea.toExponential(1)} rad`);
  ok('10 visée en marchant : axe exact, sans parallaxe ni distorsion', r.ea < 1e-6 && r.ep < 1e-9 && r.ws === 0, `axe ${r.ea.toExponential(1)} rad, œil ${r.ep.toExponential(1)} m, roulis conservé ${(r.er * 57.3).toFixed(2)}°`);
  r = await E(dt => { const run = k => { T.init({adsK: k, ads: 1}); let m = 0; for (let i = 0; i < 120; i++) { T.step(dt, {vz: -2, yawRate: Math.sin(i * .1) * 2}); m = Math.max(m, Math.abs(T.off().or)) } return m }; return {a: run(0), b: run(100)} }, DT);
  ok('10 réglage « mouvement en visée » efficace', r.b > r.a * 2, `roulis ${(r.a * 57.3).toFixed(2)}° → ${(r.b * 57.3).toFixed(2)}°`);

  // 11-14. tir : recul RCL identique quels que soient les réglages, réticule = trajectoire
  const fireRun = async (o, ads, comp) => E(([dt, o, ads, comp]) => {
    const A = window.__paf, G = A.G, PL = T.init(Object.assign({ads}, o)); PL.weapons[PL.wi] = A.mkW('ar'); const W = A.cw(PL), d = A.WD.ar; W.ammo = 999; A.RCL.reset();
    let next = G.t, n = 0, tr = [], xe = 0, ae = 0;
    for (let i = 0; i < 150; i++) {
      if (n < 20 && G.t >= next) { W.cool = 0; W.bl = 0; A.tryFire(PL); n++; next = G.t + 60 / d.rpm }
      PL.pitch -= comp; if (A.RCL.on()) A.RCL.update(PL, W, d, dt, 0, comp);
      T.step(dt, {vx: ads ? 0 : 1.5, vz: ads ? 0 : -3});
      tr.push(+PL.pitch.toFixed(9)); xe = Math.max(xe, T.xhErr()); if (ads) ae = Math.max(ae, T.axisErr());
    }
    return {tr: tr.join(','), xe, ae} }, [DT, o, ads, comp]);
  const OFF = {bcam: 0}, DEF = {}, MAX = {bcam: 100, fx: 100, dist: 100, grain: 100, adsK: 100};
  const h0 = await fireRun(OFF, 0, 0), h1 = await fireRun(DEF, 0, 0), h2 = await fireRun(MAX, 0, 0);
  ok('11 tir hanche : recul RCL identique (coupée / défaut / max)', h0.tr === h1.tr && h1.tr === h2.tr, 'la caméra ne touche jamais la visée');
  ok('11 tir hanche : réticule = point réellement visé', Math.max(h0.xe, h1.xe, h2.xe) < .7, `écart max ${Math.max(h0.xe, h1.xe, h2.xe).toFixed(2)} px (parallaxe du torse et objectif compris)`);
  const a0 = await fireRun(OFF, 1, 0), a2 = await fireRun(MAX, 1, 0);
  ok('12 tir en visée : axe caméra = axe du tir pendant la rafale', a2.ae < 1e-6 && a0.ae < 1e-6, `écart ${a2.ae.toExponential(1)} rad`);
  ok('13 rafale : pas de double recul (trajectoire identique)', a0.tr === a2.tr);
  const c0 = await fireRun(OFF, 1, .0012), c2 = await fireRun(MAX, 1, .0012);
  ok('14 compensation au doigt : trajectoire identique', c0.tr === c2.tr);

  // 15. entrée / sortie de visée : continue, et nulle (tangage/lacet/position/objectif) dès 87 %
  r = await E(dt => { T.init({bcam: 100, fx: 100, breath: true}); for (let i = 0; i < 60; i++) T.step(dt, {vz: -4, yawRate: 1.5});
    let jump = 0, prev = T.off(), z = 0;
    const go = a => { T.step(dt, {vz: -4, yawRate: 1.5, ads: a}); const o = T.off(); jump = Math.max(jump, Math.abs(o.op - prev.op), Math.abs(o.oyw - prev.oyw), Math.abs(o.or - prev.or)); prev = o; if (a >= .87) z = Math.max(z, Math.abs(o.op), Math.abs(o.oyw), Math.abs(o.ox), Math.abs(o.oy), Math.abs(o.oz), Math.abs(1 - T.U().ws)) };
    for (let i = 0; i <= 15; i++) go(i / 15); for (let i = 0; i < 20; i++) go(1); for (let i = 15; i >= 0; i--) go(i / 15);
    return {jump, z} }, DT);
  ok('15 entrée/sortie de visée : transition continue', r.jump < .008, `saut max ${(r.jump * 57.3).toFixed(3)}°/image`);
  ok('15 visée ≥ 87 % : tangage/lacet/position/objectif nuls', r.z === 0);

  // 16. réglages à 0 % : réellement désactivés
  r = await E(dt => { const mv = o => { T.init(o); let m = 0; for (let i = 0; i < 150; i++) { T.step(dt, {vz: -5, yawRate: Math.sin(i * .08) * 3}); m = Math.max(m, T.mag(T.offR())) } return {m, U: T.U(), wide: window.__paf.CAMF.wide} };
    return {all: mv({bcam: 0, breath: true, mblur: true}), body: mv({fx: 0}), dist: mv({dist: 0}), grain: mv({grain: 0})} }, DT);
  ok('16 intensité bodycam 0 % : caméra et rendu d\'origine', r.all.m === 0 && r.all.U.ws === 1 && r.all.U.vg === 0 && r.all.U.gr === 0 && r.all.U.bc === 0 && r.all.U.ca === 0 && r.all.U.ae === 1 && r.all.U.mb === 0, JSON.stringify(r.all.U));
  ok('16 mouvement corporel 0 % : aucun mouvement (poste et optique conservés)', r.body.m === 0 && r.body.U.ws < 1, `résidu ${r.body.m}`);
  ok('16 distorsion 0 % / grain 0 % : effets coupés', r.dist.U.ws === 1 && r.dist.wide === 1 && r.grain.U.gr === 0);

  // 17. intensité croissante
  r = await E(dt => { const out = []; for (const fx of [25, 50, 75, 100]) { T.init({fx, breath: true}); let m = 0;
      for (let i = 0; i < 150; i++) { T.step(dt, {vz: -5, yawRate: Math.sin(i * .08) * 3}); const o = T.offR(); m = Math.max(m, Math.abs(o.op) + Math.abs(o.oyw) + Math.abs(o.or) + Math.abs(o.oy)) } out.push(m) }
    return out }, DT);
  ok('17 mouvement corporel : croissant 25→100 %', r.every((v, i) => i === 0 || v > r[i - 1]), r.map(v => v.toFixed(4)).join(' < '));

  // 18. pas de dérive : 3 minutes de mouvements aléatoires (sauts, sprint, visée) puis immobile
  r = await E(dt => { const PL = T.init({bcam: 100, fx: 100}); let s = 1;
    const rn = () => (s = (s * 16807) % 2147483647) / 2147483647 - .5;
    for (let i = 0; i < 10800; i++) { const air = i % 400 > 380; T.step(dt, {vx: rn() * 8, vz: rn() * 8, vy: air ? -6 : 0, ground: !air, yawRate: rn() * 6, pitchRate: rn() * 2, sprint: i % 300 > 200, ads: i % 900 > 800 ? 1 : 0}) }
    PL.pitch = 0;
    for (let i = 0; i < 240; i++) T.step(dt, {vx: 0, vz: 0, ground: true, ads: 0}); const C = window.__paf.CAMF;
    return {o: T.mag(T.offR()), g: Math.max(Math.abs(C.gx), Math.abs(C.gy), Math.abs(C.gr)), e: T.axisErr()} }, DT);
  ok('18 aucune dérive après 3 min de mouvement', r.o < 3e-4 && r.g < 3e-4 && r.e < 3e-4, `corps ${r.o.toExponential(1)}, arme ${r.g.toExponential(1)}, axe ${r.e.toExponential(1)} rad`);

  // 19. secousse continue, nulle sur l'axe en visée
  r = await E(dt => { const A = window.__paf, G = A.G; T.init(); let mx = 0, j = 0, prev = 0, ae = 0;
    for (let i = 0; i < 30; i++) T.step(dt, {});
    const base = A.camera.rotation.x;
    G.shake = 1; for (let i = 0; i < 30; i++) { T.step(dt, {}); const v = A.camera.rotation.x - base; mx = Math.max(mx, Math.abs(v)); if (i) j = Math.max(j, Math.abs(v - prev)); prev = v }
    T.init({ads: 1}); G.shake = 1; for (let i = 0; i < 30; i++) { T.step(dt, {}); ae = Math.max(ae, T.axisErr()) }
    return {mx, j, ae} }, DT);
  ok('19 secousse : bornée et continue', r.mx < .15 && r.j < r.mx * .7, `max ${(r.mx * 57.3).toFixed(2)}°, saut/image ${(r.j * 57.3).toFixed(2)}°`);
  ok('19 pas de double secousse en visée (axe exact)', r.ae < 1e-6);

  // 20. indépendance aux FPS (30/60/120) : marche, virage, freinage
  r = await E(() => { const run = fps => { T.init({breath: true}); const dt = 1 / fps, n = Math.round(1.6 * fps), out = [];
      for (let i = 0; i < n; i++) { const t = i / fps; T.step(dt, {vz: t < 1 - 1e-9 ? -5 : 0, yawRate: t < .8 - 1e-9 ? 2 : 0}); if (i + 1 === Math.round(.7 * fps) || i + 1 === Math.round(1.3 * fps)) out.push(T.off()) } return out };
    const a = run(30), b = run(60), c = run(120); const d = (x, y) => Math.max(...x.map((o, i) => Math.max(Math.abs(o.or - y[i].or), Math.abs(o.op - y[i].op), Math.abs(o.oy - y[i].oy) / 2)));
    return {ab: d(a, b), bc: d(b, c)} });
  ok('20 indépendant des FPS (30/60/120)', r.ab < .004 && r.bc < .003, `écart 30↔60 ${r.ab.toExponential(1)}, 60↔120 ${r.bc.toExponential(1)}`);

  // 21. exposition : adaptation lente sous un toit, plus rapide en sortant
  r = await E(dt => { const C = window.__paf.CAMF; T.init(); T.step(dt, {}); C.cov = 1; C.covT = 99; let t1 = -1;
    for (let i = 0; i < 300; i++) { T.step(dt, {}); C.covT = 99; if (t1 < 0 && C.ae > 1 + .35 * .75 * .63) t1 = i * dt }
    const hi = C.ae; C.cov = 0; let t2 = -1; for (let i = 0; i < 300; i++) { T.step(dt, {}); C.covT = 99; if (t2 < 0 && C.ae < 1 + (hi - 1) * .37) t2 = i * dt }
    return {hi, t1, t2} }, DT);
  ok('21 exposition : adaptation progressive (dessous / dehors)', r.hi > 1.2 && r.t1 > .7 && r.t2 > .3 && r.t2 < r.t1, `gain ×${r.hi.toFixed(2)}, adaptation ${r.t1.toFixed(1)} s en entrant / ${r.t2.toFixed(1)} s en sortant`);

  // 22. profils : Performance coupe les effets coûteux ; coupure automatique si FPS bas
  r = await E(dt => { T.init({prof: 'perf', mblur: true}); let mb = 0; for (let i = 0; i < 60; i++) { T.step(dt, {yawRate: 6}); mb = Math.max(mb, T.U().mb) }
    const perf = T.U(); T.init({mblur: true}); let mb2 = 0; for (let i = 0; i < 60; i++) { T.step(dt, {yawRate: 6}); mb2 = Math.max(mb2, T.U().mb) }
    const real = T.U(); window.__paf.CAMF.lowFx = true; T.step(dt, {yawRate: 6}); const low = T.U(); return {perf, mb, mb2, real, low} }, DT);
  ok('22 profil Performance : aberration et flou coupés', r.perf.ca === 0 && r.mb === 0);
  ok('22 profil Réaliste : aberration + flou en rotation rapide', r.real.ca > 0 && r.mb2 > 0, `flou ${r.mb2.toFixed(4)} UV`);
  ok('22 FPS bas : coupure automatique des effets coûteux', r.low.ca === 0 && r.low.mb === 0);

  // 23. coût CPU mesuré (machine de test, pas un téléphone)
  r = await E(() => { T.init({breath: true, mblur: true}); const t0 = performance.now(); for (let i = 0; i < 20000; i++) T.step(1 / 60, {vz: -5, yawRate: 2}); return (performance.now() - t0) / 20000 * 1000 });
  ok('23 coût updCamera+CAMF mesuré', r < 60, `${r.toFixed(1)} µs/image sur la machine de test (headless, CPU)`);

  // 24. rendu réel : shader compilé, effets actifs
  await E(() => { const A = window.__paf; T.init({mblur: true}); A.G.state = 'play'; A.CAMF.lt = -1 });
  await pg.waitForTimeout(1000);
  r = await E(() => T.U());
  ok('24 rendu : effets bodycam actifs en jeu', r.ws < .9 && r.gr > 0 && r.vg > 0 && r.bc > 0, JSON.stringify(r));
  if (SHOTS) await pg.screenshot({path: path.join(SHOTS, 'cam_arcade.png')});
  ok('24 shader post-traitement compilé sans erreur', glErr.length === 0, glErr.join(' | '));

  // 25-26. menu sans effet résiduel ; persistance des réglages (panneau Réglages puis rechargement)
  await pg.reload(); await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  r = await E(() => { const U = window.__paf.POST.mat.uniforms; return {ws: U.ws.value, gr: U.gr.value} });
  ok('25 menu : rendu sans effet bodycam', r.ws === 1 && r.gr === 0);
  await E(() => { document.querySelector('[data-nav="pSet"]').click() });
  await pg.waitForTimeout(300);
  await E(() => { const set = (id, v) => { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event('input')) };
    set('sBcam', 90); set('sCam', 40); set('sDist', 25); set('sGrain', 70); set('sAdsK', 10);
    const P = window.__paf.P(); if (P.set.breath) document.getElementById('tBreath').click(); if (!P.set.mblur) document.getElementById('tMblur').click() });
  await pg.reload(); await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  r = await E(() => { const s = window.__paf.P().set; return {b: s.bcam, c: s.camfx, d: s.dist, g: s.grain, a: s.adsK, br: s.breath, mb: s.mblur} });
  ok('26 réglages conservés après redémarrage', r.b === 90 && r.c === 40 && r.d === 25 && r.g === 70 && r.a === 10 && r.br === false && r.mb === true, JSON.stringify(r));
  await E(() => { document.querySelector('[data-nav="pSet"]').click() });
  await pg.waitForTimeout(200);
  await E(() => { document.querySelector('#setBprof [data-b="perf"]').click() });
  r = await E(() => { const s = window.__paf.P().set; return {p: s.bprof, g: s.grain, mb: s.mblur} });
  ok('26 profil Performance appliqué et sauvegardé', r.p === 'perf' && r.g === 0 && r.mb === false, JSON.stringify(r));
  await E(() => { const s = window.__paf.P().set; Object.assign(s, {bcam: 75, camfx: 65, dist: 60, grain: 40, adsK: 30, bprof: 'real', breath: true, mblur: false}) });

  // 27. Hardcore : caméra et rendu d'origine ; Zombies : profil Horror dédié (Phase 6)
  for (const [mode, hc, nm] of [['zomb', false, 'Zombies'], ['tdm', true, 'Hardcore']]) {
    await start(mode, hc);
    r = await E(() => { const A = window.__paf; T.init({bcam: 100, fx: 100, breath: true}); const lt = A.CAMF.lt;
      for (let i = 0; i < 60; i++) T.step(1 / 60, {vz: -5, yawRate: 2});
      return {lt0: lt, lt: A.CAMF.lt, tr: document.getElementById('xh').style.transform || '', U: T.U()} });
    if (mode === 'zomb') // Phase 6 : profil « Bodycam Horror » propre aux zombies (ZCAM), CAMF Arcade inactif, réticule projeté (test zomb6.js)
      ok(`27 ${nm} : caméra Horror ZCAM (CAMF inactif)`, r.lt === r.lt0 && r.U.ws < 1 && r.U.ws > .6 && r.U.bc === 0 && r.U.ca === 0 && r.U.vg === 0, JSON.stringify(r.U));
    else ok(`27 ${nm} : caméra et rendu d'origine (CAMF inactif)`, r.lt === r.lt0 && r.tr === '' && r.U.ws === 1 && r.U.gr === 0 && r.U.bc === 0 && r.U.ca === 0 && r.U.ae === 1 && r.U.vg === 0, JSON.stringify(r.U));
    if (SHOTS) { await E(() => { window.__paf.G.state = 'play' }); await pg.waitForTimeout(500); await pg.screenshot({path: path.join(SHOTS, 'cam_' + nm + '.png')}) }
  }
  ok('28 aucune erreur page', errs.length === 0, errs.join(' | '));

  console.log(res.join('\n'));
  console.log(fail ? `\n${fail} ÉCHEC(S)` : '\nOK : caméra bodycam conforme');
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
