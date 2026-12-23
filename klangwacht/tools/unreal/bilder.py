"""WebP nach JPG (mit Deckkraft: PNG) und Gelaendeebenen nach PNG, damit Unreal sie liest. python bilder.py <a/tex> <ziel>"""
import os, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
src, out = sys.argv[1:3]; os.makedirs(out + '/texturen', exist_ok=True)
def f(n):
    m = Image.open(f'{src}/{n}'); a = 'A' in m.getbands() and m.getchannel('A').getextrema()[0] < 255
    if a: m.save(f'{out}/texturen/{n[:-5]}.png')
    else: m.convert('RGB').save(f'{out}/texturen/{n[:-5]}.jpg', quality=93, subsampling=0)
with ThreadPoolExecutor(3) as p: list(p.map(f, os.listdir(src)))
h = open(f'{out}/gelaende/hoehe.r16', 'rb').read(); N = 1009; Image.frombytes('I;16', (N, N), h).save(f'{out}/gelaende/hoehe.png'); os.remove(f'{out}/gelaende/hoehe.r16')
for e in ('gras', 'erde', 'fels', 'schnee', 'salz'):
    q = f'{out}/gelaende/{e}.r8'; Image.frombytes('L', (N, N), open(q, 'rb').read()).save(q[:-2] + 'png'); os.remove(q)
