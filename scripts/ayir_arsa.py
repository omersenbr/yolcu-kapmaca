#!/usr/bin/env python3
"""Bahçe ve sokak arsaları (3D): ayakta duran nesneleri zeminden ayırır.

Ölçüler data/arsa3d.json (hücre pikseli). Çıktı, büyütülmüş sayfadan (kaynak/hd/, scripts/buyut_hd.py):
  <tür>_yer.webp    nesnelerin altı doldurulmuş zemin
  <tür>_nesne.webp  yalnız nesneler (gerisi saydam)
"""
import json
import cv2
import numpy as np
from PIL import Image

TUM = json.load(open('assets/manifest.json'))
M = TUM['sprites_iso']
A = json.load(open('data/arsa3d.json'))
for tur, B in A.items():
    if tur[0] == '_':
        continue
    if tur in M:
        q = M[tur]
    else:  # simge yapı: tek görsel
        y = next(v for k, v in TUM['landmarks_iso']['yapilar'].items() if tur in v['file'])
        q = {'file': y['file'], 'cols': 1, 'count': 1, 'cw': y['w'], 'ch': y['h'], 'w': [y['taban'][4] - y['taban'][0]], 'kaide': [0.02], 'taban': y['taban']}
    im = np.array(Image.open(q['file']).convert('RGBA'))
    hd = Image.open(q['file'].replace('assets/', 'kaynak/hd/' if tur in M else 'assets/hd/')).convert('RGBA')
    maske = np.zeros(im.shape[:2], np.uint8)
    ust = maske.copy()  # arsaların yer yüzü
    for i in range(q['count']):
        x, y = i % q['cols'] * q['cw'], i // q['cols'] * q['ch']
        c = im[y:y + q['ch'], x:x + q['cw']]
        rgb, al = cv2.cvtColor(c[..., :3], cv2.COLOR_RGB2BGR), c[..., 3]
        w, kd = q['w'][i], q['w'][i] * q['kaide'][i]
        cx, alt = q['cw'] / 2, q['ch'] - 2 - kd
        yer = np.zeros(al.shape, np.uint8)  # arsanın üst yüzü
        kose = [[cx - w / 2, alt - w / 4], [cx, alt], [cx + w / 2, alt - w / 4], [cx, alt - w / 2]]
        if isinstance(q.get('taban'), list):
            xl, yl, xb, yb, xr, yr = q['taban']
            kose = [[xl, yl], [xb, yb], [xr, yr], [xl + xr - xb, yl + yr - yb]]
        cv2.fillPoly(yer, [np.array(kose, np.int32)], 1)
        # önce bütün nesneler birlikte ayrılır; yakalanmayan küçükler sonra kendi çevresinin renkleriyle
        m = np.full(al.shape, cv2.GC_BGD, np.uint8)
        for a, b, d, e, *_ in B['nesne'][i]:
            m[b:e + 1, a:d + 1] = cv2.GC_PR_FGD
        hep = m == cv2.GC_PR_FGD
        m[hep & (yer == 0) & (al > 60)] = cv2.GC_FGD  # arsanın dışına taşan kesin nesnedir
        m[al < 60] = cv2.GC_BGD
        cv2.grabCut(rgb, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
        f = (((m == 1) | (m == 3)) & hep).astype(np.uint8)
        for a, b, d, e, *_ in B['nesne'][i]:
            if f[b:e + 1, a:d + 1].mean() > 0.2:
                continue
            P = 14
            X0, Y0, X1, Y1 = max(0, a - P), max(0, b - P), min(al.shape[1], d + P), min(al.shape[0], e + P)
            yb, xb = np.mgrid[Y0:Y1, X0:X1]
            ic = (xb >= a) & (xb <= d) & (yb >= b) & (yb <= e)
            al2, yr = al[Y0:Y1, X0:X1], yer[Y0:Y1, X0:X1]
            r2 = rgb[Y0:Y1, X0:X1].copy()
            r2[al2 < 60] = (255, 0, 255)
            taban = np.where(ic, cv2.GC_PR_FGD, cv2.GC_BGD).astype(np.uint8)
            taban[ic & (yr == 0) & (al2 > 60)] = cv2.GC_FGD
            taban[al2 < 60] = cv2.GC_BGD
            son = None
            for deneme in range(2):
                m = taban.copy()
                if deneme:  # ortası kesin nesne sayılır
                    m[(((xb - (a + d) / 2) / ((d - a) * .22)) ** 2 + ((yb - (b + e) / 2) / ((e - b) * .3)) ** 2 < 1) & (al2 > 60)] = cv2.GC_FGD
                if (m == cv2.GC_BGD).any() and (m == cv2.GC_PR_FGD).any():
                    cv2.grabCut(r2, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
                son = ((m == 1) | (m == 3)) & ic
                if son.sum() > 0.25 * ic.sum():
                    break
            f[Y0:Y1, X0:X1] |= son.astype(np.uint8)
        f = cv2.morphologyEx(f, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)) & (al > 60).astype(np.uint8)
        n, lab, st, _ = cv2.connectedComponentsWithStats(f, connectivity=8)
        for k in range(1, n):  # ot, taş gibi kırıntılar zeminde kalsın
            if st[k, cv2.CC_STAT_AREA] < 40:
                f[lab == k] = 0
        maske[y:y + q['ch'], x:x + q['cw']] = f * 255
        kalin = cv2.fillPoly(np.zeros(al.shape, np.uint8), [np.array([kose[0], [kose[0][0], kose[0][1] + kd], [kose[1][0], kose[1][1] + kd], [kose[2][0], kose[2][1] + kd], kose[2], kose[3]], np.int32)], 1)
        ust[y:y + q['ch'], x:x + q['cw']] = kalin
    W, H = hd.size
    h = np.array(hd)
    f = np.array(Image.fromarray(maske).resize((W, H), Image.BICUBIC))
    n = h.copy()
    n[..., 3] = np.minimum(h[..., 3], np.clip((f.astype(np.int16) - 128) * 2 + 128, 0, 255)).astype(np.uint8)
    Image.fromarray(n).save(q['file'].replace('assets/', 'assets/hd/').replace('.webp', '_nesne.webp'), quality=82, method=6)
    # zemin: küçük boyda doldurulur, büyütülüp yalnız nesne altına konur
    dol = cv2.dilate(maske, np.ones((5, 5), np.uint8))
    dis = ((cv2.erode(ust, np.ones((9, 9), np.uint8)) == 0) | (dol > 0)).astype(np.uint8)  # arsa dışındaki renkler zemine karışmasın
    _, lab = cv2.distanceTransformWithLabels(dis, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.where(dis == 0)
    lut = np.zeros((lab.max() + 1, 3), np.uint8)
    lut[lab[ys, xs]] = im[ys, xs, :3]
    kay = np.where((ust[..., None] == 0) | (dol[..., None] > 0), lut[lab], im[..., :3])
    d = cv2.inpaint(cv2.cvtColor(kay, cv2.COLOR_RGB2BGR), dol, 5, cv2.INPAINT_TELEA)
    d = np.array(Image.fromarray(cv2.cvtColor(d, cv2.COLOR_BGR2RGB)).resize((W, H), Image.BICUBIC))
    k = (np.array(Image.fromarray(dol).resize((W, H), Image.BICUBIC)) / 255.0)[..., None]
    kut = np.zeros(maske.shape, np.uint8)  # kutuların üstü çizimdeki gibi kalır (nesnenin altı görünmesin)
    for i, b in B['kutu'].items():
        i = int(i)
        fu, fv, lu, ru, vt = b['k']
        t = vt - fv
        pts = [[fu, fv], [lu, fv - (fu - lu) / 2], [lu, fv - (fu - lu) / 2 + t], [lu + ru - fu, fv + t - (ru - lu) / 2], [ru, fv - (ru - fu) / 2 + t], [ru, fv - (ru - fu) / 2]]
        cv2.fillPoly(kut, [np.array(pts, np.int32) + [i % q['cols'] * q['cw'], i // q['cols'] * q['ch']]], 255)
    k = k * (1 - np.array(Image.fromarray(kut).resize((W, H), Image.BICUBIC))[..., None] / 255.0)
    z = h.copy()
    z[..., :3] = (h[..., :3] * (1 - k) + d * k).astype(np.uint8)
    Image.fromarray(z).save(q['file'].replace('assets/', 'assets/hd/').replace('.webp', '_yer.webp'), quality=80, method=6)
    print(tur, (W, H))
