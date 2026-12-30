/* ================= KÖPRÜLER: yerleri, türleri ve ana halatın eğrisi (çizimi uc/modeller.ts) ================= */
/** tip: asma (iki kule, sarkık ana halat), yss (yüksek kuleler, eğik askılar + halat), duz (alçak, fenerli) */
export type BridgeDef = { name: string; a: number[]; b: number[]; tip: 'asma' | 'yss' | 'duz'; kule: number };
export const BRIDGES: BridgeDef[] = [
  { name: 'Yavuz Sultan Selim Köprüsü', a: [130.5, 40], b: [140.5, 40], tip: 'yss', kule: 6.5 },
  { name: 'FSM Köprüsü', a: [130.5, 76], b: [140.5, 76], tip: 'asma', kule: 4.2 },
  { name: '15 Temmuz Şehitler Köprüsü', a: [130.5, 116], b: [140.5, 116], tip: 'asma', kule: 4.6 },
  { name: 'Galata Köprüsü', a: [116, 145.5], b: [116, 152.5], tip: 'duz', kule: 0 },
];
/** ana halatın yüksekliği (t: tabliye boyunca konum) */
export function cableZ(br: BridgeDef, len: number, t: number) {
  const t1 = len * 0.2,
    t2 = len * 0.8,
    H = br.kule - 0.15;
  if (t <= t1) return 0.25 + (H - 0.25) * (t / t1);
  if (t >= t2) return 0.25 + (H - 0.25) * ((len - t) / (len - t2));
  const u = (t - t1) / (t2 - t1); // ortada sarkar
  return 0.45 + (H - 0.45) * (2 * u - 1) ** 2;
}
