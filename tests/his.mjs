// Oyun hissi testi (dev sunucusu açıkken): köşe kaydırma, biniş/iniş yaylanması ve kapı sesi, kovalama nabzı,
// akıcı çizimin oyun konumlarını bozmaması, 3D’de en çok iki turist etiketi, gün sonu hedef çubuğu, prototipte kapalı.
// Kullanım: node tests/his.mjs [url] [çıktı klasörü]
import fs from 'fs';
import { pw } from './lib.mjs';

const url = process.argv[2] || 'http://localhost:5173/';
const out = process.argv[3] || 'test-results/his';
fs.mkdirSync(out, { recursive: true });
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const check = (c, m) => { if (!c) errors.push('BEKLENTİ: ' + m); console.log((c ? '✓ ' : '✗ ') + m); };

async function open(ad, kayit = {}, rol = 'taxi') {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(ad + ': ' + e.message));
  await page.addInitScript((k) => {
    performance.setResourceTimingBufferSize(3000);
    Object.entries({ 'yk-name': 'Test Reis', 'yk-geri-sayim': '0', 'yk-ogretici': '0', 'yk-hepsi-acik': '1', ...k }).forEach(([a, b]) => localStorage.setItem(a, b));
  }, kayit);
  await page.goto(url);
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 30000 });
  await page.evaluate(async () => {
    const yuklu = performance.getEntriesByType('resource').map((e) => e.name);
    window.im = (m) => import(yuklu.find((u) => u.split('?')[0].endsWith('/src/' + m + '.ts')) || '/src/' + m + '.ts');
    const M = (window.M = {});
    for (const [k, m] of Object.entries({ mov: 'sim/movement', grid: 'sim/grid', game: 'sim/game', bus: 'sim/bus', career: 'sim/career', ucar: 'ui/career', akis: 'render/akis', view: 'render/view' })) M[k] = await im(m);
  });
  if (rol) { await page.click(`#start .role[data-role="${rol}"]`); await page.waitForFunction(() => window.__yk?.G); }
  return page;
}
/** aracı kavşağın ortasına `uzak` kare kala sürerken yan yola kaydırır */
const kose = (p, uzak) => p.evaluate((uzak) => {
  const { mov, grid } = M, G = window.__yk.G, P = G.player, R = grid.isRoad;
  const [x, y] = grid.ROADS.find(([x, y]) => R(x - 1, y) && R(x + 1, y) && R(x, y + 1) && x > 60 && x < 200);
  G.paused = false; G.invuln = 9; G.thr = 1; G.brake = false; G.pax = G.pax.filter((q) => q.state !== 'wait' || Math.abs(q.x - x) + Math.abs(q.y - y) > 2);
  Object.assign(P, { x: x - uzak, y, tx: uzak > 0 ? x : x + 1, ty: y, dir: [1, 0], moving: true, stun: 0 });
  mov.setWant([0, 1]);
  const s = { x: P.x - x, y: P.y - y, moving: P.moving };
  mov.move(P, 1 / 60);
  G.paused = true;
  s.dir = P.dir.slice(); s.sonX = P.x - x;
  return s;
}, uzak);

async function surus() {
  const p = await open('sürüş');
  let k = await kose(p, 0.2);
  check(k.x === 0 && k.dir[1] === 1 && k.sonX === 0, 'köşe kaydırma: ortaya 0,2 kare kala verilen dönüş hemen uygulandı');
  k = await kose(p, -0.2);
  check(k.x === 0 && k.dir[1] === 1, 'köşe kaydırma: ortayı 0,2 kare geçince de dönüş oldu');
  k = await kose(p, 0.4);
  check(k.moving && k.dir[0] === 1, 'köşe kaydırma: 0,4 kare uzakta araç yoluna devam etti');
  const y = await p.evaluate(async () => {
    const G = window.__yk.G, P = G.player, sesler = [], eski = M.bus.bus.juice;
    M.bus.bus.juice = (t) => { sesler.push(t); };
    const q = G.pax.find((q) => q.state === 'wait' && !q.look.tourist);
    if (P.carry) P.carry = null;
    M.game.board(P, q);
    const o = { yay: P.yayT, ses: sesler.includes('kapi'), oran: M.akis.yaylanma({ isPlayer: true, yayT: 0.21 }), dur: M.akis.yaylanma({ isPlayer: true, yayT: 0 }) };
    M.bus.bus.juice = eski;
    G.invuln = 9; G.paused = false;
    await new Promise((r) => setTimeout(r, 900));
    o.son = P.yayT;
    return o;
  });
  check(y.yay > 0.2 && y.ses && y.son === 0, 'biniş: kapı sesi çaldı, yaylanma başladı ve bitti');
  check(y.oran[0] > 1.03 && y.oran[1] < 0.95 && y.dur[1] === 1, 'yaylanma: araç basılıp genişliyor, sonra eski hâline dönüyor');
  // yavaş telefonda (kare 120 ms) oyun ağır çekime girmez
  const ag = await p.evaluate(async () => {
    const m = await im('main'), G = window.__yk.G, raf = window.requestAnimationFrame;
    window.requestAnimationFrame = () => 0;
    G.paused = false;
    const c = G.clock;
    m.loop(m.lastFrame + 120);
    window.requestAnimationFrame = raf;
    return G.clock - c;
  });
  check(Math.abs(ag - 0.12) < 0.001, `yavaş kare: 120 ms’lik karede oyun ${(ag * 1000).toFixed(0)} ms ilerledi`);
  // kovalama nabzı: ekranın sol alt kenarı kovalanırken renk değiştirir
  const n = await p.evaluate(async () => {
    const G = window.__yk.G, P = G.player, kose = async () => {
      let en = -99;
      for (let i = 0; i < 25; i++) {
        G.paused = false; // bu arada açılan bir yolculuk olayı ölçümü durdurmasın
        await new Promise(requestAnimationFrame);
        const c3 = document.getElementById('cv3dust'), k = c3.hidden ? 1 : c3.width / 390;
        // 3D’de nabız üst katmana çizilir: renk saydamlıkla ağırlıklı okunur
        const d = (c3.hidden ? M.view.ctx : c3.getContext('2d')).getImageData(2 * k, 420 * k, 6 * k, 60 * k).data;
        let f = 0;
        for (let j = 0; j < d.length; j += 4) f += ((d[j] - (d[j + 1] + d[j + 2]) / 2) * d[j + 3]) / 255;
        en = Math.max(en, f / (d.length / 4));
      }
      return en;
    };
    G.brake = true; G.thr = 0; G.invuln = 99;
    for (const e of G.ents) e.chase = false;
    const once = await kose();
    const e = G.ents.find((e) => !e.isPlayer && e.kind === 'taxi') || G.ents.find((e) => !e.isPlayer);
    // oyun “atlattın” deyip kovalamayı bitirmesin
    e.target = P; e.stun = 99; Object.defineProperty(e, 'chase', { get: () => true, set() {}, configurable: true });
    const sonra = await kose();
    return { once, sonra };
  });
  check(n.sonra > n.once + 12, `kovalama: ekran kenarı kızardı (${n.once.toFixed(0)} → ${n.sonra.toFixed(0)})`);
  await p.screenshot({ path: out + '/kovalama.png' });
  // akıcı çizim: kare bitince konumlar oyunun kendi konumlarıdır
  const a = await p.evaluate(() => {
    const G = window.__yk.G, P = G.player; G.paused = false; let sapma = 0;
    for (let i = 0; i < 30; i++) {
      const x = P.x, y = P.y;
      M.akis.akisBasla(1 / 60);
      sapma = Math.max(sapma, Math.hypot(P.x - x, P.y - y));
      M.akis.akisBitir();
      if (P.x !== x || P.y !== y) return null;
      if (i > 3 && i < 12) P.x += 0.06; else if (i >= 12 && i < 20) P.y += 0.06;
    }
    return sapma;
  });
  check(a > 0.02 && a < 0.35, `akıcı çizim: köşe yumuşadı (en çok ${a?.toFixed(2)} kare), konumlar bozulmadı`);
  await p.close();
}
async function prototip() {
  const p = await open('prototip', { 'yk-prototip': '1', 'yk-gorunum': 'ustten' });
  const k = await kose(p, 0.2);
  check(k.x < 0 && k.moving, 'prototip: köşe kaydırma kapalı');
  const y = await p.evaluate(() => { const G = window.__yk.G; G.player.carry = null; M.game.board(G.player, G.pax.find((q) => q.state === 'wait')); return G.player.yayT; });
  check(!y, 'prototip: yaylanma kapalı');
  await p.close();
}
async function turist() {
  const p = await open('turist', { 'yk-gorunum': '3d', 'yk-3d-olcek': '1' });
  await p.waitForFunction(() => window.__yk.uc?.(), null, { timeout: 60000 });
  const n = await p.evaluate(async () => {
    const G = window.__yk.G, P = G.player; G.brake = true; G.thr = 0; G.invuln = 99;
    const yer = M.grid.ROADS.filter((r) => Math.hypot(r[0] - P.x, r[1] - P.y) < 6);
    const T = G.pax.filter((q) => q.state === 'wait').slice(0, 9);
    T.forEach((q, i) => { const r = yer[(i * 7) % yer.length]; Object.assign(q, { x: r[0], y: r[1], t: 999 }); q.look = { ...q.look, tourist: true }; });
    let say = 0, en = 0;
    const pr = CanvasRenderingContext2D.prototype, f = pr.fillText;
    pr.fillText = function (s, ...a) { if (/TURİST/.test(s)) say++; return f.call(this, s, ...a); };
    for (let i = 0; i < 6; i++) { say = 0; await new Promise(requestAnimationFrame); en = Math.max(en, say); }
    pr.fillText = f;
    return en;
  });
  check(n >= 1 && n <= 2, `3D: 9 turistte ${n} etiket basıldı (en çok 2)`);
  await p.close();
}
async function hedef(rol) {
  const p = await open('hedef-' + rol, { 'yk-mod': 'kariyer' }, null);
  const h = await p.evaluate(() => {
    const c = M.career.newCareer(Date.now()), H = (r) => M.career.sonrakiHedef(c, r)?.ne, o = [];
    c.kasa = 225000; o.push(H('taxi')); c.araclar.push({ tip: 'eski' }); o.push(H('taxi')); c.plakaPay = 0.125; o.push(H('taxi'));
    c.araclar.push({ tip: 'yeni' }); o.push(H('taxi')); c.plakaPay = 1; o.push(H('taxi'));
    c.tag.araclar.push({ seviye: 0 }); o.push(M.career.sonrakiHedef(c, 'tag').seviye);
    return o;
  });
  if (rol === 'taxi') check(JSON.stringify(h) === JSON.stringify(['eski', 'hisse', 'yeni', 'plaka', null, 1]), 'hedef sırası: ' + h.join(' → '));
  await p.click(`#start .role[data-role="${rol}"]`);
  await p.waitForTimeout(500);
  await p.click(`#careerBody button[data-act="${rol}:gunduz"]`);
  await p.click('#kararDuz');
  const basladi = await p.waitForFunction(() => window.__yk?.G?.career, null, { timeout: 8000 }).then(() => 1, () => 0);
  if (!basladi) { errors.push(rol + ': vardiya başlamadı'); return p.close(); }
  await p.evaluate(() => { window.__yk.G.money = 4000; window.__yk.G.busy = false; M.bus.bus.end('time'); });
  await p.waitForTimeout(1600);
  const el = await p.evaluate(() => { const e = document.getElementById('endHedef'); e.scrollIntoView({ block: 'center' }); return { gizli: e.hidden, metin: e.innerText.trim(), en: e.querySelector('u')?.offsetWidth }; });
  check(!el.gizli && /^Sonraki hedef: .+(kaldı\)|Hazır!)$/.test(el.metin), `gün sonu (${rol}): “${el.metin}”`);
  await p.screenshot({ path: `${out}/hedef-${rol}.png` });
  await p.close();
}
await Promise.all([surus(), prototip(), turist(), hedef('taxi').then(() => hedef('tag'))]);
await browser.close();
if (errors.length) { console.error([...new Set(errors)].join('\n')); process.exit(1); }
console.log('Oyun hissi testi geçti');
