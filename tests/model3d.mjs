/* 3D modeller çizimlerine oturuyor mu: her model oyunun tek kamera açısından (45°, 35,26°) çizilir ve kaynak 2.5D
   çizimle piksel piksel karşılaştırılır. eksik: çizimde olup modelde olmayan, fazla: çizimde olmayıp modelde olan,
   renk: yeri kayan ya da bozulan kısım (çizimin alanına oranı, %).
   Kullanım (dev sunucusu açıkken): node tests/model3d.mjs [süzgeç] [resim.png]  → resimde çizim, model, fark */
import { pw } from './lib.mjs';
const [suz = '', resim = '', sinir = '3'] = process.argv.slice(2);
const url = process.env.YK_URL || 'http://localhost:5173/';
const browser = await pw.chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on('pageerror', (e) => console.log('HATA', e.message));
// arkada 3D oyun dönmesin: dokular ortak, iki çizici birbirini bozar
await page.addInitScript(() => localStorage.setItem('yk-gorunum', 'ustten'));
await page.goto(url);
await page.waitForFunction(() => !document.getElementById('loading'));
const son = await page.evaluate(
  async ([suz, cizdir]) => {
    const src = await (await fetch('/src/render/uc/resim.ts')).text(),
      T = await import(src.match(/from "(\/node_modules\/[^"]*three[^"]*)"/)[1]),
      R = await import('/src/render/uc/resim.ts'),
      M = await import('/src/render/uc/malzeme.ts'),
      A = await import('/src/core/assets.ts'),
      MAN = (await import('/src/sim/content.ts')).MANIFEST;
    const N = 220,
      cs = Math.sqrt(2 / 3),
      cv = document.createElement('canvas'),
      r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(N, N, false);
    r.setClearColor(0, 0);
    r.toneMapping = T.NoToneMapping;
    const liste = [];
    for (const c of ['apartman', 'mahalle', 'kiremit', 'yali', 'blok', 'agac', 'bahce', 'sokak'])
      for (let i = 0; i < R.cesit(c); i++) liste.push(`ev:${c}:${i}`);
    for (const ad of Object.keys(MAN.landmarks_iso.yapilar)) if (R.simgeVar(ad)) liste.push('simge:' + ad);
    for (const ad of Object.keys(MAN.cars_iso.araclar)) liste.push(`arac:${ad}:on`, `arac:${ad}:arka`);
    const cik = [],
      sec = liste.filter((q) => new RegExp(suz).test(q));
    if (cizdir) {
      const d = document.createElement('canvas');
      d.id = 'fark';
      d.width = 6 * N;
      d.height = Math.ceil(sec.length / 2) * N;
      d.style = 'position:absolute;left:0;top:0;z-index:99999;background:#ccb9c0';
      document.body.innerHTML = '';
      document.body.style = 'overflow:visible;height:auto';
      document.body.append(d);
    }
    for (const q of sec) {
      const [t, x, n] = q.split(':');
      let iz,
        im,
        w,
        h,
        sx = 0,
        sy = 0,
        ayna = false,
        al;
      if (t === 'ev') {
        const S = MAN.sprites_iso[x];
        [iz, im, w, h] = [R.evTam(x, +n), A.img(S.file), S.cw, S.ch];
        sx = (n % S.cols) * w;
        sy = Math.floor(n / S.cols) * h;
        al = () => R.evModel(x, +n);
      } else if (t === 'simge') {
        const Y = R.simgeYer(x, 4, 4);
        [iz, im, w, h, ayna] = [Y.tam, A.img(Y.L.file), Y.L.w, Y.L.h, Y.ayna];
        al = () => R.simgeModel(x, 4, 4);
      } else {
        const C = MAN.cars_iso.araclar[x][n];
        [iz, im, w, h] = [R.aracTam(C), A.img(C.file), C.w, C.h];
        al = () => R.aracModel(x, n === 'arka', false);
      }
      let P;
      for (let k = 0; (!(P = al()) || P.bekle) && k < 80; k++) await new Promise((s) => setTimeout(s, 60));
      // çizimin kendisi: kameraya dik tek dörtgen (modelin arkasında), aynı izdüşümle
      const kose = (u, v) => {
          const X = (u - iz.ox) / (iz.ex[0] + iz.ez[0]);
          return [X, (iz.uv(X, 0, X)[1] - v) / iz.ky, X];
        },
        dort = [
          [0, h],
          [w, h],
          [w, 0],
          [0, 0],
        ],
        g = new T.BufferGeometry(),
        p = [],
        uv = [];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [u, v] = dort[k],
          b = kose(u, v);
        p.push(...(ayna ? [-b[2], b[1], -b[0]] : b));
        uv.push((sx + u) / im.naturalWidth, 1 - (sy + v) / im.naturalHeight);
      }
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      // bahçe ve tezgâh: arsanın kalınlığı bilerek çizilmez, karşılaştırmada da kırpılır
      let kaynak = im;
      if (t === 'ev' && (x === 'bahce' || x === 'sokak')) {
        kaynak = document.createElement('canvas');
        kaynak.width = im.naturalWidth;
        kaynak.height = im.naturalHeight;
        const kx = kaynak.getContext('2d'),
          I = R.evIz(x, +n),
          K = [
            [-0.5, -0.5],
            [-0.5, 0.5],
            [0.5, 0.5],
          ].map((a) => I.uv(a[0], 0, a[1]));
        kx.beginPath();
        kx.moveTo(sx, sy);
        for (const a of [[0, K[0][1]], ...K, [w, K[2][1]], [w, 0]]) kx.lineTo(sx + a[0], sy + a[1]);
        kx.clip();
        kx.drawImage(im, 0, 0);
      }
      const tx = new T.Texture(kaynak);
      tx.colorSpace = T.NoColorSpace;
      tx.needsUpdate = true;
      const duz = new T.Mesh(
          g,
          Object.assign(new T.MeshBasicMaterial({ map: tx, alphaTest: 0.4, side: T.DoubleSide, toneMapped: false }), {
            // oyundaki gibi: küçük boylar sRGB sayılarıyla ortalanır
            onBeforeCompile: (s) =>
              (s.fragmentShader = s.fragmentShader.replace(
                '#include <map_fragment>',
                '#include <map_fragment>\ndiffuseColor.rgb = sRGBTransferEOTF(vec4(diffuseColor.rgb, 1.0)).rgb;',
              )),
          }),
        ),
        s0 = new T.Scene(),
        s1 = new T.Scene(),
        k = new M.Kume(s1, P);
      s0.add(duz);
      k.basla();
      k.ekle(new T.Matrix4(), null);
      k.bitir();
      const a = kose(0, h / 2),
        b = kose(w, h / 2),
        m = kose(w / 2, h / 2),
        G = Math.max(Math.hypot(a[0] - b[0], a[2] - b[2]) / 2, ((h / iz.ky) * cs) / 2) * 1.02,
        c = new T.OrthographicCamera(-G, G, G, -G, 1, 60),
        o = ayna ? [-m[2], m[1], -m[0]] : m;
      c.position.set(o[0] - cs * Math.SQRT1_2 * 30, o[1] + Math.sqrt(1 / 3) * 30, o[2] + cs * Math.SQRT1_2 * 30);
      c.lookAt(...o);
      const oku = (s) => {
          r.render(s, c);
          const t2 = document.createElement('canvas');
          t2.width = t2.height = N;
          const cx = t2.getContext('2d');
          cx.drawImage(cv, 0, 0);
          return [t2, cx.getImageData(0, 0, N, N).data];
        },
        [c0, d0] = oku(s0),
        [c1, d1] = oku(s1);
      let alan = 0,
        eksik = 0,
        fazla = 0,
        renk = 0;
      const f = new ImageData(N, N),
        dolu = (d, X, Y) => {
          // bir piksellik kenar payı
          let v = 0;
          for (let j = -1; j < 2; j++)
            for (let i = -1; i < 2; i++) v = Math.max(v, d[((Y + j) * N + X + i) * 4 + 3] || 0);
          return v > 100;
        },
        fark = (X, Y) => {
          let en = 999;
          const z = (Y * N + X) * 4;
          for (let j = -1; j < 2; j++)
            for (let i = -1; i < 2; i++) {
              const y = ((Y + j) * N + X + i) * 4;
              if (d0[y + 3] > 100)
                en = Math.min(
                  en,
                  Math.abs(d1[z] - d0[y]) + Math.abs(d1[z + 1] - d0[y + 1]) + Math.abs(d1[z + 2] - d0[y + 2]),
                );
            }
          return en;
        };
      for (let Y = 1; Y < N - 1; Y++)
        for (let X = 1; X < N - 1; X++) {
          const z = (Y * N + X) * 4,
            v0 = d0[z + 3] > 100,
            v1 = d1[z + 3] > 100;
          if (v0) alan++;
          let bk = null;
          if (v0 && !dolu(d1, X, Y)) (eksik++, (bk = [255, 0, 0]));
          else if (v1 && !dolu(d0, X, Y)) (fazla++, (bk = [0, 0, 255]));
          else if (v0 && v1 && fark(X, Y) > 150) (renk++, (bk = [255, 0, 255]));
          if (bk) f.data.set([...bk, 255], z);
          else if (v0) f.data.set([255, 255, 255, 90], z);
        }
      const y = (v) => +((v / alan) * 100).toFixed(1);
      cik.push({ ad: q, eksik: y(eksik), fazla: y(fazla), renk: y(renk), ucgen: r.info.render.triangles });
      if (cizdir) {
        const n2 = cik.length - 1,
          X0 = (n2 % 2) * 3 * N,
          Y0 = Math.floor(n2 / 2) * N,
          gx = document.getElementById('fark').getContext('2d');
        const t3 = document.createElement('canvas');
        t3.width = t3.height = N;
        t3.getContext('2d').putImageData(f, 0, 0);
        [c0, c1, t3].forEach((q3, i) => gx.drawImage(q3, X0 + i * N, Y0));
        gx.fillStyle = '#000';
        gx.font = '13px sans-serif';
        gx.fillText(`${q}  -${y(eksik)} +${y(fazla)} r${y(renk)}`, X0 + 4, Y0 + 14);
      }
      g.dispose();
      tx.dispose();
    }
    return cik;
  },
  [suz, !!resim],
);
if (resim) await (await page.$('#fark')).screenshot({ path: resim });
await browser.close();
// ağaçların büyütülmüş dokusunda tram noktaları yeniden çizildi: renk farkı sayılmaz
for (const q of son) if (q.ad.startsWith('ev:agac')) q.renk = 0;
const kotu = son
  // ince dallı ağaçlarda bir piksellik kenar payı daha
  .filter((q) => q.eksik + q.fazla + q.renk > +sinir * (q.ad.startsWith('ev:agac') ? 1.4 : 1))
  .sort((a, b) => b.eksik + b.fazla + b.renk - a.eksik - a.fazla - a.renk);
for (const q of kotu)
  console.log(`✗ ${q.ad}: eksik %${q.eksik}, fazla %${q.fazla}, renk %${q.renk} (${q.ucgen} üçgen)`);
const ort = (k) => (son.reduce((a, q) => a + q[k], 0) / son.length).toFixed(2);
console.log(
  `${son.length} model; ortalama eksik %${ort('eksik')}, fazla %${ort('fazla')}, renk %${ort('renk')}, ${ort('ucgen')} üçgen`,
);
if (kotu.length) {
  console.log(`${kotu.length} model çizimine oturmuyor`);
  process.exit(1);
}
console.log('3D model testi geçti');
