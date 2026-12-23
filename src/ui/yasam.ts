/* ================= UYGULAMA YAŞAM DÖNGÜSÜ: arka plan, geri tuşu =================
   Arka plana geçince oyun çay molasına girer ve ses motoru uyur. Geri tuşu önce açık olan pencereyi kapatır,
   oyundaysa molayı açar. Tarayıcıda visibilitychange ve popstate, Capacitor’da @capacitor/app olayları. */
import { sesUyku } from '../audio/sound';
import { $ } from '../core/dom';
import { G } from '../sim/state';

/** Capacitor eklentisi (tarayıcıda ya da eklenti kurulu değilse null) */
export function eklenti(ad: string): any {
  const C = (window as any).Capacitor;
  return (C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins[ad]) || null;
}

export interface Pencereler {
  /** oyun duraklatılabilir durumdaysa çay molasını açar */
  mola(): void;
  molaKapat(): void;
  haritaKapat(): void;
  kararKapat(): void;
  sayfaKapat(): void;
  menu(): void;
}
let P: Pencereler;
const acik = (id: string) => !$(id).hidden;

/** geri tuşu: bir şey kapandı ya da açıldıysa true; ana ekranda yapacak bir şey yoksa false (uygulamadan çıkılır) */
export function geri(): boolean {
  if (acik('kararOv')) P.kararKapat();
  else if (acik('mapOv')) P.haritaKapat();
  else if (acik('pauseOv')) P.molaKapat();
  else if (acik('end')) P.menu();
  else if (G && !G.over)
    P.mola(); // sorgu, dövüş ya da reklam sürüyorsa mola açılmaz; geri tuşu yalnız yutulur
  else if (document.querySelector('#start .sheet:not([hidden])')) P.sayfaKapat();
  else return false;
  return true;
}
function gorunurluk(on: boolean) {
  sesUyku(!on);
  // sahne ya da geri sayım arka planda bittiyse dönünce yine mola açılır
  P.mola();
}

export function initYasam(p: Pencereler) {
  P = p;
  document.addEventListener('visibilitychange', () => gorunurluk(!document.hidden));
  const App = eklenti('App');
  if (App) {
    App.addListener('appStateChange', (s: { isActive: boolean }) => gorunurluk(s.isActive));
    App.addListener('backButton', () => {
      if (!geri()) App.minimizeApp();
    });
    return;
  }
  // tarayıcı: geçmişe bir nöbetçi kayıt konur; geri tuşu sayfadan çıkmak yerine onu tüketir.
  // Ana ekranda nöbetçi yenilenmez: ikinci geri basışı sayfadan çıkar.
  let nobet = false;
  const kur = () => {
    if (nobet) return;
    nobet = true;
    history.pushState({ yk: 1 }, '');
  };
  addEventListener('pointerdown', kur, { capture: true });
  addEventListener('keydown', kur, { capture: true });
  addEventListener('popstate', () => {
    nobet = false;
    if (geri()) kur();
  });
}
