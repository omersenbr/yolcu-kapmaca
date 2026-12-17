#!/usr/bin/env python3
"""Dövüşçü parça sayfasını keser (docs/gorsel-dovus.md).

Sayfa 3x3 ızgaradır: kafa, gövde, pelvis / üst kol, ön kol, yumruk / uyluk, baldır, ayakkabı.
Her hücrenin arka planı kenarlarından bulunup taşma doldurmayla saydamlaştırılır, parça kırpılır,
assets/fighters/<karakter>/<parça>.webp olarak yazılır. Eklem noktaları (piksel) manifest'e girer.

Kullanım: python3 scripts/cut_fighter_parts.py <karakter> kaynak/dovus/<karakter>_parca.webp
"""
import json
import sys
from collections import deque
from pathlib import Path

from PIL import Image

PARTS = ["head", "torso", "pelvis", "uarm", "farm", "fist", "thigh", "shin", "shoe"]
ROOT = Path(__file__).resolve().parent.parent
TOL = 46  # arka plan renk toleransı (r+g+b fark)


def cut_cell(im):
    w, h = im.size
    px = im.load()
    # arka plan: kenar piksellerinin en sık rengi (ızgara çizgisi olabilir diye içeriden örnek)
    samples = []
    m = max(4, w // 40)
    for x in range(m, w - m, 3):
        samples += [px[x, m][:3], px[x, h - 1 - m][:3]]
    for y in range(m, h - m, 3):
        samples += [px[m, y][:3], px[w - 1 - m, y][:3]]
    samples.sort()
    bg = samples[len(samples) // 2]

    def near(c):
        return abs(c[0] - bg[0]) + abs(c[1] - bg[1]) + abs(c[2] - bg[2]) < TOL

    seen = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.append((x, 0))
        q.append((x, h - 1))
    for y in range(h):
        q.append((0, y))
        q.append((w - 1, y))
    out = im.convert("RGBA")
    op = out.load()
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i]:
            continue
        seen[i] = 1
        c = px[x, y]
        # ızgara çizgisi (açık renkli, çok parlak) da arka plan sayılır
        if not (near(c) or (c[0] > 235 and c[1] > 235 and c[2] > 225)):
            continue
        op[x, y] = (0, 0, 0, 0)
        if x > 0:
            q.append((x - 1, y))
        if x < w - 1:
            q.append((x + 1, y))
        if y > 0:
            q.append((x, y - 1))
        if y < h - 1:
            q.append((x, y + 1))
    # kenarı yumuşat: arka plana yakın kalan yarı saydam halka
    bbox = out.getbbox()
    return out.crop(bbox) if bbox else out


def anchors(part, im):
    """iki eklem noktası (piksel): üst ve alt uç; uzuv dikey çizildi"""
    w, h = im.size
    a = im.split()[3].load()

    def span(y):
        xs = [x for x in range(w) if a[x, y] > 128]
        return (xs[0], xs[-1]) if xs else None

    def row_mid(y):
        s = span(y)
        return (s[0] + s[1]) / 2 if s else w / 2

    if part in ("uarm", "farm", "thigh", "shin", "torso"):
        # uçlardan yarım kalınlık içeride
        t = int(h * 0.12)
        top = (row_mid(t), t)
        bot = (row_mid(h - 1 - t), h - 1 - t)
        if part == "torso":
            top = (row_mid(int(h * 0.04)), h * 0.04)
            bot = (row_mid(int(h * 0.92)), h * 0.92)
        return [list(map(round, top)), list(map(round, bot))]
    if part == "head":
        # boyun: altta; ağırlık merkezinin altı
        y = int(h * 0.94)
        return [[round(row_mid(y)), y], [round(w / 2), round(h * 0.45)]]
    if part == "pelvis":
        return [[round(w / 2), round(h * 0.25)], [round(w / 2), round(h * 0.75)]]
    if part == "fist":
        return [[round(w * 0.2), round(h / 2)], [round(w * 0.8), round(h / 2)]]
    if part == "shoe":
        return [[round(w * 0.38), round(h * 0.15)], [round(w * 0.95), round(h * 0.7)]]
    return [[0, 0], [w, h]]


def main():
    who, sheet = sys.argv[1], sys.argv[2]
    src = Image.open(sheet).convert("RGB")
    W, H = src.size
    out_dir = ROOT / "assets" / "fighters" / who
    out_dir.mkdir(parents=True, exist_ok=True)
    man_p = ROOT / "assets" / "manifest.json"
    man = json.loads(man_p.read_text())
    fx = man.setdefault("fighters", {"_not": "Yandan dövüş parça çizimleri (src/fight/rig.ts). uc: iki eklem noktası, piksel."})
    ent = fx.setdefault(who, {})
    for i, part in enumerate(PARTS):
        cx, cy = i % 3, i // 3
        ins = W // 120  # ızgara çizgileri hücre kenarında kalsın
        cell = src.crop((cx * W // 3 + ins, cy * H // 3 + ins, (cx + 1) * W // 3 - ins, (cy + 1) * H // 3 - ins))
        im = cut_cell(cell)
        # oyunda en fazla ~260 px yükseklik yeter
        sc = min(1.0, 300 / max(im.size))
        if sc < 1:
            im = im.resize((round(im.size[0] * sc), round(im.size[1] * sc)), Image.LANCZOS)
        f = out_dir / f"{part}.webp"
        im.save(f, "WEBP", quality=88, method=6)
        ent[part] = {"file": f"assets/fighters/{who}/{part}.webp", "w": im.size[0], "h": im.size[1], "uc": anchors(part, im)}
        print(who, part, im.size, ent[part]["uc"])
    man_p.write_text(json.dumps(man, ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    main()
