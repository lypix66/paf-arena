// Test du HUD tactile (Mission 1.5) au format Galaxy S24 (780 x 360 CSS px, DPR 3).
// Vérifie l'absence de chevauchement des zones tactiles, les bords et les infos, puis simule de vrais doigts
// (plusieurs à la fois) : chaque bouton ne déclenche que lui-même, le joystick ne tourne pas la caméra,
// la visée ne tire jamais, un doigt reste lié au bouton où il a commencé, et tout se relâche proprement.
// Une simulation ne remplace pas un essai sur le téléphone : le confort des pouces se valide à la main.
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www');
const TYPES = {'.html':'text/html','.js':'application/javascript','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.mp3':'audio/mpeg','.txt':'text/plain'};
const srv = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
});
const SHOTS = process.env.HUD_SHOTS || '';

(async () => {
  await new Promise(ok => srv.listen(0, ok));
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing', '--autoplay-policy=no-user-gesture-required']});
  const ctx = await b.newContext({viewport: {width: 780, height: 360}, deviceScaleFactor: 3, hasTouch: true, isMobile: true});
  const pg = await ctx.newPage(); pg.setDefaultTimeout(120000); // rendu logiciel lent en CI (MSAA mobile)
  // le plein écran du jeu empêcherait de changer la taille de la fenêtre de test
  await pg.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
  const errs = [], fails = [];
  pg.on('pageerror', e => errs.push('JS: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
  await pg.route('**/fonts.googleapis.com/**', r => r.fulfill({body: '', contentType: 'text/css'}));
  await pg.goto(url);
  await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  const ok = (c, msg) => { if (!c) fails.push(msg); console.log((c ? '  ok  ' : '  ÉCHEC ') + msg); };
  const cdp = await ctx.newCDPSession(pg);
  const act = new Map();
  const send = (type) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: [...act.values()]});
  const down = async (id, x, y) => { act.set(id, {x, y, id, radiusX: 9, radiusY: 9, force: 1}); await send('touchStart'); await pg.waitForTimeout(30); await settle(); };
  const move = async (id, x, y, steps = 6) => { const p = act.get(id); const x0 = p.x, y0 = p.y;
    for (let i = 1; i <= steps; i++) { p.x = x0 + (x - x0) * i / steps; p.y = y0 + (y - y0) * i / steps; await send('touchMove'); await pg.waitForTimeout(16); }
    // les mouvements sont alignés sur l'image suivante : on laisse le jeu les recevoir
    await settle(); };
  const up = async id => { const p = act.get(id); act.delete(id); // CDP : touchEnd relâche tous les doigts ; pour un seul, on renvoie la liste des doigts restants
    if (act.size) await send('touchMove'); else await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); await pg.waitForTimeout(40); await settle(); return p; };
  const settle = () => pg.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const tap = async (x, y) => { await down(99, x, y); await pg.waitForTimeout(60); await up(99); };
  const E = (f, a) => pg.evaluate(f, a);

  // première touche : bascule le jeu en mode tactile
  await tap(5, 5);
  await E(() => { const A = window.__paf, P = A.P(); P.mode = 'tdm'; P.hc = false; P.set.auto = false; P.set.qs = false; A.startMatch(); });
  await pg.waitForFunction(() => window.__paf.G.state === 'play', null, {timeout: 60000});
  await pg.waitForTimeout(800);
  await E(() => { const A = window.__paf, PL = A.PL(); PL.prot = 1e9; for (const e of A.G.ents) if (e.isBot) e.pos.set(900, 0, 900); });

  // ---------- 1. géométrie : chevauchements, bords, infos ----------
  const geo = () => E(() => {
    const A = window.__paf, H = A.HUDL, W = innerWidth, Hh = innerHeight, m = Math.min(6, H.gap / 2 - 1);
    const vis = H.b.filter(q => q.on && !q.el.hidden && q.el.offsetParent !== null);
    let minGap = 1e9, pair = '', edge = 1e9, info = 1e9, infoN = '';
    for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
      const a = vis[i], c = vis[j]; if ((a.k === 'tac' && c.k === 'swap') || (a.k === 'swap' && c.k === 'tac')) continue;
      const g = Math.hypot(a.x - c.x, a.y - c.y) - a.r - c.r - 2 * m; if (g < minGap) { minGap = g; pair = a.k + '/' + c.k; } }
    for (const q of vis) edge = Math.min(edge, q.x - q.r, q.y - q.r, W - q.x - q.r, Hh - q.y - q.r);
    for (const sel of ['#tr', '#mini', '#scoreBox', '#bc']) { const el = document.querySelector(sel); if (!el || !el.getClientRects().length) continue; const r = el.getBoundingClientRect(); if (r.width < 4) continue;
      for (const q of vis) { const nx = Math.max(r.left, Math.min(q.x, r.right)), ny = Math.max(r.top, Math.min(q.y, r.bottom)); const d = Math.hypot(q.x - nx, q.y - ny) - q.r; if (d < info) { info = d; infoN = q.k + '/' + sel; } } }
    const jw = (A.P().set.joyW || .42) * W, inJoy = vis.filter(q => q.k !== 'fireL' && q.x - q.r < jw).map(q => q.k);
    return {n: vis.length, minGap: +minGap.toFixed(1), pair, edge: +edge.toFixed(1), info: +info.toFixed(1), infoN, inJoy, moved: H.moved};
  });
  for (const [w, h, label] of [[780, 360, 'S24 paysage'], [360, 780, 'S24 portrait'], [915, 412, 'grand 20:9'], [667, 375, 'petit 16:9']].filter(() => !process.env.HUD_DBG)) {
    await pg.setViewportSize({width: w, height: h}); await pg.waitForTimeout(250);
    for (const lay of ['two', 'adv', 'classic']) for (const sc of [0.8, 1, 1.2]) {
      await E(([l, s]) => { const A = window.__paf, S = A.P().set; S.lay = l; S.layBase = l; S.fireL = !!A.LAYS[l].lf; S.hud = s; A.applyHud(); }, [lay, sc]);
      const g = await geo();
      const good = g.minGap >= 0 && g.edge >= 4 && g.info >= 0 && (h > w || lay === 'adv' || g.inJoy.length === 0);
      if (!good || (sc === 1 && lay === 'two')) console.log(`  ${label.padEnd(13)} ${lay.padEnd(8)} x${sc}  boutons ${g.n}  écart min ${g.minGap}px (${g.pair})  bord ${g.edge}px  infos ${g.info}px (${g.infoN})  dans joystick [${g.inJoy}]  corrigés ${g.moved}`);
      ok(g.minGap >= 0, `${label} ${lay} x${sc} : zones tactiles sans chevauchement (écart min ${g.minGap}px)`);
      ok(g.edge >= 4, `${label} ${lay} x${sc} : boutons dans l'écran (bord ${g.edge}px)`);
      ok(g.info >= 0, `${label} ${lay} x${sc} : aucun bouton sur les infos (${g.infoN} ${g.info}px)`);
      if (w > h && lay !== 'adv') ok(g.inJoy.length === 0, `${label} ${lay} x${sc} : zone joystick libre`);
      if (process.env.HUD_V && sc === 1) console.log('DBG fireL', lay, await E(() => { const f = document.querySelector('.tb.fireL'); return [window.__paf.P().set.fireL, f.hidden, getComputedStyle(f).display].join(','); }));
      if (SHOTS && sc === 1) await pg.screenshot({path: path.join(SHOTS, `hud_${w}x${h}_${lay}.png`)});
    }
  }
  await pg.setViewportSize({width: 780, height: 360}); await pg.waitForTimeout(250);
  await E(() => { const A = window.__paf, S = A.P().set; S.lay = 'two'; S.layBase = 'two'; S.fireL = false; S.hud = 1; A.applyHud(); });

  ok(await E(() => document.querySelector('.tb.fireL').offsetParent === null), 'deux pouces : le tir gauche désactivé est bien invisible');
  // ---------- 2. chaque bouton ne déclenche que lui-même ----------
  const btns = await E(() => window.__paf.HUDL.b.filter(q => q.on && !q.el.hidden && q.el.offsetParent !== null).map(q => ({k: q.k, x: q.x, y: q.y, r: q.r, act: q.el.dataset.act})));
  // le journal d'actions est lu avant d'être coupé
  for (const q of btns) {
    await E(() => { window.__paf.__log = window.__paf.hudLog(true); });
    await down(1, q.x - q.r * .45, q.y + q.r * .45); await pg.waitForTimeout(60);
    const fireHeld = await E(() => window.__paf.IN.fireIds.size);
    await up(1); await pg.waitForTimeout(150);
    const L = await E(() => { const A = window.__paf, l = A.__log.slice(); A.hudLog(false); return l; });
    const want = q.act === 'fire' ? [] : [q.act];
    ok(JSON.stringify(L) === JSON.stringify(want) && (q.act === 'fire') === (fireHeld === 1), `${q.k} : une touche ne déclenche que « ${q.k} » (${JSON.stringify(L)}${q.act === 'fire' ? ', tir ' + fireHeld : ''})`);
    if (q.k === 'ads') await E(() => { window.__paf.PL().ads = false; });
    if (q.k === 'crouch') await E(() => { const p = window.__paf.PL(); p.crouch = false; p.slideT = 0; });
  }
  const st0 = await E(() => ({fire: window.__paf.IN.fireIds.size, look: window.__paf.lookN(), joy: window.__paf.joyOn()}));
  ok(st0.fire === 0 && st0.look === 0 && !st0.joy, 'après les touches : tout est relâché');

  // ---------- 3. coin carré d'un bouton : pas d'action (zone ronde) ----------
  const F = btns.find(q => q.k === 'fire');
  await E(() => { window.__paf.__log = window.__paf.hudLog(true); });
  const cx = F.x + F.r * .9, cy = F.y + F.r * .9; // coin de la boîte, hors du disque
  await down(2, cx, cy); const c1 = await E(() => ({fire: window.__paf.IN.fireIds.size, look: window.__paf.lookN()})); await up(2);
  const cl = await E(() => { const l = window.__paf.__log.slice(); window.__paf.hudLog(false); return l; });
  ok(c1.fire === 0 && cl.length === 0, `coin du bouton tir : aucune action (tir ${c1.fire}, actions ${JSON.stringify(cl)})`);

  // ---------- 4. joystick : déplacement sans rotation de caméra ----------
  const W = 780, Hh = 360;
  console.log('  écran', JSON.stringify(await E(() => ({w: innerWidth, h: innerHeight, s: visualViewport.scale, u: window.__paf.HUDL.u}))));
  let s0 = await E(() => { const p = window.__paf.PL(); return {yaw: p.yaw, pitch: p.pitch}; });
  await down(3, W * .16, Hh * .7); await move(3, W * .16 + 45, Hh * .7);
  const j1 = await E(() => ({x: window.__paf.IN.joy.x, yaw: window.__paf.PL().yaw, pitch: window.__paf.PL().pitch}));
  ok(j1.x > .6, `joystick : déplacement latéral (${j1.x.toFixed(2)})`);
  ok(Math.abs(j1.yaw - s0.yaw) < 1e-6 && Math.abs(j1.pitch - s0.pitch) < 1e-6, 'joystick : la caméra ne tourne pas');
  // petit tremblement : zone morte
  await move(3, W * .16 + 3, Hh * .7 + 2, 2);
  const j2 = await E(() => window.__paf.IN.joy.x);
  if (process.env.HUD_V) console.log('DBG joy', JSON.stringify(await E(() => ({j: window.__paf.IN.joy, l: document.querySelector('#joy').style.left, t: document.querySelector('#joy').style.top, k: document.querySelector('#joy i').style.transform}))));
  ok(Math.abs(j2) < 1e-6, 'joystick : zone morte (un tremblement ne fait pas bouger)');
  // sprint avec hystérésis
  await move(3, W * .16, Hh * .7 - 66); const sp1 = await E(() => window.__paf.IN.joy.s);
  await move(3, W * .16 + 30, Hh * .7 - 58, 3); const sp2 = await E(() => window.__paf.IN.joy.s);
  await move(3, W * .16, Hh * .7 - 30, 3); const sp3 = await E(() => window.__paf.IN.joy.s);
  ok(sp1 && sp2 && !sp3, `joystick : sprint stable en corrigeant la direction, coupé en revenant (${sp1}/${sp2}/${sp3})`);
  // demi-tour rapide : le centre suit le doigt
  await move(3, W * .16, Hh * .7 - 140, 4); await move(3, W * .16, Hh * .7, 4);
  const j3 = await E(() => window.__paf.IN.joy.y);
  ok(j3 > .5, `joystick : demi-tour immédiat après une longue poussée (recule déjà en revenant au point de départ, y ${j3.toFixed(2)})`);
  await up(3);
  ok(!(await E(() => window.__paf.joyOn())) && (await E(() => window.__paf.IN.joy.x)) === 0, 'joystick : relâché proprement');

  // ---------- 5. visée libre : tourne, ne tire jamais ----------
  const free = await E(() => { const W = innerWidth, H = innerHeight, A = window.__paf; for (let y = H * .2; y < H * .8; y += 8) for (let x = W * .5; x < W * .8; x += 8) if (!A.hudHit(x, y) && document.elementFromPoint(x, y) === document.querySelector('#c')) return {x, y}; return null; });
  ok(!!free, 'il existe une zone de visée libre au centre-droit');
  s0 = await E(() => ({yaw: window.__paf.PL().yaw, shots: window.__paf.G.stats.shots}));
  await E(() => { window.__paf.__log = window.__paf.hudLog(true); });
  await down(4, free.x, free.y); await move(4, free.x - 60, free.y + 10, 8);
  const v1 = await E(() => ({yaw: window.__paf.PL().yaw, fire: window.__paf.IN.fireIds.size}));
  // le doigt de visée glisse sur un bouton (saut) : rien ne se déclenche
  const J = btns.find(q => q.k === 'jump');
  await move(4, J.x, J.y, 10); await up(4);
  const vl = await E(() => { const l = window.__paf.__log.slice(); window.__paf.hudLog(false); return {l, shots: window.__paf.G.stats.shots}; });
  ok(Math.abs(v1.yaw - s0.yaw) > .02, 'visée : le doigt fait tourner la caméra');
  ok(v1.fire === 0 && vl.shots === s0.shots, 'visée : ne déclenche jamais le tir');
  ok(vl.l.length === 0, `visée : glisser sur un bouton ne le déclenche pas (${JSON.stringify(vl.l)})`);

  // ---------- 6. doigt lié au bouton où il commence ----------
  const Rl = btns.find(q => q.k === 'reload');
  await E(() => { window.__paf.__log = window.__paf.hudLog(true); });
  await down(5, F.x, F.y); await move(5, Rl.x, Rl.y, 8);
  const f1 = await E(() => window.__paf.IN.fireIds.size);
  await move(5, F.x - 200, F.y - 80, 8); const f2 = await E(() => window.__paf.IN.fireIds.size);
  await up(5);
  const fl = await E(() => { const l = window.__paf.__log.slice(); window.__paf.hudLog(false); return {l, fire: window.__paf.IN.fireIds.size}; });
  ok(f1 === 1 && f2 === 1 && fl.fire === 0, `tir : le doigt reste lié au tir en glissant, relâché au lever (${f1}/${f2}/${fl.fire})`);
  ok(!fl.l.includes('reload'), 'tir : glisser sur Recharger ne recharge pas');

  // ---------- 7. trois doigts en même temps, relâchés dans le désordre ----------
  // CDP ne sait pas lever un seul doigt parmi plusieurs : on envoie ici les événements pointeur que le jeu écoute
  const pe = (type, id, x, y) => E(([t, i, x, y]) => { const tg = t === 'pointerdown' ? document.elementFromPoint(x, y) : (window.__pt = window.__pt || {})[i] || document;
    if (t === 'pointerdown') window.__pt = Object.assign(window.__pt || {}, {[i]: tg});
    tg.dispatchEvent(new PointerEvent(t, {pointerId: i, pointerType: 'touch', isPrimary: false, clientX: x, clientY: y, bubbles: true, cancelable: true})); }, [type, id, x, y]);
  s0 = await E(() => ({yaw: window.__paf.PL().yaw}));
  await pe('pointerdown', 61, W * .15, Hh * .72); await pe('pointerdown', 62, free.x, free.y); await pe('pointerdown', 63, F.x, F.y);
  for (let k = 1; k <= 5; k++) { await pe('pointermove', 61, W * .15, Hh * .72 - 8 * k); await pe('pointermove', 62, free.x - 8 * k, free.y); }
  await settle();
  const m1 = await E(() => ({joy: window.__paf.IN.joy.y, fire: window.__paf.IN.fireIds.size, look: window.__paf.lookN(), yaw: window.__paf.PL().yaw}));
  ok(m1.joy < -.5 && m1.fire === 1 && m1.look === 2 && Math.abs(m1.yaw - s0.yaw) > .01, `3 doigts : marche + visée + tir simultanés (joy ${m1.joy.toFixed(2)}, tir ${m1.fire}, pointeurs ${m1.look})`);
  await pe('pointerup', 62, free.x - 40, free.y); const m2 = await E(() => ({fire: window.__paf.IN.fireIds.size, joy: window.__paf.IN.joy.y, look: window.__paf.lookN()}));
  await pe('pointerup', 61, W * .15, Hh * .72 - 40); const m3 = await E(() => ({fire: window.__paf.IN.fireIds.size, joy: window.__paf.joyOn(), look: window.__paf.lookN()}));
  await pe('pointerup', 63, F.x, F.y); const m4 = await E(() => ({fire: window.__paf.IN.fireIds.size, look: window.__paf.lookN(), joy: window.__paf.joyOn()}));
  ok(m2.fire === 1 && m2.joy < -.5 && m2.look === 1 && m3.fire === 1 && !m3.joy && m3.look === 1 && m4.fire === 0 && m4.look === 0 && !m4.joy, '3 doigts : chaque lever ne relâche que sa commande (visée, puis marche, puis tir)');

  // ---------- 8. perte de focus : rien ne reste bloqué ----------
  await down(9, F.x, F.y); await down(10, W * .15, Hh * .7); await move(10, W * .15 + 40, Hh * .7, 3);
  await E(() => window.dispatchEvent(new Event('blur')));
  const bl = await E(() => ({fire: window.__paf.IN.fireIds.size, joy: window.__paf.joyOn(), jx: window.__paf.IN.joy.x}));
  act.clear(); await cdp.send('Input.dispatchTouchEvent', {type: 'touchCancel', touchPoints: []}); await pg.waitForTimeout(50);
  ok(bl.fire === 0 && !bl.joy && bl.jx === 0, 'perte de focus : tir et déplacement relâchés');

  // ---------- 9. éditeur : déplacer, agrandir, réinitialiser ----------
  await E(() => window.__paf.hudEdit(true)); await pg.waitForTimeout(300);
  let eb = await E(() => window.__paf.HUDL.b.filter(q => q.on).map(q => ({k: q.k, x: q.x, y: q.y, r: q.r})));
  const eF = eb.find(q => q.k === 'fire'), eA = eb.find(q => q.k === 'ads');
  await down(11, eF.x, eF.y); await move(11, eA.x, eA.y, 10); await up(11);
  let g2 = await geo();
  const warn = await E(() => !document.querySelector('#hedWarn').hidden);
  ok(g2.minGap >= 0 && warn, `éditeur : poser un bouton sur un autre le décale automatiquement (écart ${g2.minGap}px, avertissement ${warn})`);
  // taille maximale sur Accroupi
  const eC = eb.find(q => q.k === 'crouch');
  await tap(eC.x, eC.y);
  await E(() => { const s = document.querySelector('#hedSize'); s.value = s.max; s.dispatchEvent(new Event('input')); const o = document.querySelector('#hedOp'); o.value = .5; o.dispatchEvent(new Event('input')); });
  g2 = await geo();
  const opC = await E(() => getComputedStyle(document.querySelector('.tb[data-act=crouch]')).getPropertyValue('--bo').trim());
  ok(g2.minGap >= 0 && g2.edge >= 4, `éditeur : agrandir au maximum garde les zones séparées (écart ${g2.minGap}px)`);
  ok(opC === '0.5', `éditeur : opacité par bouton (${opC})`);
  if (SHOTS) await pg.screenshot({path: path.join(SHOTS, 'hud_editeur.png')});
  await E(() => document.querySelector('#hedReset').click());
  eb = await E(() => window.__paf.HUDL.b.filter(q => q.on).map(q => ({k: q.k, x: +q.x.toFixed(1), y: +q.y.toFixed(1)})));
  const ref = await E(() => { const A = window.__paf, S = A.P().set, sv = JSON.stringify(S.lays); S.lay = 'two'; A.applyHud(); const r = A.HUDL.b.filter(q => q.on).map(q => ({k: q.k, x: +q.x.toFixed(1), y: +q.y.toFixed(1)})); S.lay = 'custom'; S.lays = JSON.parse(sv); A.applyHud(); return r; });
  ok(JSON.stringify(eb) === JSON.stringify(ref), 'éditeur : Réinitialiser rend la disposition d\'origine');
  // préconfiguration avancée : tir gauche visible, hors des infos
  await E(() => { const c = [...document.querySelectorAll('#hedPre .chip')].find(x => x.dataset.l === 'adv'); c.click(); });
  const adv = await geo(); const fl2 = await E(() => !document.querySelector('.tb.fireL').hidden);
  ok(fl2 && adv.minGap >= 0 && adv.info >= 0, 'préconfiguration avancée : tir gauche actif, sans chevauchement');
  await E(() => document.querySelector('#hedOk').click()); await pg.waitForTimeout(300);

  // ---------- 10. les autres modes gardent leurs commandes ----------
  for (const [mode, hc] of [['zomb', false], ['tdm', true], ['gun', false]]) {
    await E(([m, h]) => { const A = window.__paf, P = A.P(); P.mode = m; P.hc = h; A.startMatch(); }, [mode, hc]);
    await pg.waitForFunction(() => window.__paf.G.state === 'play', null, {timeout: 60000}); await pg.waitForTimeout(600);
    await E(() => { window.__paf.PL().prot = 1e9; });
    const g = await geo();
    const fb = await E(() => window.__paf.HUDL.b.find(q => q.k === 'fire'));
    await down(12, fb.x, fb.y); const fz = await E(() => window.__paf.IN.fireIds.size); await up(12);
    ok(g.minGap >= 0 && fz === 1, `${mode}${hc ? ' hardcore' : ''} : ${g.n} boutons sans chevauchement, tir OK`);
    if (SHOTS) await pg.screenshot({path: path.join(SHOTS, `hud_${mode}${hc ? '_hc' : ''}.png`)});
  }

  await b.close(); srv.close();
  if (errs.length) { fails.push('erreurs JavaScript'); console.log(errs.join('\n')); }
  if (fails.length) { console.log('ÉCHEC (' + fails.length + ')\n- ' + fails.join('\n- ')); process.exit(1); }
  console.log('OK : HUD tactile conforme');
})().catch(e => { console.error(e); process.exit(1); });
