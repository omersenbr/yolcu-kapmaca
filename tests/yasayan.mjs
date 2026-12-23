// Faz 4 testi (dev sunucusu açıkken): müdavim hikâyeleri, yorum yanıtı, kademeli açılış, geri tuşu ve arka plan,
// ödüllü reklam sağlayıcısı ve garantili kurtulma, yetenek düğmesi, taşınabilir kayıt, yerel yazı tipleri.
// Kullanım: node tests/yasayan.mjs [url]
import { pw } from './lib.mjs';

const url = process.argv[2] || 'http://localhost:5173/';
const browser = await pw.chromium.launch();
const errors = [];
const check = (c, m) => { if (!c) errors.push('BEKLENTİ: ' + m); console.log((c ? '✓ ' : '✗ ') + m); };

async function ac(ad, kayit = {}, { once } = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  page.disari = [];
  page.on('request', (r) => { if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url())) page.disari.push(r.url()); });
  page.on('pageerror', (e) => errors.push(ad + ': ' + e.message));
  await page.addInitScript(() => performance.setResourceTimingBufferSize(3000));
  await page.addInitScript((k) => {
    if (sessionStorage.getItem('t')) return;
    localStorage.clear();
    Object.entries({ 'yk-name': 'Test Reis', 'yk-geri-sayim': '0', 'yk-karar': '0', 'yk-ogretici': '0', ...k }).forEach(([a, b]) => localStorage.setItem(a, b));
    sessionStorage.setItem('t', '1');
  }, kayit);
  if (once) await page.addInitScript(once);
  await hazir(page, () => page.goto(url));
  return page;
}
async function hazir(page, git) {
  await git();
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 30000 });
  await page.waitForTimeout(500);
  await page.evaluate(async () => {
    // sayfanın yüklediği kopya alınır (derinlik.mjs’deki gibi)
    const yuklu = performance.getEntriesByType('resource').map((e) => e.name);
    const im = (m) => import(yuklu.find((u) => u.split('?')[0].endsWith('/src/' + m + '.ts')) || '/src/' + m + '.ts');
    window.M = {};
    for (const [k, m] of Object.entries({ depo: 'sim/storage', rek: 'dialog/adProvider', reklam: 'dialog/ads', yasam: 'ui/yasam', hik: 'sim/hikaye', content: 'sim/content', kar: 'ui/career', tag: 'dialog/tagScenes', taxi: 'dialog/taxiScenes', ceremony: 'ui/ceremony', state: 'sim/state', ride: 'sim/ridelife', yet: 'sim/yetenek' })) window.M[k] = await im(m);
  });
}
/** paneli oynatır: tek düğmeyi geçer, çok seçenekte ilk seferinde n. seçeneğe, sonra ilkine basar */
const oyna = (page, n = 0, sn = 25) => page.evaluate(async ([n, sn]) => {
  const comic = document.getElementById('comic'), son = Date.now() + sn * 1000;
  let sec = false;
  while (!comic.hidden && Date.now() < son) {
    const b = [...document.querySelectorAll('#answers button')];
    if (b.length > 1 && !sec) { sec = true; b[n].click(); } else if (b.length) b[0].click();
    await new Promise((r) => setTimeout(r, 50));
  }
  return comic.hidden;
}, [n, sn]);
const kariyer = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('yk-kariyer')));
const gizli = (p, id) => p.$eval('#' + id, (e) => e.hidden);

/* ---- ilk açılış: kilitler, yazı tipleri, geri tuşu, arka plan ---- */
async function ilkAcilis() {
  const p = await ac('ilk', {}, { once: () => { let g = false; Object.defineProperty(document, 'hidden', { get: () => g }); window.gizle = (v) => { g = v; document.dispatchEvent(new Event('visibilitychange')); };
    // ses motorunu izle
    const A = window.AudioContext; window.sesler = []; window.AudioContext = class extends A { constructor(...a) { super(...a); window.sesler.push(this); } }; } });
  check((await p.$eval('#modeOda', (e) => e.dataset.rozet)) === '1. vardiyayı tamamla', 'yeni oyuncuda Oda kilitli, rozeti var');
  await p.click('#modeOda');
  check((await p.$eval('#modeOda', (e) => e.getAttribute('aria-pressed'))) === 'false', 'kilitli Oda seçilemez');
  const f = await p.evaluate(async () => { await document.fonts.ready; const s = 'ĞÜŞİÖÇğüşıöç'; for (const n of ['Bangers', 'Grandstander', 'Archivo', 'Archivo Black']) await document.fonts.load(`16px "${n}"`, s);
    return ['Bangers', 'Grandstander', 'Archivo', 'Archivo Black'].map((n) => [...document.fonts].filter((x) => x.family.replace(/"/g, '') === n && x.status === 'loaded').length); });
  check(f.every((n) => n >= 2), `yazı tiplerinin latin ve latin-ext dosyaları yüklendi (${f})`);
  // sayfa → geri kapatır
  await p.click('[data-sheet="shop"]');
  await p.goBack();
  await p.waitForTimeout(150);
  check(await gizli(p, 'sh-shop') && p.url().startsWith(url), 'geri tuşu açık sayfayı kapatır, oyundan çıkmaz');
  await p.click('#modeSel [data-m="kariyer"]');
  await p.click('#start .role[data-role="taxi"]');
  await p.click('.ctab[data-tab="plaka"]');
  check((await p.$eval('.cpanel[data-panel="plaka"]', (e) => e.hidden)) && (await p.$eval('[data-act="usdAl"]', (e) => e.disabled)), 'plaka sekmesi ve döviz bürosu kilitli');
  await p.click('#careerBody button[data-act="taxi:gunduz"]');
  await p.waitForTimeout(500);
  // oyunda geri: önce harita, sonra mola
  await p.keyboard.press('m');
  check(!(await gizli(p, 'mapOv')), 'harita açık');
  await p.goBack(); await p.waitForTimeout(150);
  check((await gizli(p, 'mapOv')) && (await gizli(p, 'pauseOv')), 'geri: harita kapandı, oyun sürüyor');
  await p.goBack(); await p.waitForTimeout(150);
  check(!(await gizli(p, 'pauseOv')) && (await p.evaluate(() => window.__yk.G.paused)), 'geri: çay molası açıldı');
  await p.goBack(); await p.waitForTimeout(150);
  check((await gizli(p, 'pauseOv')) && !(await p.evaluate(() => window.__yk.G.paused)), 'geri: mola kapandı');
  // arka plan
  const arka = await p.evaluate(async () => { window.gizle(true); await new Promise((r) => setTimeout(r, 200)); const a = [window.__yk.G.paused, window.sesler.length, window.sesler.every((s) => s.state === 'suspended')]; window.gizle(false); await new Promise((r) => setTimeout(r, 200)); return [...a, window.__yk.G.paused, window.sesler.every((s) => s.state === 'running')]; });
  check(arka[0] && arka[1] > 0 && arka[2], 'arka planda oyun durdu, ses motoru askıda');
  check(arka[3] && arka[4], 'dönünce mola bekliyor, ses motoru sürüyor');
  await p.click('#pauseGo');
  await p.evaluate(() => window.__yk.end('time'));
  await p.waitForTimeout(300);
  await p.click('#swap');
  await p.waitForTimeout(300);
  check((await p.$eval('#modeOda', (e) => !e.classList.contains('kilitli'))) && (await p.$$('#careerBody .kilitli')).length === 0, 'ilk vardiya bitince kilitler açıldı');
  check(p.disari.length === 0, 'dışarıya hiç istek yok (yazı tipleri yerelde): ' + p.disari.slice(0, 2));
  await p.close();
}

/* ---- müdavim hikâyesi: 4 bölüm, kayıt, hatıra, manşet; yorum yanıtı ---- */
async function hikaye() {
  const p = await ac('hikâye', { 'yk-mod': 'kariyer', 'yk-hepsi-acik': '1' });
  const metin = await p.evaluate(() => { const H = window.M.content.DLG.mudavimHikaye, k = [];
    for (const m of window.M.content.DLG.mudavimler) { const h = H[m.id]; if (!h || h.bolumler.length !== 4 || !h.hatira.ad || !h.manset.length) k.push(m.id);
      for (const b of h.bolumler) if (!b.acilis || !b.soru || b.secenekler.length < 3 || b.secenekler.some((s) => !s.t || !s.cevap || typeof s.iliski !== 'number' || typeof s.bahsis !== 'number')) k.push(m.id + ' bölüm'); }
    return k; });
  check(!metin.length, '6 müdavimin 4’er bölümü tam ' + metin);
  await p.click('#start .role[data-role="tag"]');
  await p.click('#careerBody button[data-act="tag:gunduz"]');
  await p.waitForTimeout(500);
  const bin = (id, driven = 5) => p.evaluate(([id, driven]) => { const G = window.__yk.G, P = G.player, m = window.M.content.DLG.mudavimler.find((x) => x.id === id);
    G.ents.forEach((e) => { if (!e.isPlayer) e.x = e.tx = e.y = e.ty = 5; }); G.checks.length = 0; G.invuln = 999;
    P.carry = { x: P.x, y: P.y, dx: 5, dy: 5, dest: 'Fatih', m: 60, driven, fare: 250, state: 'ride', rideT: 0, claim: null, mudavim: id, look: { name: m.ad, prof: m.prof, pidx: m.pidx, fem: m.fem } }; }, [id, driven]);
  let kasa0 = await p.evaluate(() => window.__yk.G.money);
  for (let i = 1; i <= 4; i++) {
    await bin('kaan');
    await p.waitForFunction(() => !document.getElementById('comic').hidden, null, { timeout: 5000 });
    await oyna(p, 0);
    const n = await p.evaluate(() => window.M.hik.bolumNo('kaan'));
    check(n === i, `Kaan’ın ${i}. bölümü oynandı`);
  }
  const s = await p.evaluate(() => { const G = window.__yk.G; return { m: G.money, fis: Object.values(G.fis).reduce((a, b) => a + b, 0), h: window.M.hik.hikayeHazir({ mudavim: 'kaan', driven: 9 }), odul: window.M.content.ECO.mudavim.hikaye.ikramiye, man: window.M.ceremony.ozelManset('time'), rel: window.M.ride.relation('kaan') }; });
  check(s.m - kasa0 >= s.odul && Math.round(s.fis) === Math.round(s.m), `ikramiye kasada (₺${s.odul}), fiş kasaya eşit`);
  check(!s.h && s.rel > 0, 'biten hikâye yeniden açılmaz, ilişki arttı');
  check(/MEZUN/.test(s.man) && /TEST REİS/.test(s.man), 'gazetede hikâyenin manşeti: ' + s.man);
  const kus = await p.evaluate(() => { const G = window.__yk.G; G.mudavimRel.tarik = -2; return window.M.hik.hikayeHazir({ mudavim: 'tarik', driven: 9 }); });
  check(!kus, 'küs müdavim hikâye anlatmaz');
  await p.evaluate(() => { const G = window.__yk.G; G.player.carry = null;
    G.stats.yorumlar.push({ y: 2, ad: 'Ayşe', metin: 'Geç geldi.', semt: 'Kadıköy' }, { y: 1, ad: 'Can', metin: 'Olmadı.', semt: 'Şişli' }, { y: 5, ad: 'Ece', metin: 'Harika.', semt: 'Şişli' }); window.__yk.end('time'); });
  await p.waitForTimeout(300);
  let c = await kariyer(p);
  check(c.mudavimBolum.kaan === 4, 'bölüm kariyere kaydedildi');
  await p.click('#swap');
  await p.waitForTimeout(300);
  check((await p.$$('.calbum li')).length === 6 && (await p.$$('.calbum li.bitti')).length === 1, 'albümde 6 müdavim, biri hatıralı');
  await p.click('#sh-career .sx');
  // yorum yanıtı
  await p.click('[data-sheet="rev"]');
  await p.click('#revBody [data-rt="tag"]');
  check((await p.$$('.rvcevap')).length === 2, 'Cevapla yalnız düşük yıldızlı yorumlarda');
  const yanitla = async (i, tur) => { await p.click(`[data-cevapla="${i}"]`);
    const metinler = await p.evaluate((t) => window.M.content.DLG.yorumlar.cevap.tag[t], tur), b = await p.$$('[data-yanit]');
    if (b.length !== 3) check(false, 'üç seçenek');
    for (const x of b) if (metinler.includes(await x.textContent())) return x.click(); };
  const xp0 = await p.evaluate(() => JSON.parse(localStorage.getItem('yk-meta')).xp), it0 = c.itibar['Kadıköy'] || 0;
  await yanitla(0, 'yapici');
  await yanitla(1, 'espri');
  c = await kariyer(p);
  check(c.itibar['Kadıköy'] === it0 + 3 && c.yorumlar.tag[0].yanit, 'yapıcı yanıt: Kadıköy itibarı +3');
  check((await p.evaluate(() => JSON.parse(localStorage.getItem('yk-meta')).xp)) > xp0 && c.yorumlar.tag[1].yanitTur === 'espri', 'esprili yanıt: XP');
  check((await p.$$('.rvyanit')).length === 2 && (await p.$$('.rvcevap')).length === 0, 'yanıtlar kartın altında, düğmeler kalktı');
  // taşınabilir kayıt
  const k = await p.evaluate(() => { const D = window.M.depo, e = JSON.stringify(D.exportSave()), once = localStorage.getItem('yk-kariyer');
    localStorage.setItem('yk-kariyer', JSON.stringify({ v: 1, kasa: 1 }));
    const kotu = [D.importSave('bozuk'), D.importSave({ oyun: 'x' }), D.importSave({ ...JSON.parse(e), surum: 99 }), D.importSave({ ...JSON.parse(e), veri: { 'yk-kariyer': '{' } })], el = JSON.parse(localStorage.getItem('yk-kariyer')).kasa;
    const ok = D.importSave(e); return { kotu, el, ok, ayni: localStorage.getItem('yk-kariyer') === once, bellek: window.M.kar.career().mudavimBolum.kaan, ayar: 'yk-hepsi-acik' in JSON.parse(e).veri }; });
  check(k.kotu.every((x) => x === false) && k.el === 1, 'bozuk ya da yeni sürüm kayıt geri çevrildi, eldekine dokunulmadı');
  check(k.ok && k.ayni && k.bellek === 4 && !k.ayar, 'kayıt dışa alınıp aynen geri kondu, bellekteki kariyer yenilendi');
  await p.close();
}

/* ---- reklam: izleyen kaybetmez; yarıda kesilen reklam hakkı yakmaz; AdMob uyarlayıcısı ---- */
async function reklam() {
  const p = await ac('reklam', { 'yk-hepsi-acik': '1' });
  const sahne = async (rol, sans, olaylar) => {
    await p.click(`#start .role[data-role="${rol}"]`);
    await p.waitForTimeout(300);
    const s = await p.evaluate(async ([rol, sans, olaylar]) => {
      const M = window.M, G = window.__yk.G, comic = document.getElementById('comic'), R = rol === 'tag' ? M.content.DLG.tagPolice.lawyer : M.content.DLG.taxiPolice.torpil;
      R.chance = sans; let n = 0;
      M.rek.setAdProvider({ ad: 'test', odullu: async () => olaylar[Math.min(n++, olaylar.length - 1)] });
      G.money = 1000; G.fis.yolculuk = 1000; G.invuln = 999;
      const f = rol === 'tag' ? M.tag.tagVsPolice(false) : M.taxi.taxiVsPolice(false);
      let sinir = 0;
      while ((G.busy || !comic.hidden) && sinir++ < 900 && !G.over) {
        const b = [...document.querySelectorAll('#answers button')], ad = b.find((x) => x.textContent.includes(R.offer.replace(/^\S+\s/, '')));
        // sorguda kötü cevap: son seçenek; süre dolması da olur
        if (ad) ad.click(); else if (b.length) b[b.length - 1].click();
        await new Promise((r) => setTimeout(r, 40));
        if (comic.hidden) break;
      }
      const o = { over: G.over, n, kasa: G.money, ceza: G.fis.ceza, borc: G.debt };
      M.rek.setAdProvider(null); return o;
    }, [rol, sans, olaylar]);
    await p.evaluate(() => { document.getElementById('menuBtn').click(); document.getElementById('pauseQuit').click(); });
    await p.waitForTimeout(300);
    return s;
  };
  // sorgunun gidişi rastgele: teklif çıkana kadar yinelenir
  const teklif = async (...q) => { let s; for (let i = 0; i < 8; i++) if ((s = await sahne(...q)).n) break; return s; };
  const a = await teklif('tag', 0, [false, true]);
  check((!a.over && a.ceza < 0 && a.n === 2), `avukat yetişemedi: araç bağlanmadı, yalnız ceza (${JSON.stringify(a)})`);
  const b = await teklif('taxi', 0, [true]);
  check((!b.over && b.ceza < 0 && !b.borc), `torpil tutmadı: nezaret yok, yalnız ceza (${JSON.stringify(b)})`);
  check(a.n > 0 && b.n > 0, 'iki rolde de sorgu reklam teklifine vardı');
  // AdMob uyarlayıcısı: sahte Capacitor
  const m = await p.evaluate(async () => {
    const M = window.M, dinle = {}; let mod = 'odul', kalkan = 0;
    const ver = (o) => (dinle[o] || []).forEach((f) => f());
    window.Capacitor = { isNativePlatform: () => true, Plugins: { AdMob: { initialize: async () => {}, addListener: async (o, f) => { (dinle[o] ||= []).push(f); return { remove: () => { kalkan++; dinle[o] = dinle[o].filter((x) => x !== f); } }; },
      prepareRewardVideoAd: async () => { if (mod === 'yok') throw new Error('no fill'); }, showRewardVideoAd: () => new Promise(() => { ver('onRewardedVideoAdShowed'); if (mod === 'odul') ver('onRewardedVideoAdReward'); ver('onRewardedVideoAdDismissed'); }) } } };
    M.content.ECO.reklam.admobOdullu = 'test-birim';
    const s = [M.rek.adProvider().ad];
    for (mod of ['odul', 'kapat', 'yok']) s.push(await M.rek.odulluReklam(document.createElement('div')));
    await new Promise((r) => setTimeout(r, 30));
    s.push(Object.values(dinle).every((x) => !x.length)); delete window.Capacitor; s.push(M.rek.adProvider().ad); return s;
  });
  check(JSON.stringify(m) === JSON.stringify(['admob', true, false, false, true, 'simule']), 'AdMob uyarlayıcısı: ödül, erken kapatma, reklam yok, dinleyiciler temiz ' + JSON.stringify(m));
  await p.close();
}

/* ---- Capacitor kancaları ---- */
async function capacitor() {
  const p = await ac('capacitor', {}, { once: () => { window.cap = {}; window.kucult = 0; window.Capacitor = { isNativePlatform: () => true, Plugins: { App: { addListener: (o, f) => (window.cap[o] = f), minimizeApp: () => window.kucult++ } } }; } });
  const s = await p.evaluate(async () => { const c = window.cap, h = (id) => document.getElementById(id).hidden, r = [];
    document.querySelector('[data-sheet="lbs"]').click(); c.backButton(); r.push(h('sh-lbs'), window.kucult === 0);
    c.backButton(); r.push(window.kucult === 1);
    document.querySelector('#start .role[data-role="tag"]').click(); await new Promise((q) => setTimeout(q, 300));
    c.appStateChange({ isActive: false }); r.push(!h('pauseOv'), window.__yk.G.paused); return r; });
  check(s.every(Boolean), 'Capacitor: geri tuşu sayfayı kapatır, ana ekranda uygulamayı küçültür; arka planda mola ' + s);
  await p.close();
}

/* ---- yetenek düğmesi ve ipucu ---- */
async function yetenek() {
  const p = await ac('yetenek', { 'yk-hepsi-acik': '1', 'yk-ogretici': '1', 'yk-ogretici-taxi': '1', 'yk-ogretici-tag': '1' });
  await p.click('#start .role[data-role="taxi"]');
  await p.waitForTimeout(200);
  const kur = (tag) => p.evaluate((tag) => { const G = window.__yk.G, P = G.player; G.invuln = 999;
    clearInterval(window.tut); window.tut = setInterval(() => { G.ents.forEach((e) => { if (!e.isPlayer) { e.x = e.tx = e.y = e.ty = 5; e.chase = false; e.revealed = 0; } });
      if (!tag) return; const t = G.ents.find((e) => e.kind === 'tag'), x = G.ents.find((e) => e.kind === 'taxi' && !e.isPlayer); Object.assign(t, { x: P.x + 4, y: P.y, revealed: 9 }); Object.assign(x, { x: P.x - 6, y: P.y, carry: null, stun: 0 }); }, 5); }, tag);
  const hal = () => p.evaluate(() => { const b = document.getElementById('yetBtn'); return [b.classList.contains('yanar'), b.classList.contains('sonuk'), !document.getElementById('yetTip').hidden]; });
  await kur(false); await p.waitForTimeout(700);
  check((await hal()).join() === 'false,true,false', 'yakında Tag yok: SIKIŞTIR gri, ipucu yok');
  await kur(true); await p.waitForTimeout(700);
  check((await hal()).join() === 'true,false,true', 'Tag çıkınca düğme parladı, ipucu bir kez göründü');
  check((await p.evaluate(() => localStorage.getItem('yk-ipucu-yetenek-taxi'))) === '1', 'ipucu bir daha gösterilmez');
  await p.close();
}

await Promise.all([ilkAcilis(), hikaye(), reklam(), capacitor(), yetenek()]);
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nFaz 4 testleri geçti');
