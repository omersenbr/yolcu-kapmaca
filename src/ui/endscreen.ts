// <auto-imports>
import { $ } from '../core/dom';
import { DF, G, UNAME } from '../sim/state';
import { load, save } from '../sim/storage';
import { esc, tlFmt } from '../sim/util';
import { face } from '../dialog/portraits';
import { addLB, renderLB } from './leaderboard';
import { pageTurn } from './pageflip';
import { LOOK } from '../sim/passengers';
import { careerEndScreen } from './career';
import { mpStop } from '../net/mp';
import { endReveal } from './ceremony';
import { piggyBank } from './shop';
import { track } from './meta';
import { DLG } from '../sim/content';
import { T } from '../sim/util';
import { roomOut } from '../sim/room';
import { roomEndScreen } from './room';
import { paintFis } from './fis';
// </auto-imports>
/* ================= GÜN SONU: gazete manşeti, rekor, sıralama ================= */
export function endGame(why) {
  // odada yakalanmak maçı bitirmez: ceza ve bekleme, sonra şehre dönüş (sim/room.ts)
  if (G && G.room && !G.over && why !== 'time') return roomOut(why);
  mpStop();
  pageTurn();
  $('nitroBtn').hidden = true;
  $('driveBtn').hidden = true;
  $('yetBtn').hidden = true;
  $('yetTip').hidden = true;
  $('talkBtn').hidden = true;
  $('taskCard').hidden = true;
  $('acilBox').hidden = true;
  $('tutor').hidden = true;
  $('adbtns').hidden = true;
  $('adOv').hidden = true;
  if (G.over) return;
  G.over = true;
  $('comic').hidden = true;
  if (why === 'time') {
    track('gunBitti');
    track('rekor', G.money, true);
  } else if (why === 'hapis') track('hapis');
  $('endHedef').hidden = true; // yalnız kariyerde
  if (G.career) return careerEndScreen(why);
  if (G.room) return roomEndScreen();
  $('again').textContent = 'Tekrar oyna';
  $('swap').textContent = 'Rol değiştir';
  let final = G.money;
  const titles = {
    time: 'Gün bitti',
    baglandi: 'Aracın bağlandı',
    hapis: 'Hapse düştün',
    ruhsat: 'Ruhsatın iptal edildi',
  };
  let msg;
  if (why === 'time')
    msg = G.role === 'taxi' ? 'Taksimetreyi kapattın. Bugünkü kazanç:' : 'Uygulamayı kapattın. Bugünkü kazanç:';
  else if (why === 'baglandi') {
    msg =
      G.money > 0
        ? `Araç otoparkta, ceza kesildi. Kasadaki ${tlFmt(G.money)} da gitti, her şey sıfırlandı.`
        : 'Araç otoparkta, ceza kesildi. Kasada zaten para yoktu; her şey sıfırlandı.';
    final = 0;
  } else if (why === 'ruhsat') {
    msg =
      'Turistin canlı yayını viral oldu. Fahiş ücret ve dolandırıcılıktan ruhsat iptal, araç bağlandı. Kazancın da cezaya gitti.';
    final = 0;
  } else msg = 'Taksimetre durdu, vardiya nezarette bitti. Yakalanmadan önceki kazanç:';
  const key = 'yk-best-' + G.role;
  let best = 0;
  best = parseInt(load(key, '0'), 10) || 0;
  if (final > best) save(key, final);
  $('endTitle').textContent = titles[why];
  $('endWhy').textContent = msg;
  $('endMoney').textContent = tlFmt(final);
  $('endBest').textContent = (final > best ? 'Yeni rekor!' : 'Rekorun: ' + tlFmt(best)) + ` (${DF().label})`;
  const kumbara = why === 'time' && !G.proto ? piggyBank(final) : 0;
  if (kumbara) $('endBest').textContent += ' · ' + T(DLG.shop.ui.kumbara, { tutar: kumbara.toLocaleString('tr-TR') });
  const fd = $('founder'),
    rank = final > 0 ? addLB(G.role, final) : 0; // zararlı gün sıralamaya girmez
  if (rank === 1 && final > 0) {
    fd.innerHTML =
      G.role === 'tag'
        ? face({ skin: '#f1c9a5', hair: 'short', hc: '#3b2a1e', shirt: '#4f5bd5' }, 'smile') +
          `<span>Sıralamada birincisin! Yeni Tag Başkanı: ${esc(UNAME)}. Tag’in kurucusu seninle gurur duyuyor!</span>`
        : face(LOOK.taxi1, 'smile') +
          `<span>Sıralamada birincisin! İstanbul Taksiciler Odası seni başkan seçti: ${esc(UNAME)}.</span>`;
    fd.hidden = false;
  } else if (rank) {
    fd.innerHTML =
      face(G.role === 'tag' ? LOOK.tag : LOOK.taxi1, 'smile') +
      `<span>${G.role === 'tag' ? 'Tag’ciler' : 'Taksiciler'} sıralamasında ${rank}. oldun.</span>`;
    fd.hidden = false;
  } else fd.hidden = true;
  paintFis(final);
  renderLB($('lbEnd'));
  $('end').hidden = false;
  endReveal(why, final, final > best && final > 0);
}
