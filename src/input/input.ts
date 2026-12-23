// <auto-imports>
import { ui } from '../dialog/comic';
import { $ } from '../core/dom';
import { cv, resize } from '../render/view';
import { cmd } from '../sim/room';
import { relativeSteer, steerDir, swipeDir } from '../render/isoView';
// </auto-imports>
/* ================= GİRDİ: parmak kaydırma, ok tuşları/WASD, sorularda 1–4, nitro Shift/N, yetenek E ================= */
export let sx = 0,
  sy = 0,
  down = false,
  fired = false;
export function initInput() {
  for (const c of [cv, $('cv3d')]) kaydirma(c);
  tuslar();
}
/** parmak kaydırması: 2D ve 3D tuvalde aynı */
function kaydirma(cv: HTMLElement) {
  cv.addEventListener('pointerdown', (e) => {
    down = true;
    fired = false;
    sx = e.clientX;
    sy = e.clientY;
    try {
      cv.setPointerCapture(e.pointerId);
    } catch (_) {}
  });
  cv.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - sx,
      dy = e.clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
    // araca göre yön verirken bir kaydırma tek komuttur: araç dönünce aynı hareket yeniden yorumlanıp
    // kendi kendine sağ sol yapmasın
    if (relativeSteer()) {
      if (fired) return;
      fired = true;
    }
    cmd({ t: 'yon', d: swipeDir(dx, dy) });
    sx = e.clientX;
    sy = e.clientY;
  });
  const up = () => {
    down = false;
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
}
function tuslar() {
  window.addEventListener('keydown', (e) => {
    if (!ui.comic.hidden) {
      const b = ui.answers.querySelectorAll('button');
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= b.length) {
        e.preventDefault();
        b[n - 1].click();
      } else if ((e.key === 'Enter' || e.key === ' ') && b.length === 1) {
        e.preventDefault();
        b[0].click();
      }
      return;
    }
    if (e.key === ' ' || e.key.toLowerCase() === 'b') {
      e.preventDefault();
      cmd({ t: 'dur' });
      return;
    }
    if (e.key.toLowerCase() === 'e') {
      e.preventDefault();
      cmd({ t: 'yetenek' });
      return;
    }
    if (e.key.toLowerCase() === 'c') {
      e.preventDefault();
      cmd({ t: 'cevirme' });
      return;
    }
    if (e.key === 'Shift' || e.key.toLowerCase() === 'n') {
      e.preventDefault();
      cmd({ t: 'nitro' });
      return;
    }
    const m = {
      arrowup: [0, -1],
      w: [0, -1],
      arrowdown: [0, 1],
      s: [0, 1],
      arrowleft: [-1, 0],
      a: [-1, 0],
      arrowright: [1, 0],
      d: [1, 0],
    }[e.key.toLowerCase()];
    if (m) {
      e.preventDefault();
      cmd({ t: 'yon', d: steerDir(m) });
    }
  });
  window.addEventListener('resize', resize);
}
