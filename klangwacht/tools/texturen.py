"""Verkleinert die CC0-Vorlagen zu WebP. python texturen.py <aframe-enviropacks> <ara3d-data> <ez-tree> <procedural-environment> <ziel>"""
import os, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps
Image.MAX_IMAGE_PIXELS = 300_000_000
ENV, ARA, EZ, PRO, OUT = sys.argv[1:6]
A, T, B = ENV + '/package/asset/', ARA + '/package/assets/textures/', EZ + '/package/src/'
P = PRO + '/package/scans/'
jobs = []
def j(src, dst, size=1024, q=80, grau=False): jobs.append((src, dst, size, q, grau))
for k, d, c, n, r in [
    ('gras', 'aerial_grass_rock_2k_jpg', 'aerial_grass_rock_diff_2k', 'aerial_grass_rock_nor_2k', 'aerial_grass_rock_rough_2k'),
    ('erde', 'forrest_ground_03_2k_jpg', 'forrest_ground_03_diff_2k', 'forrest_ground_03_nor_2k', 'forrest_ground_03_rough_2k'),
    ('moosfels', 'mossy_rock_2k_jpg', 'mossy_rock_diff_2k', 'mossy_rock_nor_2k', 'mossy_rock_rough_2k'),
    ('fels', 'rock_05_2k_jpg', 'rock_05_diff_2k', 'rock_05_nor_2k', 'rock_05_rough_2k'),
    ('schnee', 'Snow003_2K-JPG', 'Snow003_2K_Color', 'Snow003_2K_Normal', 'Snow003_2K_Roughness'),
    ('risse', 'sandstone_cracks_2k_jpg', 'sandstone_cracks_diff_2k', 'sandstone_cracks_nor_2k', 'sandstone_cracks_rough_2k'),
    ('borke', 'bark_brown_02_2k_jpg', 'bark_brown_02_diff_2k', 'bark_brown_02_nor_2k', 'bark_brown_02_rough_2k'),
    ('bretter', 'brown_planks_04_2k_jpg', 'brown_planks_04_diff_2k', 'brown_planks_04_nor_2k', 'brown_planks_04_rough_2k'),
    ('dielen', 'WoodFloor041_2K-JPG', 'WoodFloor041_2K_Color', 'WoodFloor041_2K_Normal', 'WoodFloor041_2K_Roughness'),
    ('metall', 'Metal035_2K-JPG', None, 'Metal035_2K_Normal', 'Metal035_2K_Roughness'),
    ('stoff', 'Fabric026_2K-JPG', None, 'Fabric026_2K_Normal', 'Fabric026_2K_Roughness')]:
    if c: j(f'{A}{d}/{c}.jpg', f'{k}.webp')
    j(f'{A}{d}/{n}.jpg', f'{k}_n.webp', 1024, 84); j(f'{A}{d}/{r}.jpg', f'{k}_r.webp', 512, 70)
j(f'{A}Fabric026_2K-JPG/Fabric026_2K_Color.jpg', 'stoff.webp', 1024, 80, True)
j(f'{A}sandstone_cracks_2k_jpg/sandstone_cracks_diff_2k.jpg', 'leder.webp', 512, 80, True)
for s in ('color', 'normal'): j(f'{P}rough_wood-{s}.webp', 'balken.webp' if s == 'color' else 'balken_n.webp')
for n in ('oak', 'pine', 'aspen', 'ash'): j(f'{B}lib/assets/leaves/{n}_color.png', f'laub_{n}.webp', 512, 85)
j(f'{P}fern_02-frond.webp', 'farn.webp', 512, 85)
for n, s in {'haut_mann': 'middleage_caucasian_male', 'haut_jung': 'young_caucasian_male', 'haut_alt': 'old_caucasian_male', 'haut_frau': 'young_caucasian_female', 'haut_altefrau': 'old_caucasian_female', 'haut_dunkel': 'middleage_african_male'}.items(): j(f'{T}skin_{s}.jpg', n + '.webp', 1024, 86)
for h in ('short01', 'short02', 'short03', 'short04', 'braid01', 'bob02', 'rehmanpolanski_hair_bun_brown'):
    f = f'{T}hair_{h}_dye.png'; j(f if os.path.exists(f) else f'{T}hair_{h}.png', f'haar_{h}.webp', 1024 if h == 'short04' else 512, 85)
for b in ('001', '002', '003', '004', '006', '009', '011'): j(f'{T}eyebrows_eyebrow{b}.png', f'braue_{b}.webp', 256, 85)
j(f'{T}eyelashes_eyelashes01.png', 'wimper.webp', 256, 85)
for e in ('ice', 'brown', 'green'): j(f'{T}eyes_{e}.png', f'auge_{e}.webp', 512, 88)
def run(t):
    s, d, z, q, g = t; m = Image.open(s); m = m.convert('RGBA' if 'A' in m.getbands() or m.mode == 'P' else 'RGB')
    if g: m = ImageOps.autocontrast(ImageOps.grayscale(m), 1).convert('RGB')
    k = z / max(m.size); m = m.resize((max(1, round(m.width * k)), max(1, round(m.height * k))), Image.LANCZOS) if k < 1 else m
    m.save(os.path.join(OUT, d), quality=q, method=4)
os.makedirs(OUT, exist_ok=True)
with ThreadPoolExecutor(6) as p: list(p.map(run, jobs))
print(len(jobs), 'Texturen', sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) // 1024, 'KB')
