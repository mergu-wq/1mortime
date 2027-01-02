"""Çizilen kareleri kırpıp WebP yapar; her karenin yeri (değme noktasına göre, piksel) kareler.json'a yazılır.
Kullanım: python paketle.py <kare klasörü> <public/dov>"""
import sys, json
import numpy as np
from PIL import Image

def bulanik(im, dx, dy, n=24):
    """Yön boyunca hareket bulanıklığı (ön çarpımlı saydamlıkla)."""
    a = im.convert('RGBa'); t = np.zeros((a.height, a.width, 4), np.float32)
    for j in range(n):
        k = j / (n - 1) - 0.5
        t += np.asarray(a.transform(a.size, Image.AFFINE, (1, 0, k * dx, 0, 1, k * dy), Image.BILINEAR), np.float32)
    return Image.fromarray((t / n + 0.5).astype(np.uint8), 'RGBa').convert('RGBA')
kaynak, hedef = sys.argv[1:3]
bilgi = {'pikselMetre': 2456 / 1.7, 'kare': {}}
for ad in ['tokat', 'tekme']  # yumruk fotoğraftan: public/dov/yumruk_*.webp:
    liste = []
    for i in range(6):
        im = Image.open(f'{kaynak}/{ad}{i}.png').convert('RGBA'); m = im.width / 2
        if ad != 'tokat' and i in (1, 2, 3):  # tokat kareleri çizimde bulanıklaştı
            u = {'yumruk': (1.0, -0.6), 'tekme': (0.9, -0.9)}[ad]; g = {1: 70, 2: 95, 3: 75}[i]
            im = bulanik(im, u[0] * g, u[1] * g)
        k = im.getchannel('A').point(lambda a: 255 if a > 3 else 0).getbbox()
        if not k: liste.append(None); continue
        im.crop(k).save(f'{hedef}/{ad}{i}.webp', quality=90, method=6)
        liste.append([k[0] - m, k[1] - m, k[2] - k[0], k[3] - k[1]])
    bilgi['kare'][ad] = liste
json.dump(bilgi, open(f'{hedef}/kareler.json', 'w'), separators=(',', ':'))
