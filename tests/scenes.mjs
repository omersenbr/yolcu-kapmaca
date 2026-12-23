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
console.log(errors.length ? 'HATALAR:\n' + errors.join('\n') : 'Konsol hatası yok');
await browser.close();
process.exit(errors.length ? 1 : 0);
