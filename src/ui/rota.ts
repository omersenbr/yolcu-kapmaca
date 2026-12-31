/* ================= ROTA: varışa giden yol (3D’de yoldaki çizgi, mini harita ve şehir haritası) =================
   Çizim için ayrı bir genişlik öncelikli aramayla bulunur (oyunun rastgele sayılarına dokunmaz). */
import { findPath } from '../sim/pathfinding';

const navCache: { key: string; path: number[][] }[] = [];
export function routeTo(sx: number, sy: number, gx: number, gy: number): number[][] {
  const goal = '>' + gx + ',' + gy,
    key = sx + ',' + sy + goal;
  const hit = navCache.find((e) => e.key === key);
  if (hit) return hit.path;
  // rotada ilerlerken yeniden arama yok: aynı hedefin yolundan geçilen kareler atılır
  for (const e of navCache) {
    if (!e.key.endsWith(goal)) continue;
    for (let i = 1; i < Math.min(4, e.path.length); i++)
      if (e.path[i][0] === sx && e.path[i][1] === sy) {
        e.path = e.path.slice(i);
        e.key = key;
        return e.path;
      }
  }
  const navPath = findPath(sx, sy, gx, gy);
  navCache.unshift({ key, path: navPath });
  if (navCache.length > 3) navCache.pop();
  return navPath;
}
