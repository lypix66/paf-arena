// Test des sensations de tir (Mission 2) : système de recul RCL du joueur en Arcade.
// Mesure, arme par arme, la montée pendant une rafale, le retour de visée, la compensation au doigt,
// le déterminisme du motif, et vérifie que Zombies, Hardcore et les bots gardent l'ancien comportement.
// Une simulation ne remplace pas un essai réel : la sensation se valide à la main sur Android.
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www');
const TYPES = {'.html':'text/html','.js':'application/javascript','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.mp3':'audio/mpeg','.txt':'text/plain'};
const srv = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
});

// Simulation déterministe dans la page : la boucle du jeu est mise en pause (G.state='test')
// et on fait avancer le temps à 60 images/s en appelant tryFire + RCL.update comme le fait playerControl.
function sim(cfg) {
  const A = window.__paf, G = A.G, PL = A.PL(), RCL = A.RCL;
  const dt = 1 / 60, w = A.cw(PL);
  const pg = () => PL.pitch;
  PL.weapons[PL.wi] = A.mkW(cfg.id); const W = A.cw(PL), d = A.WD[cfg.id];
  W.ammo = 999; W.res = 999; PL.adsT = cfg.ads ? 1 : 0; PL.crouch = false; PL.vel.set(0, 0, 0); PL.ground = true; PL.swT = 0; PL.sprintOut = 0;
  PL.pitch = 0; PL.yaw = PL.yaw || 0; RCL.reset();
  const p0 = PL.pitch, trace = [], kicks = [];
  let next = G.t, shots = 0, maxStep = 0, peak = 0, prev = PL.pitch;
  const fire = cfg.shots, frames = Math.ceil(fire * 60 / d.rpm * 60 / 60) + 1;
  const step = (lx, ly) => {
    G.t += dt;
    PL.yaw -= lx; PL.pitch -= ly;
    if (RCL.on()) RCL.update(PL, W, d, dt, lx, ly);
    const st = Math.abs(PL.pitch - prev); if (st > maxStep) maxStep = st; prev = PL.pitch;
    if (PL.pitch - p0 > peak) peak = PL.pitch - p0;
    trace.push(PL.pitch - p0);
  };
  // rafale
  while (shots < fire) {
    if (G.t >= next) { W.cool = 0; W.bl = 0; const b = PL.pitch, b2 = RCL.pp; A.tryFire(PL); kicks.push(RCL.on() ? RCL.pp - b2 : PL.pitch - b); shots++; next = G.t + 60 / d.rpm; }
    step(0, cfg.comp ? cfg.comp : 0);
  }
  const endBurst = PL.pitch - p0;
  // relâchement : 1,5 s sans toucher (ou avec un doigt qui bouge vers le haut si cfg.lookUp)
  let fingerMoved = 0;
  for (let i = 0; i < 90; i++) { const ly = cfg.lookUp && i < 30 ? -0.002 : 0; fingerMoved += ly; step(0, ly); }
  const endIdle = PL.pitch - p0;
  return {id: cfg.id, kind: RCL.on() ? RCL.cat(d) : d.kind, on: RCL.on(), shots, peak: +peak.toFixed(4), endBurst: +endBurst.toFixed(4), endIdle: +endIdle.toFixed(4),
    recovered: endBurst > 1e-4 ? +((endBurst - endIdle) / endBurst).toFixed(3) : 0, maxStep: +maxStep.toFixed(4), fingerMoved: +fingerMoved.toFixed(4), kicks: kicks.map(k => +k.toFixed(5)), trace};
}

(async () => {
  await new Promise(ok => srv.listen(0, ok));
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing', '--autoplay-policy=no-user-gesture-required']});
  const pg = await b.newPage({viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true}); pg.setDefaultTimeout(120000); // rendu logiciel lent en CI (MSAA mobile)
  const errs = [], fails = [];
  pg.on('pageerror', e => errs.push('JS: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
  await pg.route('**/fonts.googleapis.com/**', r => r.fulfill({body: '', contentType: 'text/css'}));
  await pg.goto(url);
  await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  const ok = (c, msg) => { if (!c) fails.push(msg); console.log((c ? '  ok  ' : '  ÉCHEC ') + msg); };
  const start = async (mode, hc) => {
    await pg.evaluate(([m, h]) => { const A = window.__paf, P = A.P(); P.mode = m; P.hc = h; A.startMatch(); }, [mode, hc]);
    await pg.waitForFunction(() => window.__paf.G.state === 'play', null, {timeout: 60000});
    await pg.waitForTimeout(500);
    await pg.evaluate(() => { const A = window.__paf; A.G.state = 'test'; A.PL().prot = 1e9; });
  };
  const run = cfg => pg.evaluate(sim, cfg);

  // ---------------- Arcade ----------------
  await start('tdm', false);
  console.log('ARCADE (Équipe) : rafales de 30 tirs en visée, 1,5 s de relâchement');
  const W = ['ar', 'ak', 'm4', 'rak', 'smgb', 'sten', 'm60', 'hunt', 'lee', 'sn', 'pi', 'de', 'scorp', 'dbs'], R = {};
  for (const id of W) {
    const d = await pg.evaluate(i => { const w = window.__paf.WD[i]; return {rpm: w.rpm, kind: w.kind, mag: w.mag}; }, id);
    const n = d.rpm < 300 ? 5 : d.kind === 'pistol' && d.rpm < 500 ? 12 : 30;
    R[id] = await run({id, shots: n, ads: true});
    const r = R[id];
    console.log(`  ${id.padEnd(5)} ${r.kind.padEnd(7)} montée max ${(r.peak * 57.3).toFixed(1)}°  fin rafale ${(r.endBurst * 57.3).toFixed(1)}°  après pause ${(r.endIdle * 57.3).toFixed(1)}°  retour ${(r.recovered * 100).toFixed(0)} %  pas max/image ${(r.maxStep * 57.3).toFixed(2)}°`);
  }
  for (const id of W) {
    const r = R[id];
    ok(r.on, id + ' : RCL actif en Arcade');
    ok(r.peak < 0.3, id + ' : pas de dérive incontrôlée (montée < 17°)');
    ok(r.recovered > 0.3 && r.recovered < 0.92, id + ' : retour partiel et progressif de la visée');
    ok(r.endIdle > -0.005, id + ' : le retour ne passe jamais sous le point de départ');
    ok(r.maxStep < 0.035, id + ' : aucun saut brusque (< 2° par image)');
  }
  // 1er tir plus marqué que le 2e (armes automatiques)
  for (const id of ['ar', 'smgb', 'm60']) ok(R[id].kicks[0] > R[id].kicks[1], id + ' : premier tir plus marqué que le suivant');
  // motif plafonné : les derniers tirs montent moins que les premiers
  ok(R.ar.trace[Math.floor(R.ar.trace.length * 0.25)] / R.ar.peak > 0.3, 'ar : montée concentrée en début de rafale (motif)');
  // déterminisme
  const a2 = await run({id: 'ar', shots: 30, ads: true});
  ok(Math.abs(a2.endBurst - R.ar.endBurst) < 1e-6 && Math.abs(a2.endIdle - R.ar.endIdle) < 1e-6, 'ar : motif déterministe (deux rafales identiques)');
  // différences entre catégories
  const rec = id => R[id].recovered;
  ok(new Set(['ar', 'smgb', 'm60', 'hunt', 'pi', 'sn'].map(id => rec(id).toFixed(2))).size >= 5, 'retour de visée différent selon la catégorie');
  ok(R.sn.kicks[0] > R.smgb.kicks[0] * 3, 'le sniper rue bien plus fort qu\'un SMG');
  ok(R.m60.recovered < R.smgb.recovered, 'la mitrailleuse revient moins vite que le SMG');
  // compensation au doigt
  const comp = await run({id: 'ar', shots: 30, ads: true, comp: R.ar.endBurst / (R.ar.trace.length - 90) * 0.9});
  console.log(`  compensation : fin rafale ${(comp.endBurst * 57.3).toFixed(1)}° (sans : ${(R.ar.endBurst * 57.3).toFixed(1)}°), après pause ${(comp.endIdle * 57.3).toFixed(1)}°`);
  ok(Math.abs(comp.endBurst) < R.ar.endBurst * 0.35, 'le joueur peut compenser le recul en tirant le doigt vers le bas');
  ok(Math.abs(comp.endIdle - comp.endBurst) < 0.01, 'après compensation, aucun retour automatique en trop (pas de lutte contre le doigt)');
  // doigt qui bouge pendant le retour : le retour s'efface
  const up = await run({id: 'ar', shots: 30, ads: true, lookUp: true});
  ok(up.endIdle > up.endBurst - up.fingerMoved * 0.8, 'viser vers le haut après la rafale n\'est pas contré par le retour');
  // bots : aucune trace de RCL
  const bot = await pg.evaluate(() => { const A = window.__paf, RCL = A.RCL, PL = A.PL(); RCL.reset(); const e = A.G.ents.find(x => x.isBot && x.alive); if (!e) return null;
    const p0 = e.pitch, w = A.cw(e); w.cool = 0; w.ammo = 30; w.reload = 0; e.swT = 0; e.sprintOut = 0; A.tryFire(e); return {n: RCL.n, pp: RCL.pp, dp: e.pitch - p0}; });
  ok(bot && bot.n === 0 && bot.pp === 0 && bot.dp === 0, 'bots : tir inchangé (aucun recul RCL, visée non modifiée)');
  // vraie partie quelques secondes avec tir continu (impacts, sons, recul dans la boucle réelle)
  await pg.evaluate(() => { const A = window.__paf; A.G.state = 'play'; A.IN.mouseFire = true; });
  await pg.waitForTimeout(5000);
  await pg.evaluate(() => { window.__paf.IN.mouseFire = false; });
  await pg.waitForTimeout(1500);
  const live = await pg.evaluate(() => ({shots: window.__paf.G.stats.shots, pitch: window.__paf.PL().pitch}));
  ok(live.shots > 10 && Math.abs(live.pitch) < 1.3, `partie réelle : ${live.shots} tirs, visée stable`);

  // ---------------- Hardcore et Zombies : ancien recul linéaire conservé ----------------
  for (const [mode, hc, label] of [['tdm', true, 'HARDCORE'], ['zomb', false, 'ZOMBIES']]) {
    await start(mode, hc);
    const r = await run({id: 'ar', shots: 20, ads: true});
    const k0 = r.kicks[0], same = r.kicks.every(k => Math.abs(k - k0) < 1e-9);
    console.log(`${label} : RCL ${r.on ? 'actif' : 'inactif'}, recul par tir ${(k0 * 57.3).toFixed(3)}°, après pause ${(r.endIdle * 57.3).toFixed(1)}°`);
    ok(!r.on, label + ' : RCL inactif');
    ok(same && Math.abs(r.endIdle - r.endBurst) < 1e-9, label + ' : recul identique à la V27 (linéaire, sans retour)');
    await pg.evaluate(() => { window.__paf.G.state = 'play'; });
    await pg.waitForTimeout(3000);
  }

  await b.close(); srv.close();
  if (errs.length) { fails.push('erreurs JavaScript'); console.log(errs.join('\n')); }
  if (fails.length) { console.log('ÉCHEC (' + fails.length + ')\n- ' + fails.join('\n- ')); process.exit(1); }
  console.log('OK : sensations de tir conformes');
})().catch(e => { console.error(e); process.exit(1); });
