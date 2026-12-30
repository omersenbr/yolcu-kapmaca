// <auto-imports>
import { manifestFiles, preload } from './core/assets';
import { ECO, setContent } from './sim/content';
import { $ } from './core/dom';
import { G } from './sim/state';
import { initInput } from './input/input';
import { COLS, ROWS, initGrid } from './sim/grid';
import { collectSprites, initPainter } from './map/painter';
import { render } from './render/render';
import { TS, cam, cv, dprAyarla, resize, yuzey } from './render/view';
import { kademe, kaliteBekle, kaliteKare, kaliteMod } from './render/kalite';
import { initHud } from './ui/hud';
import { initMenu } from './ui/menu';
import { initPathfinding } from './sim/pathfinding';
import { update } from './sim/update';
import { initBindings } from './ui/bindings';
import { initCareer } from './ui/career';
import { initMp } from './net/mp';
import { bus } from './sim/bus';
// </auto-imports>
import * as tagScenes from './dialog/tagScenes';
import * as taxiScenes from './dialog/taxiScenes';
import * as rideEvents from './dialog/rideEvents';
import { board } from './sim/game';
import { juice, juiceFrame, surusFrame } from './ui/juice';
import { hudFrame } from './ui/hudplus';
import { isoCfg } from './render/isoView';
import { toast } from './ui/hud';
import { DLG } from './sim/content';
import * as mp from './net/mp';
import { fight } from './fight/fight';
import { openPanel } from './dialog/comic';
import { LOOK } from './sim/passengers';
/* ================= GİRİŞ NOKTASI: veri ve görselleri yükle, modülleri başlat, döngüyü çalıştır ================= */
import './styles/fonts.css';
import './styles/main.css';
import mapUrl from '/data/harita.json?url';
import dlgUrl from '/data/dialoglar.json?url';
import manifestUrl from '/assets/manifest.json?url';
import ecoUrl from '/data/ekonomi.json?url';

/* ---- 3D görünüm: açılışta yüklenir; WebGL yoksa ya da çizim yarıda koparsa üstten görünüm çizilir ---- */
let uc: typeof import('./render/three') | null = null,
  ucBekle: Promise<void> | null = null,
  ucAcik = false;
function ucYukle(): Promise<void> {
  return (ucBekle ||= import('./render/three')
    .then((m) => {
      m.kur();
      uc = m;
    })
    .catch((e) => {
      console.warn('3D açılamadı:', e && e.message);
      ucKapat();
    })
    .finally(() => (ucBekle = null)));
}
function ucHazir(): boolean {
  if (isoCfg.mod === '3d' && !uc) void ucYukle();
  if (isoCfg.mod === '3d' && uc && !uc.calisiyor()) ucKapat();
  const ac = isoCfg.mod === '3d' && !!uc;
  if (ac !== ucAcik) {
    ucAcik = ac;
    cv.hidden = ac;
    $('cv3d').hidden = $('cv3dust').hidden = !ac;
    yuzey.katmanlar = ac ? uc!.katmanlar() : [cv];
    yuzey.tazele = ac ? uc!.tazele : () => {};
  }
  return ac;
}
function ucKapat() {
  isoCfg.mod = 'ustten'; // kaydedilmez: sonraki açılışta 3D yeniden denenir
  $('viewMode').value = 'ustten';
  $('viewIso').hidden = true;
  toast(DLG.gorunum.yok3d, true);
}

/** telefonun hızına göre görüntü kademesi; üstten görünüm (eşitlik testi) ve sabit çözünürlük isteyen testler hariç */
let kaliteOyun = -1;
/** 3D’de 2D tuval yalnız yazı ve simge taşır: piksel oranı düşmesi az kazandırır, okunurluğu bozar */
const kaliteDpr = () => dprAyarla(ucAcik ? Math.max(1.5, kademe().dpr) : kademe().dpr);
function kaliteAyar(ms: number) {
  kaliteMod(isoCfg.mod);
  if (!isoCfg.on || (G && G.proto) || localStorage.getItem('yk-3d-olcek')) return dprAyarla(2);
  kaliteDpr();
  if ((G && (G.over || G.paused)) || document.hidden) return;
  const oyun = G ? G.sessionId : 0;
  if (kaliteOyun !== oyun) {
    kaliteOyun = oyun;
    kaliteBekle();
  }
  if (kaliteKare(ms)) kaliteDpr();
}

export let lastFrame = performance.now();
export function loop(now) {
  const ms = now - lastFrame,
    // yavaş telefonda oyun ağır çekime girmesin: geçen süre küçük adımlarla işlenir
    dt = Math.max(0, Math.min(G && G.proto ? 0.05 : ECO.kalite.enCokDt, ms / 1000)),
    adim = Math.max(1, Math.ceil(dt / 0.05 - 1e-6));
  lastFrame = now;
  for (let i = 0; i < adim && G && !G.over; i++) update(dt / adim);
  kaliteAyar(ms);
  if (ucHazir()) uc!.renderThree(now / 1000, dt);
  else render(now / 1000, dt);
  juiceFrame(dt);
  surusFrame(dt);
  hudFrame(dt);
  requestAnimationFrame(loop);
}

export async function boot() {
  const bar = $('loadBar'),
    lbl = $('loadTxt');
  const [map, dlg, manifest, eco] = await Promise.all(
    [mapUrl, dlgUrl, manifestUrl, ecoUrl].map((u) =>
      fetch(u).then((r) => {
        if (!r.ok) throw new Error(u + ' ' + r.status);
        return r.json();
      }),
    ),
  );
  setContent(map, dlg, manifest, eco);
  if (isoCfg.mod === '3d') void import('./render/three').catch(() => 0); // görsellerle birlikte insin
  initGrid(map);
  initPathfinding();
  await preload(manifestFiles(manifest), (n, t) => {
    if (bar) bar.style.width = Math.round((n / t) * 100) + '%';
    if (lbl) lbl.textContent = `Yükleniyor… ${n}/${t}`;
  });
  initPainter();
  initHud();
  initBindings();
  initMenu();
  initCareer();
  initMp();
  initInput();
  resize();
  cam.x = COLS * TS * 0.55;
  cam.y = ROWS * TS * 0.7;
  if (isoCfg.mod === '3d') await ucYukle();
  $('loading').remove();
  requestAnimationFrame(loop);
  // yalnızca geliştirme sunucusunda: otomatik testler için durum ve sahnelere erişim
  if (import.meta.env.DEV)
    (window as any).__yk = {
      get G() {
        return G;
      },
      tagScenes,
      taxiScenes,
      rideEvents,
      mp,
      board,
      juice,
      fight,
      openPanel,
      LOOK,
      collectSprites,
      /** görüntü kademesi (render/kalite.ts) */
      kademe,
      tazele: () => yuzey.tazele(),
      /** 3D görünümün ölçümleri (açıksa) */
      uc: () => (uc ? uc.olcum() : null),
      /** gün sonu ya da yakalanma (odada: nezaret/otopark) */
      end: (why: string) => bus.end(why as any),
    };
}
boot().catch((e) => {
  console.error(e);
  const l = $('loadTxt');
  if (l) l.textContent = 'Yüklenemedi: ' + e.message;
});
