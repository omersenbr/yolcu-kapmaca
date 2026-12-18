"""Nano Banana ikon sayfasını (4×4 ızgara, düz açık arka plan) tek tek ikonlara keser.

Kullanım: python3 scripts/cut_icons.py kaynak/ikon/set1.png ad1 ad2 ... (soldan sağa, yukarıdan aşağıya)
Kapalı bir boşluk da saydam olacaksa (çark deliği, kurdele arası) ada sayfa koordinatıyla tohum eklenir:
ad@x,y (birden çoksa ad@x,y@x,y). Tek ikonluk sayfa için: --grid 1 sayfa.png ad.
Araç süsleri için --sus: assets/items/ornament_<ad>.webp ve manifest → items.ornaments.<ad>.
Her hücrede arka plan, hücre kenarından taşma doldurmayla silinir (kalın mürekkep konturda durur, ikonun
içindeki beyaz parlamalar ve balon içi kalır), ikon kırpılır, en çok 256 px olarak
assets/ui/<ad>.webp yazılır ve manifest → ui.<ad> güncellenir.
"""
import json
import sys
from collections import deque

from PIL import Image

ROOT = __file__.rsplit("/scripts/", 1)[0]


def cut(cell: Image.Image, seeds=()) -> Image.Image:
    im = cell.convert("RGBA")
    w, h = im.size
    px = im.load()
    bg = [px[2, 2][:3], px[w - 3, 2][:3], px[2, h - 3][:3], px[w - 3, h - 3][:3]]
    br = tuple(sorted(c[i] for c in bg)[1] for i in range(3))

    def near(c):
        return sum(abs(c[i] - br[i]) for i in range(3)) < 60

    seen = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.append((x, 0))
        q.append((x, h - 1))
    for y in range(h):
        q.append((0, y))
        q.append((w - 1, y))
    q.extend(seeds)
    while q:
        x, y = q.popleft()
        if x < 0 or y < 0 or x >= w or y >= h or seen[y * w + x]:
            continue
        seen[y * w + x] = 1
        if not near(px[x, y]):
            continue
        px[x, y] = (0, 0, 0, 0)
        q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    # kenardaki açık renk yumuşak geçişi kısmen saydam yap
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and min(r, g, b) > 200:
                n = sum(
                    1
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                    if 0 <= x + dx < w and 0 <= y + dy < h and px[x + dx, y + dy][3] == 0
                )
                if n:
                    px[x, y] = (r, g, b, 90)
    bb = im.getbbox()
    im = im.crop(bb)
    im.thumbnail((256, 256), Image.LANCZOS)
    return im


def main():
    args = sys.argv[1:]
    g = 4
    sus = False
    if args[0] == "--sus":
        sus, args = True, args[1:]
    if args[0] == "--grid":
        g, args = int(args[1]), args[2:]
    src, names = args[0], args[1:]
    sheet = Image.open(src)
    W, H = sheet.size
    cw, chh = W // g, H // g
    man_p = f"{ROOT}/assets/manifest.json"
    man = json.load(open(man_p))
    for i, arg in enumerate(names):
        n, *sd = arg.split("@")
        r, c = divmod(i, g)
        ins = cw // 40
        x0, y0 = c * cw + ins, r * chh + ins
        cell = sheet.crop((x0, y0, (c + 1) * cw - ins, (r + 1) * chh - ins))
        seeds = [(int(a) - x0, int(b) - y0) for a, b in (t.split(",") for t in sd)]
        ic = cut(cell, seeds)
        out = f"assets/items/ornament_{n}.webp" if sus else f"assets/ui/{n}.webp"
        ic.save(f"{ROOT}/{out}", "WEBP", quality=90)
        (man["items"]["ornaments"] if sus else man["ui"])[n] = out
        print(n, ic.size)
    txt = json.dumps(man, ensure_ascii=False, indent=1)
    open(man_p, "w").write(txt + ("\n" if open(man_p).read().endswith("\n") else ""))


if __name__ == "__main__":
    main()
