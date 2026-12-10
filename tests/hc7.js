// Test Phase 7 : mode Hardcore tactique.
// Santé par difficulté, blessures qui plafonnent la récupération, pansements, chargeurs comptés un par un,
// rechargement tactique, IA qui se met à couvert, difficulté progressive, HUD minimal, non-régression Arcade,
// session prolongée sans erreur. Le ressenti et les FPS réels se valident à la main sur Android.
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
const ok = (msg, c, x) => { console.log((c ? 'ok   ' : 'ECHEC') + ' ' + msg + (x ? '  ' + x : '')); if (!c) fails.push(msg); };

(async () => {
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']});
  const pg = await b.newPage({viewport: {width: 960, height: 450}, hasTouch: true, isMobile: true}); pg.setDefaultTimeout(120000); // rendu logiciel lent en CI (MSAA mobile)
  const errs = [];
  pg.on('pageerror', e => errs.push('JS: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  pg.on('response', r => { if (r.status() >= 400 && !r.url().includes('fonts.g')) errs.push(r.status() + ' ' + r.url()); });
  await pg.route('**/fonts.googleapis.com/**', r => r.fulfill({body: '', contentType: 'text/css'}));
  await pg.goto('http://127.0.0.1:' + srv.address().port + '/index.html');
  await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  const start = async (hc, diff, mode = 'tdm', map = 'entrepot') => {
    await pg.evaluate(([hc, diff, mode, map]) => { const A = window.__paf, P = A.P(); P.mode = mode; P.hc = hc; P.diff = diff; P.map = map; A.startMatch(); }, [hc, diff, mode, map]);
    await pg.waitForFunction(() => window.__paf.G.state === 'play', null, {timeout: 60000});
    await pg.waitForTimeout(300);
  };

  // 1. santé selon la difficulté, ennemis inchangés (30 PV)
  for (const [k, hp] of [['facile', 60], ['normal', 45], ['difficile', 30]]) {
    await start(true, k);
    const r = await pg.evaluate(() => { const A = window.__paf, G = A.G; return {hp: A.PL().maxHp, bots: [...new Set(G.ents.filter(e => e.isBot).map(e => e.maxHp))], hc: document.getElementById('hud').classList.contains('hc'), xh: getComputedStyle(document.getElementById('xh')).display}; });
    ok(`santé ${k} : joueur ${hp} PV, ennemis 30 PV, HUD Hardcore sans réticule`, r.hp === hp && r.bots.length === 1 && r.bots[0] === 30 && r.hc && r.xh === 'none', JSON.stringify(r));
  }

  // 2. blessures : plafond de récupération, récupération lente, pansement
  let r = await pg.evaluate(() => {
    const A = window.__paf, G = A.G, p = A.PL(), D = A.hcD(); G.state = 'test'; p.prot = 0;
    const bot = G.ents.find(e => e.isBot && A.isEnemy(e, p)); G.ents.forEach(e => { if (e.isBot) { e.alive = false; e.respawnAt = 1e9; e.model.g.visible = false; } });
    A.damage(p, 12, bot, false); const cap1 = p.hcCap, hp1 = p.hp;
    for (let i = 0; i < 60 * 20; i++) { A.upd(1 / 60); p.pos.y = Math.max(p.pos.y, 0); if (!p.alive) break; }
    return {max: p.maxHp, cap1, hp1, hp2: p.hp, floor: p.maxHp * D.floor, alive: p.alive};
  });
  ok('blessure : plafond abaissé, récupération jusqu\'au plafond seulement', r.cap1 < r.max && r.cap1 >= r.floor && Math.abs(r.hp2 - r.cap1) < .5 && r.hp2 > r.hp1, JSON.stringify(r));
  r = await pg.evaluate(() => { const A = window.__paf, G = A.G, p = A.PL(); const c0 = p.hcCap;
    // ravitaillement posé sous les pieds du joueur
    const k = {m: new THREE.Mesh(new THREE.BoxGeometry(.1, .1, .1)), t: 20}; k.m.position.set(p.pos.x, .4, p.pos.z); A.scene.add(k.m); G.picks.push(k);
    const w = A.cw(p), res0 = w.res; for (let i = 0; i < 5; i++) A.upd(1 / 60); return {c0, c1: p.hcCap, res0, res1: w.res, mag: A.WD[w.id].mag, max: p.maxHp}; });
  ok('pansement : plafond relevé, un seul chargeur ajouté', r.c1 > r.c0 && r.res1 - r.res0 <= r.mag, JSON.stringify(r));

  // 3. chargeurs : dotation, rechargement tactique, refus d'un chargeur moins plein, affichage
  await start(true, 'normal');
  r = await pg.evaluate(() => {
    const A = window.__paf, G = A.G, p = A.PL(); G.state = 'test'; p.prot = 1e9; G.ents.forEach(e => { if (e.isBot) e.pos.set(0, -60, 0); });
    const w = A.cw(p), d = A.WD[w.id], out = {id: w.id, mag: d.mag, mags0: w.mags && w.mags.slice()};
    w.ammo = 7; A.startReload(p); for (let i = 0; i < 60 * 4 && w.reload > 0; i++) A.upd(1 / 60);
    out.afterTac = {ammo: w.ammo, mags: w.mags.slice(), res: w.res};
    // tous les chargeurs de réserve moins pleins que le chargeur engagé : rechargement refusé
    w.ammo = 20; w.mags = [5, 3]; w.res = 8; A.startReload(p); out.refused = w.reload === 0;
    w.ammo = 0; A.startReload(p); for (let i = 0; i < 60 * 4 && w.reload > 0; i++) A.upd(1 / 60); out.afterEmpty = {ammo: w.ammo, mags: w.mags.slice()};
    A.updHUD(1); out.html = document.getElementById('w0a').innerHTML;
    return out;
  });
  ok('dotation : 3 chargeurs pleins en Vétéran', r.mags0 && r.mags0.length === 3 && r.mags0.every(m => m === r.mag), JSON.stringify(r.mags0));
  ok('rechargement tactique : chargeur entamé conservé (7 cartouches)', r.afterTac.ammo === r.mag && r.afterTac.mags.includes(7) && r.afterTac.res === r.afterTac.mags.reduce((a, b) => a + b, 0), JSON.stringify(r.afterTac));
  ok('refus d\'un chargeur moins plein', r.refused);
  ok('chargeur vide : engage le plus plein (5)', r.afterEmpty.ammo === 5 && r.afterEmpty.mags.join() === '3', JSON.stringify(r.afterEmpty));
  ok('HUD : munitions du chargeur + jauges de chargeurs', /class="mg/.test(r.html), r.html);

  // 4. IA : repli à couvert quand blessée ou à court de munitions
  r = await pg.evaluate(() => {
    const A = window.__paf, G = A.G, p = A.PL(), V = A.camera.position.constructor; G.state = 'test'; G.diff = 'difficile'; p.prot = 1e9; p.hp = p.maxHp = 1e6;   // Élite : repli systématique
    const M = A.MAP(); let tries = 0, res = null;
    const en = G.ents.filter(e => e.isBot && A.isEnemy(e, p)); const bot = en[0];
    G.ents.forEach(e => { if (e.isBot && e !== bot) { e.alive = false; e.respawnAt = 1e9; e.model.g.visible = false; } });
    for (; tries < 25 && !res; tries++) {
      const c = M.cells[(Math.random() * M.cells.length) | 0]; p.pos.set(c.x, 0, c.z);
      const c2 = M.cells.find(q => { const d = Math.hypot(q.x - c.x, q.z - c.z); return d > 9 && d < 16 && A.MAP() && (function(){const a=new V(c.x,1.6,c.z),b=new V(q.x,1.6,q.z),dd=b.clone().sub(a);const L=dd.length();dd.normalize();return !A.traceShot(p,a,dd,L).wall})(); });
      if (!c2) continue;
      bot.pos.set(c2.x, 0, c2.z); bot.vel.set(0, 0, 0); bot.hp = 12; bot.lastDmg = G.t; bot.lastAttacker = p; bot.ai.target = p; bot.ai.vis = true; bot.ai.lastSeen = G.t; bot.ai.lastKnown.copy(p.pos); bot.ai.covCD = 0; bot.ai.cov = null;
      let took = false, inCov = false, hidden = false;
      for (let i = 0; i < 60 * 12; i++) { bot.lastDmg = Math.min(bot.lastDmg, G.t); A.upd(1 / 60); if (bot.ai.cov) { took = true; window._dbg = [bot.pos.distanceTo(bot.ai.cov).toFixed(1), (bot.ai.path||[]).length, bot.ai.pi, (bot.ai.covT - G.t).toFixed(1), bot.ai.vis, bot.alive]; } if (bot.ai.covIn) { inCov = true; const a = new V(bot.pos.x, 1.0, bot.pos.z), b2 = new V(p.pos.x, 1.6, p.pos.z), dd = b2.clone().sub(a), L = dd.length(); dd.normalize(); hidden = !!A.traceShot(bot, a, dd, L).wall; break; } }
      if (took) res = {took, inCov, hidden, crouch: bot.crouch, tries, dbg: window._dbg};
    }
    return res || {took: false, tries};
  });
  ok('IA : blessée, elle cherche un abri hors de vue et s\'y accroupit', r.took && r.inCov && r.hidden && r.crouch, JSON.stringify(r));

  // 5. difficulté progressive et réflexes par niveau
  r = await pg.evaluate(() => { const A = window.__paf, G = A.G; const s0 = A.hcSkill(); G.scores = [G.goal - 1, 0]; const s1 = A.hcSkill(); G.scores = [0, 0];
    return {s0, s1, react: Object.values(A.HCD).map(x => x.react), err: Object.values(A.HCD).map(x => x.err)}; });
  ok('IA progressive : plus vive en fin de partie ; réflexes croissants Recrue → Élite', r.s1 < r.s0 && r.react[0] > r.react[1] && r.react[1] > r.react[2], JSON.stringify(r));

  // 6. non-régression Arcade et Zombies
  await start(false, 'normal');
  r = await pg.evaluate(() => { const A = window.__paf, p = A.PL(), w = A.cw(p); return {hp: p.maxHp, mags: w.mags, res: w.res, def: A.WD[w.id].res, html: document.getElementById('w0a').innerHTML, hc: document.getElementById('hud').classList.contains('hc')}; });
  ok('Arcade : 100 PV, réserve et affichage d\'origine', r.hp === 100 && r.mags == null && !r.hc && !/mg/.test(r.html), JSON.stringify(r));
  await pg.evaluate(() => { const A = window.__paf, P = A.P(); P.mode = 'zomb'; P.hc = true; A.startMatch(); });
  await pg.waitForFunction(() => window.__paf.G.state === 'play', null, {timeout: 60000});
  r = await pg.evaluate(() => { const A = window.__paf; return {hc: A.G.hc, hp: A.PL().maxHp}; });
  ok('Zombies : jamais Hardcore', r.hc === false, JSON.stringify(r));

  // 7. session prolongée Hardcore (4 min de jeu simulé, Élite)
  await start(true, 'difficile', 'tdm', 'entrepot');
  r = await pg.evaluate(() => {
    const A = window.__paf, G = A.G, p = A.PL(); G.state = 'test'; p.prot = 1e9; p.hp = p.maxHp = 1e6; const t0 = performance.now(); let covers = 0, crouch = 0, n = 0;
    for (let i = 0; i < 60 * 240 && !G.over; i++) { A.upd(1 / 60); if (i % 30 === 0) for (const e of G.ents) if (e.isBot && e.alive) { n++; if (e.ai.cov) covers++; if (e.crouch) crouch++; } }
    const kills = G.ents.reduce((s, e) => s + e.kills, 0);
    const bad = G.ents.filter(e => !isFinite(e.pos.x) || !isFinite(e.pos.z) || !isFinite(e.hp)).length;
    const ammoOk = G.ents.every(e => e.weapons.every(w => (A.hcSync(w), !w.mags) || w.mags.reduce((a, b) => a + b, 0) === w.res));
    return {kills, scores: G.scores, covers: +(covers / n).toFixed(3), crouch: +(crouch / n).toFixed(3), bad, ammoOk, ms: Math.round(performance.now() - t0), ents: G.ents.length};
  });
  ok('session prolongée : combats, abris utilisés, munitions cohérentes, aucune valeur invalide', r.kills > 0 && r.covers > 0 && r.bad === 0 && r.ammoOk, JSON.stringify(r));
  await pg.evaluate(() => { window.__paf.G.state = 'play'; });
  await pg.waitForTimeout(1500);
  await pg.screenshot({path: path.join(__dirname, 'hc7-partie.png')});

  ok('aucune erreur JS / réseau', errs.length === 0, errs.slice(0, 5).join(' | '));
  await b.close(); srv.close();
  if (fails.length) { console.log(fails.length + ' échec(s)'); process.exit(1); }
  console.log('OK : Hardcore tactique conforme');
})().catch(e => { console.error(e); process.exit(1); });
