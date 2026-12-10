// Test des animations et sensations (Phase 4) : rechargements par catégorie (vide / chargeur entamé),
// changement d'arme, inspection, sprint / saut / réception / arrêt brusque, transition de visée, rafale
// (absence de double recul), douilles, flash, impacts par matière, réactions des ennemis, modes de jeu.
// La boucle du jeu est mise en pause (G.state='test') et le temps avance à 60 images/s : résultats reproductibles.
// Usage : node tests/anim.js [--shots]   (captures dans tests/out-anim/)
// Une simulation sur ordinateur ne remplace pas un essai sur téléphone.
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), OUT = path.join(__dirname, 'out-anim'), SHOTS = process.argv.includes('--shots');
const TYPES = {'.html':'text/html','.js':'application/javascript','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.mp3':'audio/mpeg','.txt':'text/plain'};
const srv = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
});
let fails = 0;
const ok = (c, m, x) => { console.log((c ? '  ok  ' : '  ÉCHEC ') + m + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };
// catégorie attendue par arme
const CATS = {ar: 'rifle', ak: 'rifle', rak: 'rifle', m4: 'rifle', sten: 'smg', smgb: 'smg', scorp: 'smg', m60: 'lmg', pi: 'pistol', de: 'pistol',
  det: 'revolver', webley: 'revolver', dbs: 'dbs', lee: 'bolt', sn: 'bolt', hunt: 'lever'};

// code exécuté dans la page
const LIB = () => {
  const A = window.__paf, G = A.G;
  window.T4 = {
    A, G,
    equip(id, att, id2) { const PL = A.PL(); PL.hp = PL.maxHp = 1e6; PL.prot = 1e9; G.ents.forEach(e => { if (e !== PL) { e.pos.set(500, 0, 500); e.hp = e.maxHp = 1e6; } });
      PL.weapons = [A.mkW(id, att || null)]; if (id2) PL.weapons.push(A.mkW(id2)); PL.wi = 0; PL.adsT = 0; PL.ads = false; PL.swT = 0; PL.vel.set(0, 0, 0); PL.pitch = 0;
      A.IN.keys = {}; A.IN.mouseFire = false; A.IN.fireIds.clear(); A.setViewWeapon(); },
    step(n, f) { for (let i = 0; i < n; i++) { A.upd(1 / 60); if (A.PL().alive) A.updVM(1 / 60); A.updShells(1 / 60); if (f) f(i); } },
    shellsOn() { return A.shells.filter(m => m.visible).length; },
  };
};

async function page(b, mode, hc) {
  const pg = await b.newPage({viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true}); pg.setDefaultTimeout(120000); // rendu logiciel lent en CI (MSAA mobile)
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:' + srv.address().port + '/index.html');
  await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  await pg.evaluate(([m, hc]) => { const A = window.__paf, P = A.P(); P.mode = m; P.hc = hc; P.map = 'entrepot'; P.set.gfx = 'real'; A.startMatch(); }, [mode, hc]);
  await pg.waitForFunction(() => window.__paf.G.state === 'play', null, {timeout: 60000});
  // modèles importés chargés avant les mesures
  await pg.evaluate(async ids => { for (const id of ids) await window.__paf.xmLoadW(id); }, Object.keys(CATS).filter(k => k !== 'sg'));
  await pg.evaluate(LIB); await pg.evaluate(() => { window.T4.G.state = 'test'; });
  return {pg, errs};
}

(async () => {
  await new Promise(okk => srv.listen(0, okk));
  if (SHOTS) fs.mkdirSync(OUT, {recursive: true});
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing', '--autoplay-policy=no-user-gesture-required']});
  const allErr = [];
  const {pg, errs} = await page(b, 'tdm', false);

  console.log('== Catégories d\'animation');
  const cats = await pg.evaluate(ids => Object.fromEntries(ids.map(id => [id, window.__paf.WD[id] ? window.__paf.wan(id).cat : null])), Object.keys(CATS));
  for (const [id, c] of Object.entries(CATS)) ok(cats[id] === c, `${id} → ${c}`, cats[id]);

  console.log('== Rechargements (durée de jeu inchangée, étapes visibles, vide / chargeur entamé)');
  for (const id of Object.keys(CATS)) {
    for (const empty of [true, false]) {
      const r = await pg.evaluate(([id, empty]) => {
        const {A, G, equip, step} = window.T4; if (!A.WD[id]) return null; equip(id);
        const PL = A.PL(), w = A.cw(PL), d = A.WD[id]; w.ammo = empty ? 0 : Math.max(1, Math.floor(d.mag / 2)); w.res = 999;
        const sh0 = A.shells.filter(m => m.visible).length; A.startReload(PL); const T = w.rmax, U = A.vm.gun.userData;
        let t = 0, done = -1, magMax = 0, lhMax = 0, rhMax = 0, rot = 0, tops = 0, ports = 0, cyl = 0, pumped = 0, shellsUp = 0, prevVis = sh0, hidden = 0, nan = false;
        step(Math.ceil(T * 60) + 30, () => { t += 1 / 60;
          if (done < 0 && w.reload <= 0) done = t;
          const g = A.vm.gun; if (!isFinite(g.position.x + g.position.y + g.rotation.z)) nan = true;
          if (U.mag && U.magP) { magMax = Math.max(magMax, U.mag.position.distanceTo(U.magP)); if (!U.mag.visible) hidden++; }
          if (U.lh) lhMax = Math.max(lhMax, U.lh.position.distanceTo(U.lhP));
          if (U.rh && U.rhP) rhMax = Math.max(rhMax, U.rh.position.distanceTo(U.rhP));
          rot = Math.max(rot, Math.abs(A.vm.o.rz) + Math.abs(A.vm.o.rx));
          const tg = A.vm.rr.tgt; if (A.vm.rr.hb > .5) { if (tg === 'top') tops++; if (tg === 'port') ports++; if (tg === 'cyl') cyl++; }
          if (A.vm.pump > .9) pumped++;
          const v = A.shells.filter(m => m.visible).length; if (v > prevVis) shellsUp += v - prevVis; prevVis = v; });
        return {T: +T.toFixed(3), rel: d.rel, done: +done.toFixed(3), full: w.ammo === d.mag || w.res === 0, magMax: +magMax.toFixed(3), hidden, lhMax: +lhMax.toFixed(3), rhMax: +rhMax.toFixed(3), rot: +rot.toFixed(2), tops, ports, cyl, pumped, shellsUp, nan,
          back: +(A.vm.gun.position.distanceTo(new THREE.Vector3(...(A.vm.gun.userData.hip || [.135, -.118, -.47])))).toFixed(3)};
      }, [id, empty]);
      if (!r) continue;
      const tag = `${id} (${CATS[id]}) ${empty ? 'vide' : 'entamé'}`;
      ok(Math.abs(r.done - r.T) < .03 && (Math.abs(r.T - r.rel) < .001 || Math.abs(r.T - r.rel * .75) < .001) && r.full, tag + ' : durée de rechargement inchangée, munitions rechargées', {T: r.T, fin: r.done});
      ok(!r.nan && r.lhMax > .04 && r.rot > .15, tag + ' : main gauche et arme animées', {main: r.lhMax, rot: r.rot});
      const c = CATS[id];
      if (['rifle', 'smg', 'pistol'].includes(c) && r.magMax > 0) ok(r.magMax > .2 && r.hidden > 0, tag + ' : chargeur retiré puis remis', {mag: r.magMax});
      if (['rifle', 'smg', 'pistol'].includes(c)) ok(empty ? r.tops > 2 : r.tops === 0, tag + (empty ? ' : armement (levier / arrêtoir) quand le chargeur est vide' : ' : pas d\'armement inutile'), r.tops);
      if (c === 'revolver') ok(r.shellsUp >= 1 && r.cyl > 10, tag + ' : barillet ouvert, douilles vidées', {douilles: r.shellsUp, cyl: r.cyl});
      if (c === 'dbs') ok(r.shellsUp >= 1 && r.ports > 5, tag + ' : canons basculés, étuis éjectés', {douilles: r.shellsUp});
      if (c === 'shotgun') ok(r.ports > 10 && (empty ? r.pumped > 0 : r.pumped === 0), tag + ' : cartouches glissées une à une' + (empty ? ', pompe armée' : ', sans pompe'), {port: r.ports, pompe: r.pumped});
      if (c === 'bolt' || c === 'lever') ok(r.rhMax > .02, tag + ' : main droite sur la culasse / le levier', r.rhMax);
      ok(r.back < .03, tag + ' : retour à la position de tir', r.back);
    }
  }

  console.log('== Tir : flash, douilles, culasse, pompe (personnalité par catégorie)');
  const fire = await pg.evaluate(() => {
    const {A, equip, step} = window.T4, out = {};
    for (const id of ['ar', 'sten', 'pi', 'det', 'dbs', 'lee', 'hunt', 'm60']) {
      if (!A.WD[id]) continue; equip(id); const PL = A.PL(), w = A.cw(PL); w.ammo = 5; step(5);
      const v0 = window.T4.shellsOn(); w.cool = 0; const fired = A.tryFire(PL); const flS = A.vm.flS, flP = A.vm.flP, now = window.T4.shellsOn() - v0;
      let later = 0, maxV = now; step(60, () => { maxV = Math.max(maxV, window.T4.shellsOn() - v0); });
      later = maxV; out[id] = {fired, flS: +flS.toFixed(3), flP: +flP.toFixed(2), now, later, why: fired ? '' : JSON.stringify({sw: PL.swT, so: PL.sprintOut, t: A.G.t, rl: w.reload, cool: w.cool, mel: A.vm.mel})};
    }
    equip('ar', {optic: 'base', muzzle: 'supp'}); { const PL = A.PL(), w = A.cw(PL); w.ammo = 5; step(3); w.cool = 0; A.tryFire(PL); out.supp = {flS: A.vm.flS, flP: A.vm.flP}; }
    return out;
  });
  ok(fire.ar && fire.ar.now === 1, 'fusil : douille éjectée au tir', fire.ar);
  ok(fire.pi && fire.pi.now === 1 && fire.pi.flS < fire.ar.flS, 'pistolet : petite douille, flash plus petit', fire.pi);
  ok(fire.det && fire.det.now === 0 && fire.det.later === 0, 'revolver : aucune douille au tir (restent dans le barillet)', fire.det);
  ok(fire.dbs && fire.dbs.flS > fire.ar.flS, 'canon scié : gros flash', fire.dbs);
  ok(fire.dbs && fire.dbs.now === 0 && fire.dbs.later === 0, 'canon scié : étuis éjectés seulement au rechargement', fire.dbs);
  ok(fire.lee && fire.lee.now === 0 && fire.lee.later === 1, 'verrou : douille éjectée au cycle de culasse', fire.lee);
  ok(fire.hunt && fire.hunt.now === 0 && fire.hunt.later === 1, 'levier : douille éjectée au cycle du levier', fire.hunt);
  ok(fire.m60 && fire.m60.flP > fire.sten.flP, 'mitrailleuse : flammes latérales plus marquées que la mitraillette', [fire.m60, fire.sten]);
  ok(fire.supp && fire.supp.flP === 0 && fire.supp.flS < .1, 'silencieux : flash quasi nul', fire.supp);

  console.log('== Rafale : recul de visée appliqué une seule fois (RCL), arme revenue au repos');
  const burst = await pg.evaluate(() => {
    const {A, G, equip} = window.T4, run = anim => {
      equip('ar'); const PL = A.PL(), w = A.cw(PL), d = A.WD.ar; w.ammo = 30; PL.adsT = 1; PL.ads = true; A.IN.mouseFire = true; A.RCL.reset(); PL.pitch = 0; PL.yaw = 0;
      const st = n => { for (let i = 0; i < n; i++) { A.upd(1 / 60); if (anim) A.updVM(1 / 60); A.updShells(1 / 60); } };
      st(30); const p0 = PL.pitch, tr = [];
      for (let i = 0; i < 12; i++) { w.cool = 0; A.tryFire(PL); st(Math.round(60 * 60 / d.rpm)); tr.push(PL.pitch - p0); }
      A.IN.mouseFire = false; st(60); tr.push(PL.pitch - p0); return tr;
    };
    const a = run(false), b2 = run(true); let diff = 0; for (let i = 0; i < a.length; i++) diff = Math.max(diff, Math.abs(a[i] - b2[i]));
    window.T4.step(120); return {diff, climb: b2[11], rp: A.vm.rp, rv: A.vm.rv};
  });
  ok(burst.diff < 1e-6 && burst.climb > .01, 'visée identique avec et sans animation de l\'arme (aucun double recul, RCL seul)', {ecart: burst.diff, montee: +burst.climb.toFixed(4)});
  ok(Math.abs(burst.rp) < .02 && Math.abs(burst.rv) < .1, 'ressort visuel revenu au repos', {rp: burst.rp});

  console.log('== Changement d\'arme : rangement puis sortie, contrôle rendu à la fin');
  const sw = await pg.evaluate(() => {
    const {A, equip, step} = window.T4; equip('ar', null, 'pi'); step(10); const PL = A.PL(), og = A.vm.gun; A.swapW(PL, 1); const ng = A.vm.gun, D = PL.swT;
    const seq = []; let n = 0; step(Math.ceil(D * 60) + 4, () => { seq.push(A.vm.root.children[0] === og ? 'o' : A.vm.root.children[0] === ng ? 'n' : '?'); n++; });
    const w = A.cw(PL); w.ammo = 5; w.cool = 0; const fired = A.tryFire(PL);
    return {D, seq: seq.join(''), fired, old: A.vm.old, wi: PL.wi};
  });
  const firstN = sw.seq.indexOf('n');
  ok(sw.seq.startsWith('o') && firstN > 2 && !sw.seq.slice(firstN).includes('o') && !sw.seq.includes('?'), 'ancienne arme rangée puis nouvelle sortie', sw.seq);
  ok(sw.fired && sw.old === null && sw.wi === 1, 'tir possible dès la fin du changement (durée de jeu inchangée)', {D: sw.D});

  console.log('== Inspection : facultative, interrompue par la visée');
  const insp = await pg.evaluate(() => {
    const {A, equip, step} = window.T4; equip('ar'); step(10); const PL = A.PL(); A.inspectW(); step(45); const on = A.vm.insp > 0, ry = Math.abs(A.vm.o.ry);
    PL.ads = true; step(2); const off = A.vm.insp === 0; PL.ads = false; step(30);
    equip('pi'); step(5); A.inspectW(); let mx = 0; step(150, () => { mx = Math.max(mx, Math.abs(A.vm.o.ry)); });
    return {on, ry, off, piRy: mx};
  });
  ok(insp.on && insp.ry > .1 && insp.off, 'inspection jouée puis annulée en visée', insp);
  ok(insp.piRy > .6, 'pistolet : inspection propre (rotation plus ample)', insp.piRy);

  console.log('== Mouvements : sprint, saut, réception, arrêt brusque (amplitudes bornées)');
  const mv = await pg.evaluate(() => {
    const {A, equip, step} = window.T4; equip('ar'); step(20); const PL = A.PL(), K = A.IN.keys; let mx = 0, my = 0, mz = 0, nan = false;
    const track = () => { const v = A.vm; mx = Math.max(mx, Math.abs(v.ix)); my = Math.max(my, Math.abs(v.iy)); mz = Math.max(mz, Math.abs(v.iz)); if (!isFinite(v.ix + v.iy + v.iz)) nan = true; };
    K.KeyW = true; K.ShiftLeft = true; step(60, track); const spr = A.vm.spr; K.KeyW = false; K.ShiftLeft = false; let stopZ = 0; step(20, () => { track(); stopZ = Math.max(stopZ, A.vm.iz); });
    step(60, track); A.IN.jumpQ = true; let air = 0, land = 0; step(90, () => { track(); air = Math.max(air, A.vm.air); land = Math.min(land, A.vm.iy); });
    step(90); return {spr, stopZ, air, land, mx, my, mz, nan, rest: Math.abs(A.vm.ix) + Math.abs(A.vm.iy) + Math.abs(A.vm.iz)};
  });
  ok(mv.spr > .9, 'sprint : pose de course', mv.spr);
  ok(mv.stopZ > .001, 'arrêt brusque : l\'arme part vers l\'avant puis revient', mv.stopZ);
  ok(mv.air > .5 && mv.land < -.002, 'saut puis réception : l\'arme flotte puis s\'enfonce', {air: mv.air, reception: mv.land});
  ok(!mv.nan && mv.mx < .031 && mv.my < .031 && mv.mz < .031 && mv.rest < .002, 'amplitudes bornées (≤ 3 cm) et retour au repos', mv);

  console.log('== Transition de visée : continue, et centre optique sur l\'axe en visée complète');
  const ads = await pg.evaluate(() => {
    const {A, equip, step} = window.T4; const out = {};
    for (const [id, o] of [['ar', 'rds'], ['ak', 'base'], ['pi', 'base'], ['m4', 'holo']]) {
      equip(id, {optic: o}); step(20); const PL = A.PL(), g = A.vm.gun; let jump = 0, prev = g.position.clone();
      PL.ads = true; step(40, () => { jump = Math.max(jump, g.position.distanceTo(prev)); prev.copy(g.position); });
      step(20); g.updateMatrixWorld(true); A.vmCam.updateMatrixWorld(true); const p = g.localToWorld(g.userData.sR.clone()).project(A.vmCam);
      const px = [p.x * 422, p.y * 195]; PL.ads = false; let jump2 = 0; prev.copy(g.position); step(40, () => { jump2 = Math.max(jump2, g.position.distanceTo(prev)); prev.copy(g.position); });
      out[id + '+' + o] = {off: +Math.hypot(...px).toFixed(2), jump: +jump.toFixed(4), jump2: +jump2.toFixed(4)};
    }
    return out;
  });
  for (const [k, v] of Object.entries(ads)) {
    ok(v.off < 1.5, k + ' : centre optique au centre de l\'écran après la transition', v.off);
    ok(v.jump < .05 && v.jump2 < .05, k + ' : entrée / sortie de visée sans saut', v);
  }

  console.log('== Impacts par matière et réactions des ennemis');
  const imp = await pg.evaluate(() => {
    const {A, G} = window.T4, V = THREE.Vector3, out = {};
    for (const [k, box] of [['conc', null], ['metal', {type: 'cont', min: new V(0, 0, 0)}], ['wood', {type: 'crate', min: new V(0, 0, 0)}], ['glass', {type: 'car', min: new V(0, -2, 0)}]]) {
      out[k] = A.IMP.mat({box, n: new V(1, 0, 0)}, new V(0, 0, 0));
    }
    out.ground = A.IMP.mat({box: null, n: new V(0, 1, 0)}, new V(0, 0, 0));
    return out;
  });
  ok(imp.conc === 'conc' && imp.metal === 'metal' && imp.wood === 'wood' && imp.glass === 'glass' && imp.ground === 'ground', 'matières reconnues (béton, métal, bois, verre, sol)', imp);
  const react = await pg.evaluate(() => {
    const {A, G, equip, step} = window.T4; equip('ar'); const PL = A.PL(), bot = G.ents.find(e => e.isBot && A.isEnemy(PL, e));
    bot.pos.set(PL.pos.x, PL.pos.y, PL.pos.z - 6); bot.yaw = 0; bot.vel.set(0, 0, 0); step(2);
    const dir = new THREE.Vector3(0, 0, -1); A.IMP.flesh(bot, bot.pos.clone(), dir, 30, false, false); let lean = 0; step(10, () => { lean = Math.max(lean, Math.abs(bot.model.g.rotation.x)); });
    step(30); const rest = Math.abs(bot.model.g.rotation.x) + Math.abs(bot.model.g.rotation.z);
    bot.hp = 1; bot.prot = 0; A.damage(bot, 50, PL, false, 'ar'); const kind = bot.dk; let ang = 0; step(60, () => { ang = Math.max(ang, Math.abs(bot.model.g.rotation.x), Math.abs(bot.model.g.rotation.z)); });
    return {lean, rest, kind, ang, order: bot.model.g.rotation.order};
  });
  ok(react.lean > .05 && react.rest < .01, 'ennemi touché : recul du buste puis retour', react);
  ok(['back', 'fwd', 'side', 'knees'].includes(react.kind) && react.ang > 1.3 && react.order === 'YXZ', 'mort : chute orientée selon le tir (repère du corps)', react);


  console.log('== Qualité basse : effets réduits');
  const lite = await pg.evaluate(() => {
    const {A, G, equip, step} = window.T4, V = THREE.Vector3, P = A.P(), q0 = P.set.q, cnt = () => A.parts.filter(m => m.visible).length, res = {};
    for (const q of [2, 0]) { P.set.q = q; step(120); const c0 = cnt(); for (let i = 0; i < 6; i++) A.IMP.hit({box: {type: 'cont', min: new V(0, 0, 0)}, n: new V(1, 0, 0)}, new V(0, 1, 0), false); res['imp' + q] = cnt() - c0;
      equip('m60'); const PL = A.PL(), w = A.cw(PL); w.ammo = 99; A.IN.mouseFire = true; for (let i = 0; i < 14; i++) { w.cool = 0; A.tryFire(PL); step(5); } A.IN.mouseFire = false; step(60); const c1 = cnt(); step(30); res['heat' + q] = A.vm.heat; res['wisp' + q] = cnt(); }
    P.set.q = q0; return res;
  });
  ok(lite.imp0 < lite.imp2 && lite.imp0 > 0, 'impacts : particules réduites en qualité basse', lite);
  if (SHOTS) {
    await pg.evaluate(() => { window.T4.G.state = 'play'; });
    for (const [id, em, f] of [['ar', 1, .3], ['ar', 1, .85], ['pi', 1, .4], ['det', 0, .3], ['det', 0, .6], ['dbs', 0, .3], ['lee', 0, .1], ['m60', 0, .2]]) {
      await pg.evaluate(([id, em, f]) => { const {A, G, equip, step} = window.T4; G.state = 'test'; equip(id); const PL = A.PL(), w = A.cw(PL); w.ammo = em ? 0 : 1; w.res = 99; A.startReload(PL); step(Math.round(w.rmax * f * 60)); }, [id, em, f]);
      await pg.waitForTimeout(150); await pg.screenshot({path: path.join(OUT, `rel_${id}_${Math.round(f * 100)}.png`)});
    }
  }
  allErr.push(...errs); await pg.close();

  console.log('== Modes Arcade, Hardcore, Zombies : rechargement, tir, changement d\'arme sans erreur');
  for (const [mode, hc, name] of [['tdm', false, 'Arcade'], ['tdm', true, 'Hardcore'], ['zomb', false, 'Zombies']]) {
    const {pg: p2, errs: e2} = await page(b, mode, hc);
    const r = await p2.evaluate(() => {
      const {A, G, equip, step} = window.T4; equip('ak', null, 'pi'); const PL = A.PL(), w = A.cw(PL); w.ammo = 0; w.res = 99; A.startReload(PL); step(200);
      const ok1 = w.ammo > 0; for (let i = 0; i < 6; i++) { w.cool = 0; A.tryFire(PL); step(6); } A.swapW(PL, 1); step(40); const t0 = performance.now(); step(120); const ms = (performance.now() - t0) / 120;
      return {ok1, wi: PL.wi, ms: +ms.toFixed(2)};
    });
    ok(r.ok1 && r.wi === 1, `${name} : rechargement, tir et changement d'arme`, r);
    allErr.push(...e2); await p2.close();
  }

  ok(allErr.length === 0, 'aucune erreur JS', allErr.slice(0, 3));
  await b.close(); srv.close();
  console.log(fails ? `\n${fails} contrôle(s) en défaut` : '\nOK : animations et sensations conformes');
  process.exit(fails ? 1 : 0);
})();
