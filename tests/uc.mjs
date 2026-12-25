// 3D görünüm testi (dev sunucusu açıkken): menüden geçiş, çizim, kaydırma, panel arka planı, uçan para konumu,
// 2.5D ve üstten görünüme dönüş, WebGL yoksa 2.5D’ye düşme, Sultanahmet ve Kız Kulesi çevresinde sürüş.
// Kullanım: node tests/uc.mjs [url] [sürüş saniyesi]
import { pw } from './lib.mjs';

const url = process.argv[2] || 'http://localhost:5173/',
  SURE = +(process.argv[3] || 45);
const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const check = (c, m) => { if (!c) errors.push('BEKLENTİ: ' + m); console.log((c ? '✓ ' : '✗ ') + m); };

async function ac(ad, kayit = {}, once) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => errors.push(ad + ': ' + e.message));
  p.on('console', (m) => { if ((m.type() === 'error' || (m.type() === 'warning' && /THREE|shader|WebGL: INVALID/i.test(m.text()))) && !(ad === 'webgl yok' && m.type() === 'warning')) errors.push(ad + ' konsol: ' + m.text().slice(0, 300)); });
  await p.addInitScript((k) => Object.entries({ 'yk-name': 'Test', 'yk-geri-sayim': '0', 'yk-karar': '0', 'yk-ogretici': '0', 'yk-hepsi-acik': '1', 'yk-3d-olcek': '1', ...k }).forEach(([a, b]) => localStorage.getItem(a) ?? localStorage.setItem(a, b)), kayit);
  if (once) await p.addInitScript(once);
  await p.goto(url);
  await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 });
  await p.waitForTimeout(500);
  return p;
}
const gorunen = (p) => p.evaluate(() => ['cv', 'cv3d', 'cv3dust'].filter((i) => !document.getElementById(i).hidden).join());
const sec = (p, v) => p.evaluate((v) => { const s = document.getElementById('viewMode'); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }, v);
/** bir tuvalde kaç ayrı renk var (boş kare ayıklanır) */
const renkSay = (p, sel) => p.evaluate((sel) => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  window.__yk.tazele(); // 3D tuval kare bitince boşalır
  const g = c.getContext('2d'); g.drawImage(document.querySelector(sel), 0, 0, 64, 64);
  const d = g.getImageData(0, 0, 64, 64).data, s = new Set();
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) s.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
  return s.size;
}, sel);
const isinla = (p, x, y) => p.evaluate(async ([x, y]) => {
  const g = await import('/src/sim/grid.ts'), P = window.__yk.G.player;
  const q = g.ROADS.filter((r) => g.tch(r[0], r[1]) !== 'T').sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0];
  Object.assign(P, { x: q[0], y: q[1], tx: q[0], ty: q[1], moving: false });
}, [x, y]);

async function gecis() {
  const p = await ac('geçiş');
  check((await gorunen(p)) === 'cv', 'varsayılan görünüm 2.5D tuvali');
  check((await p.$$eval('#viewMode option', (o) => o.map((x) => x.value + '=' + x.textContent).join('|'))).endsWith('3d=3D (Deneme)'), 'listede 3D (Deneme) var');
  await sec(p, '3d');
  await p.waitForFunction(() => !document.getElementById('cv3d').hidden, null, { timeout: 30000 });
  check((await gorunen(p)) === 'cv3d,cv3dust', '3D seçilince yalnız 3D tuvaller görünür');
  check((await p.evaluate(() => localStorage.getItem('yk-gorunum'))) === '3d', 'seçim kaydedilir');
  await p.click('#start .role[data-role="taxi"]');
  await p.waitForTimeout(3000);
  check((await renkSay(p, '#cv3d')) > 40, '3D sahne çiziliyor');
  const ps = await p.evaluate(async () => { const v = await import('/src/render/view.ts'); return [v.playerScr.x, v.playerScr.y, v.VW, v.VH]; });
  check(ps[0] > ps[2] * 0.2 && ps[0] < ps[2] * 0.8 && ps[1] > ps[3] * 0.35 && ps[1] < ps[3] * 0.85, 'oyuncunun ekrandaki yeri doğru: ' + ps.map(Math.round));
  // kaydırma: parmak ekranda sağ yukarı → 45° kamerada kuzey ya da doğu, 2.5D ile aynı
  const yon = async () => {
    // araç ölçüm boyunca kıpırdamaz: köşe kaydırma verilen yönü hemen uygulayıp tüketmesin
    await p.evaluate(() => { const G = window.__yk.G, P = G.player; G.brake = true; window.eski = [P.moving, P.stun]; P.moving = false; P.stun = 99; });
    await p.mouse.move(150, 500); await p.mouse.down(); await p.mouse.move(215, 435, { steps: 4 }); await p.mouse.up();
    return p.evaluate(async () => { const w = JSON.stringify((await import('/src/sim/movement.ts')).want), P = window.__yk.G.player; [P.moving, P.stun] = window.eski; return w; });
  };
  const y3 = await yon();
  // sorgu paneli: donmuş kare 3D tuvalden
  const panel = await p.evaluate(async () => {
    // panel kareyi blob olarak alır: yakalanan görsel okunup renkleri sayılır
    let blob = null;
    const u = URL.createObjectURL;
    URL.createObjectURL = (x) => ((blob = x), u.call(URL, x));
    const c = await import('/src/dialog/comic.ts');
    c.panelScene();
    for (let i = 0; i < 40 && !blob; i++) await new Promise((r) => setTimeout(r, 50));
    URL.createObjectURL = u;
    if (!blob) return 0;
    const im = await createImageBitmap(blob), k = document.createElement('canvas'); k.width = k.height = 64;
    const g = k.getContext('2d'); g.drawImage(im, 0, 0, 64, 64);
    const d = g.getImageData(0, 0, 64, 64).data, s = new Set();
    for (let i = 0; i < d.length; i += 4) s.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
    return s.size;
  });
  check(panel > 40, 'sorgu panelinin arka planı 3D kareden yakalanıyor');
  await sec(p, '2.5d');
  await p.waitForTimeout(700);
  check((await gorunen(p)) === 'cv' && (await renkSay(p, '#cv')) > 40, '2.5D’ye dönünce eski tuval çiziliyor');
  check(y3 && y3 !== 'null' && y3 === (await yon()), 'kaydırma 3D’de 2.5D ile aynı yönü veriyor: ' + y3);
  await sec(p, 'ustten');
  await p.waitForTimeout(700);
  check((await gorunen(p)) === 'cv' && (await renkSay(p, '#cv')) > 40, 'üstten görünüm çiziliyor');
  await sec(p, '3d');
  await p.waitForTimeout(1500);
  check((await gorunen(p)) === 'cv3d,cv3dust' && (await renkSay(p, '#cv3d')) > 40, 'yeniden 3D');
  await p.close();
}
async function webglYok() {
  const p = await ac('webgl yok', { 'yk-gorunum': '3d' }, () => {
    const f = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : f.call(this, t, ...a); };
    const e = console.error; console.error = (...a) => (/WebGL/.test(String(a[0])) ? 0 : e(...a));
  });
  await p.waitForFunction(() => localStorage.getItem('yk-gorunum') === '2.5d', null, { timeout: 20000 });
  check((await gorunen(p)) === 'cv' && (await renkSay(p, '#cv')) > 20, 'WebGL yoksa 2.5D ile devam');
  await p.close();
}
async function surus(ad, x, y) {
  const p = await ac(ad, { 'yk-gorunum': '3d' });
  await p.click('#start .role[data-role="taxi"]');
  await p.waitForFunction(() => !document.getElementById('cv3d').hidden, null, { timeout: 30000 });
  await isinla(p, x, y);
  await p.evaluate(() => { let n = 0; window.kare = () => n; const f = () => (n++, requestAnimationFrame(f)); f(); });
  let son = Date.now() + SURE * 1000, yol = 0, once = null, panel = 0, i = 0, enUcgen = 0, enDoku = 0, n0 = await p.evaluate(() => window.kare()), t0 = Date.now(), o;
  while (Date.now() < son) {
    const adim = Date.now();
    // parmak: dört çapraz yön sırayla (45° kamerada dört ana yön)
    const [dx, dy] = [[60, -60], [60, 60], [-60, 60], [-60, -60]][(i++ * 7 + (i >> 2)) % 4];
    await p.mouse.move(180, 480); await p.mouse.down(); await p.mouse.move(180 + dx, 480 + dy, { steps: 3 }); await p.mouse.up();
    const r = await p.evaluate(() => {
      const G = window.__yk.G, end = document.getElementById('end'), comic = document.getElementById('comic');
      if (!comic.hidden) { const b = document.querySelector('#answers button'); if (b) b.click(); return { panel: 1 }; }
      if (end && !end.hidden) return { bitti: 1 };
      G.brake = false; G.money = Math.max(G.money, 5000);
      return { x: G.player.x, y: G.player.y, o: window.__yk.uc() };
    });
    // sorgu sürüş süresinden yemesin; birkaç panelden sonra yenisi açılmaz
    if (r.panel) { son += Date.now() - adim + 450; if (++panel === 6) await p.evaluate(() => { window.__yk.G.invuln = 999; }); }
    if (r.o) {
      o = r.o; enUcgen = Math.max(enUcgen, o.ucgen); enDoku = Math.max(enDoku, o.doku);
      if (once) { const d = Math.hypot(r.x - once.x, r.y - once.y); if (d < 14) yol += d; }
      once = r;
    }
    if (r.bitti) break;
    await p.waitForTimeout(450);
  }
  const kare = ((await p.evaluate(() => window.kare())) - n0) / ((Date.now() - t0) / 1000);
  check(yol > 5, `${ad}: araç 3D’de sürüldü (${yol.toFixed(0)} kare, ${panel} panel adımı)`);
  // görsel sayfaları (küçük + büyütülmüş, bahçe katmanları) ve ~50 zemin karosu; dolaşınca ~111’de sabitlenir
  check(enDoku < 140 && enUcgen < 400000, `${ad}: en çok ${enUcgen} üçgen, ${enDoku} doku, ${o.cagri} çizim çağrısı`);
  console.log(`  ${ad}: sahne hazırlığı ${o.js} ms, WebGL gönderimi ${o.gl} ms; yazılımla çizimde ${kare.toFixed(1)} kare/sn`);
  await p.close();
}
/** kalite kademesinin kararları, çizimsiz: kare süresi kademenin ve geçen sürenin işlevi */
async function kademeler() {
  const p = await ac('kademe');
  const o = await p.evaluate(async () => {
    const K = await import('/src/render/kalite.ts?deneme'), kos = (ad, f, sn) => {
      K.kaliteMod(ad);
      let t = 0, degisim = 0;
      while (t < sn * 1000) { const ms = f(K.kademe().uc, t / 1000); t += ms; if (K.kaliteKare(ms)) degisim++; }
      return { uc: K.kademe().uc, degisim };
    };
    const v = (ms) => Math.max(1, Math.ceil(ms / 16.7)) * 16.7; // ekran yenilemesine yuvarlanır
    return {
      acilis: kos('a', (uc, t) => (t < 9 ? 70 : 16.7), 90),
      sinir: kos('b', (uc) => v(9 * uc * uc), 180),
      islemci: kos('c', () => 80, 60),
      tekrar: (kos('d', () => 80, 60), kos('e', () => 16.7, 20), kos('d', () => 80, 5)),
    };
  });
  check(o.acilis.uc === 2.5, `açılışta takılan telefon sonra tam netliğe döner (${o.acilis.uc})`);
  check(o.sinir.uc >= 1 && o.sinir.uc < 1.5 && o.sinir.degisim < 14, `sınırdaki telefon gidip gelmez: 3 dakikada ${o.sinir.degisim} değişim`);
  check(o.islemci.uc === 0.85, 'çok yavaş cihaz en hafif kademeye iner');
  check(o.tekrar.uc === 0.85, 'görünümün kademesi hatırlanır, öteki görünümünkine karışmaz');
  await p.close();
}
/** çözünürlük ayarı sahte saatle: kare süresi (ms) çözünürlüğün işlevi */
async function netlik(ad, sure, uygun) {
  // karar pencere boyuna bağlı değil: küçük pencere yazılımla çizimde testi hızlandırır
  const p = await browser.newPage({ viewport: { width: 120, height: 210 }, deviceScaleFactor: 3 });
  p.on('pageerror', (e) => errors.push(`${ad}: ${e.message}`));
  await p.addInitScript((sure) => {
    for (const [k, v] of Object.entries({ 'yk-name': 'R', 'yk-geri-sayim': '0', 'yk-ogretici': '0', 'yk-hepsi-acik': '1', 'yk-gorunum': '3d' })) localStorage.setItem(k, v);
    const f = new Function('o', 'return ' + sure), raf = window.requestAnimationFrame.bind(window);
    let v = performance.now(), son = 0;
    window.sayi = 0;
    performance.now = () => v;
    window.requestAnimationFrame = (c) => raf((g) => {
      if (g !== son) { son = g; window.sayi++; v += f(window.__yk?.uc?.()?.olcek || 2.5); }
      c(v);
    });
  }, sure);
  await p.goto(url);
  await p.waitForFunction(() => window.__yk?.uc?.() && window.sayi > 620, null, { timeout: 150000 });
  const o = await p.evaluate(() => window.__yk.uc().olcek);
  check(uygun(o), `${ad}: çözünürlük ${o.toFixed(2)}`);
  await p.close();
}
await Promise.all([
  kademeler(),
  netlik('hızlı telefon', '16.7', (o) => o === 2.5),
  netlik('ekran 30 kareye sabit', '33.3', (o) => o === 2.5),
  netlik('yavaş telefon', '6 * o * o + 4', (o) => o >= 1.4 && o < 2.4),
]);
// geçiş ve sürüşler birbirinden bağımsız sayfalar
await Promise.all([gecis().then(webglYok), surus('Sultanahmet', 121, 169), surus('Kız Kulesi', 143, 161)]);
await browser.close();
if (errors.length) { console.error([...new Set(errors)].join('\n')); process.exit(1); }
console.log('3D görünüm testi geçti');
