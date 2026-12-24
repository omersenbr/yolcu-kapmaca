/* ================= SES: kısa efektler (tarayıcının ses motoruyla sentezlenir, dosya yok) =================
   Ödül/ceza anları, para, korna. Ayar: yk-efekt (Profil → Konuşma ve ses). İlk dokunuşta ses motoru açılır
   (tarayıcılar kullanıcı etkileşimi olmadan ses çalmaya izin vermez). */
import { load, save } from '../sim/storage';

export let muted = load('yk-efekt', '1') !== '1';
export function setMuted(v: boolean) {
  muted = !!v;
  save('yk-efekt', muted ? '0' : '1');
}
let ac: AudioContext | null = null,
  uyku = false; // uygulama arka planda: ses motoru uyur, yeni ses çalınmaz
function audio(): AudioContext | null {
  if (muted || uyku) return null;
  try {
    if (!ac) {
      const A = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!A) return null;
      ac = new A();
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  } catch (e) {
    return null;
  }
}
/** arka plana geçince (true) ses motorunu askıya al, dönünce (false) sürdür (src/ui/yasam.ts) */
export function sesUyku(v: boolean) {
  uyku = v;
  if (!ac) return;
  if (v) ac.suspend();
  else if (!muted) ac.resume();
}
if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => audio(), { once: true });

/** tek nota: dalga, frekans (başlangıç → bitiş), süre, ses */
function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at = 0) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at,
    o = a.createOscillator(),
    g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
/** kısa gürültü patlaması (damga, yumruk) */
function thud(vol: number, at = 0) {
  const a = audio();
  if (!a) return;
  const n = Math.floor(a.sampleRate * 0.12),
    b = a.createBuffer(1, n, a.sampleRate),
    d = b.getChannelData(0);
  let s = 12345;
  for (let i = 0; i < n; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    d[i] = ((s / 0x7fffffff) * 2 - 1) * (1 - i / n) ** 3;
  }
  const src = a.createBufferSource(),
    g = a.createGain(),
    f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 700;
  g.gain.value = vol;
  src.buffer = b;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + at);
}
/** süzülmüş gürültü: lastik, egzoz, telsiz paraziti (sabit tohum, oyunun üreteci değil) */
function hiss(dur: number, vol: number, f0: number, f1: number, q: number, at = 0) {
  const a = audio();
  if (!a) return;
  const n = Math.floor(a.sampleRate * dur),
    b = a.createBuffer(1, n, a.sampleRate),
    d = b.getChannelData(0),
    t = a.currentTime + at;
  let s = 54321;
  for (let i = 0; i < n; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const k = i / n;
    d[i] = ((s / 0x7fffffff) * 2 - 1) * Math.min(1, k * 12) * (1 - k);
  }
  const src = a.createBufferSource(),
    g = a.createGain(),
    f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.value = vol;
  src.buffer = b;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}
/** yazar kasa “çın”; kombo arttıkça tizleşir (en çok ×1,6) */
export function paraSfx(kombo = 1) {
  if (muted) return;
  const k = Math.min(1.6, 1 + 0.1 * Math.max(0, kombo - 1));
  tone('triangle', 1320 * k, 1320 * k, 0.09, 0.12);
  tone('triangle', 1760 * k, 1760 * k, 0.16, 0.1, 0.06);
}
export function sfx(name: string) {
  if (muted) return;
  switch (name) {
    case 'para':
      paraSfx();
      break;
    case 'kapi': // tok kapı kapanması
      thud(0.55);
      tone('triangle', 120, 55, 0.13, 0.16);
      thud(0.16, 0.07); // kilit dili
      break;
    case 'tik': // düğme
      tone('triangle', 880, 640, 0.045, 0.05);
      break;
    case 'kagit': // sayfa hışırtısı
      hiss(0.42, 0.16, 1500, 5200, 0.8);
      hiss(0.14, 0.1, 3800, 2200, 1.1, 0.4);
      break;
    case 'iyi': // damga + yükselen iki nota
      thud(0.35);
      tone('square', 523, 523, 0.1, 0.06, 0.05);
      tone('square', 784, 784, 0.16, 0.06, 0.14);
      break;
    case 'kotu': // damga + düşen vızıltı
      thud(0.45);
      tone('sawtooth', 220, 110, 0.32, 0.07, 0.03);
      break;
    case 'korna':
      tone('square', 392, 392, 0.12, 0.05);
      tone('square', 330, 330, 0.18, 0.05, 0.13);
      break;
    case 'yumruk': // tok vuruş
      thud(0.5);
      tone('square', 140, 70, 0.07, 0.05);
      break;
    case 'tekme': // ağır vuruş
      thud(0.75);
      tone('sawtooth', 110, 45, 0.16, 0.07);
      break;
    case 'savus': // çelik çınlaması
      tone('triangle', 1480, 1180, 0.12, 0.09);
      tone('square', 2200, 1900, 0.06, 0.04, 0.02);
      break;
    case 'blok':
      thud(0.25);
      tone('triangle', 520, 420, 0.06, 0.05);
      break;
    case 'fren': // kısa lastik cıyaklaması
      hiss(0.32, 0.22, 2100, 1300, 6);
      tone('triangle', 980, 720, 0.24, 0.025);
      break;
    case 'nitro': // patlama + yükselen motor
      thud(0.45);
      hiss(0.5, 0.2, 500, 2400, 1.2);
      tone('sawtooth', 80, 260, 0.45, 0.06, 0.03);
      break;
    case 'gise': // gişe: bip bip
      tone('square', 1760, 1760, 0.07, 0.04);
      tone('square', 1760, 1760, 0.09, 0.04, 0.12);
      break;
    case 'telsiz': // “kşşşt”
      hiss(0.2, 0.12, 2600, 1900, 1.4);
      tone('square', 1250, 1250, 0.03, 0.015, 0.18);
      break;
    case 'geri': // geri sayım tık
      tone('square', 660, 660, 0.08, 0.06);
      break;
    case 'basla':
      tone('square', 990, 990, 0.25, 0.07);
      break;
  }
}

/** mağazadan alınan kornalar (yolcu teslim edince ve mağazada “Dinle”de çalar) */
export function hornSfx(id: string) {
  if (muted) return;
  const sq = (f: number, d: number, at: number, v = 0.05) => tone('square', f, f, d, v, at);
  switch (id) {
    case 'dolmus': // iki ton, iki kez
      [0, 0.36].forEach((t) => {
        sq(523, 0.15, t);
        sq(392, 0.17, t + 0.17);
      });
      break;
    case 'dugun': // dıt dıt dıt dıııt
      [0, 0.14, 0.28].forEach((t) => sq(440, 0.09, t));
      sq(440, 0.5, 0.44);
      break;
    case 'ordek': // vak vak
      [0, 0.24].forEach((t) => tone('sawtooth', 620, 260, 0.16, 0.06, t));
      break;
    case 'tir': // kalın, uzun hava kornası
      tone('sawtooth', 98, 92, 0.9, 0.08);
      tone('sawtooth', 147, 140, 0.9, 0.05);
      break;
    case 'melodi': // kısa neşeli ezgi
      [392, 392, 392, 523, 659].forEach((f, i) => sq(f, i < 3 ? 0.1 : 0.22, [0, 0.13, 0.26, 0.4, 0.66][i], 0.045));
      break;
    default:
      sfx('korna');
  }
}
