// <auto-imports>
import { assetUrl } from '../core/assets';
import { DLG, MANIFEST } from '../sim/content';
import { $ } from '../core/dom';
import { DIFF, G, TL, UNAME, setDiff, setG, setUname, tagLevel } from '../sim/state';
import { T } from '../sim/util';
import { cam, px } from '../render/view';
import { hudAd } from '../dialog/ads';
import { stopTimer } from '../dialog/comic';
import { toast } from './hud';
import { renderLB } from './leaderboard';
import { pageTurn } from './pageflip';
import { newGame } from '../sim/game';
import { cmd } from '../sim/room';
import type { ShiftOpts } from '../sim/game';
import { career, paintKilit, careerMode, claimDailyToast, nextShift, openCareer, roomMode } from './career';
import { initRoom, openLobby } from './room';
import type { RoomOpts } from '../sim/room';
import { mpEnabled, mpStart, mpStop, mpUrl, setMp } from '../net/mp';
import { freeformOn, setFreeform } from '../dialog/voice';
import { clearLearned, myLearned } from '../sim/learn';
import { isoCfg, setIso } from '../render/isoView';
import { juiceReset } from './juice';
import { countdown } from './ceremony';
import { closePause, hudReset, initHudPlus, molaDene, openPause } from './hudplus';
import { initYasam } from './yasam';
import { closeBigMap } from './navmap';
import { ipucuSifirla } from './yetenekDugme';
import { initTutorial, startTutorial, stopTutorial, tutorialReset } from './tutorial';
import { muted, setMuted } from '../audio/sound';
import { initShop, paintShop } from './shop';
import { initMeta, paintBadge, paintMeta } from './meta';
import { initReviews, paintReviews, setReviewTab } from './reviews';
import { initKarar, kararVazgec } from './karar';
// </auto-imports>
/* ================= ANA EKRAN: kapak, profil, rol düğmeleri, alttan açılan sayfalar ================= */
export function toMenu() {
  mpStop();
  pageTurn();
  $('nitroBtn').hidden = true;
  $('driveBtn').hidden = true;
  $('yetBtn').hidden = true;
  $('yetTip').hidden = true;
  $('kararOv').hidden = true;
  $('talkBtn').hidden = true;
  $('ckBtn').hidden = true;
  $('roomBar').hidden = true;
  $('roomTable').hidden = true;
  $('taskCard').hidden = true;
  $('acilBox').hidden = true;
  $('pauseOv').hidden = true;
  stopTutorial();
  $('adbtns').hidden = true;
  $('adOv').hidden = true;
  if (G) G.over = true;
  stopTimer();
  $('comic').hidden = true;
  $('radio').hidden = true;
  $('end').hidden = true;
  setG(null);
  renderLB($('lb'));
  closeSheets();
  paintProfile();
  paintKilit();
  document.body.classList.add('inmenu');
  window.dispatchEvent(new Event('resize'));
  $('start').hidden = false;
}
export let pendingRole = null;
/** son oda ayarı: “Yeni oda” aynı düzen ve rolle yeniden kurar */
let lastRoom: RoomOpts | null = null;
export function openSheet(k) {
  // sayfa rengi son oynanan rolden (taksici sarı, Tag’ci yeşil); kariyer ve yorumlar kendi rolünü sonra verir
  const tag = document.body.classList.contains('rol-tag');
  document.querySelectorAll<HTMLElement>('#start .sheet').forEach((x) => {
    x.hidden = x.id !== 'sh-' + k;
    x.classList.toggle('th-tag', tag);
    x.classList.remove('th-police');
  });
  if (k === 'lbs') renderLB($('lb'));
  if (k === 'shop') {
    claimDailyToast();
    paintShop();
  }
  if (k === 'meta') paintMeta();
  if (k === 'rev') paintReviews();
}
export function closeSheets() {
  document.querySelectorAll<HTMLElement>('#start .sheet').forEach((x) => (x.hidden = true));
  paintWallet();
}
/** ana ekranın cüzdan çubuğu: kariyer kasası ve turist doları */
export function paintWallet() {
  const c = career();
  $('hWallet').hidden = !c;
  if (!c) return;
  $('hTl').textContent = Math.round(c.kasa).toLocaleString('tr-TR');
  $('hUsd').textContent = Math.round(c.dolar).toLocaleString('tr-TR');
  ($('hUsd').parentElement as HTMLElement).hidden = !c.dolar;
}
addEventListener('yk-cuzdan', () => paintWallet());
export function paintProfile() {
  paintBadge();
  paintWallet();
  $('pName').textContent = UNAME || 'Misafir';
  $('pLvl').textContent = `Tag seviye ${tagLevel() + 1} · ${TL().ad}`;
  const a = MANIFEST.characters.taksici && MANIFEST.characters.taksici.smile;
  if (a) $('pAv').style.backgroundImage = `url(${assetUrl(a)})`;
  const C = MANIFEST.cars;
  if (C.taxi1) $('rcTaxi').src = assetUrl(C.taxi1.file);
  const tk = 'tag' + (tagLevel() + 1);
  if (C[tk]) $('rcTag').src = assetUrl(C[tk].file);
}
export function paintDiff() {
  document
    .querySelectorAll<HTMLElement>('#diff button')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.d === DIFF)));
}
/** rol yeteneği düğmesi: simgesi ve adı role göre; prototip modunda yok */
const YET_SIMGE = { taxi: 'i_radio', tag: 'i_hourglass', police: 'i_siren' };
function yetenekDugmesi() {
  const b = $('yetBtn'),
    Y = DLG.yetenek[G.role];
  b.hidden = G.proto;
  b.classList.remove('acik');
  $('yetTip').hidden = true;
  (b.querySelector('img') as HTMLImageElement).src = assetUrl('assets/ui/' + YET_SIMGE[G.role] + '.webp');
  b.setAttribute('aria-label', Y.aria);
  b.title = Y.aria;
}
export function startRole(r, shift?: ShiftOpts, room?: RoomOpts) {
  juiceReset();
  if (r !== 'police') setReviewTab(r);
  // rol teması: Tag yeşil, taksi sarı damalı, polis lacivert (main.css → ROL TEMASI)
  document.body.classList.toggle('rol-tag', r === 'tag');
  document.body.classList.toggle('rol-taxi', r === 'taxi');
  document.body.classList.toggle('rol-police', r === 'police');
  document.body.classList.remove('inmenu');
  window.dispatchEvent(new Event('resize'));
  pageTurn();
  newGame(r, shift, room);
  lastRoom = room || null;
  // yeni günün ekran tarafı: kamera, katmanlar, açılış bildirimleri
  const P = G.player;
  cam.x = px(P.x);
  cam.y = px(P.y);
  cam.z = 1;
  $('start').hidden = true;
  $('end').hidden = true;
  $('comic').hidden = true;
  $('radio').hidden = true;
  $('adbtns').hidden = r === 'police'; // polis benzin ödemez, telsizi zaten var
  $('nitroBtn').hidden = false;
  $('driveBtn').hidden = G.proto;
  yetenekDugmesi();
  if (r === 'tag') setTimeout(() => toast(T(DLG.tagLevels.intro, { arac: TL().ad, seviye: tagLevel() + 1 })), 900);
  toast(
    r === 'police'
      ? DLG.oda.polis.basla
      : r === 'taxi'
        ? `Durağın: ${G.stand.name}. Burada yolcu alabilirsin, başka duraklarda dikkat!`
        : `Mahallen: ${G.home.name}. Taksiciler peşine düşerse buraya getir!`,
  );
  if (room)
    setTimeout(
      () => toast(T(DLG.oda.girdin, { n: G.room.seats.length, rol: DLG.oda.roller[r] })),
      r === 'tag' ? 3200 : 2300,
    );
  else mpStart(UNAME);
  hudReset();
  countdown();
  startTutorial();
}
export function initMenu() {
  initShop();
  initMeta();
  initReviews();
  $('uname').value = UNAME;
  // konuşma ayarları: serbest konuşma
  const TU = DLG.serbestSohbet.ui;
  $('talkTitle').textContent = TU.ayarBaslik;
  $('talkFreeLbl').textContent = TU.ayarSerbest;
  $('talkFree').checked = freeformOn();
  $('talkFree').addEventListener('change', () => setFreeform($('talkFree').checked));
  $('sfxLbl').textContent = TU.ayarEfekt;
  $('sfxOn').checked = !muted;
  $('sfxOn').addEventListener('change', () => setMuted(!$('sfxOn').checked));
  // görünüm: 2.5D / üstten, eğim, açı, yakınlık, kamera takibi (değişiklik anında arkadaki haritada görünür)
  const GV = DLG.gorunum;
  $('viewTitle').textContent = GV.baslik;
  $('viewM25').textContent = GV.mod25;
  $('viewMUst').textContent = GV.modUst;
  $('viewTiltLbl').textContent = GV.egim;
  $('viewYawLbl').textContent = GV.aci;
  $('viewZoomLbl').textContent = GV.yakin;
  $('viewFollowLbl').textContent = GV.takip;
  $('viewM3d').textContent = GV.mod3d;
  $('viewMode').value = isoCfg.mod;
  $('viewTilt').value = Math.round(isoCfg.egim * 100);
  $('viewYaw').value = isoCfg.aci;
  $('viewZoom').value = Math.round(isoCfg.yakin * 100);
  $('viewFollow').checked = isoCfg.takip;
  const viewSync = () => {
    setIso({
      mod: $('viewMode').value,
      egim: +$('viewTilt').value / 100,
      aci: +$('viewYaw').value,
      yakin: +$('viewZoom').value / 100,
      takip: $('viewFollow').checked,
    });
    $('viewIso').hidden = !isoCfg.on;
  };
  for (const id of ['viewMode', 'viewTilt', 'viewYaw', 'viewZoom', 'viewFollow']) {
    $(id).addEventListener('input', viewSync);
    $(id).addEventListener('change', viewSync);
  }
  $('viewIso').hidden = !isoCfg.on;
  // öğretme modunda öğretilen cevaplar: dışa aktar (kopyala) ya da sil
  const OG = DLG.sohbet.ogret;
  ($('learnTitle').parentElement as HTMLElement).hidden = !import.meta.env.DEV; // geliştirici aracı
  $('learnTitle').textContent = OG.profilBaslik;
  $('learnCopy').textContent = OG.profilKopyala;
  $('learnClear').textContent = OG.profilSil;
  const drawLearned = () => {
    const L = myLearned();
    $('learnCount').textContent = T(OG.profilSayi, { n: L.length });
    ($('learnOut') as HTMLTextAreaElement).value = JSON.stringify(L, null, 1);
  };
  drawLearned();
  document.querySelector('#start [data-sheet="prof"]')?.addEventListener('click', drawLearned);
  $('learnCopy').addEventListener('click', async () => {
    const ta = $('learnOut') as HTMLTextAreaElement;
    ta.select();
    try {
      await navigator.clipboard.writeText(ta.value);
    } catch (e) {
      document.execCommand('copy');
    }
    $('learnCount').textContent = OG.profilKopyalandi;
  });
  $('learnClear').addEventListener('click', () => {
    if (!confirm(OG.profilSilOnay)) return;
    clearLearned();
    drawLearned();
  });
  // çevrimiçi (deneme) ayarı
  const MPT = DLG.cokOyunculu;
  $('mpTitle').textContent = MPT.profilBaslik;
  $('mpOnLbl').textContent = MPT.profilAcik;
  $('mpUrlLbl').textContent = MPT.profilAdres;
  $('mpNote').textContent = MPT.profilNot;
  $('mpOn').checked = mpEnabled();
  $('mpUrl').value = mpUrl();
  $('mpOn').addEventListener('change', () => setMp($('mpOn').checked, $('mpUrl').value));
  $('mpUrl').addEventListener('change', () => setMp($('mpOn').checked, $('mpUrl').value));
  $('uname').addEventListener('input', () => {
    $('nmWrap').classList.remove('err');
  });
  $('intelBtn').addEventListener('click', () => hudAd('intel'));
  $('nitroBtn').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cmd({ t: 'nitro' });
  });
  $('ckBtn').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cmd({ t: 'cevirme' });
  });
  $('driveBtn').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cmd({ t: 'dur' });
  });
  $('yetBtn').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cmd({ t: 'yetenek' });
  });
  initKarar();
  $('fuelBtn').addEventListener('click', () => hudAd('fuel'));
  // menü düğmesi: çay molası (oyun durur; oradan ana menüye dönülür)
  $('menuBtn').addEventListener('click', () => {
    if (G && !G.over) openPause();
    else toMenu();
  });
  initHudPlus(toMenu);
  initYasam({
    mola: molaDene,
    molaKapat: closePause,
    haritaKapat: closeBigMap,
    kararKapat: kararVazgec,
    sayfaKapat: () => {
      pendingRole = null;
      closeSheets();
    },
    menu: () => $('swap').click(),
  });
  initTutorial();
  $('tutorAgain').textContent = DLG.ogretici.tekrar;
  $('tutorAgain').addEventListener('click', () => {
    tutorialReset();
    ipucuSifirla();
    toast(DLG.ogretici.tekrarOldu);
  });
  document
    .querySelectorAll<HTMLElement>('#start [data-sheet]')
    .forEach((b) => b.addEventListener('click', () => openSheet(b.dataset.sheet)));
  $('profBtn').addEventListener('click', () => openSheet('prof'));
  document.querySelectorAll<HTMLElement>('#start .sx').forEach((b) =>
    b.addEventListener('click', () => {
      pendingRole = null;
      closeSheets();
    }),
  );
  $('profOk').addEventListener('click', () => {
    const v = $('uname').value.trim().slice(0, 16);
    if (!v) {
      $('nmWrap').classList.add('err');
      $('uname').focus();
      return;
    }
    setUname(v);
    paintProfile();
    closeSheets();
    if (pendingRole) {
      const r = pendingRole;
      pendingRole = null;
      if (careerMode()) openCareer(r);
      else if (roomMode()) {
        openSheet('room');
        openLobby(r);
      } else startRole(r);
    }
  });
  document.querySelectorAll<HTMLElement>('#start .role').forEach((b) =>
    b.addEventListener('click', () => {
      if (!UNAME) {
        pendingRole = b.dataset.role;
        openSheet('prof');
        $('nmWrap').classList.add('err');
        $('uname').focus();
        return;
      }
      if (careerMode()) return openCareer(b.dataset.role);
      if (roomMode() || b.dataset.role === 'police') {
        openSheet('room');
        return openLobby(b.dataset.role);
      }
      startRole(b.dataset.role);
    }),
  );
  paintProfile();
  document.body.classList.add('inmenu');
  document.querySelectorAll<HTMLElement>('#diff button').forEach((b) =>
    b.addEventListener('click', () => {
      setDiff(b.dataset.d);
      paintDiff();
    }),
  );
  paintDiff();
  $('again').addEventListener('click', () =>
    G.career
      ? nextShift()
      : G.room && lastRoom
        ? startRole(G.role, undefined, { ...lastRoom, seed: undefined })
        : startRole(G.role),
  );
  initRoom((r, duzen) => {
    closeSheets();
    startRole(r, undefined, { duzen, ad: UNAME });
  });
  $('swap').addEventListener('click', () => {
    const wasCareer = G && G.career;
    toMenu();
    if (wasCareer) openCareer();
  });
  renderLB($('lb'));
}
