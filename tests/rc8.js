// Test Phase 8 : version candidate.
// Hors ligne (aucune requête externe), sauvegardes (persistance, copie de secours, stockage plein),
// bouton Retour d'Android, statistiques par mode et historique, toutes les cartes dans tous les modes,
// toutes les armes, sessions longues Arcade et Zombies. Les résultats Android réels se valident sur l'appareil.
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www');
const TYPES = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.mp3':'audio/mpeg','.txt':'text/plain'};
const srv = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
});
const fails = [];
const ok = (msg, c, x) => { console.log((c ? 'ok   ' : 'ECHEC') + ' ' + msg + (x ? '  ' + x : '')); if (!c) fails.push(msg); };

(async () => {
  await new Promise(r => srv.listen(0, r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']});
  const ctx = await b.newContext({viewport: {width: 960, height: 450}, hasTouch: true, isMobile: true});
  const pg = await ctx.newPage(); pg.setDefaultTimeout(120000); // rendu logiciel lent en CI (MSAA mobile)
  const errs = [], ext = [];
  pg.on('pageerror', e => errs.push('JS: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
  // hors ligne : toute requête vers un autre hôte que le serveur local est bloquée et notée
  await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); ext.push(u); return r.abort(); });
  const boot = async () => { await pg.goto(base + '/index.html'); await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000}); };
  await boot();
  ok('aucune requête réseau externe au lancement', ext.length === 0, ext.slice(0, 3).join(' '));

  // 1. persistance après redémarrage
  await pg.evaluate(() => { const A = window.__paf, P = A.P(); P.set.sens = 1.37; P.set.snSens = .61; P.set.lays = {two: {fire: ['rb', 111, 222, 99]}}; P.set.gp = 'perf'; P.coins = 4321; P.xp = 777; P.lvl = 6; P.owned.push('test:x'); P.st.k = 55; A.save(); });
  await boot();
  let r = await pg.evaluate(() => { const P = window.__paf.P(); return {sens: P.set.sens, sn: P.set.snSens, lay: P.set.lays.two && P.set.lays.two.fire, gp: P.set.gp, coins: P.coins, xp: P.xp, lvl: P.lvl, own: P.owned.includes('test:x'), k: P.st.k, sv: P.sv}; });
  ok('redémarrage : sensibilité, HUD perso, graphismes, progression, déblocages, stats conservés', r.sens === 1.37 && r.sn === .61 && r.lay && r.lay[1] === 111 && r.gp === 'perf' && r.coins === 4321 && r.xp === 777 && r.lvl === 6 && r.own && r.k === 55 && r.sv === 2, JSON.stringify(r));

  // 2. sauvegarde abîmée : restauration depuis la copie de secours
  await pg.evaluate(() => { const A = window.__paf, P = A.P(); P.coins = 5000; A.save(); P.coins = 5001; A.save(); localStorage.setItem('pafarena.v1', '{"coins":12,"tronq'); });
  await boot(); await pg.waitForTimeout(1800);
  r = await pg.evaluate(() => ({coins: window.__paf.P().coins, toast: (document.getElementById('toast') || {}).textContent || ''}));
  ok('sauvegarde abîmée : copie de secours chargée et signalée', r.coins === 5000 && /secours/.test(r.toast), JSON.stringify(r));
  await pg.evaluate(() => window.__paf.save());

  // 3. stockage plein : la partie continue, le joueur est prévenu une fois
  r = await pg.evaluate(() => { const A = window.__paf, o = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('plein', 'QuotaExceededError'); };
    let res; try { res = [A.save(), A.save()]; } finally { Storage.prototype.setItem = o; } return {res, toast: (document.getElementById('toast') || {}).textContent || '', again: A.save()}; });
  ok('stockage plein : échec signalé sans plantage, sauvegarde rétablie ensuite', r.res[0] === false && /Sauvegarde impossible/.test(r.toast) && r.again === true, JSON.stringify(r));

  // 4. bouton Retour Android
  r = await pg.evaluate(async () => { const A = window.__paf, out = [];
    A.nav('pLoad'); out.push(window.__pafBack(), A.MENU().panel); out.push(window.__pafBack());
    const P = A.P(); P.mode = 'tdm'; P.hc = false; P.map = 'entrepot'; A.startMatch(); while (A.G.state !== 'play') await new Promise(r => setTimeout(r, 30));
    out.push(window.__pafBack(), A.G.state); out.push(window.__pafBack(), A.G.state);
    A.G.state = 'play'; A.endMatch(); out.push(A.G.state); out.push(window.__pafBack(), A.G.state); return out; });
  ok('Retour : menu → accueil, accueil → quitter, partie → pause → reprise, résultats → menu', JSON.stringify(r) === JSON.stringify([true, 'pHome', false, true, 'pause', true, 'play', 'end', true, 'menu']), JSON.stringify(r));

  // 5. statistiques par mode + historique (fin de partie Arcade ci-dessus, puis Zombies)
  await pg.evaluate(async () => { const A = window.__paf, P = A.P(); P.mode = 'zomb'; P.zmap = 'bunker'; A.startMatch(); while (A.G.state !== 'play') await new Promise(r => setTimeout(r, 30)); A.ZM.wave = 4; A.ZM.kills = 21; A.zEnd(false); });
  r = await pg.evaluate(() => { const A = window.__paf, P = A.P(); A.nav('pCar'); return {md: P.st.md, h: P.hist.slice(0, 2).map(h => h.key + ':' + h.r), modes: document.getElementById('carModes').textContent, hist: document.getElementById('carHist').children.length}; });
  ok('historique et stats par mode (Équipe, Zombies) affichés dans Carrière', r.md.tdm && r.md.tdm.m >= 1 && r.md.zomb && r.md.zomb.best === 4 && r.h[0] === 'zomb:Tombé · vague 4' && /Zombies/.test(r.modes) && r.hist >= 2, JSON.stringify(r));
  await boot();
  r = await pg.evaluate(() => ({n: window.__paf.P().hist.length, md: Object.keys(window.__paf.P().st.md)}));
  ok('historique conservé après redémarrage', r.n >= 2 && r.md.includes('zomb'), JSON.stringify(r));

  // 6. toutes les cartes dans tous les modes
  const maps = await pg.evaluate(() => Object.keys(window.__paf.MAPS).filter(k => !k.endsWith('_n')));
  for (const m of maps) for (const [mode, hc] of [['tdm', false], ['ffa', false], ['gun', false], ['tdm', true], ['zomb', false]]) {
    const e0 = errs.length;
    const s = await pg.evaluate(async ([m, mode, hc]) => { const A = window.__paf, P = A.P(); P.mode = mode; P.hc = hc; if (mode === 'zomb') P.zmap = m; else P.map = m; A.startMatch();
      const t0 = performance.now(); while (A.G.state !== 'play' && performance.now() - t0 < 30000) await new Promise(r => setTimeout(r, 30));
      A.G.state = 'test'; const p = A.PL(); p.prot = 1e9; for (let i = 0; i < 120; i++) A.upd(1 / 60); const ok = A.G.ents.every(e => isFinite(e.pos.x) && isFinite(e.pos.z)) && p.pos.y > -5;
      A.G.state = 'play'; return {map: A.MAP().id, ok}; }, [m, mode, hc]);
    if (!s.ok || errs.length > e0) ok(`carte ${m} · ${hc ? 'hardcore ' : ''}${mode}`, false, JSON.stringify(s) + ' ' + errs.slice(e0).join(' | '));
  }
  ok(`${maps.length} cartes × 5 modes chargées et simulées sans erreur`, !fails.some(f => f.startsWith('carte')), maps.join(','));

  // 7. toutes les armes : tir, dégâts, rechargement
  r = await pg.evaluate(async () => { const A = window.__paf, P = A.P(); P.mode = 'tdm'; P.hc = false; P.map = 'entrepot'; A.startMatch(); while (A.G.state !== 'play') await new Promise(r => setTimeout(r, 30));
    A.G.state = 'test'; const p = A.PL(), bad = [], kinds = new Set(); p.prot = 1e9;
    for (const id in A.WD) { const d = A.WD[id]; if (d.melee || !d.mag) continue; kinds.add(d.kind); p.weapons[0] = A.mkW(id); p.wi = 0; p.swT = 0; const w = p.weapons[0]; let shots = 0;
      const need = Math.min(3, d.mag); for (let i = 0; i < 90 && shots < need; i++) { w.cool = 0; if (A.tryFire(p)) shots++; A.upd(1 / 60); }
      w.ammo = 0; A.startReload(p); for (let i = 0; i < 60 * 6 && w.reload > 0; i++) A.upd(1 / 60);
      if (shots < need || w.ammo <= 0) bad.push(id + ':' + shots + '/' + w.ammo); }
    A.G.state = 'play'; return {n: Object.keys(A.WD).length, kinds: [...kinds], bad}; });
  ok(`toutes les armes tirent et rechargent (${r.n} armes, catégories ${r.kinds.join('/')})`, r.bad.length === 0, r.bad.join(' '));

  // 8. sessions longues : Arcade 6 min, Zombies 6 min (jeu simulé)
  for (const [mode, map] of [['tdm', 'ville'], ['zomb', 'bunker']]) {
    r = await pg.evaluate(async ([mode, map]) => { const A = window.__paf, P = A.P(); P.mode = mode; P.hc = false; if (mode === 'zomb') P.zmap = map; else P.map = map; A.startMatch(); while (A.G.state !== 'play') await new Promise(r => setTimeout(r, 30));
      A.G.state = 'test'; const p = A.PL(); p.prot = 1e9; p.hp = p.maxHp = 1e7; const heap0 = performance.memory ? performance.memory.usedJSHeapSize : 0;
      for (let i = 0; i < 60 * 360 && !A.G.over; i++) { A.upd(1 / 60); if (mode === 'zomb' && i % 600 === 0) { A.G.ents.forEach(e => { if (e.isZ && e.alive && Math.random() < .5) A.damage(e, 1e4, p, true); }); } }
      const bad = A.G.ents.filter(e => !isFinite(e.pos.x) || !isFinite(e.hp)).length; const heap1 = performance.memory ? performance.memory.usedJSHeapSize : 0;
      A.G.state = 'play'; return {ents: A.G.ents.length, bad, wave: A.ZM.wave, kills: A.G.ents.reduce((s, e) => s + (e.kills || 0), 0), heapMB: Math.round((heap1 - heap0) / 1048576)}; }, [mode, map]);
    ok(`session longue ${mode} (6 min simulées) : aucune valeur invalide, entités bornées`, r.bad === 0 && r.ents < 80, JSON.stringify(r));
  }

  ok('aucune requête externe pendant tout le test', ext.length === 0, ext.slice(0, 3).join(' '));
  ok('aucune erreur JS', errs.length === 0, errs.slice(0, 5).join(' | '));
  await b.close(); srv.close();
  if (fails.length) { console.log(fails.length + ' échec(s)'); process.exit(1); }
  console.log('OK : version candidate conforme');
})().catch(e => { console.error(e); process.exit(1); });
