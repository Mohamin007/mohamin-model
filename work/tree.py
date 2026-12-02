import math
import os
import sys
import time

print(" ", flush=True)
os.environ["PYGAME_HIDE_SUPPORT_PROMPT"] = "1"

import numpy as np
import pygame

W, H = 960, 760
FONT_SIZE = 10
FPS_RECORD = 30
DURATION = 10.0
MESSAGE = "merry christmas "
TYPED = "decorate()"
RAMP = ".:;=+*xo%#&@"
GLITCH = "01<>{}[]#$%&*+=?!ABXZ"
BG = (0, 0, 0)
SCALE = 215
CY = H * 0.45
CAM = 5.0
PITCH = 0.15
LIGHT = np.array([-0.55, 0.55, 0.8])
GROW, ORN, LIGHTS_ON, STAR, BLOW = 1.3, 3.9, 4.6, 5.7, 7.9

RECORD = "--record" in sys.argv
OUT_DIR = "frames"
if RECORD:
    os.makedirs(OUT_DIR, exist_ok=True)

pygame.init()
screen = pygame.display.set_mode((W, H))
pygame.display.set_caption("tree.py")
font = pygame.font.SysFont("consolas,menlo,dejavusansmono,liberationmono,couriernew", FONT_SIZE, bold=True)
cw, ch = font.size("M")
COLS, ROWS = W // cw, H // ch

RAMP_ARR = np.array(list(RAMP))
LETTERS = np.array([c for c in MESSAGE if c != " "])
MSG_GRID = np.array([[MESSAGE[(r * COLS + c) % len(MESSAGE)] for c in range(COLS)]
                     for r in range(ROWS)])
LIGHT_CH = np.array(["o", "*"])
SNOW_CH = np.array([["'", "."], ["'", "."], ["'", "."], ["*", "*"]])
rng = np.random.default_rng(11)
SETTLE = 0.12 + rng.random((ROWS, COLS)) * 0.5


def ss(a, b, x):
    k = np.clip((x - a) / (b - a), 0.0, 1.0)
    return k * k * (3 - 2 * k)


def back(x):
    x = min(max(x, 0.0), 1.0) - 1
    return 1 + 2.9 * x ** 3 + 1.9 * x ** 2


def normals(p):
    n = np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1))
    return (n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9)).reshape(-1, 3)


def sphere(nu, nv):
    a = np.linspace(0.15, math.pi - 0.15, nu)[:, None]
    b = np.linspace(0, 2 * math.pi, nv, endpoint=False)[None, :]
    s = np.stack(np.broadcast_arrays(np.sin(a) * np.cos(b), np.cos(a), np.sin(a) * np.sin(b)), -1)
    return s.reshape(-1, 3)


# apex y, rim y, rim radius, branches
TIERS = [(0.02, -1.02, 0.98, 16), (0.34, -0.62, 0.80, 14), (0.60, -0.24, 0.62, 12),
         (0.83, 0.14, 0.44, 10), (1.02, 0.50, 0.26, 8)]
TIER_T0 = [GROW + 0.25 + 0.42 * i for i in range(len(TIERS))]
TU = 44
GSTOPS = np.array([[0.02, 0.16, 0.07], [0.05, 0.36, 0.13], [0.12, 0.62, 0.24], [0.40, 0.86, 0.42]])


def tier_open(i, t):
    return float(ss(TIER_T0[i], TIER_T0[i] + 1.1, t))


def tier_surface(i, u, v, op):
    ya, yr, R, nb = TIERS[i]
    scallop = 0.84 + 0.16 * np.abs(np.cos(v * nb / 2))
    r = R * u * scallop * (0.10 + 0.90 * op)
    y = ya + (yr - ya) * u * (0.45 + 0.55 * op) + 0.03 * u * u * np.cos(v * nb) - 0.16 * u ** 4 * op
    a = v + (1 - op) * 1.6 * (1 if i % 2 else -1)
    return np.stack(np.broadcast_arrays(r * np.cos(a), y, r * np.sin(a)), -1), a


TG = []
for i, (ya, yr, R, nb) in enumerate(TIERS):
    tv = int(90 + 230 * R)
    u = np.linspace(0.02, 1, TU)[:, None]
    v = np.linspace(0, 2 * math.pi, tv, endpoint=False)[None, :]
    cu = u * np.ones_like(v)
    ridge = np.cos(v * nb) * np.ones_like(u)
    s = np.clip(cu * 1.1, 0, 1) * (len(GSTOPS) - 1)
    k = np.minimum(s.astype(int), len(GSTOPS) - 2)
    f = (s - k)[..., None]
    col = GSTOPS[k] * (1 - f) + GSTOPS[k + 1] * f
    col = col * (0.72 + 0.14 * (ridge + 1))[..., None] * (0.88 + 0.12 * np.sin(v * nb * 3 + u * 23) * np.cos(u * 41 - v * nb * 1.5))[..., None]
    frost = (ss(0.80, 0.95, cu) * ss(0.45, 0.8, ridge) * 0.6)[..., None]
    col = col * (1 - frost) + np.array([0.85, 0.93, 1.0]) * frost
    n = cu.size
    TG.append(dict(u=u, v=v, cu=cu.reshape(-1), col=col.reshape(-1, 3),
                   ao=(0.12 + 0.88 * cu ** 1.3).reshape(-1),
                   pid=rng.integers(0, 10_000, n), jit=rng.normal(size=(n, 3))))

TRU, TRV = 24, 60
ty = np.linspace(-1.27, -0.85, TRU)[:, None]
ta = np.linspace(0, 2 * math.pi, TRV, endpoint=False)[None, :]
TRUNK = np.stack(np.broadcast_arrays(0.11 * np.cos(ta), ty, 0.11 * np.sin(ta)), -1)
TRUNK_N = np.stack(np.broadcast_arrays(np.cos(ta), 0 * ty, np.sin(ta)), -1).reshape(-1, 3)
TRUNK_COL = (np.array([0.50, 0.28, 0.12]) * (0.6 + 0.4 * np.abs(np.sin(ta * 9 + ty * 4)))[..., None]
             * np.ones((TRU, TRV, 1))).reshape(-1, 3)
NTR = TRU * TRV
TR_PID, TR_JIT = rng.integers(0, 10_000, NTR), rng.normal(size=(NTR, 3))

NGR = 5000
gr = 0.95 * np.sqrt(rng.random(NGR)) ** 0.8
ga = rng.random(NGR) * 2 * math.pi
GROUND = np.stack([gr * np.cos(ga), -1.27 + 0.015 * rng.normal(size=NGR), gr * np.sin(ga)], -1)
GROUND_N = np.tile([0.0, 1.0, 0.0], (NGR, 1))
GROUND_COL = (np.array([0.62, 0.72, 0.92]) * (0.45 + 0.55 * np.clip((gr - 0.12) / 0.6, 0, 1))[:, None]
              * (0.8 + 0.2 * rng.random(NGR))[:, None])
G_PID, G_JIT = rng.integers(0, 10_000, NGR), rng.normal(size=(NGR, 3))

OPAL = np.array([[0.95, 0.08, 0.12], [1.0, 0.70, 0.18], [0.15, 0.40, 1.0], [0.85, 0.88, 0.95],
                 [0.80, 0.15, 0.75]])
NO = 30
O_TIER = rng.choice(len(TIERS), NO, p=np.array([t[2] for t in TIERS]) / sum(t[2] for t in TIERS))
O_U = rng.uniform(0.62, 0.92, NO)
O_V = rng.random(NO) * 2 * math.pi
O_RAD = (0.045 + 0.015 * rng.random(NO)) * (0.65 + 0.35 * np.array([TIERS[k][2] for k in O_TIER]))
O_POP = np.maximum(ORN + 0.8 * rng.random(NO), np.array([TIER_T0[k] + 0.9 for k in O_TIER]))
O_COL = OPAL[rng.integers(0, len(OPAL), NO)]
OSPH = sphere(12, 18)
NOP = len(OSPH)
O_PID, O_JIT = rng.integers(0, 10_000, NO * NOP), rng.normal(size=(NO * NOP, 3))

LPAL = np.array([[1.0, 0.78, 0.30], [1.0, 0.18, 0.12], [0.25, 1.0, 0.45], [0.35, 0.60, 1.0],
                 [1.0, 0.35, 0.85]])
L_TIER, L_U, L_V = [], [], []
for i, (ya, yr, R, nb) in enumerate(TIERS):
    nl = int(round(26 * R))
    s = np.linspace(0, 1, nl, endpoint=False)
    L_TIER += [i] * nl
    L_U += list(0.95 - 0.45 * s)
    L_V += list(1.3 * i + s * 2 * math.pi * 1.15)
L_TIER, L_U, L_V = np.array(L_TIER), np.array(L_U), np.array(L_V)
NL = len(L_TIER)
L_ON = LIGHTS_ON + 1.1 * np.arange(NL) / NL
L_COL = LPAL[np.arange(NL) % len(LPAL)]
LSPH = sphere(5, 7)
NLP = len(LSPH)
L_PID, L_JIT = rng.integers(0, 10_000, NL * NLP), rng.normal(size=(NL * NLP, 3))

SNU, SNV = 26, 260
sth = np.linspace(0, 2 * math.pi, SNV)
tri = np.abs((sth * 5 / (2 * math.pi)) % 1 - 0.5) * 2
srr = 0.42 + 0.58 * tri
sru = np.linspace(0, 1, SNU)[:, None]
STAR_F = [np.stack(np.broadcast_arrays(sru * srr * np.sin(sth), sru * srr * np.cos(sth),
                                       sd * 0.32 * (1 - sru)), -1) for sd in (-1, 1)]
STAR_P = np.concatenate([p.reshape(-1, 3) for p in STAR_F])
STAR_N = np.concatenate([normals(p) for p in STAR_F])
NST = len(STAR_P)
STAR_COL = np.array([1.0, 0.80, 0.28]) * (0.75 + 0.25 * (np.ones((2, SNU, SNV)) * tri)).reshape(-1)[:, None]
ST_PID, ST_JIT = rng.integers(0, 10_000, NST), rng.normal(size=(NST, 3))

NSN = 900
SN_X = rng.uniform(-2.2, 2.2, NSN)
SN_Z = rng.uniform(-1.6, 1.4, NSN)
SN_Y0 = rng.uniform(0, 3.4, NSN)
SN_SPD = rng.uniform(0.22, 0.42, NSN)
SN_PH = rng.random(NSN) * 2 * math.pi
SN_PID = rng.integers(0, 10_000, NSN)
SN_COL = np.array([0.75, 0.85, 1.0]) * (0.35 + 0.25 * rng.random(NSN))[:, None]


def rot(yaw, pitch, roll):
    c, s = math.cos(yaw), math.sin(yaw)
    Ry = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    c, s = math.cos(pitch), math.sin(pitch)
    Rx = np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
    c, s = math.cos(roll), math.sin(roll)
    Rz = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    return Rz @ Rx @ Ry


LIGHT_N = LIGHT / np.linalg.norm(LIGHT)
VIEW = np.array([0.0, 0.0, 1.0])
HALF = (LIGHT_N + VIEW) / np.linalg.norm(LIGHT_N + VIEW)
WIND = np.array([0.9, 0.5, 0.35])


def scene(t):
    parts = []
    R = rot(-0.5 + 0.55 * t, PITCH, 0)

    def add(local, nrm, col, ao, pid, jit, fade=1.0, glow=0.0, kind=0):
        n = len(local)
        pos = local @ R.T
        tau = np.maximum(0.0, t - (BLOW + 0.55 * np.clip((1.3 - local[:, 1]) / 2.6, 0, 1)))
        brk = np.maximum(0.0, tau - 0.1)
        pos = pos + WIND * (tau ** 2)[:, None] * 1.4 + jit * (brk ** 1.4 * 0.5)[:, None]
        keep = (brk == 0) | (pid % 4 == 0)
        fade = np.clip(1 - tau / 0.95, 0, 1) * keep * fade
        parts.append((pos, nrm @ R.T, col, np.broadcast_to(ao, n), fade, brk > 0, pid,
                      np.broadcast_to(glow, n), np.full(n, kind)))

    if t > GROW - 0.4:
        add(GROUND, GROUND_N, GROUND_COL, 0.55, G_PID, G_JIT,
            fade=(gr < 1.0 * float(ss(GROW - 0.4, GROW + 0.5, t))) * (1 - ss(0.6, 0.95, gr)), kind=3)
    if t > GROW:
        h = float(ss(GROW, GROW + 0.5, t))
        p = TRUNK.copy()
        p[..., 1] = -1.27 + (p[..., 1] + 1.27) * h
        add(p.reshape(-1, 3), TRUNK_N, TRUNK_COL, 0.7, TR_PID, TR_JIT)

    ops = [tier_open(i, t) for i in range(len(TIERS))]
    for i, g in enumerate(TG):
        if t > TIER_T0[i]:
            if ops[i] < 1 or "open" not in g:
                p, _ = tier_surface(i, g["u"], g["v"], ops[i])
                fade = np.clip((0.08 + 1.05 * ops[i] - g["cu"]) / 0.08, 0, 1)
                built = (p.reshape(-1, 3), normals(p), fade)
                if ops[i] < 1:
                    g.pop("open", None)
                    add(*built[:2], g["col"], g["ao"], g["pid"], g["jit"], fade=built[2])
                    continue
                g["open"] = built
            p, n, fade = g["open"]
            add(p, n, g["col"], g["ao"], g["pid"], g["jit"], fade=fade)

    on = t > O_POP
    if on.any():
        P, C, G = [], [], []
        for k in np.nonzero(on)[0]:
            c, a = tier_surface(O_TIER[k], O_U[k], O_V[k], ops[O_TIER[k]])
            out = np.array([math.cos(a), 0.0, math.sin(a)])
            centre = c + out * 0.03 - np.array([0, O_RAD[k] * 0.5, 0])
            P.append(centre + OSPH * O_RAD[k] * back((t - O_POP[k]) / 0.45))
            C.append(np.tile(O_COL[k], (NOP, 1)))
            G.append(np.full(NOP, 0.7 * math.exp(-((t - O_POP[k] - 0.1) / 0.15) ** 2)))
        idx = np.concatenate([np.arange(k * NOP, (k + 1) * NOP) for k in np.nonzero(on)[0]])
        add(np.concatenate(P), np.tile(OSPH, (len(P), 1)), np.concatenate(C), 1.0,
            O_PID[idx], O_JIT[idx], glow=np.concatenate(G))

    if t > LIGHTS_ON:
        P, C, G = [], [], []
        for k in range(NL):
            c, a = tier_surface(L_TIER[k], L_U[k], L_V[k], ops[L_TIER[k]])
            out = np.array([math.cos(a), 0.35, math.sin(a)])
            P.append(c + out * 0.04 + LSPH * 0.03)
            lit = float(ss(L_ON[k], L_ON[k] + 0.12, t))
            tw = 0.45 + 0.55 * (0.5 + 0.5 * math.sin(t * 4.5 - k * 0.7))
            b = lit * tw + 1.2 * math.exp(-((t - L_ON[k] - 0.08) / 0.1) ** 2)
            C.append(np.tile(L_COL[k] * (0.15 + 1.1 * b), (NLP, 1)))
            G.append(np.full(NLP, 0.9 * b))
        add(np.concatenate(P), np.tile([0.0, 0.0, 1.0], (NL * NLP, 1)), np.concatenate(C), 1.0,
            L_PID, L_JIT, glow=np.concatenate(G), kind=1)

    if t > STAR:
        e = (t - STAR) / 0.6
        size = 0.17 * back(e)
        spin = (1 - float(ss(STAR, STAR + 1.0, t))) * 7.0
        Rl = R.T @ rot(0.35 * math.sin(t * 0.8) + spin, 0, 0)
        drop = 0.45 * (1 - float(ss(STAR, STAR + 0.6, t)))
        p = STAR_P * size @ Rl.T + np.array([0, 1.14 + drop, 0])
        glow = 0.45 + 0.15 * math.sin(t * 3) + 1.2 * math.exp(-((t - STAR - 0.55) / 0.18) ** 2)
        add(p, STAR_N @ Rl.T, STAR_COL, 1.0, ST_PID, ST_JIT, glow=glow)

    if 0.6 < t < 9.8:
        y = 1.75 - (SN_Y0 + t * SN_SPD) % 3.4
        x = SN_X + 0.06 * np.sin(t * 1.3 + SN_PH)
        fade = float(ss(0.6, 1.6, t) * (1 - ss(9.2, 9.8, t)))
        parts.append((np.stack([x, y, SN_Z], -1), np.tile([0.0, 0.0, 1.0], (NSN, 1)), SN_COL,
                      np.ones(NSN), np.full(NSN, fade), np.zeros(NSN, bool), SN_PID,
                      np.zeros(NSN), np.full(NSN, 2)))
    return parts


def rasterize(t):
    parts = scene(t)
    if not parts:
        return None
    pos, nrm, col, ao, fade, flying, pid, glow, kind = [np.concatenate(x) for x in zip(*parts)]
    depth = pos[:, 2]
    nd = nrm[:, 2]
    nrm = np.where((nd < 0)[:, None], -nrm, nrm)
    nd = np.abs(nd)
    diff = np.maximum(nrm @ LIGHT_N, 0)
    spec = np.maximum(nrm @ HALF, 0) ** 22 * (kind == 0)
    lum = (0.25 + 0.95 * diff + 0.3 * (1 - nd) ** 2) * (0.25 + 0.75 * ao) + 0.6 * glow
    dof = 0.55 + 0.45 * np.clip((depth + 0.8) / 1.6, 0, 1)
    sheen = (0.55 * spec * np.clip(ao, 0, 1))[:, None]
    rgb = (col * lum[:, None] * 1.15 + sheen + 0.25 * glow[:, None]) * (dof * fade)[:, None]
    lumt = np.clip((lum * (0.35 + 0.65 * col.max(1)) + 0.45 * spec * ao) * dof * fade, 0, 1)

    near = depth < CAM - 0.12
    k = CAM / np.maximum(CAM - depth, 0.1)
    c = np.floor((W / 2 + pos[:, 0] * k * SCALE) / cw).astype(int)
    ry = (CY - pos[:, 1] * k * SCALE) / ch
    r = np.floor(ry).astype(int)
    ok = near & (c >= 0) & (c < COLS) & (r >= 0) & (r < ROWS) & (fade > 0)
    idx = np.nonzero(ok)[0]
    ids = r[idx] * COLS + c[idx]
    order = np.argsort(-depth[idx], kind="stable")
    uid, first = np.unique(ids[order], return_index=True)
    win = idx[order[first]]

    n = ROWS * COLS
    Lg, Cg, Dg = np.zeros(n), np.zeros((n, 3)), np.full(n, -3.0)
    Fg, Pg, Kg, Yg = np.zeros(n, bool), np.zeros(n, int), np.zeros(n, int), np.zeros(n, int)
    Lg[uid], Cg[uid], Dg[uid] = lumt[win], rgb[win], depth[win]
    Fg[uid], Pg[uid], Kg[uid], Yg[uid] = flying[win], pid[win], kind[win], (ry[win] % 1 >= 0.5)
    sh = (ROWS, COLS)
    return (Lg.reshape(sh), Cg.reshape(sh + (3,)), Dg.reshape(sh), Fg.reshape(sh), Pg.reshape(sh),
            Kg.reshape(sh), Yg.reshape(sh))


def edge_chars(filled, D):
    F = np.where(filled, D, -3.0)
    Fp = np.pad(F, 1, constant_values=-3.0)
    nbs = [Fp[1:-1, 2:], Fp[1:-1, :-2], Fp[2:, 1:-1], Fp[:-2, 1:-1]]
    jump = np.max([np.abs(F - nb) for nb in nbs], axis=0)
    edge = filled & (jump > 0.28) & ((jump > 1.8) | (F >= np.max(nbs, axis=0)))
    gx = (Fp[1:-1, 2:] - Fp[1:-1, :-2]) / cw
    gy = (Fp[2:, 1:-1] - Fp[:-2, 1:-1]) / ch
    a = np.degrees(np.arctan2(-gx, -gy)) % 180
    ech = np.select([(a < 22.5) | (a >= 157.5), a < 67.5, a < 112.5], ["-", "/", "|"], "\\")
    return edge, ech


def text_layer(t, gen):
    row = int(CY / ch)
    out = []
    blink = (t * 2.2) % 1 < 0.55
    c0 = COLS // 2 - len(TYPED) // 2
    if t < 0.3:
        if blink:
            out.append(("_", COLS // 2, row, (220, 255, 225)))
    elif t < 0.9:
        n = int((t - 0.3) / 0.5 * len(TYPED)) + 1
        for i, c in enumerate(TYPED[:n] + "_"):
            out.append((c, c0 + i, row, (220, 255, 225)))
    elif t < 1.3:
        f = 1 - (t - 0.9) / 0.4
        for i, c in enumerate(TYPED):
            if gen.random() < 0.6:
                c = GLITCH[gen.integers(len(GLITCH))]
            if gen.random() < f:
                v = int(255 * f)
                out.append((c, c0 + i, row, (int(v * 0.55), v, int(v * 0.65))))
    elif t > 9.4 and blink:
        out.append(("_", COLS // 2, row, (220, 255, 225)))
    return out


glyph_cache = {}


def glyph(c, rgb):
    key = (c, rgb)
    s = glyph_cache.get(key)
    if s is None:
        s = glyph_cache[key] = font.render(c, True, rgb)
    return s


def main():
    gen = np.random.default_rng(5)
    first_on = np.full((ROWS, COLS), np.inf)
    start = time.perf_counter()
    frame, last_t = 0, 0.0
    clock = pygame.time.Clock()
    while True:
        for e in pygame.event.get():
            if e.type == pygame.QUIT or (e.type == pygame.KEYDOWN and e.key == pygame.K_ESCAPE):
                pygame.quit()
                return
            if e.type == pygame.KEYDOWN and e.key == pygame.K_SPACE:
                start = time.perf_counter()
        t = frame / FPS_RECORD if RECORD else (time.perf_counter() - start) % DURATION
        if t < last_t:
            first_on[:] = np.inf
        last_t = t

        screen.fill(BG)
        blits = []
        res = rasterize(t)
        if res is not None:
            Lg, Cg, Dg, Fg, Pg, Kg, Yg = res
            filled = Lg > 0.03
            edge, ech = edge_chars(filled & ((Kg == 0) | (Kg == 1)), Dg)
            edge &= ~Fg & (Kg == 0)
            chars = RAMP_ARR[np.clip((Lg * (len(RAMP) - 1)).astype(int), 0, len(RAMP) - 1)]
            chars = np.where(Lg > 0.86, MSG_GRID, chars)
            chars = np.where(edge, ech, chars)
            chars = np.where(Fg, LETTERS[Pg % len(LETTERS)], chars)
            chars = np.where((Kg == 1) & ~Fg, LIGHT_CH[(Lg > 0.5).astype(int)], chars)
            chars = np.where(Kg == 2, SNOW_CH[Pg % len(SNOW_CH), Yg], chars)
            colr = np.where(edge[..., None], Cg * 1.25 + np.array([0.06, 0.14, 0.08]), Cg)
            if t < STAR + 0.6:
                first_on[filled & np.isinf(first_on)] = t
                first_on[~filled] = np.inf
                glitching = filled & ~Fg & (Kg != 2) & ((t - first_on) < SETTLE)
                colr = np.where(glitching[..., None], colr * 0.5 + 0.45, colr)
            else:
                glitching = np.zeros_like(filled)
            colr = (np.clip(colr, 0, 1) * 255 // 10 * 10).astype(int)
            for rr, cc in zip(*(a.tolist() for a in np.nonzero(filled))):
                c = GLITCH[gen.integers(len(GLITCH))] if glitching[rr, cc] else str(chars[rr, cc])
                rgb = tuple(colr[rr, cc].tolist())
                if c == " " or rgb == (0, 0, 0):
                    continue
                blits.append((glyph(c, rgb), (cc * cw, rr * ch)))
        for c, cc, rr, rgb in text_layer(t, gen):
            blits.append((glyph(c, rgb), (cc * cw, rr * ch)))
        screen.blits(blits, doreturn=False)

        for div in (5, 18):
            small = pygame.transform.smoothscale(screen, (W // div, H // div))
            screen.blit(pygame.transform.smoothscale(small, (W, H)), (0, 0),
                        special_flags=pygame.BLEND_ADD)
        pygame.display.flip()

        if RECORD:
            pygame.image.save(screen, f"{OUT_DIR}/f_{frame:04d}.png")
            if frame + 1 >= int(DURATION * FPS_RECORD):
                pygame.quit()
                return
        else:
            clock.tick(60)
        frame += 1


if __name__ == "__main__":
    main()
