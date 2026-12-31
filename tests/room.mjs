// Oda testi (dev sunucusu açıkken): lobi, düzen ve rol seçimi, 30 kişilik oda, sıra çubuğu ve tablo,
// polis çevirmesi, yakalanınca nezaret ve dönüş, maç sonu sıralaması.
// Kullanım: node tests/room.mjs [url] [çıktı klasörü]
import fs from 'fs';
import { pw, fakeClock } from './lib.mjs';

const url = process.argv[2] || 'http://localhost:5173/';
const out = process.argv[3] || 'test-results/room';
fs.mkdirSync(out, { recursive: true });
const browser = await pw.chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(fakeClock);
await page.addInitScript(() => {
  localStorage.clear();
  localStorage.setItem('yk-name', 'Test Reis');
  localStorage.setItem('yk-gorunum', 'ustten'); // binlerce kare: ekran kartsız ortamda 3D dakikalar sürer
  localStorage.setItem('yk-geri-sayim', '0');
  localStorage.setItem('yk-ogretici', '0'); localStorage.setItem('yk-hepsi-acik', '1');
});
await page.goto(url);
await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 30000 });
await page.waitForTimeout(1200);
const check = (cond, msg) => { if (!cond) errors.push('BEKLENTİ: ' + msg); console.log((cond ? '✓ ' : '✗ ') + msg); };

// ana ekran: Oda seçilince polis düğmesi çıkar
check(await page.$eval('#start .role.police', (b) => b.hidden), 'hızlı günde polis düğmesi gizli');
await page.click('#modeSel button[data-m="oda"]');
await page.waitForTimeout(100);
check(await page.$eval('#start .role.police', (b) => !b.hidden), 'Oda seçilince polis düğmesi göründü');
await page.click('#start .role[data-role="police"]');
await page.waitForTimeout(300);
check(await page.$eval('#sh-room', (e) => !e.hidden && e.classList.contains('th-police')), 'lobi açıldı, polis seçili ve sayfa mavi');
await page.click('#roomBody button[data-duzen="15-15"]');
check(await page.$eval('#roomBody button[data-rol="police"]', (b) => b.disabled), '15-15 düzeninde polis yeri yok');
check(await page.$eval('#roomBody .rseats', (e) => e.children.length) === 30, 'lobide 30 koltuk');
await page.click('#roomBody button[data-duzen="12-12-6"]');
await page.click('#roomBody button[data-rol="police"]');
await page.screenshot({ path: `${out}/01-lobi.png` });
await page.click('#roomBody button[data-go]');
await page.evaluate(() => window.__fake.start(21));
await page.evaluate(() => window.__fake.step(60, 1000 / 30));
const s0 = await page.evaluate(() => {
  const G = window.__yk.G;
  return { n: G.room.seats.length, pol: G.room.seats.filter((s) => s.rol === 'police').length, role: G.role, kind: G.player.kind };
});
check(s0.n === 30 && s0.pol === 6 && s0.role === 'police' && s0.kind === 'police', `oda kuruldu: ${s0.n} koltuk, ${s0.pol} polis, oyuncu polis aracında`);
check(await page.$eval('#roomBar', (e) => !e.hidden), 'sıra çubuğu görünüyor');
check(await page.$eval('#ckBtn', (e) => !e.hidden), 'çevirme düğmesi görünüyor');
check(await page.$eval('#taskCard', (e) => e.hidden), 'odada hedef kartı yok');
// çevirme: düğmeye basınca kurulur, düğme beklemeye geçer
await page.dispatchEvent('#ckBtn', 'pointerdown');
await page.evaluate(() => window.__fake.step(3, 1000 / 30));
// botlar da çevirme kurabilir; kendi çevirmen ilk karede bir Tag yakalayıp kalkmış da olabilir
const ck = await page.evaluate(() => ({ n: window.__yk.G.room.cevirmeler.filter((c) => c.sahip === window.__yk.G.room.me).length, yak: window.__yk.G.room.me.yakalama, dis: document.getElementById('ckBtn').disabled }));
check((ck.n === 1 || ck.yak === 1) && ck.dis, `çevirme kuruldu, düğme beklemede (${JSON.stringify(ck)})`);
// oda tablosu
await page.click('#roomBar');
await page.evaluate(() => window.__fake.step(2, 1000 / 30));
check(await page.$eval('#roomTbl', (e) => e.children.length) === 30, 'oda tablosunda 30 satır');
await page.screenshot({ path: `${out}/02-tablo.png` });
await page.click('#roomTblX');
// dünya akar, botlar kazanır
await page.evaluate(async () => {
  const F = window.__fake;
  for (let i = 0; i < 2400; i++) {
    if (!document.getElementById('comic').hidden && i % 6 === 0) { const b = document.querySelector('#answers .punch') || document.querySelector('#answers button'); if (b) b.click(); }
    F.step(1, 1000 / 30);
    if (i % 30 === 0) await F.realFrame();
  }
});
const s1 = await page.evaluate(() => {
  const G = window.__yk.G;
  return { teslim: G.room.seats.reduce((a, s) => a + s.teslim, 0), para: G.room.seats.filter((s) => s.ctrl === 'bot').reduce((a, s) => a + s.para, 0) };
});
check(s1.teslim > 10 && s1.para > 0, `botlar yolcu taşıdı ve kazandı (${s1.teslim} teslim)`);
// yakalanma: nezaret, maç sürer, süre dolunca dönüş
await page.evaluate(() => { const G = window.__yk.G; if (!document.getElementById('comic').hidden) return; G.busy = false; G.paused = false; });
await page.evaluate(() => window.__yk.end('hapis'));
const o1 = await page.evaluate(() => ({ out: !!window.__yk.G.out, over: window.__yk.G.over, bar: !document.getElementById('roomOut').hidden }));
check(o1.out && !o1.over, 'yakalanınca maç bitmedi, oyuncu nezarette');
await page.evaluate(async () => { const F = window.__fake; for (let i = 0; i < 30 * 40; i++) { F.step(1, 1000 / 30); if (!document.getElementById('comic').hidden && i % 6 === 0) { const b = document.querySelector('#answers .punch') || document.querySelector('#answers button'); if (b) b.click(); } if (i % 30 === 0) await F.realFrame(); } });
check(await page.evaluate(() => !window.__yk.G.out && !window.__yk.G.over), 'süre dolunca şehre döndü');
// maç sonu
await page.evaluate(() => { const G = window.__yk.G; G.time = 0.2; });
await page.evaluate(async () => { const F = window.__fake; for (let i = 0; i < 600; i++) { if (!document.getElementById('end').hidden) break; if (!document.getElementById('comic').hidden && i % 6 === 0) { const b = document.querySelector('#answers .punch') || document.querySelector('#answers button'); if (b) b.click(); } F.step(1, 1000 / 30); if (i % 10 === 0) await F.realFrame(); } F.step(60, 1000 / 30); });
await page.waitForTimeout(800);
check(await page.$eval('#end', (e) => !e.hidden), 'maç sonu ekranı açıldı');
check(await page.$$eval('#lbEnd .roomtbl li', (l) => l.length) === 30, 'maç sonunda 30 kişilik sıralama');
check(await page.$eval('#again', (b) => b.textContent.length > 0), 'Yeni oda düğmesi hazır');
await page.screenshot({ path: `${out}/03-son.png` });
await browser.close();
if (errors.length) {
  console.log('\nHATALAR:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('\nOda (tarayıcı) testi geçti');
