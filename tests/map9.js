// Phase 9 : carte « Site d'essai » (quartier résidentiel). Vérifie la construction, les collisions (murs, portes, fenêtres,
// escalier, toit-terrasse), l'accessibilité de toutes les cases depuis les deux camps, les apparitions dégagées,
// le mobilier, les deux rendus (réaliste / simple) et une partie avec bots (aucun bot bloqué, combats réels, aucune erreur).
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www');
const TYPES = {'.html':'text/html','.js':'application/javascript','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.mp3':'audio/mpeg','.txt':'text/plain','.css':'text/css'};
const srv = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
});
let fail = 0;
const ok = (c, m, d) => { console.log((c ? '  OK    ' : '  ÉCHEC ') + m + (d !== undefined && !c ? '  ' + JSON.stringify(d) : '')); if (!c) fail++; };
(async () => {
  await new Promise(r => srv.listen(0, r));
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing', '--autoplay-policy=no-user-gesture-required']});
  const pg = await b.newPage({viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true}); pg.setDefaultTimeout(120000); // rendu logiciel lent en CI (MSAA mobile)
  const errs = [], miss = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  pg.on('response', r => { if (r.status() >= 400) miss.push(r.status() + ' ' + r.url()); });
  await pg.goto(url);
  await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  const start = async gfx => {
    await pg.evaluate(g => { const A = window.__paf, P = A.P(); P.set.gfx = g; P.map = 'site'; P.mode = 'tdm'; P.hc = false; A.startMatch(); }, gfx);
    await pg.waitForFunction(() => window.__paf.G.state === 'play', null, {timeout: 90000});
  };
  console.log('Site d\'essai : construction et collisions');
  await start('real');
  await pg.waitForTimeout(5000);
  const S = await pg.evaluate(() => {
    const A = window.__paf, M = A.MAP(), V = A.PL().pos.constructor, out = {};
    out.size = [M.cols, M.rows]; out.boxes = M.boxes.length; out.cells = M.cells.length; out.sp = [M.spawns[1].length, M.spawns[2].length];
    const inBox = (x, z, r, y0 = 0, y1 = 1.7) => M.boxes.some(b => !b.dead && x + r > b.min.x && x - r < b.max.x && z + r > b.min.z && z - r < b.max.z && y1 > b.min.y && y0 < b.max.y);
    // cases praticables (centre) libres pour un corps de rayon 0,38 m
    out.blocked = M.cells.filter(p => inBox(p.x, p.z, .38)).map(p => [+p.x.toFixed(1), +p.z.toFixed(1)]);
    out.spBlocked = [...M.spawns[1], ...M.spawns[2]].filter(p => inBox(p.x, p.z, .4)).length;
    // accessibilité : toutes les cases depuis chaque camp
    const C = M.cols, R = M.rows, reach = s => { const seen = new Set([s]), q = [s]; while (q.length) { const i = q.pop(), c = i % C, r = i / C | 0; for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nc = c + dc, nr = r + dr; if (A.isWalk(nc, nr) && !seen.has(nr * C + nc)) { seen.add(nr * C + nc); q.push(nr * C + nc); } } } return seen; };
    const ci = p => { const [c, r] = A.cellOf(p.x, p.z); return r * C + c; };
    const r1 = reach(ci(M.spawns[1][0])), r2 = reach(ci(M.spawns[2][0])), nW = M.cells.length;
    out.reach = [r1.size, r2.size, nW];
    out.path = !!A.astar(A.cellOf(M.spawns[1][0].x, M.spawns[1][0].z), A.cellOf(M.spawns[2][0].x, M.spawns[2][0].z));
    // physique : un corps qui avance vers un point pendant t secondes
    const walk = (x, z, y, tx, tz, t = 3, spd = 5) => { const e = {pos: new V(x, y || 0, z), vel: new V(), crouch: false, ground: true, lastVy: 0}; for (let i = 0; i < t * 60; i++) { const dx = tx - e.pos.x, dz = tz - e.pos.z, d = Math.hypot(dx, dz); if (d < .05) { e.vel.x = e.vel.z = 0; } else { e.vel.x = dx / d * Math.min(spd, d * 60); e.vel.z = dz / d * Math.min(spd, d * 60); } A.moveBody(e, 1 / 60); } return [+e.pos.x.toFixed(2), +e.pos.y.toFixed(2), +e.pos.z.toFixed(2)]; };
    const g = M.grid, cx = M.cx, cz = M.cz, find = ch => { const L = []; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (g[r][c] === ch) L.push([r, c]); return L; };
    const isWl = (r, c) => '#wdG'.includes((g[r] || '')[c]);
    // portes : on traverse chaque porte d'un côté à l'autre
    out.doors = find('d').map(([r, c]) => { const hz = isWl(r, c - 1) || isWl(r, c + 1), x = cx(c), z = cz(r), a = hz ? [x, z - 2.2] : [x - 2.2, z], bb = hz ? [x, z + 2.2] : [x + 2.2, z], p = walk(a[0], a[1], 0, bb[0], bb[1]); return {r, c, ok: Math.hypot(p[0] - bb[0], p[2] - bb[1]) < .3}; });
    // fenêtres : infranchissables à pied, mais on tire à travers (1,5 m) et pas à travers l'allège (0,5 m)
    out.wins = find('w').map(([r, c]) => { const hz = isWl(r, c - 1) || isWl(r, c + 1), x = cx(c), z = cz(r), a = hz ? [x, z - 2] : [x - 2, z], bb = hz ? [x, z + 2] : [x + 2, z], p = walk(a[0], a[1], 0, bb[0], bb[1], 2);
      const crossed = hz ? Math.sign(p[2] - z) !== Math.sign(a[1] - z) : Math.sign(p[0] - x) !== Math.sign(a[0] - x);
      return {r, c, walk: !crossed, shootHigh: A.los(new V(a[0], 1.55, a[1]), new V(bb[0], 1.55, bb[1])), shootLow: A.los(new V(a[0], .5, a[1]), new V(bb[0], .5, bb[1]))}; });
    // murs pleins : on fonce dans chaque mur extérieur sans le traverser
    out.walls = find('#').filter(([r, c]) => r > 0 && c > 0 && r < R - 1 && c < C - 1 && isWl(r, c - 1) && isWl(r, c + 1) && '.,:'.includes(g[r - 1][c]) !== '.,:'.includes(g[r + 1][c])).map(([r, c]) => { const x = cx(c), z = cz(r), p = walk(x, z - 2, 0, x, z + 2, 2); return {r, c, held: p[2] < z}; });
    // escalier : on monte jusqu'au toit-terrasse du garage
    out.stairs = find('z').map(([r, c]) => { const x = cx(c), z = cz(r), up = g[r - 1][c] === 'Z' ? -1 : 1, wl = '#'.includes(g[r][c - 1]) || '#'.includes(g[r - 1][c - 1]) || '#'.includes(g[r + 1][c - 1]) ? -1 : 1, sx = x + wl * .6;
      const p1 = walk(sx, z - up * 2.2, 0, sx, z + up * 1.4, 3); const p2 = walk(p1[0], p1[2], p1[1], x - wl * 0 + wl * 3.2, z + up * 3, 3); return {r, c, top: p1[1], deck: p2[1]}; });
    // les balles s'arrêtent sur le mobilier et les murs ; le plafond bloque les tirs depuis le toit vers l'intérieur
    const sofa = M.boxes.find(b => b.type === 'crate' && b.max.y > .7 && b.max.y < .8);
    out.sofaHit = sofa ? !A.los(new V((sofa.min.x + sofa.max.x) / 2 - 3, .4, (sofa.min.z + sofa.max.z) / 2), new V((sofa.min.x + sofa.max.x) / 2 + 3, .4, (sofa.min.z + sofa.max.z) / 2)) || !A.los(new V((sofa.min.x + sofa.max.x) / 2, .4, (sofa.min.z + sofa.max.z) / 2 - 3), new V((sofa.min.x + sofa.max.x) / 2, .4, (sofa.min.z + sofa.max.z) / 2 + 3)) : null;
    const roof = M.boxes.find(b => b.type === 'roof');
    out.ceiling = roof ? !A.los(new V((roof.min.x + roof.max.x) / 2, 4.5, (roof.min.z + roof.max.z) / 2), new V((roof.min.x + roof.max.x) / 2 + .1, 1, (roof.min.z + roof.max.z) / 2)) : null;
    out.props = M.deco.length + (M.def && 0);
    return out;
  });
  console.log('  carte', JSON.stringify({taille: S.size, boites: S.boxes, cases: S.cells, apparitions: S.sp}));
  ok(S.size[0] === 22 && S.size[1] === 21 && S.boxes > 300, 'carte construite (22 × 21 cases de 3 m, ' + S.boxes + ' boîtes de collision)');
  ok(S.sp[0] >= 5 && S.sp[1] >= 5 && S.spBlocked === 0, 'apparitions des deux camps dégagées', S);
  ok(S.blocked.length === 0, 'aucune case praticable obstruée par un objet (corps de 0,38 m)', S.blocked);
  ok(S.reach[0] === S.reach[2] && S.reach[1] === S.reach[2] && S.path, `toutes les cases accessibles depuis chaque camp (${S.reach[0]}/${S.reach[2]})`, S.reach);
  ok(S.doors.length >= 10 && S.doors.every(d => d.ok), `${S.doors.length} portes franchissables`, S.doors.filter(d => !d.ok));
  ok(S.wins.length >= 10 && S.wins.every(w => w.walk), `${S.wins.length} fenêtres infranchissables à pied`, S.wins.filter(w => !w.walk));
  ok(S.wins.every(w => w.shootHigh && !w.shootLow), 'tirs possibles à travers les fenêtres, bloqués par l\'allège', S.wins.filter(w => !w.shootHigh || w.shootLow));
  ok(S.walls.length >= 6 && S.walls.every(w => w.held), `${S.walls.length} murs extérieurs infranchissables`, S.walls.filter(w => !w.held));
  ok(S.stairs.length === 2 && S.stairs.every(s => s.top > 2.9 && s.deck > 2.9), 'escaliers praticables jusqu\'aux deux toits-terrasses', S.stairs);
  ok(S.sofaHit === true, 'le mobilier arrête les balles');
  ok(S.ceiling === true, 'le plafond bloque les tirs depuis le toit');
  // mobilier Poly Haven chargé (rendu réaliste)
  await pg.waitForTimeout(3000);
  const ph = await pg.evaluate(() => { let n = 0, names = new Set(); window.__paf.MAP().group.traverse(o => { if (o.isInstancedMesh) { n++; } }); return n; });
  ok(ph >= 20, 'modèles Poly Haven instanciés (' + ph + ' groupes)');
  // performance (rendu de la scène seule, vue d'ensemble et vue au sol)
  const perf = await pg.evaluate(() => { const A = window.__paf, R = A.renderer, M = A.MAP(), c = A.camera, o = [];
    R.info.autoReset = false; for (const v of [[0, 1.6, -28, 0], [-10.5, 1.6, -6, 0], [0, 40, 30, 1]]) { A.PL().pos.set(v[0], 0, v[2]); c.position.set(v[0], v[1], v[2]); if (v[3]) c.lookAt(0, 0, 0); else c.lookAt(v[0], 1.4, v[2] + 10); R.info.reset(); R.render(A.scene, c); o.push({calls: R.info.render.calls, tris: R.info.render.triangles}); } R.info.autoReset = true; return o; });
  console.log('  rendu réaliste (appels, triangles) :', JSON.stringify(perf));
  ok(perf.every(p => p.calls < 260 && p.tris < 900000), 'budget de rendu tenu (< 260 appels, < 900 k triangles par vue)', perf);
  await pg.screenshot({path: path.join(__dirname, 'map9-reel.png')});
  // partie avec bots : 75 s, aucun bot bloqué
  console.log('Partie avec bots (75 s)');
  // la navigation des bots ne dépend pas du rendu : profil Performance pour que la CI sans GPU simule assez de temps de jeu
  // (le budget de rendu Réaliste est vérifié plus haut)
  await pg.evaluate(() => { const A = window.__paf; A.P().set.gp = 'perf'; A.applyGP(false); });
  await start('real');
  const T0 = await pg.evaluate(() => { const A = window.__paf; A.PL().prot = 1e9; return A.G.ents.filter(e => e.isBot).length; });
  const track = {}; let maxStill = 0;
  // échantillonnage en temps de jeu simulé (G.t) : le pas est plafonné à 0,05 s, donc sur une machine lente
  // (CI sans GPU) 75 s réelles ne font qu'une fraction de partie ; plafond de 6 min en temps réel
  const gt0 = await pg.evaluate(() => window.__paf.G.t), wall0 = Date.now();
  for (let t = 1.5; t <= 75; t += 1.5) {
    if (Date.now() - wall0 > 360000) { console.log('  plafond de temps réel atteint à', t, 's de jeu'); break; }
    await pg.waitForFunction(tt => window.__paf.G.t >= tt, gt0 + t, {timeout: 120000, polling: 100});
    const st = await pg.evaluate(() => window.__paf.G.ents.filter(e => e.isBot).map((e, i) => ({i, a: e.alive, x: e.pos.x, z: e.pos.z, y: e.pos.y, tgt: !!(e.ai && e.ai.vis)})));
    for (const s of st) { const k = track[s.i] || (track[s.i] = {x: s.x, z: s.z, still: 0, cells: new Set()}); if (s.a && !s.tgt && Math.hypot(s.x - k.x, s.z - k.z) < .15) k.still += 1.5; else k.still = 0; maxStill = Math.max(maxStill, k.still); k.x = s.x; k.z = s.z; k.cells.add(Math.round(s.x / 3) + ',' + Math.round(s.z / 3)); }
  }
  const G = await pg.evaluate(() => { const A = window.__paf, G = A.G; return {state: G.state, scores: G.scores, kills: G.ents.reduce((s, e) => s + e.kills, 0)}; });
  const cov = new Set(); Object.values(track).forEach(k => k.cells.forEach(c => cov.add(c)));
  console.log('  temps de jeu simulé', (await pg.evaluate(() => window.__paf.G.t) - gt0).toFixed(1) + ' s en', ((Date.now() - wall0) / 1000).toFixed(0) + ' s réelles');
  console.log('  bots', T0, 'éliminations', G.kills, 'zones visitées', cov.size, 'immobilité max', maxStill + ' s');
  ok(T0 >= 4 && G.kills >= 3, 'les bots combattent (' + G.kills + ' éliminations)');
  ok(maxStill <= 9, 'aucun bot bloqué plus de 9 s sans cible', maxStill);
  ok(cov.size >= 60, 'les bots parcourent la carte (' + cov.size + ' zones de 3 m)');
  await pg.screenshot({path: path.join(__dirname, 'map9-partie.png')});
  // rendu simple (profil sans textures photo) : construction sans erreur
  await start('toon');
  await pg.waitForTimeout(2500);
  const toon = await pg.evaluate(() => window.__paf.MAP().boxes.length);
  ok(toon === S.boxes, 'rendu simple : mêmes collisions que le rendu réaliste', [toon, S.boxes]);
  await pg.screenshot({path: path.join(__dirname, 'map9-simple.png')});
  // non-régression : les autres cartes se construisent toujours
  const others = await pg.evaluate(async () => { const A = window.__paf, P = A.P(), o = {}; P.set.gfx = 'real'; for (const m of ['ville', 'entrepot', 'medina']) { P.map = m; A.startMatch(); await new Promise(r => setTimeout(r, 2500)); o[m] = A.MAP().id === m && A.MAP().boxes.length > 100; } return o; });
  ok(Object.values(others).every(Boolean), 'les autres cartes se construisent toujours', others);
  ok(errs.length === 0, 'aucune erreur JavaScript', errs.slice(0, 5));
  ok(miss.length === 0, 'aucun fichier manquant', miss.slice(0, 5));
  await b.close(); srv.close();
  console.log(fail ? `ÉCHEC : ${fail} vérification(s)` : 'OK : Site d\'essai conforme');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
