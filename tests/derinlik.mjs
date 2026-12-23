// Oynanış derinliği testi (dev sunucusu açıkken): günün kararı, kilit trafik, rol yetenekleri, mikro olaylar,
// araç bakımı, semt itibarı; prototip modunda hepsinin kapalı olduğu.
// Kullanım: node tests/derinlik.mjs [url] [çıktı klasörü]
import fs from 'fs';
import { pw } from './lib.mjs';

const url = process.argv[2] || 'http://localhost:5173/';
const out = process.argv[3] || 'test-results/derinlik';
fs.mkdirSync(out, { recursive: true });
const browser = await pw.chromium.launch();
const errors = [];
const check = (c, m) => { if (!c) errors.push('BEKLENTİ: ' + m); console.log((c ? '✓ ' : '✗ ') + m); };

async function open(ad, kayit = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await page.addInitScript(() => performance.setResourceTimingBufferSize(3000));
  page.on('pageerror', (e) => errors.push(ad + ': ' + e.message));
  await page.addInitScript((k) => {
    if (sessionStorage.getItem('t')) return;
    localStorage.clear();
    Object.entries({ 'yk-name': 'Test Reis', 'yk-geri-sayim': '0', 'yk-ogretici': '0', 'yk-hepsi-acik': '1', ...k }).forEach(([a, b]) => localStorage.setItem(a, b));
    sessionStorage.setItem('t', '1');
  }, kayit);
  await page.goto(url);
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 30000 });
  await page.waitForTimeout(600);
  // modüller ve küçük yardımcılar: dünya, sahne açılmasın diye testin elinde durur
  await page.evaluate(async () => {
    // sayfanın yüklediği kopya alınır (dosya düzenlenince vite adrese ?t= ekler, düz adres ikinci bir kopya açar)
    const yuklu = performance.getEntriesByType('resource').map((e) => e.name);
    const im = (m) => import(yuklu.find((u) => u.split('?')[0].endsWith('/src/' + m + '.ts')) || '/src/' + m + '.ts');
    const M = (window.M = {});
    for (const [k, m] of Object.entries({ trafik: 'sim/trafik', yet: 'sim/yetenek', mikro: 'sim/mikro', bakim: 'sim/bakim', itibar: 'sim/itibar', karar: 'sim/karar', career: 'sim/career', room: 'sim/room', mov: 'sim/movement', upd: 'sim/update', state: 'sim/state', content: 'sim/content', grid: 'sim/grid', game: 'sim/game', ride: 'sim/ridelife', pax: 'sim/passengers', nav: 'ui/navmap', ai: 'sim/ai', sahne: 'dialog/rideEvents', taxi: 'dialog/taxiScenes', tag: 'dialog/tagScenes' })) M[k] = await im(m);
    // Math.random geçici olarak sabitlenir
    window.sabit = (v, fn) => { const r = Math.random; Math.random = () => v; try { return fn(); } finally { Math.random = r; } };
    // Tag’cide yolcuların %12’si kılık değiştirmiş sivil polistir; onlar eşya unutmaz, testte sıradan yolcu istenir
    window.yolcu = (ek = {}) => { let look; do look = M.pax.mkLook(); while (look.sting || look.tourist); const G = window.__yk.G, P = G.player, s = M.grid.STREETS.find((q) => Math.abs(q[0] - P.x) + Math.abs(q[1] - P.y) > 12);
      return { x: Math.round(P.x), y: Math.round(P.y), dx: s[0], dy: s[1], dest: M.grid.district(s[0], s[1]), m: 20, driven: 20, fare: 250, state: 'ride', claim: null, look, ...ek }; };
  });
  return page;
}
/** paneldeki tek düğmeli konuşmaları geçer, seçenek çıkınca n. seçeneğe basar (n null ise seçeneği bekletir) */
const sec = (page, n) => page.evaluate(async (n) => {
  const comic = document.getElementById('comic'), bekle = (ms) => new Promise((r) => setTimeout(r, ms));
  let secildi = false;
  for (let i = 0; i < 200 && !comic.hidden; i++) {
    const b = [...document.querySelectorAll('#answers button')];
    if (b.length > 1 && !secildi) { secildi = true; b[n].click(); }
    else if (b.length === 1) b[0].click();
    await bekle(60);
  }
  return comic.hidden;
}, n);
const kariyer = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('yk-kariyer')));

async function kariyerTaksi() {
  const p = await open('kariyer-taksi', { 'yk-mod': 'kariyer' });
  await p.click('#start .role[data-role="taxi"]');
  await p.waitForTimeout(400);
  // --- 1) günün kararı
  await p.click('#careerBody button[data-act="taxi:gunduz"]');
  await p.waitForTimeout(200);
  check((await p.$$('#kararlar .kkart')).length === 3 && (await p.$eval('#start', (e) => !e.hidden)), 'vardiyadan önce taksiciye 3 karar kartı');
  await p.screenshot({ path: `${out}/01-karar-taksi.png` });
  await p.click('#kararX');
  check(await p.$eval('#kararOv', (e) => e.hidden) && (await p.$eval('#sh-career', (e) => !e.hidden)), 'Vazgeç kariyer sayfasına döner, vardiya başlamaz');
  const k0 = (await kariyer(p)).kasa;
  await p.click('#careerBody button[data-act="taxi:gunduz"]');
  await p.click('#kararlar [data-karar="cay"]');
  await p.waitForTimeout(400);
  const a = await p.evaluate(() => { const G = window.__yk.G; return { karar: G.karar, dur: G.mods.durakciMul, saat: document.getElementById('time').textContent }; });
  check(a.karar === 'cay' && a.dur === 0.5 && k0 - (await kariyer(p)).kasa === 1000 && a.saat === '05:00', `çay ısmarlandı: kasadan ₺1.000, durakçı ×${a.dur}`);
  const m = await p.evaluate(() => { const c = JSON.parse(localStorage.getItem('yk-kariyer')), K = window.M.career, n = Date.now(), d = K.shiftMods(c, 'taxi', n);
    const o = (r, id) => { const x = K.shiftMods(c, r, n, id), y = K.shiftMods(c, r, n); return [x.fuelMul / y.fuelMul, x.yildizEk, x.fareMul / y.fareMul, x.supheEk, x.bahsisMul, x.yakinYolcuSn]; };
    return { d, klima: o('taxi', 'klima'), taks: o('taxi', 'taksimetre'), koku: o('tag', 'koku'), boost: o('tag', 'boost') }; });
  const ya = (x, y) => Math.abs(x - y) < 1e-9;
  check(ya(m.klima[0], 1.15) && m.klima[1] === 0.5 && ya(m.taks[2], 1.2) && m.taks[3] === 0.2 && m.koku[4] === 1.4 && m.koku[1] === 0.4 && m.boost[5] > 0, 'kart çarpanları mods() içinde');
  // --- durakçı: çay yarı ihtimalle salar; ihlal itibarı düşürür
  const t = await p.evaluate(() => { const G = window.__yk.G, M = window.M; G.paused = true;
    const ara = (x, y, m) => M.grid.ZONES.find((z) => x >= z.x0 - m && x <= z.x1 + m && y >= z.y0 - m && y <= z.y1 + m), oy = (z) => Math.round((z.y0 + z.y1) / 2);
    // komşusu olmayan, durakçısı bekleyen bir durak
    const z = M.grid.ZONES.find((z) => z !== G.stand && G.ents.some((e) => e.zone === z && !e.chase) && ara(Math.round((z.x0 + z.x1) / 2), oy(z), 2) === z && !ara(z.x1 + 4, oy(z), 2) && ara(z.x1 + 4, oy(z), 4) === z), pp = { x: Math.round((z.x0 + z.x1) / 2), y: Math.round((z.y0 + z.y1) / 2), look: {} };
    const semt = M.grid.district(pp.x, pp.y), kov = () => G.ents.filter((e) => e.turf && e.chase).length, sil = () => G.ents.forEach((e) => { if (e.zone) { e.chase = false; e.turf = false; } });
    const sabit = window.sabit, r = {};
    sabit(0.9, () => M.taxi.turfCheck(pp)); r.salindi = kov(); r.it0 = M.itibar.itibarOf(semt);
    sabit(0.1, () => M.taxi.turfCheck(pp)); r.kovalandi = kov(); r.it1 = M.itibar.itibarOf(semt); sil();
    G.itibar[semt] = 45; sabit(0.1, () => M.taxi.turfCheck(pp)); r.sevilen = kov(); sil();
    // küs semt: iki kare daha uzaktan görür
    const uz = { x: z.x1 + 4, y: pp.y, look: {} }, s2 = M.grid.district(uz.x, uz.y);
    G.itibar[s2] = 0; sabit(0.1, () => M.taxi.turfCheck(uz)); r.uzakNormal = kov(); sil();
    G.itibar[s2] = -50; sabit(0.1, () => M.taxi.turfCheck(uz)); r.uzakKus = kov(); sil();
    G.itibar = {}; G.stats.itibar = {}; G.ihlalSemt = null; return r; });
  check(t.salindi === 0 && t.kovalandi > 0 && t.it0 === 0 && t.it1 === -15, `durak çayı salar ya da kovalar; ihlal itibarı ${t.it1}`);
  check(t.sevilen === 0 && t.uzakNormal === 0 && t.uzakKus > 0, 'sevilen semtte salınır, küs semtte daha uzaktan kovalanır');
  // --- 6) itibar: teslim +6, şikayet −15; 5) kir/hasar yıldız ve şikayet
  const it = await p.evaluate(async () => { const G = window.__yk.G, M = window.M, r = {}; const yil = () => [-2, -1.7, -1.4, -1.1, -0.8].reduce((a, e) => a + M.ride.rating(window.yolcu({ puanEk: e }), false), 0);
    const y = (s) => { const q = window.yolcu(); window.sabit(0.9, () => M.ride.rideDone(q, 200, s)); return [q.dest, G.stats.puanlar[G.stats.puanlar.length - 1]]; };
    const [d] = y(false); r.teslim = G.itibar[d]; r.sayac = G.stats.itibar[d]; y(true); r.sikayet = G.itibar[d];
    const y1 = window.sabit(0.5, yil); G.bakim.kir = 60; r.carp = M.bakim.sikayetCarpani() / G.mods.complaintMul; r.yildiz = [y1, window.sabit(0.5, yil)]; G.bakim.kir = 0;
    r.hasar = M.bakim.hasarEkle(); r.h = G.bakim.hasar; r.B = M.content?.ECO.bakim || (await import('/src/sim/content.ts')).ECO.bakim; return r; });
  check(it.teslim === 6 && it.sayac === 6 && it.sikayet === -9, `itibar: teslim +6, şikayet −15 (${it.teslim} → ${it.sikayet})`);
  check(it.carp === 1.4 && it.yildiz[1] < it.yildiz[0] && it.hasar >= it.B.hasarMin && it.hasar <= it.B.hasarMax && it.h === it.hasar && it.B.hasarMax * 5 < it.B.hasarEsik, `hasar tek olayda duman çıkarmaz; kirli araç: şikayet ×${it.carp}, yıldız ${it.yildiz.join(' → ')}; hasar +${it.hasar}`);
  // --- görüntü: hasar dumanı, çamur, kilit trafik, itibar noktaları
  await p.evaluate(() => { const G = window.__yk.G, M = window.M; G.bakim.kir = 80; G.bakim.hasar = 70; G.stats.itibar = {}; for (const s of ['Şişli', 'Kadıköy', 'Beşiktaş', 'Üsküdar']) { G.itibar[s] = 70; G.stats.itibar[s] = 70; } for (const s of ['Bakırköy', 'Beyoğlu', 'Esenler', 'Ümraniye']) { G.itibar[s] = -60; G.stats.itibar[s] = -60; }
    const P = G.player, kare = []; let q = [Math.round(P.x), Math.round(P.y)];
    const d = M.grid.DIRS.find((v) => M.grid.isRoad(q[0] + v[0], q[1] + v[1])); for (let i = 1; i < 6 && M.grid.isRoad(q[0] + d[0] * i, q[1] + d[1] * i); i++) kare.push([q[0] + d[0] * i, q[1] + d[1] * i]);
    G.jams = [{ kareler: kare, t: 50, toplam: 80, yer: 'x', kopru: false }, { kareler: [[128, 116], [129, 116], [130, 116], [131, 116], [132, 116]], t: 50, toplam: 80, yer: 'x', kopru: true }]; });
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}/02-kir-duman-kilit.png` });
  await p.evaluate(() => { const G = window.__yk.G; G.paused = false; document.getElementById('mini').click(); });
  await p.waitForTimeout(300);
  await p.evaluate(() => { for (let i = 0; i < 2; i++) document.getElementById('mapOut').click(); });
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/03-harita-itibar-kilit.png` });
  await p.click('#mapX');
  // --- vardiya sonu: kir, hasar ve itibar kayda yazılır; garajda yıkama ve sanayi
  await p.evaluate(() => { const G = window.__yk.G; G.jams = []; window.__yk.end('time'); });
  await p.waitForTimeout(1200);
  let c = await kariyer(p);
  check(c.emanet.taxi.kir >= 15 && c.emanet.taxi.hasar === 70 && c.itibar['Şişli'] === 70 && c.itibar['Bakırköy'] === -60, `kayıt: kir ${c.emanet.taxi.kir}, hasar ${c.emanet.taxi.hasar}, itibar Şişli ${c.itibar['Şişli']}`);
  check(/hasarlı/.test(await p.$eval('#endWhy', (e) => e.textContent)), 'gün sonunda hasar uyarısı');
  await p.click('#again');
  check(await p.$eval('#kararOv', (e) => !e.hidden), 'sonraki vardiyada da karar kartı sorulur');
  await p.click('#kararX');
  await p.evaluate(() => { const c = JSON.parse(localStorage.getItem('yk-kariyer')); c.kasa = 50000; localStorage.setItem('yk-kariyer', JSON.stringify(c)); });
  await p.reload();
  await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 30000 });
  await p.waitForTimeout(500);
  await p.click('#start .role[data-role="taxi"]');
  await p.waitForTimeout(300);
  await p.click('#careerBody .ctab[data-tab="garaj"]');
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/04-garaj-bakim.png` });
  await p.click('#careerBody button[data-act="yika"]');
  await p.click('#careerBody button[data-act="sanayi"]');
  c = await kariyer(p);
  check(c.emanet.taxi.kir === 0 && c.emanet.taxi.hasar === 0 && c.kasa === 50000 - 400 - 3450, `yıkama ve sanayi: kir 0, hasar 0, kasa ₺${c.kasa}`);
  check(await p.$eval('#careerBody button[data-act="yika"]', (b) => b.disabled), 'temiz araç yeniden yıkanmaz');
  await p.close();
}

async function kariyerTag() {
  const p = await open('kariyer-tag', { 'yk-mod': 'kariyer' });
  await p.click('#start .role[data-role="tag"]');
  await p.waitForTimeout(400);
  await p.click('#careerBody button[data-act="tag:gece"]');
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/05-karar-tag.png` });
  await p.click('#kararlar [data-karar="avukat"]');
  await p.waitForTimeout(1500); // sayfa çevirme bitsin
  // avukat sigortası: polis sorgusu kaybedilse de araç bağlanmaz
  await p.evaluate(() => { const G = window.__yk.G; G.busy = true; G.paused = true; Object.assign(window.M.content.DLG.tagPolice, { start: 1 }); for (const k of ['withPax', 'noPax']) window.M.content.DLG.tagPolice[k].nodes = { start: { q: '?', opts: [{ t: 'a', d: 0 }, { t: 'b', d: 0 }] } }; window.M.tag.tagVsPolice(false); });
  for (let i = 0; i < 260 && !(await p.$eval('#comic', (e) => e.hidden)); i++) {
    await p.evaluate(() => { const b = [...document.querySelectorAll('#answers button')]; if (b.length) b[b.length - 1].click(); });
    await p.waitForTimeout(50);
  }
  const s = await p.evaluate(() => { const G = window.__yk.G; return { over: G.over, ceza: G.fis.ceza, bitti: G.sigortaBitti, ikinci: window.M.karar.sigorta() }; });
  check(!s.over && s.bitti && s.ceza === -750 && s.ikinci === 0, `avukat sigortası: araç bağlanmadı, ceza ₺${s.ceza}, ikinci kez çalışmaz`);
  // --- 3) gizli mod
  const g = await p.evaluate(() => { const G = window.__yk.G, M = window.M, P = G.player, r = {}; G.paused = true; G.pax.length = 0; G.invuln = 0;
    const tk = G.ents.filter((e) => e.kind === 'taxi').slice(0, 2); tk.forEach((e, i) => { e.x = P.x + 4 + i; e.y = P.y; M.ai.startChase(e, P); });
    G.paused = false; M.room.cmd({ t: 'yetenek' }); r.cd = G.yetenekCD; r.kovalayan = G.ents.filter(M.ai.onPlayer).length;
    tk[0].x = P.x + 1; r.gorulen = window.sabit(0, () => M.ai.witness(P, 'aldın'));
    const y = window.yolcu({ state: 'wait' }); G.pax.push(y); M.game.arrive(P); r.bindi = !!P.carry || G.busy;
    r.tekrar = M.yet.yetenek(); G.pax.length = 0; G.paused = true; for (let i = 0; i < 130; i++) M.yet.yetenekTick(0.05); r.bitti = !M.yet.gizli(); r.cd2 = G.yetenekCD; return r; });
  check(g.cd === 30 && g.kovalayan === 0 && g.gorulen === 0 && !g.bindi && !g.tekrar && g.bitti && g.cd2 > 20, `gizli mod: iz kayboldu, gören yok, yolcu binmedi, 6 sn’de bitti (bekleme ${g.cd2.toFixed(0)} sn)`);
  await p.evaluate(() => { const G = window.__yk.G; G.yetenekCD = 0; G.paused = false; G.invuln = 0; });
  await p.keyboard.press('e');
  await p.waitForTimeout(500);
  check(await p.$eval('#yetBtn', (b) => b.classList.contains('acik')), 'E tuşu yeteneği açar, düğme yanar');
  await p.screenshot({ path: `${out}/06-gizli-mod.png` });
  await p.evaluate(() => { window.__yk.G.gizliT = 0; });
  // --- boost: yakında ek yolcu
  const b = await p.evaluate(() => { const G = window.__yk.G, M = window.M; G.paused = true; G.pax.length = 0; G.mods.yakinYolcuSn = 3; G.boostT = undefined; for (let i = 0; i < 100; i++) M.karar.yakinYolcuTick(0.1); const n = G.pax.length, P = G.player; return [n, G.pax.every((q) => Math.abs(q.x - P.x) + Math.abs(q.y - P.y) <= 13)]; });
  check(b[0] === 3 && b[1], `Uygulama Boost: 10 sn’de yakında ${b[0]} ek yolcu`);
  // --- 4) unutulan eşya: iade
  await p.evaluate(() => { const G = window.__yk.G, M = window.M; G.mods.yakinYolcuSn = 0; G.pax.length = 0; G.ents.forEach((e) => { if (e !== G.player) { e.x = 5; e.y = 5; e.chase = false; } }); const y = window.yolcu();
    window.sabit(0, () => M.ride.rideDone(y, 200, false)); window.__o = G.sonraOlay; G.stats.puanlar[G.stats.puanlar.length - 1] = 3; });
  check(await p.evaluate(() => { const o = window.__yk.G.sonraOlay; return !!o && o.t >= 3 && o.t <= 5; }), 'unutulan eşya 3–5 sn sonraya kuruldu');
  await p.evaluate(() => { const G = window.__yk.G; G.sonraOlay = null; G.busy = true; G.paused = true; window.M.sahne.sonraOlay(window.__o); });
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/07-unutulan-esya.png` });
  await sec(p, 0);
  const i1 = await p.evaluate(() => { const G = window.__yk.G, r = { iade: G.iade && G.iade.toplam, mark: !!window.M.nav.nav.mark }; const o = G.money; G.paused = true; G.busy = false; if (G.iade) { G.player.x = G.iade.x; G.player.y = G.iade.y; } window.M.mikro.mikroTick(0.05); r.para = G.money - o; r.yildiz = G.stats.puanlar[G.stats.puanlar.length - 1]; r.sayac = G.ozet.esyaIade; r.bitti = !G.iade; return r; });
  check(i1.iade === 15 && i1.mark && i1.para > 0 && i1.yildiz === 5 && i1.sayac === 1 && i1.bitti, `iade: 15 sn, +₺${i1.para}, 5 yıldız, manşet sayacı ${i1.sayac}`);
  // okut: %35 polis
  const ok = await p.evaluate(() => { const G = window.__yk.G, M = window.M; window.__o.puanNo = G.stats.puanlar.length - 1; const o = G.money, a = window.sabit(0.9, () => M.mikro.okut(window.__o)), pol = () => G.ents.filter((e) => e.kind === 'police' && M.ai.onPlayer(e)).length, r = { para: G.money - o, temiz: pol(), yildiz: G.stats.puanlar[G.stats.puanlar.length - 1] }; window.sabit(0.1, () => M.mikro.okut(window.__o)); r.takip = pol(); r.suc = G.suc; M.ai.clearChases(); G.suc = null; return r; });
  check(ok.para > i1.para && ok.temiz === 0 && ok.yildiz === 3 && ok.takip === 1 && ok.suc === 'esya', `okut: +₺${ok.para}, yıldız ${ok.yildiz}; kötü şansta polis peşte`);
  // --- POS krizi: 5 sn’lik kart, sonra teslim
  await p.evaluate(() => { const G = window.__yk.G, y = window.yolcu({ dx: Math.round(G.player.x), dy: Math.round(G.player.y) }); G.player.carry = y; G.pax = [y]; G.sonraOlay = null; G.iade = null; G.busy = true; G.paused = true; window.__t = G.stats.teslim; window.__m = G.money; window.M.sahne.posKrizi(y); });
  await p.waitForTimeout(400);
  check(await p.$eval('#timer', (e) => !e.hidden), 'POS krizinde süre sayacı var');
  await p.screenshot({ path: `${out}/08-pos-krizi.png` });
  await sec(p, 1);
  const pos = await p.evaluate(() => { const G = window.__yk.G; return { carry: !!G.player.carry, teslim: G.stats.teslim - window.__t, para: G.money - window.__m, fis: Object.values(G.fis).reduce((a, b) => a + b, 0) === G.money }; });
  check(!pos.carry && pos.teslim === 1 && pos.para > 0 && pos.fis, `POS krizi sonrası teslim oldu (+₺${pos.para}), fiş kasaya eşit`);
  await p.close();
}

async function hizliTaksi() {
  const p = await open('hızlı-taksi');
  await p.click('#start .role[data-role="taxi"]');
  await p.waitForTimeout(500);
  // --- 2) kilit trafik: yoğun saatte 2–3 parça, 5–8 kare, hız ×0,55, nitro etkisiz kılar
  const j = await p.evaluate(() => { const G = window.__yk.G, M = window.M, D = M.state.DF ? M.state.DF() : null, r = {}; G.paused = true; const P = G.player;
    const saat = (h) => { for (let t = 0; t < 3000; t += 1) { G.time = t; if (Math.abs(M.state.hourNow() - h) < 0.1) return true; } return false; };
    saat(13); for (let i = 0; i < 200; i++) M.trafik.trafikTick(0.1); r.ogle = G.jams.length;
    saat(8); for (let i = 0; i < 100; i++) M.trafik.trafikTick(0.1); r.n = G.jams.length; r.boy = G.jams.map((x) => x.kareler.length); r.sure = G.jams.map((x) => Math.round(x.toplam)); r.kopru = G.jams.filter((x) => x.kopru).length; r.tur = [...new Set(G.jams.flatMap((x) => x.kareler.map((k) => M.grid.tch(k[0], k[1]))))].join('');
    const k = G.jams[0].kareler[1], e = G.ents.find((q) => q !== P && q.kind === 'tag'), yer = [P.x, P.y];
    [P.x, P.y] = k; G.nitro = 0; const yavas = M.mov.speedOf(P); G.nitro = 1; const nitro = M.mov.speedOf(P); const kk = G.jamKare; G.jamKare = new Map(); const nitro0 = M.mov.speedOf(P); G.nitro = 0; const hizli = M.mov.speedOf(P); G.jamKare = kk; r.oran = +(yavas / hizli).toFixed(3); r.nitro = nitro === nitro0; [P.x, P.y] = yer;
    const ilk = G.jams.slice(); for (let i = 0; i < 1000; i++) M.trafik.trafikTick(0.1); r.degisti = G.jams.length >= 2 && !G.jams.some((x) => ilk.includes(x)); saat(13); for (let i = 0; i < 1000; i++) M.trafik.trafikTick(0.1); r.bitti = G.jams.length; return r; });
  check(j.ogle === 0 && j.n >= 2 && j.n <= 3 && j.boy.every((b) => b >= 5 && b <= 8) && j.sure.every((s) => s >= 60 && s <= 90) && j.kopru === 1 && /^[AKc]+$/.test(j.tur), `kilit trafik: ${j.n} parça, ${j.boy.join('/')} kare, ${j.sure.join('/')} sn, yol türü ${j.tur}`);
  check(j.oran === 0.55 && j.nitro && j.degisti && j.bitti === 0, `kilitte hız ×${j.oran}, nitro yarar, süresi dolan yer değiştirir, yoğun saat bitince kalkar`);
  // --- 3) telsizle sıkıştır
  const y = await p.evaluate(() => { const G = window.__yk.G, M = window.M, P = G.player, r = {}; G.paused = false; G.jams = [];
    G.ents.forEach((e) => { if (e !== P) { e.x = 5; e.y = 5; e.chase = false; e.revealed = 0; } }); r.hedefsiz = M.yet.yetenek(); r.cd0 = G.yetenekCD;
    const tag = G.ents.find((e) => e.kind === 'tag'), tk = G.ents.filter((e) => e.kind === 'taxi' && e !== P && !e.carry).slice(0, 3); tag.x = P.x + 5; tag.y = P.y; tag.revealed = 5; tk.forEach((e, i) => { e.x = P.x + 8 + i; e.y = P.y; });
    M.room.cmd({ t: 'yetenek' }); r.n = tk.filter((e) => e.chase && e.target === tag).length; r.cd = G.yetenekCD; r.yardim = G.assist === tag; return r; });
  check(!y.hedefsiz && y.cd0 === 0 && y.n === 2 && y.cd === 35 && y.yardim, `telsizle sıkıştır: ${y.n} taksi yönlendi, hedef yokken bekleme harcanmaz`);
  await p.waitForTimeout(300);
  check(/sn/.test(await p.$eval('#yetLbl', (e) => e.textContent)) && (await p.$eval('#yetBtn', (b) => b.disabled)), 'düğme bekleme süresini sayar');
  // okutulan eşya sorgusu
  await p.evaluate(() => { const G = window.__yk.G; G.suc = 'esya'; G.busy = true; G.paused = true; window.M.taxi.taxiVsPolice(false); });
  await p.waitForTimeout(400);
  check(/eşya/.test(await p.$eval('#panel', (e) => e.textContent)), 'okutma takibinde polis kayıp eşyayı sorar');
  await p.close();
}

async function polisOda() {
  const p = await open('oda-polis', { 'yk-mod': 'oda' });
  await p.evaluate(async () => { const m = await import('/src/ui/menu.ts'); m.startRole('police', undefined, { duzen: '10-10-10', seed: 7, ad: 'Test' }); });
  await p.waitForTimeout(600);
  const s = await p.evaluate(() => { const G = window.__yk.G, M = window.M, P = G.player, r = { room: !!G.room }; if (!G.room) return r; G.paused = false;
    const tags = G.ents.filter((e) => e.kind === 'tag'), tk = G.ents.filter((e) => e.kind === 'taxi'); G.ents.forEach((e) => { if (e !== P) { e.x = 5; e.y = 5; } });
    [tags[0], tags[1], tk[0], tk[1]].forEach((e, i) => { e.x = P.x + 1.5 + i; e.y = P.y; }); tags[0].carry = window.yolcu(); tags[1].carry = null; tk[0].kavgaT = G.clock + 99; tk[1].kavgaT = 0;
    M.yet.yetenek(); r.isaret = [tags[0], tags[1], tk[0], tk[1]].map((e) => M.yet.taranan(e)); r.cd = G.yetenekCD; r.t = G.taramaT; return r; });
  check(s.room && s.cd === 25 && s.t === 8 && s.isaret.join() === 'true,false,true,false', `plaka tarama: yolculu Tag ve kavgacı taksici işaretli (${s.isaret})`);
  await p.waitForTimeout(250);
  await p.screenshot({ path: `${out}/09-plaka-tarama.png` });
  await p.close();
}

async function prototip() {
  const p = await open('prototip', { 'yk-prototip': '1', 'yk-gorunum': 'ustten' });
  await p.click('#start .role[data-role="taxi"]');
  await p.waitForTimeout(500);
  const r = await p.evaluate(() => { const G = window.__yk.G, M = window.M; M.room.cmd({ t: 'yetenek' }); for (let i = 0; i < 200; i++) M.trafik.trafikTick(0.1); window.sabit(0, () => M.mikro.mikroTeslim(window.yolcu(), false));
    return [G.proto, document.getElementById('yetBtn').hidden, G.yetenekCD, G.jams.length, G.sonraOlay, window.sabit(0, () => M.mikro.posKrizi(window.yolcu()))]; });
  check(r.join() === 'true,true,0,0,,false', `prototip modunda yeni mekanikler kapalı (${r})`);
  await p.close();
}

await Promise.all([kariyerTaksi(), kariyerTag()]);
await Promise.all([hizliTaksi(), polisOda(), prototip()]);
console.log(errors.length ? '\nHATALAR:\n' + errors.join('\n') : '\nOynanış derinliği testi geçti');
await browser.close();
process.exit(errors.length ? 1 : 0);
