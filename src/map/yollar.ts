/* Yol tasarımı: dergi karikatürü çizgisinde düz renk, mürekkep çizgi, seyrek tram.
   Kareler harita.json’daki türünden kendiliğinden giyinir (üç görünümün de zemini):
   - otoyol (A, kenarı e; karada kalan köprü K/q): koyu asfalt, çelik bariyer, emniyet çizgisi, kesik şerit, yön okları
   - cadde (c): asfalt, taş bordür, orta çizgi, kavşakta dur çizgisi ve yaya geçidi
   - sokak (s): açık asfalt, çatlak, yama, bordür, rögar; tarihi yerlerde parke taşı (ekonomi.json → yol)
   Rastgelelik yere bağlıdır (hsh); oyunun üretecine dokunmaz. Ölçüler kare oranı. */
import { ECO } from '../sim/content';
import { MAP, district, isBog, tch } from '../sim/grid';
import { hsh } from '../sim/util';

const RENK = {
  light: { otoyol: '#3f4147', cadde: '#4a4b51', sokak: '#8a857b', ara: '#62646b', catlak: 'rgba(24,24,30,.42)', derz: 'rgba(52,44,36,.34)', bordur: '#cfc8b8', boya: '#f4efe2', sari: '#f2b632', celik: '#c3c9ce', murek: '#1c1c22', tram: 'rgba(18,18,24,.2)', yama: '#55565c' }, // prettier-ignore
  dark: { otoyol: '#33363d', cadde: '#3a3d45', sokak: '#4c4a48', ara: '#454850', catlak: 'rgba(0,0,0,.4)', derz: 'rgba(0,0,0,.35)', bordur: '#6d6a64', boya: '#8d9099', sari: '#a27d2b', celik: '#7c848c', murek: '#0e0e12', tram: 'rgba(0,0,0,.28)', yama: '#444750' }, // prettier-ignore
};
const YON = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
]; // üst, sağ, alt, sol
const yolMu = (t: string) => 'AKTcseq'.includes(t);
const hizliMi = (t: string) => 'AKeq'.includes(t);
/** deniz üstündeki köprü kareleri: yolu köprünün kendi çizimi taşır */
const suda = (t: string, c: number, r: number) =>
  (t === 'K' || t === 'q') && (isBog(c) || (c >= 115 && c <= 117 && r >= 146 && r <= 152));
const yolT = (c: number, r: number) => tch(c, r) || '~';
/** otoyolun kenar şeridini kesen sokak ağzı: otoyol asfaltıyla sürer */
const agiz = (t: string, c: number, r: number) =>
  (t === 's' || t === 'c') &&
  (('eq'.includes(yolT(c - 1, r)) && 'eq'.includes(yolT(c + 1, r))) ||
    ('eq'.includes(yolT(c, r - 1)) && 'eq'.includes(yolT(c, r + 1))));

/** tarihi yerin sokağı mı: parke taşı yalnız burada */
const tarihi = (c: number, r: number) =>
  ECO.yol.parkeSemtler.includes(district(c, r)) ||
  ECO.yol.parkeSimgeler.some((ad: string) => {
    const [x, y, w, h] = MAP.simge_alanlari[ad],
      k = ECO.yol.parkeCevre;
    return c >= x - k && c < x + w + k && r >= y - k && r < y + h + k;
  });

export function yollariCiz(
  m: CanvasRenderingContext2D,
  c0: number,
  r0: number,
  c1: number,
  r1: number,
  T: number,
  koyu: boolean,
) {
  const R = koyu ? RENK.dark : RENK.light,
    tara = (f: (t: string, c: number, r: number) => void) => {
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          const t = yolT(c, r);
          if ('AKcseq'.includes(t) && !suda(t, c, r)) f(agiz(t, c, r) ? 'x' : t, c, r);
        }
    },
    /** karenin k kenarına yaslı şerit: [kenardan uzaklık, kalınlık, boyuna baş, boyuna son] */
    serit = (c: number, r: number, k: number, u: number, w: number, a = 0, b = 1) => {
      const x = c * T,
        y = r * T;
      if (k === 0) m.rect(x + a * T, y + u * T, (b - a) * T, w * T);
      else if (k === 2) m.rect(x + a * T, y + (1 - u - w) * T, (b - a) * T, w * T);
      else if (k === 3) m.rect(x + u * T, y + a * T, w * T, (b - a) * T);
      else m.rect(x + (1 - u - w) * T, y + a * T, w * T, (b - a) * T);
    },
    kom = (c: number, r: number) => YON.map(([a, b]) => yolT(c + a, r + b));
  // 1. zemin
  for (const [tur, renk] of [
    ['s', R.ara],
    ['c', R.cadde],
    ['AKeqx', R.otoyol],
  ]) {
    m.fillStyle = renk;
    tara((t, c, r) => {
      if (tur.includes(t)) m.fillRect(c * T, r * T, T + 0.5, T + 0.5);
    });
  }
  // 2. tarihi sokakta şaşırtmalı parke taşı; öbür sokaklarda asfalt çatlağı
  m.fillStyle = R.sokak;
  tara((t, c, r) => {
    if (t === 's' && tarihi(c, r)) m.fillRect(c * T, r * T, T + 0.5, T + 0.5);
  });
  m.strokeStyle = R.catlak;
  m.lineWidth = Math.max(0.6, T * 0.018);
  m.beginPath();
  tara((t, c, r) => {
    const h = hsh(c * 17 + 5, r * 7 + 13);
    if (t !== 's' || h > 0.14 || tarihi(c, r)) return;
    let x = c + 0.25 + h * 2,
      y = r + 0.22;
    m.moveTo(x * T, y * T);
    for (let i = 1; i < 5; i++) {
      x += (hsh(c * 3 + i, r * 5 + i) - 0.4) * 0.22;
      y += 0.13;
      m.lineTo(x * T, y * T);
    }
  });
  m.stroke();
  m.strokeStyle = R.derz;
  m.lineWidth = Math.max(0.6, T * 0.022);
  m.beginPath();
  tara((t, c, r) => {
    if (t !== 's' || !tarihi(c, r)) return;
    const K = kom(c, r),
      dik = yolMu(K[0]) || yolMu(K[2]), // taş sırası yola dik gider
      x = c * T,
      y = r * T;
    for (let i = 0; i < 5; i++) {
      const a = ((i + 0.5) / 5) * T;
      if (dik) {
        m.moveTo(x, y + a);
        m.lineTo(x + T, y + a);
      } else {
        m.moveTo(x + a, y);
        m.lineTo(x + a, y + T);
      }
      for (let j = 0; j < 3; j++) {
        const b = ((j + (i % 2 ? 0.25 : 0.75)) / 3) * T,
          son = a + T / 5;
        if (i === 4) continue;
        if (dik) {
          m.moveTo(x + b, y + a);
          m.lineTo(x + b, y + son);
        } else {
          m.moveTo(x + a, y + b);
          m.lineTo(x + son, y + b);
        }
      }
    }
  });
  m.stroke();
  // 3. asfalt yamaları ve tram gölgesi
  m.fillStyle = R.yama;
  tara((t, c, r) => {
    const h = hsh(c * 5 + 1, r * 3 + 2);
    if (t === 'c' ? h < 0.1 : t === 's' && h < 0.05)
      m.fillRect((c + 0.2 + h * 2) * T, (r + 0.24) * T, T * (0.24 + h), T * 0.34);
  });
  m.fillStyle = R.tram;
  m.beginPath();
  const n = T * 0.022;
  tara((t, c, r) => {
    // kenar boyunca iki sıra nokta: bordürün gölgesi
    const K = kom(c, r);
    for (const k of [0, 3])
      if (!yolMu(K[k]))
        for (let i = 0; i < 10; i++)
          for (let j = 0; j < 2; j++) {
            const a = (i + (j ? 0.75 : 0.25)) / 10,
              b = (t === 's' || t === 'c' ? 0.15 : 0.2) + j * 0.06,
              x = (c + (k === 0 ? a : b)) * T,
              y = (r + (k === 0 ? b : a)) * T;
            m.moveTo(x + n, y);
            m.arc(x, y, n, 0, 6.3);
          }
  });
  m.fill();
  // 4. bordür (sokak, cadde) ve çelik bariyer (otoyol): önce mürekkep, üstüne gövde
  const B = 0.12,
    I = 0.03;
  for (const kat of [0, 1]) {
    m.fillStyle = kat ? R.bordur : R.murek;
    m.beginPath();
    tara((t, c, r) => {
      if (hizliMi(t)) return;
      const K = kom(c, r),
        w = kat ? B - I : B;
      for (let k = 0; k < 4; k++) if (!yolMu(K[k])) serit(c, r, k, 0, w);
      // kavşakta adanın köşesi: yuvarlak bordür
      for (const [a, b] of [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
      ]) {
        const dc = YON[a][0] + YON[b][0],
          dr = YON[a][1] + YON[b][1];
        if (!yolMu(K[a]) || !yolMu(K[b]) || yolMu(yolT(c + dc, r + dr))) continue;
        const x = (c + (dc > 0 ? 1 : 0)) * T,
          y = (r + (dr > 0 ? 1 : 0)) * T;
        m.moveTo(x, y);
        const q = Math.atan2(-dr, -dc);
        m.arc(x, y, w * T, q - Math.PI / 4, q + Math.PI / 4);
      }
    });
    m.fill();
  }
  m.strokeStyle = R.derz;
  m.lineWidth = Math.max(0.6, T * 0.02);
  m.beginPath();
  tara((t, c, r) => {
    if (hizliMi(t)) return;
    const K = kom(c, r);
    for (let k = 0; k < 4; k++)
      if (!yolMu(K[k]))
        for (const a of [0.25, 0.75]) {
          const x = (c + (k === 0 || k === 2 ? a : k === 1 ? 1 : B - I)) * T,
            y = (r + (k === 1 || k === 3 ? a : k === 2 ? 1 : B - I)) * T;
          m.moveTo(x, y);
          if (k === 0 || k === 2) m.lineTo(x, y - (B - I) * T);
          else m.lineTo(x - (B - I) * T, y);
        }
  });
  m.stroke();
  for (const kat of [0, 1, 2]) {
    m.fillStyle = kat === 1 ? R.celik : R.murek;
    m.beginPath();
    tara((t, c, r) => {
      if (!hizliMi(t)) return;
      const K = kom(c, r);
      for (let k = 0; k < 4; k++) {
        if (yolMu(K[k])) continue;
        if (kat === 0) serit(c, r, k, 0.02, 0.13);
        else if (kat === 1) serit(c, r, k, 0.045, 0.08);
        else {
          serit(c, r, k, 0.078, 0.014);
          for (const a of [0.22, 0.72]) serit(c, r, k, 0.045, 0.08, a, a + 0.05); // dikme
        }
      }
    });
    m.fill();
  }
  // 5. boyalar
  m.fillStyle = R.boya;
  m.beginPath();
  const ok = (x: number, y: number, dx: number, dy: number, b: number) => {
      // ince gövdeli yol oku; (dx, dy) gidiş yönü
      const P = [[-0.045, 0.5], [0.045, 0.5], [0.045, -0.05], [0.13, -0.05], [0, -0.5], [-0.13, -0.05], [-0.045, -0.05]]; // prettier-ignore
      P.forEach(([p, q], i) => {
        const X = (x + (-dy * p - dx * q) * b) * T,
          Y = (y + (dx * p - dy * q) * b) * T;
        if (i) m.lineTo(X, Y);
        else m.moveTo(X, Y);
      });
      m.closePath();
    },
    kavsak = (c: number, r: number) => {
      const t = yolT(c, r);
      return yolMu(t) && kom(c, r).filter(yolMu).length > 2;
    };
  tara((t, c, r) => {
    const K = kom(c, r),
      yatay = yolMu(K[1]) && yolMu(K[3]) && !(yolMu(K[0]) && yolMu(K[2])),
      dikey = yolMu(K[0]) && yolMu(K[2]) && !(yolMu(K[1]) && yolMu(K[3]));
    if (t === 'e' || t === 'q') {
      for (let k = 0; k < 4; k++) {
        if (!yolMu(K[k])) serit(c, r, k, 0.23, 0.045); // emniyet çizgisi
        const kars = K[k];
        if (kars !== 'A' && kars !== 'K') continue;
        // orta şeritle arası kesik çizgi
        const s = k === 0 || k === 2 ? c : r;
        serit(c, r, k, -0.03, 0.06, 0.25, 0.75);
        // sağdan akış: kuzey şeridi batıya, doğu şeridi kuzeye
        if (s % 11 === 5) {
          const [dx, dy] = k === 2 ? [-1, 0] : k === 0 ? [1, 0] : k === 3 ? [0, -1] : [0, 1];
          ok(c + 0.5, r + 0.5, dx, dy, 0.78);
        }
      }
      return;
    }
    if (t === 'x') {
      // yol ver çizgisi: sokağa bakan kenarda bloklar
      for (let k = 0; k < 4; k++)
        if ('sc'.includes(K[k])) for (let j = 0; j < 5; j++) serit(c, r, k, 0.02, 0.1, 0.1 + j * 0.17, 0.2 + j * 0.17);
      return;
    }
    if (t !== 'c' && t !== 's') return;
    if (!yatay && !dikey) return;
    const iki = yatay ? [3, 1] : [0, 2],
      on = iki.map((k) => kavsak(c + YON[k][0], r + YON[k][1])),
      h = hsh(c * 7 + 3, r * 11 + 5);
    let a = 0,
      b = 1; // orta çizginin aralığı
    iki.forEach((k, i) => {
      if (!on[i]) return;
      const buyuk = 'cAK'.includes(yolT(c + YON[k][0], r + YON[k][1])),
        gecit = t === 'c' ? h < 0.62 : buyuk && h < 0.3;
      if (gecit) {
        for (let j = 0; j < 5; j++) {
          // yaya geçidi: gidişe paralel kalın çubuklar
          const p = 0.16 + j * 0.15;
          if (yatay) m.rect((c + (i ? 0.62 : 0.06)) * T, (r + p) * T, T * 0.32, T * 0.08);
          else m.rect((c + p) * T, (r + (i ? 0.62 : 0.06)) * T, T * 0.08, T * 0.32);
        }
        if (i) b = 0.42;
        else a = 0.58;
      } else if (t === 'c' || buyuk) {
        serit(c, r, k, 0.08, 0.07, 0.16, 0.84); // dur çizgisi
        if (i) b = 0.8;
        else a = 0.2;
      }
    });
    if (t !== 'c') return;
    for (const [p, q] of [
      [0.06, 0.4],
      [0.56, 0.9],
    ]) {
      const s = Math.max(p, a),
        e = Math.min(q, b);
      if (e - s < 0.12) continue;
      if (yatay) m.rect((c + s) * T, (r + 0.475) * T, (e - s) * T, T * 0.05);
      else m.rect((c + 0.475) * T, (r + s) * T, T * 0.05, (e - s) * T);
    }
  });
  m.fill();
  // 6. caddede bordür boyunca sarı “duraklama yok” çizgisi (parça parça)
  m.fillStyle = R.sari;
  m.beginPath();
  tara((t, c, r) => {
    if (t !== 'c') return;
    const K = kom(c, r);
    for (let k = 0; k < 4; k++) {
      const s = k === 0 || k === 2 ? c : r;
      if (!yolMu(K[k]) && hsh(Math.floor(s / 5) + 31, (k === 0 || k === 2 ? r : c) + k * 7) < 0.45)
        serit(c, r, k, 0.13, 0.03);
    }
  });
  m.fill();
  // 7. rögar kapakları ve ızgaralar
  tara((t, c, r) => {
    const h = hsh(c * 13 + 7, r * 5 + 9);
    if (t === 's' ? h > 0.08 : t !== 'c' || h > 0.05) return;
    const x = (c + 0.32 + h * 3) * T,
      y = (r + 0.36 + h * 2) * T,
      q = T * 0.09;
    m.fillStyle = R.celik;
    m.strokeStyle = R.murek;
    m.lineWidth = Math.max(0.8, T * 0.028);
    m.beginPath();
    m.arc(x, y, q, 0, 6.3);
    m.fill();
    m.stroke();
    m.lineWidth *= 0.6;
    m.beginPath();
    for (const i of [-0.4, 0, 0.4]) {
      m.moveTo(x - q * 0.6, y + i * q);
      m.lineTo(x + q * 0.6, y + i * q);
    }
    m.stroke();
  });
}
