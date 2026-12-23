"""Baut die Figuren von Klangwacht in Blender (bpy) und schreibt GLB-Dateien.

  python figuren.py <ara3d-data/package/assets> <zielordner> [figur ...]

Koerper, Gesichter, Haare: MakeHuman-Daten (CC0). Ruestung, Kleidung, Umhaenge,
Skelett und Gewichte entstehen hier. Koordinaten im Skript: Meter, y oben, z vorn.
Texturen stecken nicht in den GLBs; das Spiel weist sie ueber Materialnamen zu.
"""
import gzip, json, math, os, sys
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

DATA = sys.argv[1]
OUT = sys.argv[2]
RNG = np.random.default_rng(7)


# ---------------------------------------------------------------- Daten lesen
def pack(name):
    b = gzip.decompress(open(os.path.join(DATA, name), 'rb').read())
    n = int.from_bytes(b[4:8], 'little')
    head = json.loads(b[8:8 + n])
    base = 8 + n
    base += -base % 4
    out = {}
    for a in head['arrays']:
        t = np.dtype({'Uint32Array': '<u4', 'Uint16Array': '<u2', 'Uint8Array': 'u1', 'Float32Array': '<f4'}[a['type']])
        out[a['name']] = np.frombuffer(b, t, a['length'], base + a['offset'])
    return head['meta'], out


BM, BA = pack('base.pack')
TM, TA = pack('targets.pack')
FV = BA['faceVerts'].reshape(-1, 4).astype(int)
FT = BA['faceUVs'].reshape(-1, 4).astype(int)
UV = BA['uvs'].reshape(-1, 2)


def target(name):
    off, n, s = TM['targets'][name]
    i = np.cumsum(TA['idx'][off:off + n].astype(int))          # als Abstaende gespeichert
    def c(k):
        v = TA[k + 'lo'][off:off + n].astype(np.int32) | (TA[k + 'hi'][off:off + n].astype(np.int32) << 8)
        v = np.cumsum(np.where(v > 32767, v - 65536, v))
        return (((v + 32768) % 65536) - 32768) * s
    return i, np.stack([c('x'), c('y'), c('z')], 1)


# ---------------------------------------------------------------- Skelett
SIDES = ('L', 'R')
BONES = [('hips', None, 'spine05____head', 'spine05____tail'), ('spine', 'hips', 'spine04____head', 'spine03____head'),
         ('chest', 'spine', 'spine03____head', 'spine01____tail'), ('neck', 'chest', 'neck01____head', 'neck03____tail'),
         ('head', 'neck', 'head____head', 'head____tail')]
for s in SIDES:
    BONES += [('clav' + s, 'chest', f'clavicle.{s}____head', f'upperarm01.{s}____head'),
              ('uparm' + s, 'clav' + s, f'upperarm01.{s}____head', f'lowerarm01.{s}____head'),
              ('loarm' + s, 'uparm' + s, f'lowerarm01.{s}____head', f'wrist.{s}____head'),
              ('twist' + s, 'loarm' + s, f'lowerarm02.{s}____head', f'wrist.{s}____head'),
              ('hand' + s, 'loarm' + s, f'wrist.{s}____head', f'finger3-1.{s}____head'),
              ('fingA' + s, 'hand' + s, f'finger3-1.{s}____head', f'finger3-2.{s}____head'),
              ('fingB' + s, 'fingA' + s, f'finger3-2.{s}____head', f'finger3-3.{s}____tail'),
              ('thumA' + s, 'hand' + s, f'finger1-1.{s}____head', f'finger1-2.{s}____head'),
              ('thumB' + s, 'thumA' + s, f'finger1-2.{s}____head', f'finger1-3.{s}____tail'),
              ('thigh' + s, 'hips', f'upperleg01.{s}____head', f'lowerleg01.{s}____head'),
              ('shin' + s, 'thigh' + s, f'lowerleg01.{s}____head', f'foot.{s}____head'),
              ('foot' + s, 'shin' + s, f'foot.{s}____head', f'toe3-1.{s}____head'),
              ('toe' + s, 'foot' + s, f'toe3-1.{s}____head', f'toe3-3.{s}____tail')]
BNAME = [b[0] for b in BONES]
BI = {n: i for i, n in enumerate(BNAME)}


def simple_bone(n):
    side = n[-1] if n[-2:] in ('.L', '.R') else ''
    r = n[:-2] if side else n
    if r in ('root', 'pelvis'): return 'hips'
    if r in ('spine05', 'spine04'): return 'spine' if r == 'spine04' else 'hips'
    if r in ('spine03', 'spine02', 'spine01', 'breast'): return 'chest'
    if r.startswith('neck'): return 'neck'
    if r in ('clavicle', 'shoulder01'): return 'clav' + side
    if r.startswith('upperarm'): return 'uparm' + side
    if r == 'lowerarm01': return 'loarm' + side
    if r == 'lowerarm02': return 'twist' + side
    if r == 'wrist' or r.startswith('metacarpal'): return 'hand' + side
    if r == 'finger1-1': return 'thumA' + side
    if r.startswith('finger1'): return 'thumB' + side
    if r.startswith('finger'): return ('fingA' if r.endswith('-1') else 'fingB') + side
    if r.startswith('upperleg'): return 'thigh' + side
    if r.startswith('lowerleg'): return 'shin' + side
    if r == 'foot': return 'foot' + side
    if r.startswith('toe'): return 'toe' + side
    return 'head'


W0 = np.zeros((BM['vertexCount'], len(BNAME)), np.float32)
_map = [BI[simple_bone(b['name'])] for b in BM['bones']]
_v = np.repeat(np.arange(BM['vertexCount']), np.diff(BA['wOff'].astype(int)))
np.add.at(W0, (_v, np.array(_map)[BA['wBone']]), BA['wVal'])
W0 /= np.maximum(W0.sum(1, keepdims=True), 1e-6)


# ---------------------------------------------------------------- Koerper
def body(cfg):
    P = BA['positions'].reshape(-1, 3).astype(np.float64).copy()
    def add(name, k):
        i, d = target(name); P[i] += d * k
    sex, race, m = cfg['sex'], cfg.get('race', 'caucasian'), cfg.get('muscle', .7)
    old = cfg.get('old', 0.)
    heavy = cfg.get('weight', 0.)
    for age, ka in (('young', 1 - old), ('old', old)):
        if ka <= 0: continue
        add(f'macrodetails/{race}-{sex}-{age}', ka)
        for mu, km in (('averagemuscle', 1 - m), ('maxmuscle', m)):
            for we, kw in ((('averageweight', 1 - abs(heavy)), ('maxweight' if heavy > 0 else 'minweight', abs(heavy)))):
                k = ka * km * kw
                if k <= 0: continue
                add(f'macrodetails/universal-{sex}-{age}-{mu}-{we}', k)
                add(f'macrodetails/proportions/{sex}-{age}-{mu}-{we}-idealproportions', k * .8)
                h = cfg.get('height', 0)
                if h: add(f'macrodetails/height/{sex}-{age}-{mu}-{we}-{"max" if h > 0 else "min"}height', k * abs(h))
    for k, v in cfg.get('face', {}).items():
        for n in ([k] if k in TM['targets'] else [k.replace('/', '/l-', 1), k.replace('/', '/r-', 1)]):
            add(n, v)
    P *= .1
    J = {k: P[np.array(i)].mean(0) for k, i in BM['joints'].items()}
    low = P[:BODYV][:, 1].min()
    P[:, 1] -= low
    for k in J: J[k] = J[k] - np.array([0, low, 0])
    return P, J


BODYV = int(FV.max()) + 1


def normals(P, F):
    n = np.zeros_like(P)
    a, b, c, d = (P[F[:, i]] for i in range(4))
    fn = np.cross(c - a, d - b)
    for i in range(4): np.add.at(n, F[:, i], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def smooth(P, F, it, k=.5, fixed=None):
    e = np.concatenate([F[:, [i, (i + 1) % 4]] for i in range(4)])
    e = np.unique(np.sort(e, 1), axis=0); e = e[e[:, 0] != e[:, 1]]
    deg = np.bincount(e.ravel(), minlength=len(P)).astype(float)
    P = P.copy()
    for _ in range(it):
        s = np.zeros_like(P); np.add.at(s, e[:, 0], P[e[:, 1]]); np.add.at(s, e[:, 1], P[e[:, 0]])
        q = s / np.maximum(deg, 1)[:, None]
        q = np.where(deg[:, None] > 0, P + (q - P) * k, P)
        if fixed is not None: q[fixed] = P[fixed]
        P = q
    return P


def rand_glatt(P, F, zu, it=14):
    """Ausgeschnittene Kanten von Treppenstufen befreien."""
    e = np.sort(np.concatenate([F[:, [i, (i + 1) % 4]] for i in range(4)]), 1)
    u, c = np.unique(e, axis=0, return_counts=True); r = u[c == 1]
    d = np.bincount(r.ravel(), minlength=len(P)); P = P.copy()
    for i in range(it):
        q = np.zeros_like(P); np.add.at(q, r[:, 0], P[r[:, 1]]); np.add.at(q, r[:, 1], P[r[:, 0]])
        m = d == 2; P[m] = P[m] * .5 + q[m] / 2 * .5
    fest = d > 0
    return smooth(P, F, 3, .35, np.flatnonzero(fest))


# ---------------------------------------------------------------- Teile
class Part:
    """Ein Netz: Punkte, Vierecke, UV je Ecke, Material je Flaeche, Gewichte."""
    def __init__(s, P, F, uv, mat, W, thick=0, bevel=0, sub=0, name='teil', rim=True):
        s.rim = rim
        s.P, s.F, s.uv, s.W = np.asarray(P, float), np.asarray(F, int), np.asarray(uv, float), np.asarray(W, float)
        s.mat = [mat] * len(s.F) if isinstance(mat, str) else list(mat)
        s.thick, s.bevel, s.sub, s.name = thick, bevel, sub, name


class Figure:
    def __init__(s, cfg):
        s.cfg = cfg
        s.P, s.J = body(cfg)
        s.B = s.P[:BODYV]
        s.N = normals(s.B, FV)
        s.W = W0[:BODYV]
        s.main = s.W.argmax(1)
        s.parts, s.hidden = [], np.zeros(BODYV, bool)
        kd = KDTree(BODYV)
        for i, p in enumerate(s.B): kd.insert(Vector(p), i)
        kd.balance(); s.kd = kd
        s.extra = []      # zusaetzliche Knochen: (name, eltern, kopf, ende)
        s.head, s.tail = {}, {}
        for n, p, a, b in BONES: s.head[n], s.tail[n] = s.J[a], s.J[b]

    def names(s): return BNAME + [e[0] for e in s.extra]

    def group(s, *names):
        """Maske der Koerperpunkte, deren Hauptknochen in names liegt (ohne Seite = beide)."""
        ids = [i for i, n in enumerate(BNAME) if n in names or (n[-1] in 'LR' and n[:-1] in names)]
        return np.isin(s.main, ids)

    def near(s, P, only=None, k=6):
        out = np.zeros((len(P), len(BNAME)))
        kd = s.kd
        if only is not None:
            ids = np.flatnonzero(only); kd = KDTree(len(ids))
            for i in ids: kd.insert(Vector(s.B[i]), int(i))
            kd.balance()
        for i, p in enumerate(P):
            for _, j, d in kd.find_n(Vector(p), k): out[i] += s.W[j] / (d + .004)
        return out / out.sum(1, keepdims=True)

    def rigid(s, n, **bones):
        w = np.zeros((n, len(BNAME)))
        for b, v in bones.items(): w[:, BI[b]] = v
        return w

    def add(s, part): s.parts.append(part); return part

    # Kleidung, die dem Koerper folgt: Flaechenauswahl, geglaettet und nach aussen versetzt
    def shell(s, mask, off, mat, it=6, uvs=2.2, fn=None, hide=True, thick=.004, bevel=0, sub=0, name='stoff', glatt=True):
        f = FV[mask[FV].all(1)]
        ids, inv = np.unique(f, return_inverse=True); F = inv.reshape(-1, 4)
        P = s.B[ids]
        e = np.sort(np.concatenate([F[:, [i, (i + 1) % 4]] for i in range(4)]), 1)
        u, c = np.unique(e, axis=0, return_counts=True)
        rim = np.unique(u[c == 1])
        Q = smooth(P, F, it, .5, rim)
        n = normals(Q, F)
        o = np.full(len(P), off) if fn is None else np.array([fn(p) for p in P])
        o = o + np.maximum(0, ((P - Q) * n).sum(1))     # nie unter die Haut glaetten
        Q = Q + n * o[:, None]
        if glatt: Q = rand_glatt(Q, F, False, 10)
        uv = np.stack([np.arctan2(P[:, 0], P[:, 2]) * .16 + P[:, 0], P[:, 1] + P[:, 2] * .3], 1) * uvs
        part = Part(Q, F, uv[F].reshape(-1, 2), mat, s.W[ids], thick, bevel, sub, name)
        if hide:
            inner = np.zeros(BODYV, bool); inner[ids] = True; inner[ids[rim]] = False
            s.hidden |= inner
        return s.add(part)

    # MakeHuman-Beigabe (Haare, Augen, Schuhe, Tunika) an den Koerper anpassen
    def proxy(s, file, mat, name, thick=0, hide=False, sub=0, only=None):
        m, a = pack('proxies/' + file + '.pack')
        ref, w = a['refs'].reshape(-1, 3).astype(int), a['weights'].reshape(-1, 3)
        sc = [abs(s.P[i][k] - s.P[j][k]) / d for k, (i, j, d) in enumerate(m['scale'])]
        P = (s.P[ref] * w[..., None]).sum(1) + a['offsets'].reshape(-1, 3) * np.array(sc)
        sz = a['faceSizes'].astype(int)
        fv, ft = a['faceVerts'].astype(int), a['faceUVs'].astype(int)
        F, T, k = [], [], 0
        for n in sz:
            a1, t1 = list(fv[k:k + n]), list(ft[k:k + n]); k += n
            if n == 3: a1.append(a1[2]); t1.append(t1[2])
            F.append(a1[:4]); T.append(t1[:4])
        W = s.near(P, only)
        if hide and len(a['deleteVerts']):
            d = a['deleteVerts'].astype(int); s.hidden[d[d < BODYV]] = True
        return s.add(Part(P, F, a['uvs'].reshape(-1, 2)[np.array(T).ravel()], mat, W, thick, 0, sub, name))

    # Schale um eine Achse: tastet den Koerper ab und legt eine glatte Flaeche darueber
    def loft(s, A, B, front, mask, nt, hs, off, mat, th=(-math.pi, math.pi), W=None, thick=.004, bevel=.0015, sub=0,
             blur=(2, 2), uvs=2., cut=None, round_=0., name='platte', keep=.8):
        A, B, front = (np.asarray(v, float) for v in (A, B, front))
        ax = B - A; L = np.linalg.norm(ax); ax /= L
        Z = front - ax * front.dot(ax); Z /= np.linalg.norm(Z); X = np.cross(ax, Z)
        closed = th[1] - th[0] > 6.28
        ts = np.linspace(th[0], th[1], nt + 1)
        if closed: ts = ts[:-1]
        f = FV[mask[FV].all(1)]
        tree = BVHTree.FromPolygons([Vector(p) for p in s.B], [tuple(map(int, q)) for q in f])
        nh = len(hs); R = np.full((nh, len(ts)), np.nan)
        for i, h in enumerate(hs):
            o = A + ax * L * h
            for j, t in enumerate(ts):
                d = X * math.sin(t) + Z * math.cos(t)
                q = o + d * .6                       # von aussen nach innen: aeusserste Haut
                hit = tree.ray_cast(Vector(q), Vector(-d), .6)
                if hit[0] is not None: R[i, j] = .6 - hit[3]
        for i in range(nh):
            r = R[i]; ok = ~np.isnan(r)
            if ok.any():
                x = np.arange(len(r)); per = len(r) if closed else None
                R[i] = np.interp(x, x[ok], r[ok], period=per)
        rows = np.flatnonzero(~np.isnan(R).any(1))
        for j in range(R.shape[1]): R[:, j] = np.interp(np.arange(nh), rows, R[rows, j])
        S = R.copy()
        for _ in range(blur[0]):
            l, r = (np.roll(S, 1, 1), np.roll(S, -1, 1)) if closed else (np.c_[S[:, :1], S[:, :-1]], np.c_[S[:, 1:], S[:, -1:]])
            S = np.maximum((l + r) / 2, S * keep + (l + r) / 2 * (1 - keep))
        for _ in range(blur[1]):
            u, d = np.r_[S[:1], S[:-1]], np.r_[S[1:], S[-1:]]
            S = np.maximum((u + d) / 2, S * keep + (u + d) / 2 * (1 - keep))
        if round_: S = S * (1 - round_) + S.mean(1, keepdims=True) * round_ + (S.max(1, keepdims=True) - S.mean(1, keepdims=True)) * round_ * .6
        P, uv = [], []
        for i, h in enumerate(hs):
            for j, t in enumerate(ts):
                o = off(h, t) if callable(off) else off
                o, dy = o if isinstance(o, tuple) else (o, 0)
                P.append(A + ax * (L * h + dy) + (X * math.sin(t) + Z * math.cos(t)) * (S[i, j] + o))
        P = np.array(P); m = len(ts)
        F, U, mats = [], [], []
        mean = S.mean()
        for i in range(nh - 1):
            for j in range(m if closed else m - 1):
                k = (j + 1) % m
                h, t = (hs[i] + hs[i + 1]) / 2, ts[j] + (ts[1] - ts[0]) / 2
                if cut and cut(h, t): continue
                F.append([i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j])
                u0, u1 = ts[j] * mean * uvs, (ts[j] + ts[1] - ts[0]) * mean * uvs
                v0, v1 = hs[i] * L * uvs, hs[i + 1] * L * uvs
                U += [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
                mats.append(mat(h, t) if callable(mat) else mat)
        if cut: P = rand_glatt(P, np.array(F), closed)
        if W is None: w = s.near(P, mask)
        elif callable(W): w = W(P)
        else: w = s.rigid(len(P), **W)
        return s.add(Part(P, F, U, mats, w, thick, bevel, sub, name))


# ---------------------------------------------------------------- freie Formen
def grid(fn, nu, nv, closed=False):
    P = [fn(u / nu, v / nv) for v in range(nv + 1) for u in range(nu + (0 if closed else 1))]
    m = nu if closed else nu + 1
    F, U = [], []
    for v in range(nv):
        for u in range(nu):
            k = (u + 1) % m if closed else u + 1
            F.append([v * m + u, v * m + k, (v + 1) * m + k, (v + 1) * m + u])
            U += [(u / nu, v / nv), ((u + 1) / nu, v / nv), ((u + 1) / nu, (v + 1) / nv), (u / nu, (v + 1) / nv)]
    return np.array(P), F, np.array(U)


def lathe(o, ax, prof, n=16, up=(0, 0, 1)):
    """Drehkoerper: prof = [(hoehe, radius), ...] um die Achse ax ab Punkt o."""
    o, ax, up = np.asarray(o, float), np.asarray(ax, float), np.asarray(up, float)
    ax = ax / np.linalg.norm(ax); x = np.cross(ax, up); x /= np.linalg.norm(x); z = np.cross(x, ax)
    def f(u, v):
        h, r = prof[round(v * (len(prof) - 1))]
        return o + ax * h + (x * math.cos(u * 2 * math.pi) + z * math.sin(u * 2 * math.pi)) * r
    return grid(f, n, len(prof) - 1, True)


# ---------------------------------------------------------------- Ausgabe
def build_object(fig, part, names):
    me = bpy.data.meshes.new(part.name)
    faces = [tuple(dict.fromkeys(map(int, f))) for f in part.F]
    keep = [i for i, f in enumerate(faces) if len(f) > 2]
    me.from_pydata([(p[0], -p[2], p[1]) for p in part.P], [], [faces[i] for i in keep])
    uvl = me.uv_layers.new(name='UVMap')
    k = 0
    for i in keep:
        src = [list(map(int, part.F[i])).index(v) for v in faces[i]]
        for c in src: uvl.data[k].uv = part.uv[i * 4 + c]; k += 1
    mats = sorted(set(part.mat))
    for m in mats: me.materials.append(bpy.data.materials.get(m) or bpy.data.materials.new(m))
    for q, i in enumerate(keep): me.polygons[q].material_index = mats.index(part.mat[i])
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    ob = bpy.data.objects.new(part.name, me); bpy.context.collection.objects.link(ob)
    W = part.W
    if W.shape[1] < len(names): W = np.c_[W, np.zeros((len(W), len(names) - W.shape[1]))]
    top = np.argsort(-W, 1)[:, :4]
    vg = [ob.vertex_groups.new(name=n) for n in names]
    for i in range(len(W)):
        t = W[i, top[i]]; t = t / t.sum()
        for b, w in zip(top[i], t):
            if w > .01: vg[b].add([i], float(w), 'REPLACE')
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    def mod(kind, **kw):
        m = ob.modifiers.new(kind, kind)
        for a, b in kw.items(): setattr(m, a, b)
        bpy.ops.object.modifier_apply(modifier=m.name)
    if part.sub: mod('SUBSURF', levels=part.sub, render_levels=part.sub)
    if part.thick: mod('SOLIDIFY', thickness=part.thick, offset=-1, use_even_offset=False, use_rim_only=part.rim)
    if part.bevel: mod('BEVEL', width=part.bevel, segments=2, limit_method='ANGLE', angle_limit=math.radians(50))
    return ob


def finish(fig, path):
    cfg = fig.cfg
    names = fig.names()
    keep = ~fig.hidden[FV].all(1)
    f = FV[keep]
    skin = Part(fig.B, f, UV[FT[keep]].reshape(-1, 2), 'haut', fig.W, name='koerper')
    used = np.unique(f); remap = np.full(BODYV, -1); remap[used] = np.arange(len(used))
    skin.P, skin.W, skin.F = skin.P[used], skin.W[used], remap[f]
    obs = [build_object(fig, p, names) for p in [skin] + fig.parts]
    # Umgebungsverdeckung in Eckfarben backen
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'
    sc.render.bake.target = 'VERTEX_COLORS'
    if sc.world is None: sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = .16
    for o in obs:
        c = o.data.color_attributes.new('Col', 'BYTE_COLOR', 'POINT'); o.data.color_attributes.active_color = c
        for m in o.data.materials: m.use_nodes = True
    if not cfg.get('schnell'):
        for o in obs:
            if o.name.startswith(('haar', 'augen', 'braue', 'wimper')): continue
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
            bpy.ops.object.bake(type='AO')
            a = o.data.color_attributes['Col'].data; v = np.empty(len(a) * 4, np.float32); a.foreach_get('color', v)
            v = v.reshape(-1, 4); v[:, :3] = np.clip(v[:, :3] * .8 + .2, 0, 1); a.foreach_set('color', v.ravel())
    arm = bpy.data.armatures.new('skelett'); ao = bpy.data.objects.new('skelett', arm); bpy.context.collection.objects.link(ao)
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
    for n, p, *r in BONES + fig.extra:
        b = arm.edit_bones.new(n)
        h, t = (fig.head[n], fig.tail[n]) if n in fig.head else r
        b.head, b.tail = (h[0], -h[2], h[1]), (t[0], -t[2], t[1])
        if p: b.parent = arm.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = 'figur'
    o.parent = ao; m = o.modifiers.new('a', 'ARMATURE'); m.object = ao
    o.data.color_attributes.active_color = o.data.color_attributes['Col']
    tri = sum(len(p.vertices) - 2 for p in o.data.polygons)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_animations=False, export_skins=True,
                              export_vertex_color='ACTIVE', export_materials='EXPORT', export_normals=True, export_tangents=False)
    # sparsame Fassung fuer Handys und Ferne
    m2 = o.modifiers.new('d', 'DECIMATE'); m2.ratio = cfg.get('sparsam', .22)
    bpy.ops.object.modifier_move_to_index(modifier='d', index=0); bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.export_scene.gltf(filepath=path.replace('.glb', '_s.glb'), export_format='GLB', export_yup=True, export_animations=False, export_skins=True,
                              export_vertex_color='ACTIVE', export_materials='EXPORT')
    print(os.path.basename(path), 'Dreiecke', tri, 'KB', os.path.getsize(path) // 1024, 'Groesse', round(float(fig.B[:, 1].max()), 2))


if __name__ == '__main__':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import garderobe
    for n in sys.argv[3:] or garderobe.FIGUREN:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        cfg = dict(garderobe.FIGUREN[n])
        if os.environ.get('SCHNELL'): cfg['schnell'] = True
        fig = Figure(cfg); cfg['kleid'](fig); finish(fig, os.path.join(OUT, n + '.glb'))
