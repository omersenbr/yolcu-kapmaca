/* ================= 3D YOLCU: harita çiziminden kabartılan figür =================
   Her yolcu kendi çizimidir (assets/passengers/map_*, 4×4 hücre): gövde, kol, çanta ve bavula kalınlık verilir.
   Model önden (+z) kurulur, three.ts kameraya çevirip el sallarken sağa sola oynatır. */
import * as T from 'three';
import { img, ready } from '../../core/assets';
import { ECO, MANIFEST } from '../../sim/content';
import { BAK_C, BAK_S, dizinle, kabart } from './hacim';
import { type Parca, cozuldu, dokusu, golgeMal, okunur, resimMal } from './malzeme';
import { hd } from './resim';

export interface Insan {
  govde: Parca[];
  /** çizimin çevre çizgisi */
  kontur: Parca[];
  golge: Parca[];
  im: HTMLImageElement;
}
const HUCRE = 128,
  okunan = new Map<HTMLImageElement, Uint8ClampedArray>(),
  konturlar = new Map<HTMLImageElement, T.Material>();
/** yolcunun görseli: büyütülmüşü indiyse o, inmediyse küçüğü */
export function insanResim(prof: string): HTMLImageElement | null {
  const f = MANIFEST.passengers.map[prof];
  if (!f) return null;
  const k = img(f);
  return hd(f.replace('assets/', 'assets/hd/'), []) || (ready(k) && cozuldu(k) ? k : null);
}
/** çizimin çevresine beyaz, onun dışına mürekkep çizgi (çıkartma gibi): yolcu her zeminde seçilir */
function konturMal(im: HTMLImageElement) {
  let m = konturlar.get(im);
  if (!m) {
    const Y = ECO.yolcuCizim,
      r = (q: number) => (q / (HUCRE * 4)).toFixed(6);
    m = new T.MeshBasicMaterial({
      map: dokusu(resimMal(im).mal),
      transparent: true,
      alphaTest: 0.3,
      side: T.DoubleSide,
      forceSinglePass: true, // yoksa her karede iki kez çizilir ve malzeme yeniden kurulur
      toneMapped: false,
    });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aHucre;\nvarying vec4 vHucre;')
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
vec2 h0 = (mapTransform * vec3(aHucre.xy, 1.0)).xy, h1 = (mapTransform * vec3(aHucre.zw, 1.0)).xy;
vHucre = vec4(min(h0, h1), max(h0, h1));`,
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <map_pars_fragment>',
          `#include <map_pars_fragment>
varying vec4 vHucre;
float hucreAlfa(vec2 p) {
  vec2 ic = step(vHucre.xy, p) * step(p, vHucre.zw);
  return texture2D(map, clamp(p, vHucre.xy, vHucre.zw)).a * ic.x * ic.y;
}
float cevre(float r) {
  float a = 0.0;
  for (int i = 0; i < 10; i++) {
    float q = float(i) * 0.6283185;
    a = max(a, hucreAlfa(vMapUv + r * vec2(cos(q), sin(q))));
  }
  return a;
}`,
        )
        .replace(
          '#include <map_fragment>',
          `float beyaz = max(hucreAlfa(vMapUv), cevre(${r(Y.kontur)}));
diffuseColor = vec4(mix(vec3(0.012, 0.012, 0.016), vec3(1.0), smoothstep(0.35, 0.65, beyaz)), max(beyaz, cevre(${r(Y.kontur + Y.murek)})));`,
        );
    };
    m.customProgramCacheKey = () => 'yk-kontur';
    konturlar.set(im, m);
  }
  return m;
}
/** konturun çizildiği düz kart: hücreden biraz taşar */
function konturGeo(sx: number, sy: number, B: number) {
  const M = 8,
    k = [
      [-M, -M],
      [HUCRE + M, -M],
      [HUCRE + M, HUCRE + 3],
      [-M, HUCRE + 3],
    ],
    g = new T.BufferGeometry(),
    kose = (q: number[]) => [(q[0] - HUCRE / 2) / HUCRE, (HUCRE - 3 - q[1]) / HUCRE / BAK_C, 0];
  g.setAttribute('position', new T.Float32BufferAttribute(k.flatMap(kose), 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(k.flatMap((q) => [(sx + q[0]) / B, 1 - (sy + q[1]) / B]), 2)); // prettier-ignore
  const h = [(sx + 1) / B, 1 - (sy + 1) / B, (sx + HUCRE - 1) / B, 1 - (sy + HUCRE - 1) / B];
  g.setAttribute('aHucre', new T.Float32BufferAttribute([...h, ...h, ...h, ...h], 4));
  g.setIndex([0, 3, 1, 1, 3, 2]);
  return g;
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
    okunan.set(im, (d = okunur(im, B, B).getImageData(0, 0, B, B).data));
  }
  const sx = (i % 4) * HUCRE,
    sy = Math.floor(i / 4) * HUCRE,
    yap = (arka: 'yok' | 'kenar') => {
      const p: number[] = [],
        uv: number[] = [],
        n: number[] = [];
      kabart(
        (u, v) => (u < 0 || v < 0 || u >= HUCRE || v >= HUCRE ? 0 : d![((sy + v) * B + sx + u) * 4 + 3]),
        {
          // ayaklar y = 0’da; boy, kamera yukarıdan bakınca çizimdeki kadar görünsün diye uzar
          yer: (u, v) => [(u - HUCRE / 2) / HUCRE, (HUCRE - 3 - v) / HUCRE / BAK_C, 0],
          sag: [1, 0, 0],
          yukari: [0, BAK_C, -BAK_S],
          bak: [0, BAK_S, BAK_C],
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
    kontur: [{ geo: konturGeo(sx, sy, B), mal: konturMal(im) }],
    golge: [{ geo: on, mal: golgeMal(im) }],
    im,
  };
}
