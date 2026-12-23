/* ================= İSTEĞE BAĞLI .glb MODELLER (assets/models/) =================
   Klasördeki dosyalar derleme sırasında bulunur (import.meta.glob): dosya yoksa istek de hata da olmaz, çizimden kurulan
   model kalır. Yüklenen modelin malzemeleri dokusu korunarak üç bantlı karikatür malzemesine çevrilir; tabanı Y = 0’a,
   uzun kenarı 1 kareye getirilir. Ön yüz glTF kuralı gereği +Z olmalı. */
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { INK } from './kur';
import { type Parca, toon } from './malzeme';

const DOSYA = import.meta.glob('/assets/models/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<
  string,
  string
>;
export const modelVar = (ad: string) => !!DOSYA[`/assets/models/${ad}.glb`];

const hatMal = (saydam: boolean) => toon({ color: new T.Color(INK), saydam });
let hatDolu: T.Material, hatSaydam: T.Material;
/** normalleri boyunca şişirilmiş, yüzleri ters çevrilmiş kopya (mürekkep dış hattı) */
function kabuk(g: T.BufferGeometry, hat: number): T.BufferGeometry {
  const q = new T.BufferGeometry(),
    P = g.attributes.position,
    N = g.attributes.normal,
    p = new Float32Array(P.count * 3);
  // aynı yerdeki köşeler birlikte itilsin (kenarlarda hat açılmasın)
  const top = new Map<string, T.Vector3>(),
    an = (i: number) => [P.getX(i), P.getY(i), P.getZ(i)].map((x) => Math.round(x * 5000)).join();
  for (let i = 0; i < P.count; i++) {
    const k = an(i),
      v = top.get(k) || new T.Vector3();
    top.set(k, v.add(new T.Vector3(N.getX(i), N.getY(i), N.getZ(i))));
  }
  for (const v of top.values()) v.normalize();
  for (let i = 0; i < P.count; i++) {
    const v = top.get(an(i))!;
    p.set([P.getX(i) + v.x * hat, P.getY(i) + v.y * hat, P.getZ(i) + v.z * hat], i * 3);
  }
  q.setAttribute('position', new T.BufferAttribute(p, 3));
  q.setAttribute('normal', N);
  const n = P.count,
    ix = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  q.setIndex(ix as number[]);
  return q;
}
/** model yoksa ya da yüklenemezse null; boy: uzun kenarın kare olarak boyu, hat: dış hat kalınlığı */
export async function modelYukle(ad: string, boy = 1, hat = 0.02): Promise<Parca[] | null> {
  const url = DOSYA[`/assets/models/${ad}.glb`];
  if (!url) return null;
  try {
    const { scene } = await new GLTFLoader().loadAsync(url);
    scene.updateMatrixWorld(true);
    const kutu = new T.Box3().setFromObject(scene),
      b = kutu.getSize(new T.Vector3()),
      m = kutu.getCenter(new T.Vector3()),
      s = boy / Math.max(b.x, b.z, 1e-6),
      N = new T.Matrix4().makeScale(s, s, s).multiply(new T.Matrix4().makeTranslation(-m.x, -kutu.min.y, -m.z));
    hatDolu ||= hatMal(false);
    hatSaydam ||= hatMal(true);
    const parca: Parca[] = [];
    scene.traverse((o) => {
      const me = o as T.Mesh;
      if (!me.isMesh) return;
      const g0 = me.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(N, me.matrixWorld));
      if (!g0.attributes.normal) g0.computeVertexNormals();
      const mallar = Array.isArray(me.material) ? me.material : [me.material];
      mallar.forEach((mal, i) => {
        const eski = mal as T.MeshStandardMaterial,
          grup = g0.groups.length && mallar.length > 1 ? g0.groups.filter((x) => x.materialIndex === i) : null,
          g = new T.BufferGeometry();
        g.setAttribute('position', g0.attributes.position);
        g.setAttribute('normal', g0.attributes.normal);
        if (g0.attributes.uv) g.setAttribute('uv', g0.attributes.uv);
        const ix = g0.index
          ? Array.from(g0.index.array)
          : Array.from({ length: g0.attributes.position.count }, (_, j) => j);
        g.setIndex(grup ? grup.flatMap((x) => ix.slice(x.start, x.start + x.count)) : ix);
        const o2 = { map: eski.map || null, color: eski.color || new T.Color('#ffffff') };
        parca.push({ geo: g, mal: toon(o2), malSaydam: toon({ ...o2, saydam: true }) });
        if (hat > 0) parca.push({ geo: kabuk(g, hat), mal: hatDolu, malSaydam: hatSaydam });
      });
    });
    return parca.length ? parca : null;
  } catch (e) {
    console.warn('3D model okunamadı, kodla kurulan model kullanılıyor:', ad); // oyunu durdurmaz
    return null;
  }
}
