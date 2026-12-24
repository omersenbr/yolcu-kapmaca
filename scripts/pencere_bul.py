#!/usr/bin/env python3
"""Eski (küçük) bina çizimlerinin camlarını bulur ve manifest → sprites_iso.<tür>.pencere listesine ekler (gece ışıkları).
Kullanım: python3 scripts/pencere_bul.py [denetim klasörü]
Cam: çevresi çizgili, sönük gri ya da mavimsi küçük dörtgen. Büyütülmüş sayfadan (assets/hd/.../<tür>_eski.webp) okunur;
yazılan ölçü hücre pikselidir: [orta u, orta v, en, boy, yüz (−1 sol, 1 sağ)]. Bina başına en çok 9 cam, yüzlere dağıtılır.
Yeni çizimlerin (elle girilmiş) camlarına dokunmaz."""
import json, sys, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

EN_COK = 9
YOL = 'assets/manifest.json'
ham = open(YOL).read()
M = json.loads(ham)
denet = sys.argv[1] if len(sys.argv) > 1 else None
for ad in ('apartman', 'mahalle', 'kiremit', 'yali', 'blok'):
    s = M['sprites_iso'][ad]
    e, ny = s['eski3d'], s['yeni']
    im = Image.open(s['file'].replace('assets/', 'assets/hd/').replace('.webp', '_eski.webp')).convert('RGBA')
    tum = np.array(im).astype(int)
    w, h, kol = e['w'], e['h'], e['cols']
    adet = s['count'] - ny
    k = im.width / (kol * w)
    zemin = Image.new('RGB', im.size, '#999')
    zemin.paste(im, (0, 0), im)
    D = ImageDraw.Draw(zemin)
    liste = s['pencere'][:ny]
    for i in range(adet):
        x0, y0 = round((i % kol) * w * k), round((i // kol) * h * k)
        a = tum[y0:y0 + round(h * k), x0:x0 + round(w * k)]
        r, g, b, al = (a[..., n] for n in range(4))
        L = 0.3 * r + 0.59 * g + 0.11 * b
        mx, mn = a[..., :3].max(-1), a[..., :3].min(-1)
        dolu = al > 200
        ys, xs = np.nonzero(dolu)
        sol, sag, ust, alt = xs.min(), xs.max(), ys.min(), ys.max()
        # evin ön köşesi: en alttaki noktaların ortası
        kose = np.median(xs[ys > alt - 4])
        cam = dolu & (((mx - mn < 34) & (L > 48) & (L < 150)) | ((b > r + 12) & (b >= g - 6) & (L > 55) & (L < 185)))
        # ince çıta ve çizgiler camı bölmesin, uzun çizgiler cam sayılmasın
        blok = ad == 'blok'
        if blok:  # büyük binalar: küçük bölmeler tek tek
            cam = nd.binary_opening(cam & (L > 62), np.ones((7, 5)))
        else:
            cam = nd.binary_opening(nd.binary_closing(cam, np.ones((5, 5))) & dolu, np.ones((9, 8)))
        et, n = nd.label(cam)
        bul = []
        for no, d in enumerate(nd.find_objects(et), 1):
            H, W = d[0].stop - d[0].start, d[1].stop - d[1].start
            u, v = d[1].start + W / 2, d[0].start + H / 2
            if not ((5 if blok else 9) <= W <= 50 and (8 if blok else 13) <= H <= 62 and H > W * 0.7):
                continue
            yuz = -1 if u < kose else 1
            # duvarın eğimi (2:1) alınınca dolu dörtgen olmalı
            net = max(6, H - W * 0.5)
            if (et[d] == no).sum() < W * net * 0.72 or (et[d] == no).sum() > W * net * 1.45:
                continue
            if W < (6 if blok else 12) or W > (40 if ad == 'mahalle' else 34) or net < W * 0.82:
                continue
            # bahçe duvarı, çit ve ağaç cam değildir
            gu, gv = (u - sol) / (sag - sol), (v - ust) / (alt - ust)
            if not 0.07 < gu < 0.93 or (ad == 'mahalle' and (not 0.15 < gu < 0.82 or gv > (0.64 if i < 16 else 0.8))):
                continue
            # çatı ve kaide değil
            egim = abs(u - kose) * 0.5
            if v + net / 2 > alt - egim - 6 or v - net / 2 < ust + (alt - ust) * 0.28:
                continue
            bul.append([u / k, v / k, W / k, net / k, yuz, (x0 + u, y0 + v)])
        # küçük parça: büyük camların yanında sayaç, lamba, çiçeklik
        if bul:
            orta = np.median([q[2] * q[3] for q in bul])
            bul = [q for q in bul if 0.4 * orta < q[2] * q[3] < 2.4 * orta]
        # dağıt: her seferinde seçilenlere en uzak olan
        sec = []
        bul.sort(key=lambda q: -q[2] * q[3])
        while bul and len(sec) < (16 if blok else EN_COK):
            q = bul[0] if not sec else max(bul, key=lambda q: min(abs(q[0] - z[0]) + abs(q[1] - z[1]) for z in sec))
            bul.remove(q)
            sec.append(q)
        yer = e['x'], e['y']
        liste.append([[round(q[0] + yer[0], 1), round(q[1] + yer[1], 1), round(q[2], 1), round(q[3], 1), q[4]] for q in sec])
        for q in sec:
            cx, cy = q[5]
            W, H = q[2] * k / 2, q[3] * k / 2
            t = -q[4] * 0.5 * W
            D.polygon([(cx - W, cy + H - t), (cx + W, cy + H + t), (cx + W, cy - H + t), (cx - W, cy - H - t)], outline='#ff00ff', fill='#ffd060')
    s['pencere'] = liste
    print(ad, [len(q) for q in liste[ny:]])
    if denet:
        zemin.save(f'{denet}/cam-{ad}.png')
if not denet:
    # dosyanın elle düzenlenmiş biçimi korunur: yalnız “pencere” satırları değişir
    sat = ham.split('\n')
    for ad in ('apartman', 'mahalle', 'kiremit', 'yali', 'blok'):
        n = sat.index(f'  "{ad}": {{', sat.index(' "sprites_iso": {'))
        n = next(j for j in range(n, len(sat)) if sat[j].startswith('   "pencere": '))
        sat[n] = '   "pencere": ' + json.dumps(M['sprites_iso'][ad]['pencere'], separators=(',', ':')) + ','
    open(YOL, 'w').write('\n'.join(sat))
