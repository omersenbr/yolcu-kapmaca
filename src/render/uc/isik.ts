/* ================= 3D GECE IŞIKLARI: neon görünümlü far, stop, siren, sokak lambası, pencere =================
   Tam ekran “bloom” telefonda pahalıdır; onun yerine her ışık üç katmandır: beyaz yanan çekirdek, renkli hale ve
   yola düşen ışık. Hepsi tek çizim çağrısında toplanan dörtgenlerdir. Derinlik denetimi açıktır: önüne bina geçen
   ışık kapanır. “Ekran” karışımı kullanılır: üst üste binen ışıklar patlamaz, doyar. */
import * as T from 'three';
import { CAM, U } from './malzeme';

/** dörtgenin türü: 0 hale (kameraya dönük), 1 yerde ışık gölü, 2 yerde far izi, 3 havada far demeti */
const HALE = 0,
  GOL = 1,
  IZ = 2,
  DEMET = 3;
const EN = 12; // örnek başına sayı: yer 3 + tür, yön 2 + en + boy, renk 3 + güç

export const isikKarisim = {
  transparent: true,
  depthWrite: false,
  toneMapped: false,
  side: T.DoubleSide,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcColorFactor,
} as const;

/** çekirdek + hale: r merkeze uzaklık (0–1) */
export const NEON = `vec3 neon(vec3 renk, float r) {
  float d = max(0.0, 1.0 - r), hale = d * d * d * d * 0.85 + d * d * 0.24;
  return renk * hale + mix(renk, vec3(1.0), 0.88) * smoothstep(0.15, 0.05, r);
}
float kum(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`;

export class Isiklar {
  private veri = new Float32Array(256 * EN);
  private tampon!: T.InstancedInterleavedBuffer;
  private geo!: T.InstancedBufferGeometry;
  private mesh: T.Mesh;
  n = 0;
  /** yere düşen ışık çizilsin mi (en hafif kademede kapalı) */
  yerde = true;
  constructor(sahne: T.Object3D, sira: number) {
    const mal = new T.ShaderMaterial({
      ...isikKarisim,
      vertexShader: `attribute vec4 aYer, aYon, aRenk;
varying vec2 vK;
varying vec4 vRenk;
varying float vTur;
void main() {
  vK = position.xy;
  vRenk = aRenk;
  vTur = aYer.w;
  vec3 p = aYer.xyz, sag = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]),
    yuk = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]),
    bak = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), d = vec3(aYon.x, 0.0, aYon.y);
  if (vTur < 0.5) p += sag * vK.x * aYon.z + yuk * vK.y * aYon.w + bak * 0.16;
  else if (vTur < 1.5) p += d * vK.y * aYon.w + vec3(-d.z, 0.0, d.x) * vK.x * aYon.z;
  else {
    vK.y = vK.y * 0.5 + 0.5;
    // havadaki demet lambadan yola iner
    vec3 ileri = vTur < 2.5 ? d : normalize(vec3(d.x, -0.16, d.z)), yan = vTur < 2.5 ? vec3(-d.z, 0.0, d.x) : normalize(cross(ileri, bak));
    p += ileri * vK.y * aYon.w + yan * vK.x * aYon.z;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: `varying vec2 vK;
varying vec4 vRenk;
varying float vTur;
${NEON}
void main() {
  vec3 c;
  if (vTur < 0.5) c = neon(vRenk.rgb, length(vK));
  else if (vTur < 1.5) {
    float d = max(0.0, 1.0 - length(vK));
    c = vRenk.rgb * d * d;
  } else {
    float son = 1.0 - vK.y;
    if (vTur < 2.5) {
      // iki lambanın izi uzakta birleşir
      float w = mix(0.13, 0.52, vK.y), x = (abs(vK.x) - 0.27) / w;
      c = vRenk.rgb * exp(-x * x * 2.2) * smoothstep(0.0, 0.08, vK.y) * son * sqrt(son) * smoothstep(1.0, 0.75, abs(vK.x));
    } else {
      float w = mix(0.14, 1.0, vK.y), x = max(0.0, 1.0 - abs(vK.x) / w);
      c = vRenk.rgb * x * x * son * son;
    }
  }
  c *= vRenk.a;
  // koyu zeminde renk basamağı görünmesin
  c += (kum(gl_FragCoord.xy) - 0.5) / 255.0 * step(0.002, c.r + c.g + c.b);
  gl_FragColor = vec4(max(c, 0.0), 1.0);
}`,
    });
    this.mesh = new T.Mesh(undefined, mal);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = sira;
    this.kur();
    sahne.add(this.mesh);
  }
  private kur() {
    this.geo?.dispose();
    const g = (this.geo = new T.InstancedBufferGeometry());
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.tampon = new T.InstancedInterleavedBuffer(this.veri, EN);
    this.tampon.setUsage(T.DynamicDrawUsage);
    ['aYer', 'aYon', 'aRenk'].forEach((k, i) =>
      g.setAttribute(k, new T.InterleavedBufferAttribute(this.tampon, 4, i * 4)),
    );
    this.mesh.geometry = g;
  }
  basla() {
    this.n = 0;
  }
  private ekle(
    tur: number,
    x: number,
    y: number,
    z: number,
    dx: number,
    dz: number,
    en: number,
    boy: number,
    r: T.Color,
    guc: number,
  ) {
    if (guc < 0.01) return;
    if ((this.n + 1) * EN > this.veri.length) {
      const v = new Float32Array(this.veri.length * 2);
      v.set(this.veri);
      this.veri = v;
      this.kur();
    }
    const v = this.veri;
    let i = this.n++ * EN;
    v[i++] = x;
    v[i++] = y;
    v[i++] = z;
    v[i++] = tur;
    v[i++] = dx;
    v[i++] = dz;
    v[i++] = en;
    v[i++] = boy;
    v[i++] = r.r;
    v[i++] = r.g;
    v[i++] = r.b;
    v[i] = guc;
  }
  hale(x: number, y: number, z: number, boy: number, r: T.Color, guc: number, en = boy) {
    this.ekle(HALE, x, y, z, 0, 0, en, boy, r, guc);
  }
  gol(x: number, z: number, en: number, boy: number, r: T.Color, guc: number, dx = 0, dz = 1) {
    if (this.yerde) this.ekle(GOL, x, 0.058, z, dx, dz, en, boy, r, guc);
  }
  farIzi(x: number, z: number, dx: number, dz: number, en: number, boy: number, r: T.Color, guc: number) {
    this.ekle(IZ, x, 0.056, z, dx, dz, en, boy, r, guc);
  }
  demet(x: number, y: number, z: number, dx: number, dz: number, en: number, boy: number, r: T.Color, guc: number) {
    this.ekle(DEMET, x, y, z, dx, dz, en, boy, r, guc);
  }
  bitir() {
    this.mesh.visible = this.n > 0;
    this.geo.instanceCount = this.n;
    this.tampon.clearUpdateRanges();
    this.tampon.addUpdateRange(0, this.n * EN);
    this.tampon.needsUpdate = true;
  }
}
/** ışık rengi: sayılar doğrudan ekran rengidir */
export const isikRengi = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return new T.Color().setRGB((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, T.LinearSRGBColorSpace);
};

/* ---- evlerin ışığı: camın çevresinde hale, kapının önünde ışık gölü (evle aynı örneklerle çizilir) ---- */
export const evIsik = new T.ShaderMaterial({
  visible: false, // gündüz çizilmez (three.ts gece açar)
  ...isikKarisim,
  uniforms: { uGece: U.gece, uYanan: U.yanan, uZaman: U.zaman },
  vertexShader: `attribute float aTip;
attribute vec4 aDurum;
uniform float uGece, uYanan, uZaman;
varying vec2 vK;
varying vec3 vRenk;
varying float vTur;
${CAM}
void main() {
  vK = uv;
  vTur = aTip;
  float yanar = aTip > 9.5 ? step(sac(vec2(aTip, aDurum.y)), uYanan) : 0.2;
  vRenk = (aTip > 9.5 ? camRenk(aTip, aDurum.y, uZaman) : vec3(1.0, 0.62, 0.2)) * yanar * uGece * aDurum.x;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  if (aTip < 9.5) gl_Position.z -= 0.0006; // arsanın kaidesiyle iç içe geçmesin
}`,
  fragmentShader: `varying vec2 vK;
varying vec3 vRenk;
varying float vTur;
void main() {
  // dörtgen biçimli hale: camın kenarından dışarı doğru söner
  vec2 q = max(abs(vK) - 0.3, 0.0) / 0.7;
  float d = max(0.0, 1.0 - length(q));
  gl_FragColor = vec4(vRenk * (vTur > 9.5 ? d * d * d * 0.95 + d * 0.08 : d * d), 1.0);
}`,
});
