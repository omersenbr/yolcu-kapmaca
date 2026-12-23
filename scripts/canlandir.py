#!/usr/bin/env python3
"""Yeni (2. sürüm) bina çizimlerinin gri mürekkebini eski çizimlerin koyuluğuna getirir.
Kullanım: python3 scripts/canlandir.py [tür...]   (assets/sprites_iso ve assets/hd/sprites_iso)
Tür yazılmazsa zaten koyu sayfaya dokunmaz; tür yazılırsa koşulsuz uygulanır (aynı sayfaya iki kez uygulamayın).
Koyu tonlar aşağı çekilir, açık tonlar yerinde kalır, renk biraz canlanır. Yalnız manifest → yeni kadar hücre değişir."""
import json, os, sys, numpy as np
from PIL import Image

M = json.load(open('assets/manifest.json'))['sprites_iso']
GIR, CIK = [0, 40, 80, 130, 180, 255], [0, 11, 33, 104, 171, 255]
for ad in ('apartman', 'mahalle', 'kiremit', 'yali', 'blok'):
    if sys.argv[1:] and ad not in sys.argv[1:]:
        continue
    s = M[ad]
    n, c = s['yeni'], s['cols']
    satir = -(-n // c)
    for dosya in (s['file'], s['file'].replace('assets/', 'assets/hd/')):
        if not os.path.exists(dosya):
            print('yok', dosya)
            continue
        im = Image.open(dosya).convert('RGBA')
        a = np.array(im).astype(np.float32)
        # büyük sayfada yalnız yeni çizimler var
        h = a.shape[0] if '/hd/' in dosya else s['ch'] * satir
        p = a[:h, :, :3]
        L = p @ np.array([0.3, 0.59, 0.11], np.float32)
        dolu = a[:h, :, 3] > 200
        alt = np.percentile(L[dolu], 3)
        if alt < 55.5 and not sys.argv[1:]:
            print('zaten koyu', dosya, round(float(alt)))
            continue
        k = np.interp(L, GIR, CIK) / np.maximum(L, 1)
        y = p * k[..., None]
        g = (y @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
        a[:h, :, :3] = np.clip(g + (y - g) * 1.14, 0, 255)
        b0 = os.path.getsize(dosya)
        Image.fromarray(a.astype(np.uint8)).save(dosya, quality=90, alpha_quality=95, method=6)
        print(dosya, im.size, round(float(alt)), '→', round(float(np.percentile(np.interp(L, GIR, CIK)[dolu], 3))), b0 // 1000, os.path.getsize(dosya) // 1000, 'KB')
