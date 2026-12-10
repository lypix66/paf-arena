// Test de fumée : charge le jeu (www/) dans Chromium, lance chaque mode quelques secondes
// et échoue si une erreur JavaScript apparaît. Lancé par GitHub Actions avant de compiler l'APK.
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www');
const TYPES = {'.html':'text/html','.js':'application/javascript','.glb':'model/gltf-binary','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.bin':'application/octet-stream','.mp3':'audio/mpeg','.ogg':'audio/ogg'};
const srv = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
});
(async () => {
  await new Promise(ok => srv.listen(0, ok));
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const b = await chromium.launch({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing', '--autoplay-policy=no-user-gesture-required']});
  const pg = await b.newPage({viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true}); pg.setDefaultTimeout(120000); // rendu logiciel lent en CI (MSAA mobile)
  const errs = [], fails = [];
  pg.on('pageerror', e => errs.push('JS: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
  pg.on('response', r => { if (r.status() >= 400 && !r.url().includes('fonts.g')) fails.push(r.status() + ' ' + r.url()); });
  await pg.route('**/fonts.googleapis.com/**', r => r.fulfill({body: '', contentType: 'text/css'}));
  await pg.goto(url);
  await pg.waitForFunction(() => window.__paf && window.__paf.SOL && window.__paf.SOL.ok, null, {timeout: 90000});
  console.log('menu prêt');
  for (const mode of ['tdm', 'ffa', 'gun', 'zomb']) {
    await pg.evaluate(m => { const A = window.__paf, P = A.P(); P.mode = m; A.startMatch(); }, mode);
    await pg.waitForFunction(() => window.__paf.G.state === 'play', null, {timeout: 60000});
    const t0 = await pg.evaluate(() => performance.now());
    await pg.waitForTimeout(8000);
    const st = await pg.evaluate(() => ({state: window.__paf.G.state, hp: Math.round(window.__paf.PL().hp)}));
    console.log(mode, JSON.stringify(st));
    await pg.screenshot({path: path.join(__dirname, 'smoke-' + mode + '.png'), timeout: 120000});
  }
  await b.close(); srv.close();
  if (fails.length) console.log('Fichiers manquants :\n' + fails.join('\n'));
  if (errs.length || fails.length) { console.log('ÉCHEC\n' + errs.join('\n')); process.exit(1); }
  console.log('OK : aucun problème');
})().catch(e => { console.error(e); process.exit(1); });
