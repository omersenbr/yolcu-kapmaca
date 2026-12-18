"""Arsalı 2.5D sayfaları (bahçe, sokak tezgâhı) oyunun zeminine oturtur.

Nano Banana'nın çizdiği arsalar tam 2:1 izometrik değil (kenar eğimi 0,59–0,69; oyunda 0,5): arsa
olduğundan dik ve uzun görünür, köşeleri karesinden taşar, havada ya da eğik durur. Bu betik her nesnede
arsanın alt kenarlarını (V) ölçer, görseli dikeyde tam 2:1 olacak kadar sıkıştırır ve atlası şöyle kurar:
  - arsanın alt köşesi hücrenin alt ortasında (taşan ağaç, şemsiye kaymaz),
  - manifest w = arsanın genişliği (taşan parçalar dahil değil), kaide = kaide kalınlığı / arsa genişliği.

Kullanım: python3 scripts/fit_iso_plots.py <tür> <hedef arsa px> <dolu> <görsel> [<görsel> ...]
   örn.  python3 scripts/fit_iso_plots.py bahce 318 0.97 kaynak/2.5d/v2/2[0-3]-*.png"""
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, 'scripts')
from cut_iso_sheet import objects, save_manifest  # noqa: E402

SLOPE = 0.5  # oyunun zemini: 2:1


def measure(o):
    """alt kenar V'si: sol köşe, alt köşe, sağ köşe ve iki kenarın eğimi"""
    a = np.array(o)[:, :, 3] > 128
    W = a.shape[1]
    low = np.array([np.where(a[:, x])[0].max() if a[:, x].any() else -1 for x in range(W)], float)
    xb0 = int(np.argmax(low))

    def fit(x0, x1):
        xs = np.arange(x0, x1)
        ys = low[x0:x1]
        ok = ys >= 0
        p = np.polyfit(xs[ok], ys[ok], 1)
        for _ in range(3):  # arsanın altına sarkan ya da yandan taşan parçalar fit'i bozmasın
            r = np.abs(ys - np.polyval(p, xs))
            m = ok & (r < np.percentile(r[ok], 70) + 2)
            p = np.polyfit(xs[m], ys[m], 1)
        return p

    pl = fit(int(W * 0.1), max(int(W * 0.1) + 10, xb0 - int(W * 0.08)))
    pr = fit(min(xb0 + int(W * 0.08), W - 20), int(W * 0.9))
    xb = (pr[1] - pl[1]) / (pl[0] - pr[0])
    yb = np.polyval(pl, xb)
    xl = min(x for x in range(int(xb)) if low[x] >= 0 and abs(low[x] - np.polyval(pl, x)) < 5)
    xr = max(x for x in range(int(xb), W) if low[x] >= 0 and abs(low[x] - np.polyval(pr, x)) < 5)
    return dict(xl=xl, xr=xr, xb=float(xb), yb=float(yb), slope=(abs(pl[0]) + abs(pr[0])) / 2)


def thickness(o, m):
    """kaidenin yan yüz kalınlığı (px): alt köşenin iki yanında alttan yukarı ilk iki mürekkep çizgisi arası"""
    a = np.array(o).astype(int)
    al = a[:, :, 3] > 128
    out = []
    for x in (int(m['xb'] - (m['xr'] - m['xl']) * 0.15), int(m['xb'] + (m['xr'] - m['xl']) * 0.15)):
        col = a[:, x, :3].sum(axis=1)
        y0 = np.where(al[:, x])[0].max()
        runs = []
        for y in range(y0, max(0, y0 - 140), -1):
            if col[y] < 230:
                if runs and runs[-1][1] - y <= 2:
                    runs[-1][1] = y
                else:
                    runs.append([y, y])
        if len(runs) >= 2:
            out.append(runs[0][0] - runs[1][0])
    return float(np.median(out)) if out else (m['xr'] - m['xl']) * 0.035


def main():
    kind, target, dolu, paths = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4:]
    items = []
    for p in paths:
        for o in objects(p):
            m = measure(o)
            t = thickness(o, m)
            fy = SLOPE / m['slope']
            s = target / (m['xr'] - m['xl'])  # ölçek: arsa genişliği hedef px olsun
            w, h = o.size
            im = o.resize((max(1, round(w * s)), max(1, round(h * s * fy))), Image.LANCZOS)
            items.append(
                dict(
                    im=im,
                    bx=m['xb'] * s,  # alt köşe (yeni görselde)
                    by=m['yb'] * s * fy,
                    plot=(m['xr'] - m['xl']) * s,
                    kaide=t * fy / (m['xr'] - m['xl']),
                    slope=m['slope'],
                    src=p,
                )
            )
    # kaide kalınlığı aynı sayfada aynıdır: tek tek ölçüm (nesnenin mürekkebine takılabilir) sayfa ortancasına çekilir
    for p in paths:
        g = [it for it in items if it['src'] == p]
        med = float(np.median([it['kaide'] for it in g]))
        for it in g:
            it['kaide'] = med
    half = max(max(it['bx'], it['im'].size[0] - it['bx']) for it in items)
    cw = int(np.ceil(half * 2)) + 4
    ch = int(np.ceil(max(it['by'] for it in items))) + 4
    cols = 4
    rows = -(-len(items) // cols)
    sheet = Image.new('RGBA', (cw * cols, ch * rows), (0, 0, 0, 0))
    for i, it in enumerate(items):
        ox = (i % cols) * cw + round(cw / 2 - it['bx'])
        oy = (i // cols) * ch + round(ch - 2 - it['by'])
        sheet.alpha_composite(it['im'], (max(0, ox), max(0, oy)))
    f = f'assets/sprites_iso/{kind}.webp'
    sheet.save(f, 'WEBP', quality=88, method=6)

    def upd(man):
        man['sprites_iso'][kind] = {
            'file': f,
            'cols': cols,
            'count': len(items),
            'cw': cw,
            'ch': ch,
            'w': [round(it['plot'], 1) for it in items],
            'dolu': dolu,
            'kaide': [round(it['kaide'], 4) for it in items],
            'taban': 'arsa',
        }

    save_manifest(upd)
    for i, it in enumerate(items):
        print(i, 'eğim %.3f → 0,5' % it['slope'], 'kaide %.3f' % it['kaide'])
    print(f, len(items), 'nesne', sheet.size)


if __name__ == '__main__':
    main()
