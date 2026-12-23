"""Figuren und Kleidung der Klangwacht. Eigener Entwurf: Ruestungen in Glockenform,
Glockenbronze als Kante auf dunklem Stahl, gesteppte Wolle, Stimmgabel als Zeichen."""
import math
import numpy as np
from __main__ import Part, grid, lathe, BNAME, BI, SIDES

pi = math.pi
Y, Z = np.array([0, 1., 0]), np.array([0, 0, 1.])


def sgn(s): return 1 if s == 'L' else -1
def ls(a, b, n): return list(np.linspace(a, b, n))
def st(a, b, x): x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x)


def rand(lo, hi, m='stahl', k='bronze', b=.05):
    """Material: Kante oben und unten in k."""
    return lambda h, t: k if h < lo + b or h > hi - b else m


def gesicht(f, haar=None, braue='eyebrow010', bart=False, hf='haar'):
    f.proxy('eyes_high-poly', 'auge', 'augen', only=f.group('head'))
    f.proxy('eyelashes_eyelashes01', 'wimper', 'wimper', only=f.group('head'))
    f.proxy('eyebrows_' + braue, 'braue_' + braue, 'braue', only=f.group('head'))
    if haar: f.proxy('hair_' + haar, hf + '_' + haar, 'haar', only=f.group('head', 'neck'))


def hemd(f, mat='wolle', off=.010, arm=True, hals=0.):
    top = f.head['neck'][1] + .02 + hals
    g = f.group('hips', 'spine', 'chest', 'clav', 'neck') | (f.group('uparm', 'loarm', 'twist') if arm else f.group('uparm'))
    g &= f.B[:, 1] < top
    if not arm: g &= np.abs(f.B[:, 0]) < abs(f.head['uparmL'][0]) + .1
    f.shell(g, off, mat, it=34, fn=falten(f, off), name='hemd')


def falten(f, off, weit=.012):
    """Weiter Stoff: Falten an Ellbogen, Achsel und Taille."""
    ta = f.head['spine'][1]; q = {s: (f.head['uparm' + s], f.head['loarm' + s], f.head['hand' + s]) for s in SIDES}
    def fn(p):
        A, E, H = q['L' if p[0] > 0 else 'R']
        d = np.linalg.norm(p - E); a = np.linalg.norm(p - H); o = off
        arm = abs(p[0]) > abs(A[0])
        if arm:
            o += weit * st(.02, .14, a) * .55 + .0045 * math.sin(d * 95 + p[2] * 40) * math.exp(-(d / .13) ** 2) + .003 * math.sin(np.linalg.norm(p - A) * 70 + p[2] * 30)
        else:
            h = p[1] - ta
            o += weit * math.exp(-((h - .10) / .10) ** 2) + .003 * math.sin(h * 75 + p[0] * 22 + 2 * math.sin(p[2] * 14)) * st(.34, .05, h)
        return o
    return fn


def hose(f, mat='leder_dunkel', off=.008):
    g = f.group('hips', 'thigh', 'shin') & (f.B[:, 1] < f.head['spine'][1] + .05)
    f.shell(g, off, mat, it=12, name='hose')


def stiefel(f, mat='leder', hoch=.62, stulpe=True):
    for s in SIDES:
        F, S, T = f.head['foot' + s], f.head['shin' + s], f.head['toe' + s]
        m = f.group('foot' + s, 'toe' + s)
        # Fuss: glatte Schale um die Laengsachse
        heel = np.array([F[0], .045, F[2] - .075]); tip = f.tail['toe' + s]; d = tip - heel; d[1] = 0; d /= np.linalg.norm(d)
        ln = np.linalg.norm((tip - heel)[[0, 2]]) + .035
        x = np.cross(Y, d)
        def fuss(u, v, d=d, x=x, heel=heel, ln=ln):
            t = v; a = u * 2 * pi
            w = np.interp(t, [0, .06, .2, .45, .7, .88, .97, 1], [.006, .032, .038, .041, .052, .049, .034, .010])
            h = np.interp(t, [0, .06, .2, .36, .5, .7, .88, .97, 1], [.03, .085, .125, .125, .10, .076, .064, .046, .020])
            c, sn = math.cos(a), math.sin(a)
            y = (.5 + .5 * abs(sn) ** .75 * (1 if sn > 0 else -1)) * h
            return heel * [1, 0, 1] + d * (ln * t - .008) + x * (w * (abs(c) ** .7) * (1 if c > 0 else -1)) + Y * (y + .001)
        P, Q, U = grid(fuss, 20, 18, True)
        W = f.rigid(len(P), **{'foot' + s: 1.})
        k = np.array([st(0, .05, (p - T).dot(d) + .01) for p in P]); W[:, BI['foot' + s]] = 1 - k; W[:, BI['toe' + s]] = k
        f.add(Part(P, Q, U * [1.2, 1.2], ['sohle' if P[q][:, 1].max() < .022 else mat for q in Q], W, name='stiefel'))
        f.hidden |= m
        L = f.group('shin' + s, 'foot' + s, 'thigh' + s)
        top = hoch
        f.loft(S, F, Z, L, 28, ls(1 - top, 1.06, 26), lambda h, t: .017 + .003 * math.sin(h * 60 + math.sin(t * 2)) * st(.6, 1, h) + (.012 * st(1 - top + .16, 1 - top, h) if stulpe else 0),
               mat, thick=.005, blur=(4, 3), W=lambda P, s=s: f.near(P, f.group('shin' + s, 'foot' + s)), name='schaft')


def guertel(f, y=None, mat='leder', breite=.055, schnalle=True, r=.034):
    y = y or f.head['spine'][1] + .015
    g = f.group('hips', 'spine', 'chest', 'thigh')
    A = np.array([0, y - breite / 2, f.head['hips'][2] * .3]); B = A + Y * breite
    p = f.loft(A, B, Z, g, 48, ls(0, 1, 5), lambda h, t: r + .003 * math.sin(h * pi), mat, thick=.006, W=dict(hips=.6, spine=.4), blur=(6, 2), name='guertel')
    if schnalle:
        front = p.P[np.argmax(p.P[:, 2] - np.abs(p.P[:, 0]) * 2)]
        o = np.array([0, y, front[2] + .002])
        P, Q, U = lathe(o, Z, [(0, .0), (0, .040), (.008, .042), (.012, .036), (.009, .030), (.012, .010), (.016, .0)], 24, Y)
        f.add(Part(P, Q, U, 'bronze', f.rigid(len(P), hips=.6, spine=.4), name='schnalle'))
        for sx, sz, big in ((.13, .7, 1), (-.15, .5, .8), (-.10, .9, .6)):
            glocke(f, np.array([sx, y - .045, 0]), 'hips', big, p)
    return p


def glocke(f, o, bone, k=1., an=None):
    if an is not None:       # auf die Guerteloberflaeche schieben
        q = an.P[(np.sign(an.P[:, 0]) == np.sign(o[0])) & (an.P[:, 2] > 0)]
        i = np.argmin(np.abs(q[:, 0] - o[0])); o = np.array([o[0], o[1], q[i][2] + .012])
    pr = [(0, .0), (0, .006), (-.006, .012), (-.018, .015), (-.034, .019), (-.042, .026), (-.045, .027), (-.042, .022), (-.02, .010)]
    P, Q, U = lathe(o, Y, [(a * k, b * k) for a, b in pr], 16)
    f.add(Part(P, Q, U, 'bronze', f.rigid(len(P), **{bone: 1.}), name='gloeckchen'))


def rock(f, laenge, mat, teile=((-pi, pi),), flare=.10, falten=9, off=.022, y=None, kante=None, tief=.012, name='rock', zipfel=0):
    """Stoffbahnen ab Guertel, folgen halb der Huefte, halb den Schenkeln."""
    y0 = y or f.head['spine'][1] + .01
    g = f.group('hips', 'thigh', 'spine')
    c = np.array([0, 0, f.B[g][:, 2].mean()])
    n = 26
    hip = f.head['thighL'][1]
    def W(P):
        w = np.zeros((len(P), len(BNAME)))
        for i, p in enumerate(P):
            k = st(hip + .06, hip - .28, p[1]) * .86
            s = .5 + .5 * math.tanh(p[0] / .07)
            sh = st(f.head['shinL'][1] + .08, f.head['shinL'][1] - .25, p[1]) * .55
            w[i, BI['hips']] = 1 - k
            for q, v in (('L', s), ('R', 1 - s)):
                w[i, BI['thigh' + q]] = k * v * (1 - sh); w[i, BI['shin' + q]] = k * v * sh
        return w
    for a, b in teile:
        nt = max(10, int((b - a) / (2 * pi) * 96))
        # Radius der Huefte nach unten hin weitergefuehrt
        base = f.loft(c + Y * (y0 - .16), c + Y * y0, Z, g, 48, ls(0, 1, 7), 0, mat, blur=(8, 2)); f.parts.pop()
        m = 48; low = base.P[:m]; top = base.P[-m:]
        rl = np.hypot(low[:, 0], low[:, 2] - c[2]); rt = np.hypot(top[:, 0], top[:, 2] - c[2])
        tt = np.linspace(-pi, pi, m + 1)[:-1]
        def fn(u, v, a=a, b=b):
            t = a + (b - a) * u
            r0, r1 = np.interp(t, tt, rt, period=2 * pi), np.interp(t, tt, rl, period=2 * pi)
            d = v * laenge
            r = r0 + (r1 - r0) * st(0, .16, d) + off + flare * (d / .6) ** 1.1 * .8
            fold = math.sin(t * falten + 1.3 * math.sin(t * 2)) + .35 * math.sin(t * falten * 2.3 + 1)
            r += fold * tief * st(0, .35, d) * (1 + d)
            edge = min(u, 1 - u)
            yy = y0 - d - (zipfel * (1 - abs(2 * u - 1)) * v)
            return np.array([math.sin(t) * r, yy, c[2] + math.cos(t) * r])
        P, F, U = grid(fn, nt, n)
        k = kante
        mats = [k if k and (i // nt >= n - 2 or i % nt in (0, nt - 1) and b - a < 6) else mat for i in range(len(F))]
        f.add(Part(P, F, U * [(b - a) * .4, laenge * 2.2], mats, W(P), .004, 0, 0, name))


def umhang(f, laenge=1.05, mat='umhang', breite=1.0, kapuze=True, kante='umhang_kante', auf=False, riss=0., schulter=.055):
    """Umhang mit eigenen Knochen (3 Bahnen, je 4 Glieder), im Spiel als Feder gerechnet."""
    N, C = f.head['neck'], f.head['chest']
    uy = f.head['uparmL'][1]
    sx = abs(f.head['uparmL'][0]) + .075
    zb = f.B[f.group('chest')][:, 2].min() - .035
    rng = np.random.default_rng(3)
    nu, nv = 44, 40
    def fn(u, v):
        a = (u * 2 - 1)
        x = math.sin(a * pi * .5) * sx * breite
        hang = math.sqrt(max(0, 1 - abs(a) ** 2.6))
        # obere Linie laeuft vom Schluesselbein ueber die Schulter in den Nacken
        top = np.array([a * sx * .92, uy + schulter + .045 * hang, N[2] + .10 - .20 * hang ** .7 - .02])
        d = v * laenge * (1 - .10 * abs(a) ** 3)
        back = zb - .02 - .10 * (d / laenge) ** 1.3 + .10 * abs(a) ** 2.2
        k = st(0, .20, d)
        z = top[2] * (1 - k) + back * k - .02 * math.sin(pi * min(1, d / .2)) * hang
        fold = math.sin(a * 9 + .6 * math.sin(a * 4)) * .5 + .3 * math.sin(a * 17 + 2)
        z += fold * .030 * st(.12, .8, d)
        xx = top[0] * (1 - k) + (x * (.92 + .22 * d / laenge)) * k
        y = top[1] - d
        if riss and v > .8: y += riss * (.5 + .5 * math.sin(a * 23 + 3 * math.sin(a * 7))) * st(.8, 1, v)
        return np.array([xx, y, z])
    P, F, U = grid(fn, nu, nv)
    names = []
    seg = 4
    for i, a in enumerate((-.62, 0., .62)):
        pr = 'chest'
        for j in range(seg):
            n = f'cape{i}{j}'
            p0, p1 = fn((a + 1) / 2, .10 + .9 * j / seg), fn((a + 1) / 2, .10 + .9 * (j + 1) / seg)
            f.extra.append((n, pr, p0, p1)); names.append(n); pr = n
    nb = len(BNAME); W = np.zeros((len(P), nb + len(f.extra)))
    base = nb + len(f.extra) - len(names)
    for q in range(len(P)):
        u, v = (q % (nu + 1)) / nu, (q // (nu + 1)) / nv
        a = u * 2 - 1
        c = np.clip((a / .62) + 1, 0, 2); i = min(1, int(c)); fc = c - i
        s = max(0, (v - .10) / .9 * seg - .0)
        j = min(seg - 1, int(s)); fj = s - j
        body = 1 - st(.05, .16, v)
        jp = max(0, j - 1); kj = st(0, .7, fj)
        for ii, wi in ((i, 1 - fc), (i + 1, fc)):
            W[q, base + ii * seg + jp] += wi * (1 - kj) * (1 - body); W[q, base + ii * seg + j] += wi * kj * (1 - body)
        W[q, BI['chest']] += body * .75
        W[q, BI['clavL' if a > 0 else 'clavR']] += body * .25
    mats = [kante if (i // nu >= nv - 2 or i % nu in (0, nu - 1)) else mat for i in range(len(F))]
    if auf: mats = [mat] * len(F)
    f.add(Part(P, F, U * [1.6, 2.0 * laenge], mats, W, .005, 0, 0, 'umhang'))
    if kapuze:       # abgelegte Kapuze: weicher Wulst um den Nacken
        def kf(u, v):
            t = -2.45 + 4.9 * u; b = v * 2 * pi
            back = .5 + .5 * math.cos(t)
            r = .092 + .020 * back
            fat = .024 + .030 * back + .006 * math.sin(t * 6 + 1.5 * math.sin(b))
            c = np.array([math.sin(t) * r * 1.12, N[1] + .028 - .050 * back - .03 * (1 - back), N[2] - .012 - math.cos(t) * r])
            o = np.array([math.sin(t), 0, -math.cos(t)])
            return c + o * math.cos(b) * fat + Y * math.sin(b) * fat * (1.15 + .5 * back)
        P, F, U = grid(kf, 40, 14)
        f.add(Part(P, F, U * [1.6, .6], mat, f.near(P, f.group('chest', 'clav')), name='kapuze'))
    # zwei Fibeln
    for s in SIDES:
        o = fn(.5 + sgn(s) * .485, .015) + np.array([-sgn(s) * .012, .0, .012])
        P, F, U = lathe(o, np.array([0, .25, 1]), [(0, 0), (0, .026), (.007, .027), (.010, .019), (.007, .012), (.013, 0)], 20, Y)
        f.add(Part(P, F, U, 'bronze', f.rigid(len(P), chest=.75, **{'clav' + s: .25}), name='fibel'))


def kuerass(f, m='stahl', k='bronze', grat=.022, off=.030, rippen=True):
    y0, y1 = f.head['spine'][1] + .02, f.head['neck'][1] - .005
    g = f.group('hips', 'spine', 'chest', 'clav')
    c = np.array([0, y0, f.head['chest'][2] + .012]); L = y1 - y0
    ax = abs(f.head['uparmL'][0]); ay = f.head['uparmL'][1]
    def off_(h, t):
        fr = max(0, math.cos(t)); s = abs(math.sin(t))
        o = off + grat * fr ** 14 * st(.05, .45, h) * st(1.05, .75, h)            # Mittelgrat
        o += .020 * fr ** 2 * math.exp(-((h - .62) / .22) ** 2)                    # Brustwoelbung
        o += .012 * st(.10, 0, h) - .004 * math.exp(-((h - .2) / .1) ** 2)         # Taille, ausgestellte Kante
        if rippen: o += .0035 * max(0, math.cos(h * 62)) ** 3 * st(.52, .40, h) * st(.03, .08, h)
        return o
    def cut(h, t):
        y = y0 + h * L; s = abs(math.sin(t))
        if s < .55: return h > (.93 if math.cos(t) > 0 else .97)
        return ((y - ay + .035) / .135) ** 2 + ((1 - s) / .33) ** 2 < 1 or y > ay + .02
    p = f.loft(c, c + Y * L, Z, g, 88, ls(0, 1, 60), off_, m, blur=(10, 8), cut=cut, W=lambda P: ruecken(f, P), thick=.007, bevel=.0018, round_=.12, name='kuerass')
    wulst(f, p, k, .0052 if rippen else .0035)


def wulst(f, part, mat, r):
    """Runde Kante entlang aller offenen Raender eines Teils."""
    F = part.F; e = np.sort(np.concatenate([F[:, [i, (i + 1) % 4]] for i in range(4)]), 1)
    u, c = np.unique(e, axis=0, return_counts=True)
    nb = {}
    for a, b in u[c == 1]: nb.setdefault(int(a), []).append(int(b)); nb.setdefault(int(b), []).append(int(a))
    seen = set()
    for st0 in nb:
        if st0 in seen: continue
        loop, cur = [st0], st0; seen.add(st0)
        while True:
            nx = [q for q in nb[cur] if q not in seen]
            if not nx: break
            cur = nx[0]; seen.add(cur); loop.append(cur)
        if len(loop) < 8: continue
        L = part.P[loop]
        for _ in range(6): L = (np.roll(L, 1, 0) + np.roll(L, -1, 0)) / 4 + L / 2
        n, m = len(loop), 7; P, W, Q, U = [], [], [], []
        T = np.roll(L, -1, 0) - np.roll(L, 1, 0); T /= np.linalg.norm(T, axis=1, keepdims=True)
        c0 = L * [0, 1, 0]
        for i in range(n):
            o = L[i] - c0[i]; o = o - T[i] * o.dot(T[i]); o /= np.linalg.norm(o); x = np.cross(T[i], o)
            for j in range(m): a = j / m * 2 * pi; P.append(L[i] + (o * math.cos(a) + x * math.sin(a)) * r + o * r * .3); W.append(part.W[loop[i]])
        for i in range(n):
            for j in range(m):
                i2, j2 = (i + 1) % n, (j + 1) % m; Q.append([i * m + j, i2 * m + j, i2 * m + j2, i * m + j2]); U += [(j / m, i * .05), (j / m, i * .05 + .05), (j / m + .14, i * .05 + .05), (j / m + .14, i * .05)]
        f.add(Part(np.array(P), Q, U, mat, np.array(W), name='wulst'))


def ruecken(f, P):
    w = np.zeros((len(P), len(BNAME)))
    a, b = f.head['spine'][1], f.head['chest'][1] + .05
    for i, p in enumerate(P):
        k = st(a - .02, b, p[1]); w[i, BI['chest']] = k; w[i, BI['spine']] = 1 - k
    return w


def kragen(f, m='stahl', k='bronze', hoch=.05):
    N = f.head['neck']; g = f.group('neck', 'chest', 'clav', 'head')
    f.loft(N + [0, -.055, .0], N + [0, hoch, .012], Z, g, 44, ls(0, 1, 12), lambda h, t: (.020 + .035 * (1 - h) ** 2 + .008 * st(.8, 1, h), 0), lambda h, t: k if h > .86 or h < .1 else m,
           blur=(10, 3), W=dict(chest=.8, neck=.2), thick=.006, round_=.3, name='kragen')


def schulter(f, s, m='stahl', k='bronze', gr=1., lagen=3, spitz=.0):
    """Schulter in Glockenform: Krone, Haube, darunter Schienen."""
    o = f.head['uparm' + s]; q = sgn(s)
    dirn = (f.tail['uparm' + s] - o); dirn /= np.linalg.norm(dirn)
    for l in range(lagen):
        ax = np.array([q * .62, .78, 0]) * (1 - l * .32) + (-dirn) * l * .42; ax /= np.linalg.norm(ax)
        x = np.cross(ax, Z); x /= np.linalg.norm(x)
        R = (.098 - .006 * l) * gr; c = o + ax * (.010 - .006 * l) + dirn * (.030 * l) + np.array([q * .012, 0, 0])
        lo = 1.42 + .06 * l
        def fn(u, v, l=l, R=R, c=c, ax=ax, x=x, lo=lo):
            a = u * 2 * pi; b = (v * lo if l == 0 else .75 + v * (lo - .75))
            r = R * (1 + .10 * max(0, (b - 1.05)) ** 1.0 * 2.2)
            r += .0035 * gr * max(0, math.cos(a * 9)) ** 4 * math.sin(min(b, 1.2) / 1.2 * pi) * (l == 0)
            fl = 1.06 if math.cos(a) * q < 0 else 1.0
            return c + ax * math.cos(b) * R * (1.02 + spitz * max(0, 1 - b * 1.6)) + (x * math.cos(a) * fl + np.cross(ax, x) * math.sin(a) * 1.10) * math.sin(b) * r
        P, F, U = grid(fn, 48, 18, True)
        n = 48
        mats = [k if i // n >= 16 else m for i in range(len(F))]
        w = f.rigid(len(P), **{'clav' + s: .55 - .22 * l, 'uparm' + s: .45 + .22 * l})
        # Halsseite offen lassen
        keep = [i for i, g in enumerate(F) if (P[g].mean(0)[0] * q) > (o[0] * q - .082 * gr) or P[g].mean(0)[1] > o[1] + .05]
        U = U.reshape(-1, 4, 2)[keep].reshape(-1, 2) * [2.2, .8]
        f.add(Part(P, [F[i] for i in keep], U, [mats[i] for i in keep], w, .006, .0015, 0, 'schulter'))
    if spitz >= 0:
        ax = np.array([q * .62, .78, 0]); ax /= np.linalg.norm(ax)
        P, F, U = lathe(o + ax * (.108 * gr) + [q * .012, 0, 0], ax, [(-.006, .022), (.004, .020), (.008, .010), (.020, .011), (.026, .006), (.028, 0)], 16)
        f.add(Part(P, F, U, k, f.rigid(len(P), **{'clav' + s: .55, 'uparm' + s: .45}), name='krone'))


def armschiene(f, s, m='stahl', k='bronze', off=.027, ellbogen=True):
    E, H = f.head['loarm' + s], f.head['hand' + s]
    g = f.group('loarm' + s, 'twist' + s)
    f.loft(E, H, np.array([sgn(s), .3, 0.]), g, 28, ls(.20, .97, 22), lambda h, t: off + .010 * st(.36, .20, h) + .006 * max(0, math.cos(t)) ** 8 + .006 * st(.88, .97, h),
           rand(.20, .97, m, k, .06), W={'loarm' + s: .5, 'twist' + s: .5}, blur=(6, 4), round_=.3, name='armschiene')
    if ellbogen: gelenk(f, 'uparm' + s, 'loarm' + s, -Z, .062, m, k)


def gelenk(f, b0, b1, d, r, m, k):
    o = f.head[b1]
    ax = np.asarray(d, float); up = f.tail[b1] - o; up /= np.linalg.norm(up); ax = ax - up * ax.dot(up); ax /= np.linalg.norm(ax)
    P, F, U = lathe(o + ax * .016, ax, [(.052 * r / .062, .0), (.050 * r / .062, .012), (.040 * r / .062, .034 * r / .062), (.024 * r / .062, .052 * r / .062), (0, r), (-.012, r * 1.07)], 26, up)
    f.add(Part(P, F, U * [2, .5], [k if i // 26 == 4 or i // 26 == 0 else m for i in range(len(F))], f.rigid(len(P), **{b0: .5, b1: .5}), .005, .001, 0, 'gelenk'))


def handschuh(f, mat='leder_dunkel'):
    for s in SIDES:
        g = f.group('hand' + s, 'fingA' + s, 'fingB' + s, 'thumA' + s, 'thumB' + s, 'twist' + s)
        f.shell(g, .0025, mat, it=1, uvs=5, thick=0, name='handschuh')
        H = f.head['hand' + s]; K = f.head['fingA' + s]
        back = f.B[f.group('hand' + s)]


def beinschiene(f, s, m='stahl', k='bronze', off=.020, knie=True):
    S, F = f.head['shin' + s], f.head['foot' + s]
    g = f.group('shin' + s)
    f.loft(S, F, Z, g, 30, ls(.10, .93, 26), lambda h, t: off + .014 * max(0, math.cos(t)) ** 7 + .008 * st(.80, .93, h) + .010 * st(.24, .10, h),
           rand(.10, .93, m, k, .045), W={'shin' + s: 1.}, blur=(5, 5), round_=.15, name='beinschiene')
    if knie: gelenk(f, 'thigh' + s, 'shin' + s, Z, .072, m, k)


def schenkel(f, s, m='stahl', k='bronze'):
    A, B = f.head['thigh' + s], f.head['shin' + s]
    f.loft(A, B, Z + [sgn(s) * .5, 0, 0], f.group('thigh' + s), 24, ls(.30, .90, 18), lambda h, t: .024 + .006 * max(0, math.cos(t)) ** 6, rand(.30, .90, m, k, .05), th=(-1.75, 1.75),
           W={'thigh' + s: 1.}, blur=(5, 5), name='schenkel')


def tassetten(f, m='stahl', k='bronze'):
    """Drei Reihen beweglicher Schienen unter dem Kuerass."""
    g = f.group('hips', 'thigh', 'spine'); y = f.head['spine'][1] + .035
    c = np.array([0, y, f.head['chest'][2] + .01])
    for r in range(3):
        a, b = c - Y * (.045 * r + .062), c - Y * (.045 * r - .004)
        f.loft(a, b, Z, g, 72, ls(0, 1, 6), lambda h, t, r=r: .030 + .010 * r + .012 * (1 - h) + .0015 * math.cos(t * 12), lambda h, t: k if h < .2 else m, blur=(10, 2), round_=.15,
               cut=lambda h, t, r=r: r == 2 and abs(math.sin(t)) < .22, W=dict(hips=.8 - r * .05, spine=.2 - r * .1, thighL=.075 * r, thighR=.075 * r), thick=.005, name='tassette')


def helm(f, m='stahl', k='bronze', krone=0, schlitz=True):
    """Topfhelm als Glocke: Krone oben, Sehschlitz, ausgestellter Rand."""
    H = f.head['head']; g = f.group('head')
    top = f.B[g][:, 1].max(); c = f.B[g].mean(0)
    y0 = f.B[g][:, 1].min() - .005; R = .118
    n = 64
    pr = [(0, 1.16), (.015, 1.13), (.05, 1.05), (.10, 1.01), (.16, 1.0), (.20, 1.0), (.235, .97), (.265, .88), (.285, .74), (.30, .54), (.31, .30), (.315, .10), (.335, .10), (.340, .0)]
    hh = np.array([p[0] for p in pr]); rr = np.array([p[1] for p in pr]); sc = (top + .03 - y0) / .315
    vs = 46
    def fn(u, v):
        t = u * 2 * pi; h = v * .34; r = R * np.interp(h, hh, rr)
        r += .010 * max(0, math.cos(t)) ** 20 * st(.02, .1, h) * st(.30, .2, h)
        r += .0028 * max(0, math.cos(t * 10)) ** 4 * st(.19, .23, h) * st(.31, .27, h)
        return np.array([c[0] + math.sin(t) * r * .92, y0 + h * sc, c[2] + .004 + math.cos(t) * r * 1.10])
    P, F, U = grid(fn, n, vs, True)
    keep, mats = [], []
    ey = f.B[np.argmax(f.B[:, 2] * g + (f.B[:, 1] > H[1] + .02))]
    eyeh = (f.J['eye.L____head'][1] - y0) / sc
    for i, q in enumerate(F):
        p = P[q].mean(0); h = (p[1] - y0) / sc; t = math.atan2(p[0] - c[0], p[2] - c[2])
        if schlitz and abs(h - eyeh) < .0085 and .10 < abs(t) < .85: continue
        if schlitz and .03 < h < .105 and .12 < abs(t) < .7 and int(abs(t) * 12.5) % 2 == 0: continue
        keep.append(i); mats.append(k if h < .022 or abs(t) < .075 and h < .24 or .180 < h < .195 or h > .30 else m)
    f.add(Part(P, [F[i] for i in keep], U.reshape(-1, 4, 2)[keep].reshape(-1, 2) * [2, 1], mats, f.rigid(len(P), head=1.), .005, .001, 0, 'helm'))
    f.hidden |= f.group('head') & (f.B[:, 1] > H[1] + .0)
    if krone:         # Kranz aus Stimmgabeln
        for i in range(krone):
            t = i / krone * 2 * pi; big = 1.35 if i == 0 else 1. - .25 * (.5 - .5 * math.cos(t)); d = np.array([math.sin(t), 0, math.cos(t)])
            b = np.array([c[0], y0 + .19 * sc, c[2]]) + d * [R * .92, 0, R * 1.1]
            x = np.cross(Y, d)
            for e in (-1, 1):
                pts = [b + d * .004, b + Y * .03 * big + d * .012, b + Y * .05 * big + x * e * .013 + d * .016, b + Y * .15 * big + x * e * .014 + d * .026]
                rohr(f, pts, [.0075, .0075, .006, .0045], k, 'head')


def rohr(f, pts, r, mat, bone, n=8, name='rohr', W=None):
    pts = [np.asarray(p, float) for p in pts]
    P, F, U = [], [], []
    for i, p in enumerate(pts):
        d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; d /= np.linalg.norm(d)
        a = np.cross(d, Z if abs(d[2]) < .8 else Y); a /= np.linalg.norm(a); b = np.cross(d, a)
        for j in range(n): P.append(p + (a * math.cos(j / n * 2 * pi) + b * math.sin(j / n * 2 * pi)) * r[i])
    P.append(pts[-1] + (pts[-1] - pts[-2]) / np.linalg.norm(pts[-1] - pts[-2]) * r[-1])
    for i in range(len(pts) - 1):
        for j in range(n):
            k = (j + 1) % n; F.append([i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j]); U += [(j / n, i), ((j + 1) / n, i), ((j + 1) / n, i + 1), (j / n, i + 1)]
    e = len(P) - 1; i = len(pts) - 1
    for j in range(n):
        k = (j + 1) % n; F.append([i * n + j, i * n + k, e, e]); U += [(0, 0), (1, 0), (1, 1), (0, 1)]
    f.add(Part(np.array(P), F, np.array(U, float) * .3, mat, W if W is not None else f.rigid(len(P), **{bone: 1.}), name=name))


def riemen(f, mat='leder', off=.044):
    """Schraeger Schulterriemen ueber den Rumpf."""
    g = f.group('hips', 'spine', 'chest', 'clav'); P = []
    c0 = f.head['chest'] + [0, .03, .01]
    ax = np.array([.55, .83, 0]); ax /= np.linalg.norm(ax); 
    f.loft(c0 - ax * .02, c0 + ax * .02, Z, g, 60, ls(0, 1, 4), off, mat, W=lambda P: ruecken(f, P), blur=(12, 1), thick=.005, name='riemen')


def kapuze_auf(f, mat, weit=1., tief=.0, kragen=.17):
    """Hochgeschlagene Kapuze: Kuppel mit Gesichtsoeffnung, faellt auf die Schultern."""
    g = f.group('head'); B = f.B[g]; lo, hi = B.min(0), B.max(0)
    c = np.array([0, (lo[1] + hi[1]) / 2 + .02, (lo[2] + hi[2]) / 2 - .012]); r = (hi - lo) / 2 * [1.0, 1.0, 1.0] + [.030, .028, .030]
    def fn(u, v):
        # u: um den Kopf (Oeffnung vorn), v: vom Gesichtssaum nach hinten
        a = -pi * .5 + 0; t = (u * 2 - 1) * pi * .80          # von Kinn-links ueber den Scheitel nach Kinn-rechts
        b = .55 + tief * -.25 + v * (pi * .5 + .55)           # Winkel weg von der Blickrichtung
        d = np.array([math.sin(b) * math.sin(t), math.sin(b) * math.cos(t), math.cos(b)])
        k = weit * (1 + .10 * math.exp(-(v / .12) ** 2) + .02 * math.sin(t * 5 + v * 6))
        p = c + d * r * k + Z * (.045 + tief) * math.exp(-(v / .30) ** 2)
        p[1] += .018 * max(0, math.cos(t)) * math.exp(-((v - .75) / .25) ** 2)
        return p
    P, F, U = grid(fn, 40, 22)
    n = f.head['neck']
    f.add(Part(P, F, U * [1.4, .8], mat, f.rigid(len(P), head=.85, neck=.15), .006, 0, 0, 'kapuze'))
    def kr(u, v):                                             # Schulterkragen
        t = u * 2 * pi; R = np.interp(v, [0, .35, .7, 1], [.098, .12, .185, .235]) * weit
        y = np.interp(v, [0, .35, .7, 1], [.115, .045, .0, -.055])
        q = .006 * math.sin(t * 9 + 2 * math.sin(t * 2)) * v
        s = abs(math.sin(t))
        return np.array([math.sin(t) * (R * 1.12 + q), n[1] + y - kragen * .35 * v * v * s, n[2] - .004 + math.cos(t) * (R * (.92 - .10 * v) + q)])
    P, F, U = grid(kr, 56, 14, True)
    w = f.rigid(len(P), neck=.0)
    for i, p in enumerate(P):
        v = (i // 56) / 14; k = st(.0, .5, v); s = st(.10, .24, abs(p[0])) * k
        w[i, BI['head']] = (1 - k) * .4; w[i, BI['neck']] = (1 - k) * .6; w[i, BI['chest']] = k * (1 - s * .7); w[i, BI['clavL' if p[0] > 0 else 'clavR']] = s * k * .7
    f.add(Part(P, F, U * [1.8, .4], mat, w, .006, 0, 0, 'kragentuch'))


# ---------------------------------------------------------------- Figuren
def k_held(f):
    gesicht(f, 'short04', 'eyebrow006')
    hemd(f, 'wolle_dunkel', .012); hose(f); stiefel(f, 'leder', .30, False); handschuh(f)
    rock(f, .50, 'wappenrock', ((-.62, .62), (pi - .75, pi + .75)), .05, 7, .046, kante='umhang_kante', tief=.010, zipfel=.05)
    rock(f, .30, 'wolle_dunkel', falten=14, flare=.06, off=.022, tief=.006)
    kuerass(f); kragen(f); tassetten(f); guertel(f, r=.052)
    for s in SIDES: armschiene(f, s); beinschiene(f, s); schenkel(f, s)
    schulter(f, 'L', gr=1.10); schulter(f, 'R', gr=.94, lagen=2)
    umhang(f, 1.08)


def k_raeuber(f):
    gesicht(f, None, 'eyebrow011')
    hemd(f, 'leinen', .012); hose(f, 'wolle_dunkel', .012); stiefel(f, 'leder', .6); handschuh(f, 'leder')
    rock(f, .42, 'leder', ((-1.45, -.12), (.12, 1.45), (1.6, 4.68)), .08, 6, .026, tief=.007)
    kuerass(f, 'leder_dunkel', 'leder', .006, .030, False); guertel(f, schnalle=False, r=.046); riemen(f)
    for s in SIDES: armschiene(f, s, 'leder', 'leder_dunkel', ellbogen=False)
    schulter(f, 'R', 'eisen', 'leder', .95, 2, -1)
    kapuze_auf(f, 'wolle_dunkel')
    c = f.head['head'] + [0, -.002, .0]; g = f.group('head', 'neck')      # Tuch vor dem Mund
    f.loft(c - Y * .06, c + Y * .045, Z, g, 32, ls(0, 1, 10), lambda h, t: .010 + .003 * math.sin(t * 7 + h * 9), 'leder_dunkel', blur=(8, 4), W=dict(head=.9, neck=.1), name='tuch')
    umhang(f, .55, 'wolle_dunkel', kapuze=False, kante='wolle_dunkel', riss=.10)


def k_hohl(f):
    """Hohler Waechter: ausgezehrt, zerbeulte Reste der Wachruestung."""
    gesicht(f, None, 'eyebrow001')
    hemd(f, 'leinen_alt', .008, arm=False); hose(f, 'leinen_alt', .007); stiefel(f, 'leder_dunkel', .5)
    rock(f, .46, 'leinen_alt', ((-1.3, 1.2), (1.7, 4.4)), .04, 8, .022, tief=.012, zipfel=.10)
    kuerass(f, 'rost', 'rost', .012, .028); guertel(f, r=.040, schnalle=False)
    schulter(f, 'L', 'rost', 'rost', .98, 2); armschiene(f, 'R', 'rost', 'rost'); beinschiene(f, 'L', 'rost', 'rost')
    helm(f, 'rost', 'rost')
    umhang(f, .8, 'leinen_alt', .8, False, 'leinen_alt', riss=.30)


def k_raunen(f):
    """Das Raunen: gesichtslose Gestalt in Schleiern."""
    hemd(f, 'schleier', .014); hose(f, 'schleier', .01); handschuh(f, 'schatten')
    rock(f, 1.0, 'schleier', ((-pi, pi),), .10, 11, .030, tief=.022, zipfel=0)
    rock(f, .62, 'schleier', ((-1.2, 1.1), (1.9, 4.3)), .10, 9, .050, tief=.02, zipfel=.18)
    H = f.head['head']; g = f.group('head', 'neck', 'clav', 'chest')
    f.hidden |= f.group('head', 'neck', 'foot', 'toe', 'shin')
    kuerass(f, 'schleier', 'schleier', 0, .034, False)
    kapuze_auf(f, 'schleier', 1.12, .05)
    P, F, U = lathe(H + [0, .09, -.02], Z, [(.075, 0), (.07, .04), (.045, .075), (0, .085), (-.03, .07)], 24, Y)
    f.add(Part(P, F, U, 'schatten', f.rigid(len(P), head=1.), name='leere'))
    for s in (-1, 1):
        P, F, U = lathe(H + [s * .030, .105, .050], Z, [(.006, 0), (.004, .007), (0, .010)], 10, Y)
        f.add(Part(P, F, U, 'glut', f.rigid(len(P), head=1.), name='glut'))
    umhang(f, 1.25, 'schleier', 1.05, False, 'schleier', riss=.40)


def k_orvane(f):
    """Orvane, die letzte Glockengiesserin: hohe Gestalt in vollem Harnisch."""
    hemd(f, 'wolle_dunkel', .012); hose(f); stiefel(f, 'leder_dunkel', .30, False); handschuh(f)
    rock(f, .92, 'orvane_tuch', ((-.75, .75), (pi - 1.25, pi + 1.25)), .09, 9, .064, kante='bronze_tuch', tief=.018, zipfel=.08)
    rock(f, .55, 'kette', falten=20, flare=.07, off=.040, tief=.003)
    kuerass(f, 'stahl_dunkel', 'bronze', .030, .034); kragen(f, 'stahl_dunkel', hoch=.075); tassetten(f, 'stahl_dunkel'); guertel(f, r=.056)
    for s in SIDES:
        armschiene(f, s, 'stahl_dunkel', off=.030); beinschiene(f, s, 'stahl_dunkel', off=.024); schenkel(f, s, 'stahl_dunkel'); schulter(f, s, 'stahl_dunkel', gr=1.32, lagen=3, spitz=.12)
    helm(f, 'stahl_dunkel', 'bronze', krone=9)
    umhang(f, 1.36, 'orvane_tuch', 1.12, False, 'bronze_tuch', riss=.10, schulter=.075)


def k_tilda(f):
    """Tilda Marn, alte Glockenmeisterin."""
    gesicht(f, 'rehmanpolanski_hair_bun_brown', 'eyebrow002', hf='haar_grau')
    hemd(f, 'wolle_gruen', .012); hose(f); stiefel(f, 'leder', .5)
    rock(f, .98, 'wolle_gruen', falten=13, flare=.13, off=.022, tief=.018); rock(f, .62, 'leinen', ((-.85, .85),), .13, 13, .036, tief=.018)
    guertel(f, r=.054); kragen(f, 'wolle_dunkel', 'wolle_dunkel', .045); umhang(f, .70, 'wolle_dunkel', kapuze=True, kante='umhang_kante')


def k_ilka(f):
    """Ilka Rohr, Jaegerin."""
    gesicht(f, 'braid01', 'eyebrow003', hf='haar_rot')
    hemd(f, 'leinen', .010); hose(f); stiefel(f, 'leder', .75); handschuh(f, 'leder')
    kuerass(f, 'leder', 'leder_dunkel', .004, .030, False); rock(f, .36, 'leder', ((-1.5, -.1), (.1, 1.5), (1.65, 4.63)), .07, 6, .026, tief=.006)
    guertel(f, r=.046); riemen(f, 'leder_dunkel')
    for s in SIDES: armschiene(f, s, 'leder', 'leder_dunkel', ellbogen=False)
    umhang(f, .85, 'wolle_gruen', kapuze=True, kante='wolle_gruen')


def k_jonne(f):
    """Jonne, junger Laeuterer."""
    gesicht(f, 'short02', 'eyebrow004', hf='haar_blond')
    hemd(f, 'leinen', .012); hose(f, 'wolle_dunkel'); stiefel(f, 'leder', .5)
    rock(f, .34, 'leinen', falten=12, flare=.06, off=.02, tief=.008); guertel(f, r=.040); riemen(f)
    umhang(f, .38, 'umhang', kapuze=True)


def k_hauke(f):
    """Hauke Eisen, Schmied."""
    gesicht(f, 'short03', 'eyebrow011')
    hemd(f, 'leinen', .010, arm=False); hose(f); stiefel(f, 'leder_dunkel', .55); handschuh(f, 'leder')
    kuerass(f, 'leder', 'leder_dunkel', .0, .032, False); rock(f, .62, 'leder', ((-1.15, 1.15),), .05, 5, .034, tief=.005); rock(f, .22, 'leinen', falten=10, off=.018, flare=.04, tief=.005)
    guertel(f, r=.048); 
    for s in SIDES: armschiene(f, s, 'leder_dunkel', 'leder', ellbogen=False)


def k_bruno(f):
    """Bruno Quell, Haendler."""
    gesicht(f, 'short01', 'eyebrow009')
    hemd(f, 'orvane_tuch', .014); hose(f, 'wolle_dunkel'); stiefel(f, 'leder', .5)
    rock(f, .66, 'orvane_tuch', ((.10, 2 * pi - .10),), .10, 11, .024, kante='bronze_tuch', tief=.012); guertel(f, r=.042); kragen(f, 'pelz', 'pelz', .02)
    umhang(f, .5, 'wolle_dunkel', kapuze=False, kante='bronze_tuch')


FIGUREN = {
    'held': dict(sex='male', muscle=.72, height=.25, haut='middleage_caucasian_male', kleid=k_held,
                 face={'head/head-rectangular': .5, 'chin/chin-prominent-incr': .4, 'chin/chin-width-incr': .4, 'cheek/cheek-bones-incr': .6, 'cheek/cheek-volume-decr': .5, 'head/head-fat-decr': .5}),
    'raeuber': dict(sex='male', muscle=.45, kleid=k_raeuber, face={'head/head-fat-decr': .6, 'cheek/cheek-bones-incr': .5, 'head/head-triangular': .4}),
    'hohl': dict(sex='male', muscle=.25, weight=-.75, old=.6, kleid=k_hohl, face={'head/head-fat-decr': 1.}),
    'raunen': dict(sex='female', muscle=.2, weight=-.9, height=.7, kleid=k_raunen),
    'orvane': dict(sex='female', muscle=.75, height=.9, kleid=k_orvane),
    'tilda': dict(sex='female', muscle=.2, weight=.25, old=.95, height=-.15, kleid=k_tilda),
    'ilka': dict(sex='female', muscle=.55, height=.15, kleid=k_ilka, face={'cheek/cheek-bones-incr': .5, 'head/head-oval': .5}),
    'jonne': dict(sex='male', muscle=.2, weight=-.25, height=-.1, kleid=k_jonne, face={'head/head-oval': .5}),
    'hauke': dict(sex='male', muscle=.95, weight=.35, old=.25, height=.3, kleid=k_hauke, face={'head/head-square': .7, 'chin/chin-width-incr': .6}),
    'bruno': dict(sex='male', muscle=.3, weight=.7, old=.35, height=-.2, kleid=k_bruno, face={'head/head-round': .8}),
}
