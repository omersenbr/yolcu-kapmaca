/* ================= 3D MODEL KURUCU: basit şekilleri tek geometride toplar =================
   Renk köşe rengi olarak yazılır, doku yoktur; her model tek çizim çağrısıdır.
   Mürekkep dış hattı “ters kabuk” yöntemidir: şeklin biraz şişirilmiş, yüzleri içe dönük mürekkep kopyası aynı
   geometriye eklenir (ayrı BackSide malzemesi gerekmez, çizim çağrısı ikiye katlanmaz).
   aTip: köşenin türü (malzeme.ts’teki gölgelendirici okur): 0 sabit renk, 1 örnek rengiyle boyanır (duvar, kaporta),
   3 far, 4 fren lambası, 5 kırmızı siren, 6 mavi siren, 10+ pencere (gece bir kısmı yanar). */
import * as T from 'three';

export const INK = '#1B1A17';
export const TIP = { sabit: 0, boya: 1, far: 3, fren: 4, kirmizi: 5, mavi: 6, pencere: 10 };
export interface Ek {
  tip?: number;
  /** mürekkep dış hattının kalınlığı (kare); 0 ya da yoksa hat yok */
  hat?: number;
}
type V3 = [number, number, number];
const renkler = new Map<string, T.Color>();
const renk = (h: string) => {
  let c = renkler.get(h);
  if (!c) renkler.set(h, (c = new T.Color(h)));
  return c;
};
const M = new T.Matrix4(),
  v = new T.Vector3(),
  n = new T.Vector3();

export class Kur {
  private p: number[] = [];
  private n: number[] = [];
  private c: number[] = [];
  private t: number[] = [];
  private pencereNo = 0;
  /** sonraki şekillerin ortak dönüşümü (kule kümeleri vb.) */
  yer = new T.Matrix4();

  ekle(g: T.BufferGeometry, m: T.Matrix4 | null, r: string, { tip = 0, hat = 0 }: Ek = {}) {
    const q = g.index ? g.toNonIndexed() : g,
      P = q.attributes.position,
      N = q.attributes.normal,
      w = this.yer.clone();
    if (m) w.multiply(m);
    const nm = new T.Matrix3().getNormalMatrix(w),
      ps: V3[] = [],
      ns: V3[] = [];
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(w);
      n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      ps.push([v.x, v.y, v.z]);
      ns.push([n.x, n.y, n.z]);
    }
    // aynalı dönüşümde yüzler ters dönmesin
    const ters = w.determinant() < 0;
    this.yaz(ps, ns, r, tip, ters);
    if (hat > 0) this.kabuk(ps, ns, hat, ters);
    return this;
  }
  private yaz(ps: V3[], ns: V3[], r: string, tip: number, ters = false) {
    const c = renk(r);
    for (let i = 0; i < ps.length; i += 3)
      for (const k of ters ? [0, 2, 1] : [0, 1, 2]) {
        this.p.push(...ps[i + k]);
        this.n.push(...ns[i + k]);
        this.c.push(c.r, c.g, c.b);
        this.t.push(tip);
      }
  }
  /** ters kabuk: her köşe, kendisinde buluşan yüzlerin hepsinden “hat” kadar uzağa itilir */
  private kabuk(ps: V3[], ns: V3[], hat: number, ters: boolean) {
    const grup = new Map<string, V3[]>(),
      an = (q: V3) => q.map((x) => Math.round(x * 2000)).join();
    ps.forEach((q, i) => {
      const k = an(q),
        g = grup.get(k) || [];
      if (!g.some((m) => m[0] * ns[i][0] + m[1] * ns[i][1] + m[2] * ns[i][2] > 0.98)) g.push(ns[i]);
      grup.set(k, g);
    });
    const dis = ps.map((q): V3 => {
      const g = grup.get(an(q))!;
      n.set(0, 0, 0);
      for (const m of g) n.add(v.set(...m));
      if (n.lengthSq() < 1e-6) n.set(...g[0]);
      n.normalize();
      let az = 1;
      for (const m of g) az = Math.min(az, n.x * m[0] + n.y * m[1] + n.z * m[2]);
      const k = hat / Math.max(0.5, az);
      return [q[0] + n.x * k, q[1] + n.y * k, q[2] + n.z * k];
    });
    this.yaz(dis, ns, INK, 0, !ters);
  }

  /** kutu: (x, z) merkez, y taban */
  kutu(x: number, y: number, z: number, w: number, h: number, d: number, r: string, ek?: Ek, donus = 0) {
    M.makeRotationY(donus).setPosition(x, y + h / 2, z);
    return this.ekle(new T.BoxGeometry(w, h, d), M, r, ek);
  }
  /** silindir / kesik koni: alt ve üst yarıçap */
  silindir(x: number, y: number, z: number, ra: number, ru: number, h: number, r: string, ek?: Ek, dilim = 12) {
    M.makeTranslation(x, y + h / 2, z);
    return this.ekle(new T.CylinderGeometry(ru, ra, h, dilim), M, r, ek);
  }
  kubbe(x: number, y: number, z: number, r0: number, r: string, ek?: Ek, basik = 1, dilim = 12) {
    M.makeScale(1, basik, 1).setPosition(x, y, z);
    return this.ekle(new T.SphereGeometry(r0, dilim, 5, 0, Math.PI * 2, 0, Math.PI / 2), M, r, ek);
  }
  top(x: number, y: number, z: number, rx: number, ry: number, r: string, ek?: Ek, ayrinti = 1) {
    M.makeScale(rx, ry, rx).setPosition(x, y, z);
    const g = new T.IcosahedronGeometry(1, ayrinti);
    // yumuşak yüzey: tram bantları top gibi dönsün
    const P = g.attributes.position,
      N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).normalize();
      N.setXYZ(i, v.x, v.y, v.z);
    }
    return this.ekle(g, M, r, ek);
  }
  /** köşeleri verilen dışbükey yüzlü şekil (yüzler dıştan bakınca saat yönünün tersine) */
  yuzler(koseler: V3[], yuz: number[][], r: string, ek?: Ek, x = 0, y = 0, z = 0) {
    const p: number[] = [];
    for (const f of yuz)
      for (let i = 1; i < f.length - 1; i++) for (const k of [f[0], f[i], f[i + 1]]) p.push(...koseler[k]);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    M.makeTranslation(x, y, z);
    return this.ekle(g, M, r, ek);
  }
  /** beşik çatı (mahya x boyunca) */
  besik(x: number, y: number, z: number, w: number, h: number, d: number, r: string, ek?: Ek) {
    const a = w / 2,
      b = d / 2;
    return this.yuzler(
      [
        [-a, 0, -b],
        [a, 0, -b],
        [a, 0, b],
        [-a, 0, b],
        [-a, h, 0],
        [a, h, 0],
      ],
      [
        [3, 2, 5, 4],
        [1, 0, 4, 5],
        [2, 1, 5],
        [0, 3, 4],
        [0, 1, 2, 3],
      ],
      r,
      ek,
      x,
      y,
      z,
    );
  }
  /** kırma çatı: dört yana eğimli; mahya boyu “mahya” (0 → piramit) */
  kirma(x: number, y: number, z: number, w: number, h: number, d: number, r: string, ek?: Ek, mahya = 0.3) {
    const a = w / 2,
      b = d / 2,
      m = (w * mahya) / 2;
    return this.yuzler(
      [
        [-a, 0, -b],
        [a, 0, -b],
        [a, 0, b],
        [-a, 0, b],
        [-m, h, 0],
        [m, h, 0],
      ],
      [
        [3, 2, 5, 4],
        [1, 0, 4, 5],
        [2, 1, 5],
        [0, 3, 4],
        [0, 1, 2, 3],
      ],
      r,
      ek,
      x,
      y,
      z,
    );
  }
  /** kesik piramit: alt (w, d), üst (w2, d2), üst taban z’de “kay” kadar kayık */
  kesik(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    w2: number,
    d2: number,
    h: number,
    r: string,
    ek?: Ek,
    kay = 0,
  ) {
    const a = w / 2,
      b = d / 2,
      c = w2 / 2,
      e = d2 / 2;
    return this.yuzler(
      [
        [-a, 0, -b],
        [a, 0, -b],
        [a, 0, b],
        [-a, 0, b],
        [-c, h, kay - e],
        [c, h, kay - e],
        [c, h, kay + e],
        [-c, h, kay + e],
      ],
      [
        [3, 2, 6, 7],
        [1, 0, 4, 5],
        [2, 1, 5, 6],
        [0, 3, 7, 4],
        [7, 6, 5, 4],
        [0, 1, 2, 3],
      ],
      r,
      ek,
      x,
      y,
      z,
    );
  }
  /** z-y düzleminde yan profil, x boyunca “w” genişliğinde (araç gövdesi) */
  profil(noktalar: [number, number][], w: number, r: string, ek?: Ek, pah = 0.03) {
    const s = new T.Shape(noktalar.map(([z, y]) => new T.Vector2(z, y))),
      g = new T.ExtrudeGeometry(s, {
        depth: w - 2 * pah,
        bevelEnabled: pah > 0,
        bevelThickness: pah,
        bevelSize: pah,
        bevelOffset: -pah,
        bevelSegments: 1,
        curveSegments: 1,
      });
    // şeklin x’i → dünyanın z’si, çıkıntı → −x
    M.makeBasis(new T.Vector3(0, 0, 1), new T.Vector3(0, 1, 0), new T.Vector3(-1, 0, 0)).setPosition(w / 2 - pah, 0, 0);
    return this.ekle(g, M, r, ek);
  }
  /** döner yüzey (stadyum, kule): [yarıçap, yükseklik] noktaları; ex, ez eksen ölçekleri */
  doner(
    x: number,
    y: number,
    z: number,
    pr: [number, number][],
    r: string,
    ek?: Ek,
    ex = 1,
    ez = 1,
    dilim = 24,
    a0 = 0,
    a1 = Math.PI * 2,
  ) {
    M.makeScale(ex, 1, ez).setPosition(x, y, z);
    return this.ekle(
      new T.LatheGeometry(
        pr.map(([a, b]) => new T.Vector2(a, b)),
        dilim,
        a0,
        a1,
      ),
      M,
      r,
      ek,
    );
  }
  /** iki nokta arasında ince çubuk (halat, direk) */
  cubuk(a: V3, b: V3, k: number, r: string, ek?: Ek) {
    const A = new T.Vector3(...a),
      B = new T.Vector3(...b),
      L = A.distanceTo(B),
      q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    return this.ekle(
      new T.BoxGeometry(k, L, k),
      new T.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new T.Vector3(1, 1, 1)),
      r,
      ek,
    );
  }
  /** duvardaki düz parça. s: 0 +z, 1 +x, 2 −z, 3 −x; kutu merkezi (x, z), yarı boylar (a, b); u yatay, y dikey merkez */
  yuz(
    s: number,
    x: number,
    z: number,
    a: number,
    b: number,
    u: number,
    y: number,
    w: number,
    h: number,
    r: string,
    tip = 0,
    dis = 0.008,
  ) {
    const [nx, nz] = [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ][s],
      [rx, rz] = [nz, -nx], // sağ yön
      d = (nx ? a : b) + dis,
      cx = x + nx * d + rx * u,
      cz = z + nz * d + rz * u,
      A: V3 = [cx - (rx * w) / 2, y - h / 2, cz - (rz * w) / 2],
      B: V3 = [cx + (rx * w) / 2, y - h / 2, cz + (rz * w) / 2],
      C: V3 = [B[0], y + h / 2, B[2]],
      D: V3 = [A[0], y + h / 2, A[2]];
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([...A, ...B, ...C, ...A, ...C, ...D], 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(Array(6).fill([nx, 0, nz]).flat(), 3));
    return this.ekle(g, null, r, { tip });
  }
  /** pencere: mürekkep/krem çerçeve + cam (gece yanabilir) */
  pencere(
    s: number,
    x: number,
    z: number,
    a: number,
    b: number,
    u: number,
    y: number,
    w: number,
    h: number,
    cam = '#6f93a8',
    cerceve = '#fbf6ea',
  ) {
    this.yuz(s, x, z, a, b, u, y, w + 0.035, h + 0.035, cerceve, 0, 0.006);
    return this.yuz(s, x, z, a, b, u, y, w, h, cam, TIP.pencere + this.pencereNo++, 0.012);
  }
  /** kutunun dört dik kenarı ve üst çevresi: ince mürekkep çizgisi */
  kenar(x: number, y: number, z: number, w: number, h: number, d: number, k = 0.016) {
    const a = w / 2,
      b = d / 2;
    for (const i of [-1, 1]) for (const j of [-1, 1]) this.kutu(x + i * a, y, z + j * b, k, h, k, INK);
    for (const i of [-1, 1]) {
      this.kutu(x + i * a, y + h - k / 2, z, k, k, d, INK);
      this.kutu(x, y + h - k / 2, z + i * b, w, k, k, INK);
    }
    return this;
  }
  /** yatay düz levha (çim, meydan) */
  levha(x: number, y: number, z: number, w: number, d: number, r: string, tip = 0) {
    M.makeRotationX(-Math.PI / 2).setPosition(x, y, z);
    return this.ekle(new T.PlaneGeometry(w, d), M, r, { tip });
  }
  bitir(): T.BufferGeometry {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aTip', new T.Float32BufferAttribute(this.t, 1));
    return g;
  }
}
