/* Simülasyon olaylarını tarayıcı arayüzüne bağlar (sim/bus.ts). */
import { $ } from '../core/dom';
import { bindBus } from '../sim/bus';
import { G } from '../sim/state';
import { DLG } from '../sim/content';
import * as tagScenes from '../dialog/tagScenes';
import * as taxiScenes from '../dialog/taxiScenes';
import { endGame } from './endscreen';
import { posKrizi, hikayeOlay, rideEvent, sonraOlay } from '../dialog/rideEvents';
import { yetenekKare } from './yetenekDugme';
import { paxChat } from '../dialog/paxChat';
import { policeArrest, policeStop } from '../dialog/policeScenes';
import { juice } from './juice';
import { sfx } from '../audio/sound';
import { track } from './meta';
import { freeformOn } from '../dialog/voice';
import { cinematic } from '../sim/game';
import { radio, toast, updHud } from './hud';
import { paintRoom } from './room';
import { telsiz } from './telsiz';

const SCENES = {
  pickupDialog: taxiScenes.pickupDialog,
  routeDialog: taxiScenes.routeDialog,
  viralDialog: taxiScenes.viralDialog,
  taxiVsPolice: taxiScenes.taxiVsPolice,
  turfDialog: taxiScenes.turfDialog,
  taxiCatchTag: taxiScenes.taxiCatchTag,
  tagVsPolice: tagScenes.tagVsPolice,
  tagVsTaxi: tagScenes.tagVsTaxi,
  stingDialog: tagScenes.stingDialog,
  rideEvent,
  hikayeOlay,
  sonraOlay,
  posKrizi,
  paxChat,
  policeStop,
  policeArrest,
};

export function initBindings() {
  // menü ve düğme sesi; kendi sesi olan sürüş ve dövüş düğmeleri dışında
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest?.('button, .role, select, summary');
    if (b && !b.matches('.sfb, #nitroBtn, #driveBtn, #yetBtn, :disabled')) sfx('tik');
  });
  $('talkBtn').addEventListener('click', () => {
    const c = G && G.player.carry;
    if (c && !G.busy && !G.over) cinematic(G.player.x, G.player.y, 0.35, 'paxChat', c);
  });
  bindBus({
    toast,
    hud: updHud,
    radio,
    end: endGame,
    juice,
    stat: track,
    telsiz,
    flash() {
      const fl = $('flash');
      fl.classList.add('on');
      setTimeout(() => fl.classList.remove('on'), 60);
    },
    frame() {
      if (!G) return;
      paintRoom();
      const b = $('nitroBtn');
      b.disabled = G.nitroCD > 0;
      $('nitroLbl').textContent = G.nitroCD > 0 ? Math.ceil(G.nitroCD) + ' sn' : 'NİTRO';
      // DUR/SÜR: giderken DUR, dururken (ya da fren yaparken) SÜR
      const db = $('driveBtn');
      db.classList.toggle('go', !!G.brake);
      $('driveLbl').textContent = G.brake ? DLG.arayuz.sur : DLG.arayuz.dur;
      yetenekKare();
      $('intelBtn').classList.toggle('on', G.intelT > 0);
      $('fuelBtn').classList.toggle('on', G.freeFuel > 0);
      const c = G.player.carry;
      $('talkBtn').hidden = !(c && !G.busy && !G.over && freeformOn());
      // acil yolcu ya da eşya iadesi sayacı (iade sırasında yolcu alınmaz, ikisi birden olmaz)
      const I = G.iade,
        R = I ? { left: Math.max(0, I.t), total: I.toplam, done: false } : G.acil,
        ab = $('acilBox');
      ab.hidden = !R || G.over;
      if (R) {
        $('acilLbl').textContent = I ? DLG.mikro.iadeEtiket : DLG.acil.etiket;
        $('acilSn').textContent = R.done ? '0' : String(Math.ceil(R.left));
        ($('acilBar') as HTMLElement).style.width = (100 * R.left) / R.total + '%';
        ab.classList.toggle('son', R.left < 6);
      }
    },
    scene(name, ...args) {
      (SCENES[name] as (...a: any[]) => unknown)(...args);
    },
  });
}
