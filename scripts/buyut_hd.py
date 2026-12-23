#!/usr/bin/env python3
"""3D görünümün yüksek çözünürlüklü çizimleri: assets/hd/ (özgün dosyalar değişmez).

Real-ESRGAN "x4plus-anime" (çizgi çizimler için) ile 4 kat büyütür, hedef boya indirir; tram noktaları kaybolmasın
diye özgün çizimden biraz katar. Saydamlık özgünden gelir. Model: github.com/xinntao/Real-ESRGAN v0.2.5.0 ncnn paketi.
  pip install ncnn opencv-python-headless pillow numpy
  python3 scripts/buyut_hd.py <models klasörü> [ad süzgeci]
Çıktılar: hd/landmarks_iso/* ve hd/passengers/map_* (2 kat), hd/sprites_iso/<tür>.webp (1,5 kat: ekrandaki en büyük boyu; fazlası telefonun belleğini doldurur, en çok 4096 px) ve eski küçük çizimler için
hd/sprites_iso/<tür>_eski.webp (2,4 kat; pencere ve sütun sayısı manifest → sprites_iso.<tür>.eski3d).
"""
import json, os, sys
import cv2, ncnn
import numpy as np
from PIL import Image

MODEL, SUZ = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else ''
net = ncnn.Net()
net.opt.num_threads = int(os.environ.get('CEKIRDEK', '3'))
net.load_param(f'{MODEL}/realesrgan-x4plus-anime.param')
net.load_model(f'{MODEL}/realesrgan-x4plus-anime.bin')


def kare(t):
    # girdiyle tutmayan (bozuk) karo yeniden hesaplanır
    for _ in range(6):
        ex = net.create_extractor()
        g = np.ascontiguousarray(t.transpose(2, 0, 1))
        gir = ncnn.Mat(g).clone()  # adı olmayan ara değer erken silinir, çıktı simsiyah olur
        ex.input('data', gir)
        _, cik = ex.extract('output')
        r = np.array(cik).transpose(1, 2, 0)
        k = cv2.resize(r, (t.shape[1], t.shape[0]), interpolation=cv2.INTER_AREA)
        if np.isfinite(r).all() and np.abs(k - t).mean() < 0.12:
            return r
        kare.tekrar += 1
    raise SystemExit('karo büyütülemedi')


kare.tekrar = 0


def x4(a, dolu, T=112, P=12):
    h, w, _ = a.shape
    o = np.repeat(np.repeat(a, 4, 0), 4, 1)
    b = np.pad(a, ((P, P), (P, P), (0, 0)), 'reflect').astype(np.float32) / 255
    for y in range(0, h, T):
        for x in range(0, w, T):
            if not dolu[y:y + T, x:x + T].any():
                continue
            t = b[y:y + T + 2 * P, x:x + T + 2 * P]
            r = kare(t)
            hh, ww = min(T, h - y), min(T, w - x)
            o[y * 4:(y + hh) * 4, x * 4:(x + ww) * 4] = np.clip(r[P * 4:(P + hh) * 4, P * 4:(P + ww) * 4] * 255, 0, 255)
    return o


def buyut(im, kat, cikis):
    a = np.array(im.convert('RGBA'))
    al = a[..., 3]
    dis = (al < 200).astype(np.uint8)
    _, lab = cv2.distanceTransformWithLabels(dis, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.where(dis == 0)
    lut = np.zeros((lab.max() + 1, 3), np.uint8)
    lut[lab[ys, xs]] = a[ys, xs, :3]
    rgb = lut[lab]  # kenar rengi dışarı taşar, büyütmede hale olmaz
    W, H = round(im.width * kat), round(im.height * kat)
    e = Image.fromarray(x4(rgb, al > 0)).resize((W, H), Image.LANCZOS)
    o = Image.fromarray(rgb).resize((W, H), Image.BICUBIC)
    s = np.array(Image.blend(o, e, 0.75))
    A = np.array(Image.fromarray(al).resize((W, H), Image.BICUBIC)).astype(np.float32)
    yari = (A > 40) & (A < 100)  # yarı saydam gölge olduğu gibi kalır
    A2 = np.clip((A - 128) * 1.8 + 128, 0, 255)
    A = np.where(yari, A, A2).astype(np.uint8)
    os.makedirs(os.path.dirname(cikis), exist_ok=True)
    Image.fromarray(np.dstack([s, A])).save(cikis, quality=82, method=6)
    print(cikis, (W, H), os.path.getsize(cikis) // 1024, 'kB', 'tekrar', kare.tekrar, flush=True)


m = json.load(open('assets/manifest.json'))
for q in m['landmarks_iso']['yapilar'].values():
    if SUZ in q['file'] and 'avrasya' not in q['file']:  # tünel ağzı 3D’de kodla kurulur
        buyut(Image.open(q['file']), 2, q['file'].replace('assets/', 'assets/hd/'))
for c, q in m['sprites_iso'].items():
    if not isinstance(q, dict) or SUZ not in q['file']:
        continue
    im = Image.open(q['file']).convert('RGBA')
    y = q.get('yeni', 0)
    if y:  # yeni çizimler ilk satırlarda
        im2 = im.crop((0, 0, im.width, (y + q['cols'] - 1) // q['cols'] * q['ch']))
    else:
        im2 = im
    # bahçe ve tezgâh ayrıca parçalanır (ayir_arsa.py); tam sayfası oyuna girmez
    kok = 'kaynak/hd/' if c in ('bahce', 'sokak') else 'assets/hd/'
    buyut(im2, min(1.5, 4096 / max(im2.size)), q['file'].replace('assets/', kok))
    e = q.get('eski3d')
    if e:
        n = q['count'] - y
        sh = Image.new('RGBA', (e['cols'] * e['w'], (n + e['cols'] - 1) // e['cols'] * e['h']))
        for i in range(n):
            j = i + y
            sx, sy = j % q['cols'] * q['cw'] + e['x'], j // q['cols'] * q['ch'] + e['y']
            sh.paste(im.crop((sx, sy, sx + e['w'], sy + e['h'])), (i % e['cols'] * e['w'], i // e['cols'] * e['h']))
        buyut(sh, 2.4, q['file'].replace('assets/', 'assets/hd/').replace('.webp', '_eski.webp'))
for f in m['passengers']['map'].values():
    if SUZ in f:
        buyut(Image.open(f), 2, f.replace('assets/', 'assets/hd/'))
