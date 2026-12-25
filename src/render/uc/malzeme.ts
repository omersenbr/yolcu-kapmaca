/* ================= 3D MALZEME VE KÜMELER: üç bantlı karikatür gölge, örnekli çizim =================
   Kodla kurulan küçük parçalar (köprü, radar, vapur) ve .glb modeller MeshToonMaterial kullanır; eklenen küçük gölgelendirici parçası örnek başına
   (aDurum) saydamlık, gece yanan pencere/far, fren ve siren ışığını verir. Saydamlık tram gibi noktalıdır:
   sıralama gerekmez, iç yüzler görünmez. */
import * as T from 'three';

/** üç bant: koyu, orta, açık (keskin geçiş) */
const BANT = 20;
const veri = new Uint8Array(BANT);
for (let i = 0; i < BANT; i++) veri[i] = i < BANT * 0.42 ? 70 : i < BANT * 0.8 ? 190 : 255;
export const bantlar = new T.DataTexture(veri, BANT, 1, T.RedFormat);
bantlar.minFilter = bantlar.magFilter = T.NearestFilter;
bantlar.unpackAlignment = 1;
bantlar.needsUpdate = true;

/** her karede bir kez yazılan ortak değerler */
export const U = {
  gece: { value: 0 },
  yanan: { value: 0.45 },
  zaman: { value: 0 },
  isik: { value: new T.Color('#ffffff') },
  /** ışığın geldiği yön (dünya) */
  gunes: { value: new T.Vector3(-0.43, 0.79, -0.43) },
};

/** bir camın yanıp yanmadığı ve rengi: ışık halesiyle aynı hesap (isik.ts → evIsik) */
export const CAM = `float sac(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 camRenk(float tip, float ev, float zaman) {
  float h = sac(vec2(ev, tip));
  if (h < 0.1) return vec3(0.3, 0.66, 1.0) * (0.8 + 0.2 * sin(zaman * 7.0 + ev) * sin(zaman * 3.1));
  return h < 0.17 ? vec3(1.0, 0.36, 0.72) : h < 0.36 ? vec3(1.0, 0.86, 0.62) : vec3(1.0, 0.62, 0.16);
}`;
const BAYER =
  'float bay2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }\nfloat bay4(vec2 a) { return bay2(0.5 * a) * 0.25 + bay2(a); }';

export function toon(o: { saydam?: boolean; map?: T.Texture | null; color?: T.Color; ornekli?: boolean } = {}) {
  const m = new T.MeshToonMaterial({ gradientMap: bantlar, vertexColors: !o.map && !o.color, map: o.map || null });
  if (o.color) m.color.copy(o.color);
  const saydam = !!o.saydam;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uGece: U.gece, uYanan: U.yanan, uZaman: U.zaman });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aTip;
attribute vec4 aDurum; // x: opaklık, y: tohum, z: fren, w: siren
uniform float uGece, uYanan, uZaman;
varying float vAlfa;
varying vec3 vIsik;
float saç(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`.replaceAll('saç', 'sac'),
      )
      .replace(
        '#include <color_vertex>',
        `#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
vColor = vec4(1.0);
#endif
#ifdef USE_COLOR
vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
if (aTip > 0.5 && aTip < 1.5) vColor.rgb *= instanceColor.rgb;
#endif
vAlfa = aDurum.x;
vIsik = vec3(0.0);
if (aTip > 9.5) {
  float evde = step(sac(vec2(aDurum.y, 3.7)), 0.8), h = sac(vec2(aTip, aDurum.y));
  vIsik = evde * step(h, uYanan) * uGece * (h < 0.05 ? vec3(0.3, 0.62, 0.95) : vec3(1.0, 0.62, 0.12));
} else if (aTip > 5.5) vIsik = aDurum.w * step(0.5, fract(uZaman * 3.0 + 0.5)) * vec3(0.05, 0.25, 1.0);
else if (aTip > 4.5) vIsik = aDurum.w * step(0.5, fract(uZaman * 3.0)) * vec3(1.0, 0.04, 0.04);
else if (aTip > 3.5) vIsik = max(aDurum.z, uGece * 0.35) * vec3(1.0, 0.05, 0.03);
else if (aTip > 2.5) vIsik = uGece * vec3(1.0, 0.85, 0.45);`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vAlfa;
varying vec3 vIsik;
${saydam ? BAYER : ''}`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>\n${saydam ? 'if (vAlfa < bay4(gl_FragCoord.xy) + 0.03) discard;' : ''}`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vIsik;');
  };
  m.customProgramCacheKey = () => 'yk-toon' + (saydam ? 's' : '');
  return m;
}
export const DOLU = toon(),
  SAYDAM = toon({ saydam: true });

/** küçülen dokuyu bir kademe keskin okur: kalem çizgileri uzakta bulanmaz */
const KESKIN = 'diffuseColor *= texture2D(map, vMapUv, -0.8);';
export function keskin<M extends T.Material>(m: M): M {
  m.onBeforeCompile = (s) => (s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', KESKIN));
  m.customProgramCacheKey = () => 'yk-keskin';
  return m;
}
/* ---- çizim malzemesi: 2.5D görselin kendisi; gölge ve çizgi çizimden gelir, üstüne yalnız günün ışığı biner ---- */
/** çizici kenar yumuşatmalı mı açıldı (three.ts → kur) */
export const kenar = { yumusak: true };
const resimler = new Map<HTMLImageElement, { mal: T.Material; malSaydam: T.Material; malArac: T.Material }>();
/* Görseller ana iş parçacığı dışında açılır: yeni bir semte girince çizim açma yüzünden oyun donmasın. */
const cozulen = new Map<HTMLImageElement, ImageBitmap | null>();
/** görsel açıldı mı; değilse arka planda açmaya başlar */
export function cozuldu(im: HTMLImageElement): boolean {
  if (cozulen.has(im)) return cozulen.get(im) !== undefined;
  cozulen.set(im, undefined as any);
  fetch(im.src)
    .then((r) => r.blob())
    .then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
    .catch(() => null) // desteklenmiyorsa görselin kendisi kullanılır
    .then((b) => cozulen.set(im, b));
  return false;
}
/** çizimin saydamlığını okumak için küçültülmüş tuval (sayfa başına bir kez) */
const okunan = new Map<HTMLImageElement, CanvasRenderingContext2D>();
export function okunur(im: HTMLImageElement, w: number, h: number) {
  let g = okunan.get(im);
  if (!g) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(cozulen.get(im) || im, 0, 0, w, h);
    okunan.set(im, g);
  }
  return g;
}
export const okunanSil = () => okunan.clear();
/** malzemenin dokusu (ekran kartına önceden yüklemek için) */
export const dokusu = (m?: T.Material) => (m as T.MeshBasicMaterial | undefined)?.map || null;
/** artık kullanılmayan küçük görselin dokusunu ekran kartından siler */
export function resimBirak(im: HTMLImageElement) {
  const o = resimler.get(im);
  if (o) dokusu(o.mal)!.dispose();
  resimler.delete(im);
  golgeler.delete(im);
  cozulen.delete(im);
}
export function resimMal(im: HTMLImageElement) {
  let o = resimler.get(im);
  if (o) return o;
  const bm = cozulen.get(im),
    tx = new T.Texture(bm || im);
  if (bm) {
    // açılmış görsel çevrilemez: doku koordinatı çevrilir; ekran kartına geçince ana bellekten silinir
    tx.flipY = false;
    tx.repeat.y = -1;
    tx.offset.y = 1;
    tx.onUpdate = () => {
      tx.onUpdate = null;
      bm.close();
      cozulen.set(im, null);
      tx.source.data = null;
    };
  }
  // renk gölgelendiricide açılır: kart küçük boyları ışık uzayında ortalayınca ince mürekkep çizgileri soluyordu
  tx.colorSpace = T.NoColorSpace;
  tx.anisotropy = 2;
  tx.needsUpdate = true;
  const yap = (saydam: boolean, derin = false) => {
    // saydam: araçlar ve önü kapattığı için solan yapılar (tek katman olduğundan gerçek saydamlık temiz durur)
    const m = new T.MeshBasicMaterial(
      saydam
        ? { map: tx, alphaTest: 0.05, transparent: true, depthWrite: derin, toneMapped: false }
        : // dolu çizilir (karışımsız): önden arkaya elenir, kenarı kenar yumuşatma örnekleri yumuşatır
          { map: tx, alphaTest: 0.3, alphaToCoverage: kenar.yumusak, toneMapped: false },
    );
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        uGece: U.gece,
        uYanan: U.yanan,
        uZaman: U.zaman,
        uIsik: U.isik,
        uGunes: U.gunes,
      });
      // aTip: 1 çizim, 3 araç, 5 rüzgârda sallanan ağaç, 10+ gece yanan cam
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute float aTip;
attribute vec4 aDurum; // x: opaklık, y: tohum, z: fren, w: siren
uniform float uGece, uYanan, uZaman;
uniform vec3 uGunes;
varying float vAlfa, vCam, vArac, vYon, vBoy;
varying vec2 vLamba;
varying vec3 vCamR;
${CAM}`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
if (aTip > 4.5 && aTip < 5.5) {
  float yk = max(0.0, position.y - 0.25), ev = aDurum.y;
  transformed.xz += yk * yk * 0.045 * vec2(sin(uZaman * 1.3 + ev), sin(uZaman * 1.05 + ev * 1.7));
}
// kabartılmış parçalarda ışığa dönüklük; ötekilerde yön yok, gölge çizimin kendisinde
vYon = 1.0;
#ifdef USE_INSTANCING
if (dot(normal, normal) > 0.5) vYon = dot(normalize(mat3(instanceMatrix) * normal), uGunes);
#endif
vAlfa = aDurum.x;
vCam = aTip > 9.5 ? step(sac(vec2(aTip, aDurum.y)), uYanan) * uGece : 0.0;
vCamR = vCam > 0.0 ? camRenk(aTip, aDurum.y, uZaman) : vec3(0.0);
vArac = aTip > 2.5 && aTip < 4.5 ? position.y : -1.0;
vBoy = position.y;
vLamba = aDurum.zw;`,
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <map_fragment>',
          KESKIN + '\ndiffuseColor.rgb = sRGBTransferEOTF(vec4(diffuseColor.rgb, 1.0)).rgb;',
        )
        .replace(
          '#include <common>',
          `#include <common>
uniform vec3 uIsik;
uniform float uZaman, uGece;
varying float vAlfa, vCam, vArac, vYon, vBoy;
varying vec2 vLamba;
varying vec3 vCamR;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `vec3 ham = diffuseColor.rgb;
// iki kademeli karikatür gölgesi: serin ve koyu
outgoingLight = ham * uIsik * mix(vec3(0.66, 0.68, 0.8), vec3(1.0), 0.5 * smoothstep(-0.32, -0.26, vYon) + 0.5 * smoothstep(0.04, 0.1, vYon));
// yanan cam: ortası beyaza yakın, rengi canlı
if (vCam > 0.0) outgoingLight = mix(outgoingLight, mix(vCamR, vec3(1.0), 0.3) * (0.62 + ham.g), 0.92 * vCam);
// simge yapılar gece alttan aydınlatılır (aDurum.w = 1)
if (vArac < -0.5 && vLamba.y > 0.0) outgoingLight += ham * vec3(1.0, 0.66, 0.32) * uGece * vLamba.y * (0.16 + 0.75 * exp(-vBoy * 1.1));
if (vArac > -0.5) {
  float kir = step(ham.g * 2.2, ham.r) * step(0.3, ham.r), mav = step(ham.r * 2.2, ham.b) * step(0.25, ham.b), f = step(0.5, fract(uZaman * 3.0));
  // tepe lambası yalnız tavanda; stop lambaları gövdede
  if (vArac > 0.4) outgoingLight += vLamba.y * (kir * f * vec3(1.0, 0.1, 0.1) + mav * (1.0 - f) * vec3(0.1, 0.4, 1.0));
  else outgoingLight += kir * max(vLamba.x, uGece * 0.45) * vec3(1.0, 0.08, 0.05);
}
${saydam ? 'diffuseColor.a *= vAlfa;' : ''}
#include <opaque_fragment>`,
        );
    };
    m.customProgramCacheKey = () => 'yk-resim' + (saydam ? 's' : '');
    return m;
  };
  resimler.set(im, (o = { mal: yap(false), malSaydam: yap(true), malArac: yap(true, true) }));
  return o;
}

/** çizimin kendi biçiminde yere düşen gölge (three.ts → golgeIz matrisiyle yere yatırılır) */
const golgeler = new Map<HTMLImageElement, T.Material>();
export function golgeMal(im: HTMLImageElement) {
  let m = golgeler.get(im);
  if (m) return m;
  const map = (resimMal(im).mal as T.MeshBasicMaterial).map;
  m = new T.MeshBasicMaterial({
    map,
    color: '#1a2036',
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true, // yoksa her karede iki kez çizilir ve malzeme yeniden kurulur
    toneMapped: false,
    stencilWrite: true,
    stencilRef: 0,
    stencilFunc: T.EqualStencilFunc,
    stencilZPass: T.IncrementStencilOp,
  });
  // çizimin rengi değil yalnız biçimi
  m.onBeforeCompile = (s) =>
    (s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      'if (texture2D(map, vMapUv).a < 0.4) discard;',
    ));
  m.customProgramCacheKey = () => 'yk-golge';
  golgeler.set(im, m);
  return m;
}

export interface Parca {
  geo: T.BufferGeometry;
  mal?: T.Material;
  /** mal’in noktalı saydam karşılığı */
  malSaydam?: T.Material;
  /** varsa gölgesi kutu değil çizimin biçimi */
  golge?: T.Material;
  /** çizim sırası (kümeninkinden farklıysa) */
  sira?: number;
  /** gölgenin seyrek ağı */
  golgeGeo?: T.BufferGeometry;
}
/** bir modelin bütün örnekleri: InstancedMesh (model birkaç parçadan oluşabilir, ör. .glb) */
export class Kume {
  private mesh: T.InstancedMesh[] = [];
  private kap = 0;
  private durum!: T.InstancedBufferAttribute;
  n = 0;
  constructor(
    private sahne: T.Object3D,
    private parcalar: Parca[],
    private saydam = false,
    private sira = 0,
  ) {}
  degistir(p: Parca[]) {
    this.temizle(true);
    this.parcalar = p;
  }
  /** birak: model artık kullanılmıyor. Yoksa köşe verisi kardeş kümelerde de çizildiğinden ekran kartında kalır */
  private temizle(birak = false) {
    for (const m of this.mesh) {
      this.sahne.remove(m);
      if (!birak) {
        for (const k in m.geometry.attributes) if (k !== 'aDurum') m.geometry.deleteAttribute(k);
        m.geometry.setIndex(null);
      }
      m.geometry.dispose();
      m.dispose();
    }
    this.mesh = [];
    this.kap = 0;
  }
  private buyut(kap: number) {
    const eski = this.mesh[0],
      n = this.n,
      mt = eski && eski.instanceMatrix.array.slice(0, n * 16),
      cl = eski && eski.instanceColor!.array.slice(0, n * 3),
      dr = eski && this.durum.array.slice(0, n * 4);
    this.temizle();
    this.kap = kap;
    this.durum = new T.InstancedBufferAttribute(new Float32Array(kap * 4), 4);
    this.durum.setUsage(T.DynamicDrawUsage);
    const matris = new T.InstancedBufferAttribute(new Float32Array(kap * 16), 16),
      renk = new T.InstancedBufferAttribute(new Float32Array(kap * 3), 3);
    matris.setUsage(T.DynamicDrawUsage);
    renk.setUsage(T.DynamicDrawUsage);
    if (eski) {
      matris.array.set(mt);
      renk.array.set(cl);
      this.durum.array.set(dr);
    }
    for (const p of this.parcalar) {
      const g = new T.BufferGeometry(); // köşe verisi ortak, örnek verisi bu kümenin
      for (const k in p.geo.attributes) g.setAttribute(k, p.geo.attributes[k]);
      if (p.geo.index) g.setIndex(p.geo.index);
      g.setAttribute('aDurum', this.durum);
      const mal = this.saydam ? p.malSaydam || SAYDAM : p.mal || DOLU,
        m = new T.InstancedMesh(g, mal, 0);
      m.instanceMatrix = matris;
      m.instanceColor = renk;
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.renderOrder = p.sira ?? this.sira;
      this.mesh.push(m);
      this.sahne.add(m);
    }
  }
  basla() {
    this.n = 0;
  }
  ekle(m: T.Matrix4, r: T.Color | null, alfa = 1, tohum = 0, fren = 0, siren = 0) {
    if (!this.parcalar.length) return; // görseli bekleniyor
    if (this.n >= this.kap) this.buyut(Math.max(8, this.kap * 2));
    const i = this.n++,
      M0 = this.mesh[0];
    m.toArray(M0.instanceMatrix.array, i * 16);
    if (r) r.toArray(M0.instanceColor!.array, i * 3);
    else (M0.instanceColor!.array as Float32Array).fill(1, i * 3, i * 3 + 3);
    this.durum.setXYZW(i, alfa, tohum, fren, siren);
  }
  bitir() {
    for (const m of this.mesh) {
      m.count = this.n;
      m.visible = this.n > 0;
    }
    if (!this.mesh.length || !this.n) return;
    this.mesh[0].instanceMatrix.needsUpdate = true;
    this.mesh[0].instanceColor!.needsUpdate = true;
    this.durum.needsUpdate = true;
  }
}
