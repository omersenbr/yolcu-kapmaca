"""Tag'ci bilgi şeridi: taksi şeridini (assets/ui/hud.webp) yeşile çevirir, damalı bandı düz koyu yeşil
şeride çevirir (dama taksinin işareti). Çıktı assets/ui/hud_tag.webp.
Kullanım: python3 scripts/hud_tema.py"""
from PIL import Image
import numpy as np

src = Image.open('assets/ui/hud.webp').convert('RGBA')
a = np.array(src)
hsv = np.array(src.convert('RGB').convert('HSV')).astype(int)
renkli = hsv[:, :, 1] > 70
hsv[:, :, 0] = np.where(renkli, (hsv[:, :, 0] + 44) % 256, hsv[:, :, 0])  # sarı (~38) -> yeşil (~82)
hsv[:, :, 1] = np.where(renkli, hsv[:, :, 1] * 0.72, hsv[:, :, 1])
hsv[:, :, 2] = np.where(renkli, hsv[:, :, 2] * 0.84, hsv[:, :, 2])
rgb = np.array(Image.fromarray(hsv.astype('uint8'), 'HSV').convert('RGB'))
out = np.dstack([rgb, a[:, :, 3]])
# damalı bant: y 233-280, iç x 12-851 -> koyu yeşil şerit, üstünde ince açık çizgi, tram noktaları
y0, y1, x0, x1 = 233, 281, 12, 852
band = out[y0:y1, x0:x1]
band[:, :, :3] = (22, 110, 46)
band[:3, :, :3] = (12, 12, 12)
band[5:8, :, :3] = (120, 214, 104)
yy, xx = np.mgrid[y0:y1, x0:x1]
nokta = ((yy % 8) < 3) & ((xx + (yy // 8 % 2) * 4) % 8 < 3) & (yy > y0 + 10)
band[nokta[:, :] , :3] = (34, 140, 60)
Image.fromarray(out, 'RGBA').save('assets/ui/hud_tag.webp', quality=88, method=6)
