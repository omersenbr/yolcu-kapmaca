// Sahne testi (geliştirme sunucusu gerekir: npm run dev): sorgu paneli, cevaplar ve dövüş mini oyunu.
import { createRequire } from 'module';
import { execSync } from 'child_process';
import fs from 'fs';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
const url = process.argv[2] || 'http://localhost:5173/';
const out = process.argv[3] || 'test-results';
fs.mkdirSync(out, { recursive: true });
const browser = await pw.chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => localStorage.setItem('yk-name', 'Test Reis'));
await page.goto(url);
await page.waitForSelector('#loading', { state: 'detached' });
await page.click('#start .role[data-role="tag"]');
await page.waitForTimeout(1200);
// Tag'ci taksicilere yakalandı: sorgu → (gerekirse) dövüş
page.evaluate(() => { const y = window.__yk; y.G.busy = true; y.G.paused = true; y.tagScenes.tagVsTaxi(2); });
await page.waitForTimeout(900);
await page.screenshot({ path: `${out}/10-sorgu.png` });
for (let i = 0; i < 40; i++) {
  if (await page.$eval('#comic', (e) => e.hidden)) break;
  const punch = await page.$('.ans.punch');
  if (punch) { for (let k = 0; k < 30; k++) await punch.click().catch(() => {}); await page.screenshot({ path: `${out}/11-dovus.png` }); await page.waitForTimeout(7500); continue; }
  await page.keyboard.press('1');
  await page.waitForTimeout(500);
}
await page.screenshot({ path: `${out}/12-sonuc.png` });
// yolculuk içi olay kartı (kariyer mekaniği): ilk seçeneği seç, panel kapanmalı
await page.evaluate(() => { const y = window.__yk; if (!document.getElementById('comic').hidden) return; y.G.busy = true; y.G.paused = true;
  const p = y.G.pax.find((q) => q.state === 'wait'); y.rideEvents.rideEvent(p); });
await page.waitForTimeout(700);
await page.screenshot({ path: `${out}/13-olay-karti.png` });
const olay = await page.$eval('#panel', (e) => e.innerText.replace(/\s+/g, ' '));
console.log('olay kartı: ' + olay.slice(0, 120));
if (!/Yolculukta/.test(olay)) errors.push('olay kartı açılmadı');
await page.keyboard.press('1');
await page.waitForTimeout(500);
await page.keyboard.press('1');
await page.waitForTimeout(800);
if (!(await page.$eval('#comic', (e) => e.hidden))) errors.push('olay kartı kapanmadı');
// dövüş sürerken gün biterse dövüş bırakılmalı: tuşlar yutulmaz, sonuç gelmez
const sizinti = await page.evaluate(async () => {
  const y = window.__yk, bekle = (ms) => new Promise((r) => setTimeout(r, ms));
  y.G.busy = y.G.paused = true;
  y.openPanel('fight', '', []);
  let bitti = false, duyuldu = false;
  y.fight(1, [y.LOOK.taxi2], y.LOOK.taxi1, '', {}).then(() => (bitti = true));
  await bekle(500);
  y.end('time');
  await bekle(1500);
  addEventListener('keydown', () => (duyuldu = true), { once: true });
  dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
  return { bitti, duyuldu };
});
if (sizinti.bitti || !sizinti.duyuldu) errors.push('gün bitince dövüş sürüyor: ' + JSON.stringify(sizinti));
// süreli soru açıkken gün biter ve yeni oyun başlarsa eski sorgu sürmemeli, yeni oyunun paneline dokunmamalı
await page.click('#again');
await page.waitForTimeout(1200);
await page.evaluate(() => { const y = window.__yk; y.G.busy = y.G.paused = true; y.taxiScenes.taxiVsPolice(false); });
await page.waitForTimeout(600);
await page.evaluate(() => window.__yk.end('time'));
await page.waitForTimeout(900);
await page.click('#again');
await page.waitForTimeout(800);
const eski = await page.evaluate(() => { document.querySelectorAll('#answers .ans').forEach((b) => b.click()); return new Promise((r) => setTimeout(() => r({ panel: !document.getElementById('comic').hidden, para: window.__yk.G.money, no: window.__yk.G.sessionId }), 500)); });
if (eski.panel || eski.para < -100 || eski.no < 3) errors.push('eski sorgu yeni oyuna karıştı: ' + JSON.stringify(eski));
// navigasyon yolu: kopuksuz, yolda, uçları doğru
const kotuYol = await page.evaluate(async () => {
  const { findPath } = await import('/src/sim/pathfinding.ts'), { ROADS, isRoad } = await import('/src/sim/grid.ts');
  let k = 0;
  for (let i = 0; i < 60; i++) {
    const a = ROADS[(i * 997) % ROADS.length], b = ROADS[(i * 3571 + 13) % ROADS.length], y = findPath(a[0], a[1], b[0], b[1]);
    if (!y.length || y[0].join() !== a.slice(0, 2).join() || y.at(-1).join() !== b.slice(0, 2).join() ||
      y.some((q, j) => !isRoad(q[0], q[1]) || (j && Math.abs(q[0] - y[j - 1][0]) + Math.abs(q[1] - y[j - 1][1]) !== 1))) k++;
  }
  return k;
});
if (kotuYol) errors.push(kotuYol + ' hatalı navigasyon yolu');
// Faz 2: dönüş oku, telsiz bandı, fiş = kasa, kişiye özel manşet
const faz2 = await page.evaluate(async () => {
  const mv = await import('/src/sim/movement.ts'), fx = await import('/src/render/surusfx.ts'), { isRoad, DIRS } = await import('/src/sim/grid.ts');
  const tz = await import('/src/ui/telsiz.ts'), { kasa, ozet } = await import('/src/sim/fis.ts'), $ = (i) => document.getElementById(i);
  const y = window.__yk, G = y.G, P = G.player, bekle = (ms) => new Promise((r) => setTimeout(r, ms)), h = [];
  G.busy = G.paused = false;
  $('comic').hidden = true;
  G.ents = [P]; G.pax = []; G.checks = []; G.invuln = 99;
  for (let i = 0; i < 60 && !P.moving; i++) { mv.setWant(DIRS.find((d) => isRoad(Math.round(P.x) + d[0], Math.round(P.y) + d[1]))); await bekle(50); }
  // yan yola istek: ok çıkar, dönünce ya da süresi dolunca kaybolur
  let ok = false;
  for (let i = 0; i < 80 && !ok; i++) { mv.setWant([P.dir[1], P.dir[0]]); const t = fx.turnHint(); ok = !!t && t.donus && isRoad(t.x + t.to[0], t.y + t.to[1]); if (!ok) await bekle(50); }
  if (!ok) h.push('dönüş oku çıkmadı');
  await bekle(1500);
  if (fx.turnHint()) h.push('dönüş oku kalkmadı');
  // DUR: istenen yön aracın yanında bekler
  G.brake = true;
  await bekle(1300);
  mv.setWant([P.dir[1], P.dir[0]]);
  await bekle(1200);
  const d = fx.turnHint();
  if (!d || d.donus) h.push('DUR’da bekleyen yön oku yok');
  // telsiz: oyun durmadan görünür, 3,5 sn sonra kapanır
  tz.telsiz('dalga', { etkinlik: 'Konser çıkışı', semt: 'Kadıköy' });
  await bekle(250);
  if ($('telsiz').hidden || !/Kadıköy/.test($('telsizTxt').textContent) || G.paused) h.push('telsiz bandı çıkmadı: ' + $('telsizTxt').textContent);
  for (let i = 0; i < 100 && !$('telsiz').hidden; i++) await bekle(100);
  if (!$('telsiz').hidden) h.push('telsiz bandı kapanmadı');
  kasa('yolculuk', 1234); kasa('ceza', -300); ozet('radarCeza'); ozet('radarCeza');
  const top = Object.values(G.fis).reduce((a, b) => a + b, 0);
  if (top !== G.money) h.push(`fiş ${top}, kasa ${G.money}`);
  y.end('time');
  await bekle(1600);
  if (!/TEST REİS/.test($('endHead').textContent)) h.push('özel manşet yok: ' + $('endHead').textContent);
  const say = (t) => (/−/.test(t) ? -1 : 1) * +t.replace(/\D/g, '');
  const satir = [...document.querySelectorAll('#fisRows li b')].map((b) => say(b.textContent));
  if (satir.includes(0) || satir.reduce((a, b) => a + b, 0) !== say($('endMoney').textContent)) h.push('fiş satırları NET KÂR etmiyor: ' + satir + ' / ' + $('endMoney').textContent);
  return h;
});
errors.push(...faz2);
await page.screenshot({ path: `${out}/14-fis.png` });
console.log(errors.length ? 'HATALAR:\n' + errors.join('\n') : 'Konsol hatası yok');
await browser.close();
process.exit(errors.length ? 1 : 0);
