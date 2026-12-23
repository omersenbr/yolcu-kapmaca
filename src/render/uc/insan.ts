/* ================= 3D YOLCU: harita çiziminden kabartılan figür =================
   Her yolcu kendi çizimidir (assets/passengers/map_*, 4×4 hücre): gövde, kol, çanta ve bavula kalınlık verilir.
   Model önden (+z) kurulur, three.ts kameraya çevirip el sallarken sağa sola oynatır. */
import * as T from 'three';
import { img, ready } from '../../core/assets';
import { MANIFEST } from '../../sim/content';
import { dizinle, kabart } from './hacim';
import { type Parca, golgeMal, resimMal } from './malzeme';
import { hd } from './resim';

export interface Insan {
  govde: Parca[];
  /** binanın arkasında kalınca görünen siluet: yalnız ön yüz */
  hayalet: Parca[];
  golge: Parca[];
  im: HTMLImageElement;
}
const HUCRE = 128,
  okunan = new Map<HTMLImageElement, Uint8ClampedArray>(),
  hayaletler = new Map<HTMLImageElement, T.Material>();
/** yolcunun görseli: büyütülmüşü indiyse o, inmediyse küçüğü */
export function insanResim(prof: string): HTMLImageElement | null {
  const f = MANIFEST.passengers.map[prof];
  if (!f) return null;
  const k = img(f);
  return hd(f.replace('assets/', 'assets/hd/'), []) || (ready(k) ? k : null);
}
function hayaletMal(im: HTMLImageElement) {
  let m = hayaletler.get(im);
  if (!m) {
    m = new T.MeshBasicMaterial({
      map: (resimMal(im).mal as T.MeshBasicMaterial).map,
      alphaTest: 0.35,
      color: '#ff2fd0',
      opacity: 0.5,
      transparent: true,
      depthFunc: T.GreaterDepth,
      depthWrite: false,
      toneMapped: false,
    });
    hayaletler.set(im, m);
  }
  return m;
}
function geo(p: number[], uv: number[], n: number[]) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setAttribute('aTip', new T.Float32BufferAttribute(new Float32Array(p.length / 3).fill(1), 1));
  return dizinle(g);
}
export function insanModel(im: HTMLImageElement, i: number): Insan {
  const B = HUCRE * 4;
  let d = okunan.get(im);
  if (!d) {
    const c = document.createElement('canvas');
    c.width = c.height = B;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(im, 0, 0, B, B);
    okunan.set(im, (d = g.getImageData(0, 0, B, B).data));
  }
  const sx = (i % 4) * HUCRE,
    sy = Math.floor(i / 4) * HUCRE,
    cs = Math.sqrt(3) / 2,
    yap = (arka: 'yok' | 'kenar') => {
      const p: number[] = [],
        uv: number[] = [],
        n: number[] = [];
      kabart(
        (u, v) => (u < 0 || v < 0 || u >= HUCRE || v >= HUCRE ? 0 : d![((sy + v) * B + sx + u) * 4 + 3]),
        {
          // ayaklar y = 0’da; boy, kamera 30° yukarıdan bakınca çizimdeki kadar görünsün diye uzar
          yer: (u, v) => [(u - HUCRE / 2) / HUCRE, (HUCRE - 3 - v) / HUCRE / cs, 0],
          sag: [1, 0, 0],
          yukari: [0, cs, -0.5],
          bak: [0, 0.5, cs],
          olcek: HUCRE,
        },
        { kutu: [0, 0, HUCRE - 1, HUCRE - 1], ad: 5, kalin: 15, arka },
        (q, px, N) => {
          p.push(q[0], q[1], q[2]);
          uv.push((sx + px[0]) / B, 1 - (sy + px[1]) / B);
          n.push(N[0], N[1], N[2]);
        },
      );
      return geo(p, uv, n);
    },
    tam = yap('kenar'),
    on = yap('yok');
  return {
    govde: [{ geo: tam, ...resimMal(im) }],
    hayalet: [{ geo: on, mal: hayaletMal(im) }],
    golge: [{ geo: on, mal: golgeMal(im) }],
    im,
  };
}
