/* Oda (çok oyunculu altyapı) testi, tarayıcısız (Node). Sunucunun çekirdeği olacak kodun kanıtı:
   30 koltuk ve rol kotaları, botlar yolcu taşıyor ve birbirini yakalıyor, komut kuyruğu, durmayan dünya,
   yakalanınca nezaret ve dönüş, polis çevirmesi, aynı tohumla birebir aynı oda.
   Kullanım: npm run test:oda */
import fs from 'node:fs';
import { DLG, ECO, setContent } from '../src/sim/content';
import { initGrid } from '../src/sim/grid';
import { initPathfinding } from '../src/sim/pathfinding';
import { newGame } from '../src/sim/game';
import { update } from '../src/sim/update';
import { G } from '../src/sim/state';
import { bindBus } from '../src/sim/bus';
import { want } from '../src/sim/movement';
import { cmd, layouts, placeCevirme, ranking, roomOut, snapshot } from '../src/sim/room';
import type { RRole } from '../src/sim/room';

const json = (p: string) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const map = json('data/harita.json');
setContent(map, json('data/dialoglar.json'), json('assets/manifest.json'), json('data/ekonomi.json'));
initGrid(map);
initPathfinding();

let fails = 0;
const check = (c: boolean, msg: string) => {
  if (!c) fails++;
  console.log((c ? '✓ ' : '✗ ') + msg);
};
// sahneler oynanmaz: panel açılır açılmaz kapanır, dünya akmaya devam eder
bindBus({
  scene() {
    G.paused = false;
    G.busy = false;
    G.focus = null;
    G.zoomT = 1;
    G.invuln = 2;
  },
  end(why) {
    if (G.room && why !== 'time') return roomOut(why as any);
    G.over = true;
  },
});
const seedMath = (s: number) => {
  Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
};
const dt = 1 / 30;
function play(role: RRole, duzen: string, seed: number, sec: number) {
  seedMath(seed);
  newGame(role, undefined, { duzen, ad: 'Test', seed });
  const n = Math.round(sec / dt);
  for (let f = 0; f < n && !G.over; f++) {
    if (f % 45 === 0) cmd({ t: 'yon', d: [[0, -1], [1, 0], [0, 1], [-1, 0]][(f / 45) % 4] });
    update(dt);
  }
  return snapshot();
}

// 1) her düzende koltuk sayısı ve rol kotaları
for (const L of layouts()) {
  for (const role of ['taxi', 'tag', 'police'] as RRole[]) {
    if (!L[role]) continue;
    seedMath(1);
    newGame(role, undefined, { duzen: L.id, ad: 'Test', seed: 1 });
    const s = snapshot(),
      say = (r: RRole) => s.filter((x) => x.rol === r).length;
    const ok = s.length === ECO.oda.kapasite && say('taxi') === L.taxi && say('tag') === L.tag && say('police') === L.police;
    check(ok && s.filter((x) => x.ben).length === 1, `${L.id} · ${DLG.oda.roller[role]}: ${s.length} koltuk, kotalar tutuyor, bir insan`);
  }
}

// 2) bir oda oyna: botlar kazanıyor, yakalıyor, sayılar sonlu
const t0 = performance.now();
const s1 = play('taxi', '10-10-10', 42, 150);
const ms = performance.now() - t0;
const byRol = (r: RRole) => s1.filter((x) => x.rol === r && !x.ben);
check(s1.every((x) => Number.isFinite(x.para) && Number.isFinite(x.x)), 'bütün kasalar ve konumlar sonlu');
check(byRol('taxi').reduce((a, x) => a + x.teslim, 0) > 20, `taksici botlar yolcu taşıdı (${byRol('taxi').reduce((a, x) => a + x.teslim, 0)})`);
check(byRol('tag').reduce((a, x) => a + x.teslim, 0) > 20, `Tag’ci botlar yolcu taşıdı (${byRol('tag').reduce((a, x) => a + x.teslim, 0)})`);
check(byRol('police').reduce((a, x) => a + x.yakalama, 0) > 0, `polis botlar yakaladı (${byRol('police').reduce((a, x) => a + x.yakalama, 0)})`);
check(byRol('taxi').reduce((a, x) => a + x.yakalama, 0) > 0, `taksici botlar Tag yakaladı (${byRol('taxi').reduce((a, x) => a + x.yakalama, 0)})`);
check(G.room.seats.every((x) => x.ctrl === 'human' || x.durum !== 'surus' || G.ents.includes(x.ent)), 'yoldaki her bot şehirde');
{
  const ort = (r: RRole) => Math.round(byRol(r).reduce((a, x) => a + x.para, 0) / Math.max(1, byRol(r).length));
  console.log(`   ortalama bot kazancı: taksici ₺${ort('taxi')} · Tag’ci ₺${ort('tag')} · polis ₺${ort('police')}`);
}
console.log(`   150 sn oyun ${(ms / 1000).toFixed(1)} sn sürdü · ${G.ents.length} araç · lider ${ranking()[0].ad} ₺${ranking()[0].para}`);

// 3) aynı tohum → birebir aynı oda (sunucu ile telefon aynı sonucu bulabilsin)
const a = JSON.stringify(play('tag', '12-12-6', 7, 40)),
  b = JSON.stringify(play('tag', '12-12-6', 7, 40));
check(a === b, 'aynı tohumla iki oda birebir aynı');

// 4) komut kuyruğu: insanın yönü karede uygulanır
seedMath(3);
newGame('taxi', undefined, { duzen: '15-15', ad: 'Test', seed: 3 });
cmd({ t: 'yon', d: [1, 0] });
check(G.room.q.length === 1, 'odada yön komutu kuyruğa girdi');
update(dt);
check(G.room.q.length === 0 && want && want[0] === 1, 'kuyruk karede uygulandı (yön saklandı)');

// 5) durmayan dünya: sahne açıkken (paused) botlar gider, saat akar
{
  const bot = G.room.seats.find((x) => x.ctrl === 'bot').ent,
    x0 = bot.x + bot.y * 1000,
    t = G.time;
  G.paused = true;
  G.busy = true;
  for (let i = 0; i < 60; i++) update(dt);
  check(bot.x + bot.y * 1000 !== x0 && G.time < t, 'sorgu açıkken şehir ve botlar akıyor');
  G.paused = false;
  G.busy = false;
}

// 6) yakalanma maçı bitirmez: ceza, bekleme, dönüş
{
  const m0 = G.money;
  G.paused = true;
  G.busy = true;
  roomOut('hapis');
  check(!!G.out && !G.paused && G.money === m0 - ECO.oda.hapisCeza && G.room.me.durum === 'hapis', 'hapis: ceza kesildi, oyuncu nezarette, dünya akıyor');
  for (let i = 0; i < (ECO.oda.hapisSn + 1) / dt; i++) update(dt);
  check(!G.out && !G.busy && !G.over && G.room.me.durum === 'surus', 'süre dolunca şehre döndü, maç sürüyor');
}

// 7) polis: çevirme kur, bekleme süresi var
{
  seedMath(5);
  newGame('police', undefined, { duzen: '10-10-10', ad: 'Test', seed: 5 });
  update(dt);
  const ok1 = placeCevirme(G.room.me),
    ok2 = placeCevirme(G.room.me);
  check(ok1 && !ok2 && G.room.cevirmeler.length === 1, 'polis çevirme kurdu, ikincisi bekleme süresine takıldı');
  check(G.player.kind === 'police' && !G.player.carry, 'oyuncu polis aracında');
  for (let i = 0; i < 60 / dt; i++) update(dt);
  check(!G.over && Number.isFinite(G.money), 'polis 1 dakika devriye: oyun sürüyor');
}

if (fails) {
  console.log(`\n${fails} denetim başarısız`);
  process.exit(1);
}
console.log('\nOda testi geçti');
