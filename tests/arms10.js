// Phase 10 : assemblage normalisé des armes. Pour chaque arme et chaque accessoire compatible :
//  - compatibilité : seules les combinaisons prévues par les points d'attache sont acceptées (matrice de référence) ;
//  - échelle : longueur hors tout du modèle = longueur réelle relevée (± 4 %) ;
//  - aucun accessoire flottant : chaque pièce ajoutée touche le modèle de l'arme ou une autre pièce ajoutée (écart ≤ 3 mm) ;
//  - aucun accessoire ne traverse l'axe du canon en avant de la bouche (silencieux, frein) : il est coaxial ;
//  - visée résolue (centre optique défini) et départ du coup sur l'axe du canon ;
//  - rendu sans erreur JS.
// Les tests ne remplacent pas le contrôle visuel : voir l'onglet « Banc » de l'armurerie.
// Usage : node tests/arms10.js
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www');
const TYPES = {'.html':'text/html','.js':'application/javascript','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.mp3':'audio/mpeg','.txt':'text/plain'};
const srv = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
});
let fails = 0;
const ok = (c, m, x) => { if (!c || process.env.V) console.log((c ? '  ok  ' : '  ÉCHEC ') + m + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };
// incompatibilités qui doivent rester refusées (armes sans rail, revolvers, fusil d'époque...)
const MUST_REFUSE = [['lee', 'optic', 'holo'], ['lee', 'optic', 'rds'], ['lee', 'under', 'vgrip'], ['det', 'optic', 'rds'], ['webley', 'muzzle', 'supp'],
  ['det', 'mag', 'ext'], ['dbs', 'optic', 'x3'], ['m60', 'under', 'laser'], ['pi', 'muzzle', 'supp'], ['pi', 'mag', 'ext'], ['sn', 'optic', 'rds'], ['rak', 'under', 'vgrip']];
const MUST_ACCEPT = [['ar', 'optic', 'rds'], ['m4', 'under', 'vgrip'], ['ak', 'optic', 'holo'], ['lee', 'optic', 'x3'], ['hunt', 'optic', 'x3'], ['pi', 'optic', 'rds'],
  ['ak', 'mag', 'ext'], ['m4', 'muzzle', 'supp'], ['scorp', 'muzzle', 'supp']];
(async () => {
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing']});
  const pg = await b.newPage({viewport: {width: 844, height: 390}}); pg.setDefaultTimeout(120000); // rendu logiciel lent en CI (MSAA mobile)
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:' + srv.address().port + '/index.html');
  await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  console.log('== Compatibilité');
  const comp = await pg.evaluate(([R, A0]) => { const A = window.__paf; return {r: R.map(q => A.attOk(...q)), a: A0.map(q => A.attOk(...q))}; }, [MUST_REFUSE, MUST_ACCEPT]);
  MUST_REFUSE.forEach((q, i) => ok(!comp.r[i], 'refusé : ' + q.join(' / ')));
  MUST_ACCEPT.forEach((q, i) => ok(comp.a[i], 'accepté : ' + q.join(' / ')));
  console.log('== Assemblage de chaque arme avec chaque accessoire compatible');
  const ids = await pg.evaluate(() => Object.keys(window.__paf.WRIG));
  let n = 0;
  for (const id of ids) {
    const res = await pg.evaluate(async id => {
      const A = window.__paf, T = THREE, out = []; await A.xmLoadW(id);
      const S = A.WRIG[id], base = {optic: 'base', muzzle: 'base', barrel: 'base', under: 'base', mag: 'base', stock: 'base'};
      // échelle
      { const g = A.gunsmithBuild(id, 'usine', base); g.updateMatrixWorld(true); const bb = new T.Box3(); g.children.forEach(m => { if (m.isMesh && m.userData.src) bb.expandByObject(m); });
        out.push({k: 'scale', L: +(bb.max.z - bb.min.z).toFixed(3), ref: S.L}); }
      for (const s of ['optic', 'muzzle', 'barrel', 'under', 'mag', 'stock']) for (const o of Object.keys(A.ATT[s].o)) {
        if (o === 'base' || !A.attOk(id, s, o)) continue;
        const a = Object.assign({}, base, {[s]: o}); const g = A.gunsmithBuild(id, 'usine', a); g.updateMatrixWorld(true);
        const gun = [], v = new T.Vector3();
        g.traverse(m => { if (!m.isMesh || !m.userData.src) return; const P = m.geometry.attributes.position, I = m.geometry.index; const used = new Uint8Array(P.count); for (let k = 0; k < I.count; k++) used[I.getX(k)] = 1;
          for (let i = 0; i < P.count; i += 1) if (used[i]) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); gun.push(v.clone()); } });
        // pièces ajoutées : groupe « att » (et extensions rattachées au chargeur)
        const parts = []; const G = g.getObjectByName('att'); if (G) G.children.forEach(c => parts.push(c));
        if (g.userData.mag) g.userData.mag.children.forEach(c => parts.push(c));
        const boxes = parts.map(p => { const bb = new T.Box3(); p.traverse(m => { if (m.isMesh && !(m.material && m.material.blending === T.AdditiveBlending) && m.geometry.parameters?.height !== 6) bb.expandByObject(m); }); return bb; }).filter(bb => !bb.isEmpty());
        // distance de chaque pièce au modèle de l'arme ou aux autres pièces
        const dGun = bb => { let d = 9; for (const p of gun) { const q = bb.distanceToPoint(p); if (q < d) d = q; if (d === 0) break; } return d; };
        let worst = 0; boxes.forEach((bb, i) => { let d = dGun(bb); for (let j = 0; j < boxes.length && d > 0; j++) if (j !== i) { const e = bb.clone().expandByScalar(.0005); if (e.intersectsBox(boxes[j])) d = Math.min(d, 0); } worst = Math.max(worst, d); });
        // coaxialité des pièces de bouche
        let ax = 0; if (s === 'muzzle' || s === 'barrel') { const mz = g.userData.muzzle.position; boxes.forEach(bb => { if (bb.max.z < mz.z + .3) { const c = bb.getCenter(new T.Vector3()); if (bb.min.z < (g.userData.rig ? g.userData.rig.mz.z : 0) + .005) ax = Math.max(ax, Math.abs(c.x), Math.abs(c.y - g.userData.rig.mz.y)); } }); }
        const U = g.userData;
        out.push({k: s + ':' + o, parts: boxes.length, gap: +worst.toFixed(4), ax: +ax.toFixed(4), sight: !!(U.sR || U.sightY != null), mz: [+U.muzzle.position.x.toFixed(4), +(U.muzzle.position.y - (U.rig ? U.rig.mz.y : U.muzzle.position.y)).toFixed(4)]});
      }
      return out; }, id);
    for (const r of res) {
      if (r.k === 'scale') { ok(Math.abs(r.L - r.ref) / r.ref < .04, `${id} : longueur ${r.L} m (réelle ${r.ref} m)`, r); continue; }
      n++;
      ok(r.parts > 0, `${id} + ${r.k} : pièce construite`, r);
      ok(r.gap <= .003, `${id} + ${r.k} : fixé à l'arme (écart ${r.gap} m)`, r);
      ok(r.ax <= .002, `${id} + ${r.k} : coaxial au canon`, r);
      ok(r.sight, `${id} + ${r.k} : visée résolue`, r);
      ok(Math.abs(r.mz[0]) < .002 && Math.abs(r.mz[1]) < .002, `${id} + ${r.k} : départ du coup sur l'axe`, r);
    }
  }
  console.log(`  ${n} combinaisons arme + accessoire contrôlées`);
  ok(errs.length === 0, 'aucune erreur JS', errs.slice(0, 5));
  console.log(fails ? `\n${fails} contrôle(s) en défaut` : '\nTous les contrôles sont passés');
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
