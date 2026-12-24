"""Kulisse als Pixelkunst: Gebäude, Natur, Requisiten, Fahrzeuge -> bilder/bauten.webp + bilder/bauten.json.

    python kunst/bauten.py                      alles zeichnen und Atlas packen (wenige Sekunden)
    python kunst/bauten.py --bogen aus.png 4 haus_a villa    Kontaktbogen, vergrößert, ohne Atlas

Raster: 1 Feld = 24x24 Kunstpixel. Farben nur aus palette.json, als Kürzel: Buchstabe der Reihe + Stufe,
z. B. 'h3' = holz[3]. x nach rechts, y nach unten. Licht von links oben.
Jeder Sprite ist eine Funktion mit @sprite(felder_breit, felder_tief), die eine Leinwand `B` zurückgibt;
B.ax/B.ay ist der Anker (Bodenmitte der Vorderkante).
"""
import json
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image

WURZEL = Path(__file__).resolve().parent.parent
PALETTE = json.loads((WURZEL / "kunst" / "palette.json").read_text())
KUERZEL = {"u": "umriss", "a": "asphalt", "b": "beton", "e": "erde", "g": "gras", "l": "laub", "h": "holz", "s": "schindel",
           "z": "ziegel", "w": "wand", "m": "wasser", "k": "haut", "t": "stoff", "x": "licht"}
F = {k + str(i): tuple(int(c[j:j + 2], 16) for j in (1, 3, 5)) for k, r in KUERZEL.items() for i, c in enumerate(PALETTE[r])}
RAND = {}   # Farbe -> Umrissfarbe (dunkelste Stufe des Materials)
for _k, _c in F.items():
    RAND.setdefault(_c, F[{"l": "l0", "g": "l0", "h": "h0", "z": "u1", "e": "h0", "m": "m0", "s": "s0", "a": "u1", "k": "k0"}.get(_k[0], "u1")])
SCHATTEN = (*F["u0"], 89)
R = random.Random(1)
SPRITES = {}

# Wandfarben als [hell, mittel, dunkel, tief]
CREME, SALBEI, BLAU, ROSA, OCKER = ("w0", "w1", "b1", "b0"), ("w2", "w3", "g1", "g0"), ("w4", "w5", "t3", "u1"), ("w6", "w7", "h2", "h1"), ("w8", "h3", "h2", "h1")
WEISS, BETON, HOLZ, DUNKEL, ZIEGEL = ("t0", "t1", "t2", "u2"), ("b3", "b2", "b1", "b0"), ("h4", "h3", "h2", "h1"), ("h2", "h1", "h0", "u0"), ("z2", "z1", "z0", "u1")
STAHL, GRAU, BRAUN = ("t1", "a3", "a2", "a1"), ("s3", "s2", "s1", "s0"), ("e1", "s5", "s4", "h0")
GRUEN, TUERKIS, ROT, MARINE = ("g3", "t9", "l1", "l0"), ("m4", "m3", "m2", "m1"), ("t8", "t7", "t6", "u1"), ("t5", "t4", "t3", "u0")


def sprite(b, t, **extra):
    def merken(f):
        SPRITES[f.__name__] = (f, (b, t), extra)
        return f
    return merken


def bresenham(x0, y0, x1, y1):
    x0, y0, x1, y1 = map(round, (x0, y0, x1, y1))
    dx, dy, sx, sy = abs(x1 - x0), -abs(y1 - y0), 1 if x0 < x1 else -1, 1 if y0 < y1 else -1
    f = dx + dy
    while True:
        yield x0, y0
        if (x0, y0) == (x1, y1):
            return
        e = 2 * f
        if e >= dy:
            f += dy
            x0 += sx
        if e <= dx:
            f += dx
            y0 += sy


class B:
    """Leinwand. `da` = deckende Pixel, `sch` = Schattenfläche (liegt immer unter allem)."""

    def __init__(self, w, h, ax=None, ay=None):
        self.w, self.h = w, h
        self.c = np.zeros((h, w, 3), np.uint8)
        self.da = np.zeros((h, w), bool)
        self.sch = np.zeros((h, w), bool)
        self.lc, self.lm = np.zeros((h, w, 3), np.uint8), np.zeros((h, w), bool)    # Nachtlicht: was nur nachts leuchtet
        self.ax, self.ay = w // 2 if ax is None else ax, h if ay is None else ay

    # -- Grundformen
    def p(self, x, y, f):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.c[y, x], self.da[y, x], self.lm[y, x] = F[f], True, False

    def r(self, x, y, w, h, f):
        x0, y0, x1, y1 = max(0, x), max(0, y), min(self.w, x + w), min(self.h, y + h)
        if x1 > x0 and y1 > y0:
            self.c[y0:y1, x0:x1], self.da[y0:y1, x0:x1], self.lm[y0:y1, x0:x1] = F[f], True, False

    def l(self, x0, y0, x1, y1, f, d=1):
        for x, y in bresenham(x0, y0, x1, y1):
            self.r(x, y, d, d, f)

    def maske(self, m, f):
        self.c[m], self.da[m], self.lm[m] = F[f], True, False

    def aus(self, q, m):
        """Übernimmt die Pixel der Maske m aus der gleich großen Leinwand q."""
        self.c[m], self.lc[m], self.lm[m] = q.c[m], q.lc[m], q.lm[m]
        self.da |= m

    def leucht(self, x, y, w, h):
        """Fenster, das nachts leuchtet: Glas wird gelb, Vorhänge schimmern, Rahmen bleiben dunkel."""
        for yy in range(max(0, y), min(self.h, y + h)):
            for xx in range(max(0, x), min(self.w, x + w)):
                f = NACHT.get(tuple(int(v) for v in self.c[yy, xx]))
                if f and self.da[yy, xx]:
                    self.lc[yy, xx], self.lm[yy, xx] = F[f], True

    def vieleck(self, punkte):
        """Maske eines gefüllten Vielecks (Pixelmitten)."""
        yy, xx = np.mgrid[0:self.h, 0:self.w]
        m = np.zeros((self.h, self.w), bool)
        n = len(punkte)
        for i in range(n):
            (x0, y0), (x1, y1) = punkte[i], punkte[(i + 1) % n]
            if y0 != y1:
                m ^= ((y0 <= yy) != (y1 <= yy)) & (xx < (x1 - x0) * (yy - y0) / (y1 - y0) + x0)
        return m

    def poly(self, punkte, f):
        self.maske(self.vieleck(punkte), f)

    def ellipse(self, cx, cy, rx, ry):
        yy, xx = np.mgrid[0:self.h, 0:self.w]
        return ((xx - cx) / (rx + .01)) ** 2 + ((yy - cy) / (ry + .01)) ** 2 <= 1

    def e(self, cx, cy, rx, ry, f):
        self.maske(self.ellipse(cx, cy, rx, ry), f)

    def rahmen(self, x, y, w, h, f):
        self.r(x, y, w, 1, f)
        self.r(x, y + h - 1, w, 1, f)
        self.r(x, y, 1, h, f)
        self.r(x + w - 1, y, 1, h, f)

    def karte(self, x, y, zeilen, farben, spiegel=False):
        """Handgesetzte Pixel: zeilen als Text, farben = {Zeichen: Kürzel}; Leer/Punkt bleibt frei."""
        z = zeilen.strip("\n").split("\n") if isinstance(zeilen, str) else zeilen
        for j, s in enumerate(z):
            s = s[::-1] if spiegel else s
            for i, k in enumerate(s):
                if k not in " .":
                    self.p(x + i, y + j, farben[k])

    # -- Zusammensetzen
    def umriss(self, farbe=None):
        """1 px Umriss außen, in der dunkelsten Stufe des angrenzenden Materials."""
        da, c = self.da.copy(), self.c.copy()
        for y, x in zip(*np.nonzero(~da)):
            for dx, dy in ((0, 1), (1, 0), (-1, 0), (0, -1)):
                u, v = x + dx, y + dy
                if 0 <= u < self.w and 0 <= v < self.h and da[v, u]:
                    self.c[y, x] = F[farbe] if farbe else RAND[tuple(int(q) for q in c[v, u])]
                    self.da[y, x] = True
                    break
        return self

    def drauf(self, b, x=0, y=0):
        """Setzt Leinwand b mit linker oberer Ecke bei x, y ein."""
        x0, y0, x1, y1 = max(0, x), max(0, y), min(self.w, x + b.w), min(self.h, y + b.h)
        if x1 <= x0 or y1 <= y0:
            return self
        q = np.s_[y0 - y:y1 - y, x0 - x:x1 - x]
        z = np.s_[y0:y1, x0:x1]
        self.c[z][b.da[q]] = b.c[q][b.da[q]]
        self.lc[z][b.da[q]] = b.lc[q][b.da[q]]
        self.lm[z] = np.where(b.da[q], b.lm[q], self.lm[z])
        self.da[z] |= b.da[q]
        self.sch[z] |= b.sch[q]
        return self

    def stell(self, b, x, y):
        """Setzt b mit seinem Anker auf x, y."""
        return self.drauf(b, x - b.ax, y - b.ay)

    def gespiegelt(self):
        b = B(self.w, self.h, self.w - 1 - self.ax, self.ay)
        b.c, b.da, b.sch, b.lc, b.lm = (q[:, ::-1].copy() for q in (self.c, self.da, self.sch, self.lc, self.lm))
        return b

    def dunkler(self, m, stufen=None):
        """Harter Schatten auf Material: jede Farbe in der Maske eine Stufe dunkler."""
        for y, x in zip(*np.nonzero(m & self.da)):
            f = tuple(int(q) for q in self.c[y, x])
            self.c[y, x] = DUNKLER.get(f, f)

    def rm(self, x, y, w, h):
        m = np.zeros((self.h, self.w), bool)
        m[max(0, y):max(0, y + h), max(0, x):max(0, x + w)] = True
        return m

    def wurf(self, punkte):
        self.sch |= self.vieleck(punkte)

    def fuss(self, cx, cy, rx, ry):
        self.sch |= self.ellipse(cx, cy, rx, ry)

    def bild(self):
        a = np.zeros((self.h, self.w, 4), np.uint8)
        a[self.sch] = SCHATTEN
        a[self.da, :3] = self.c[self.da]
        a[self.da, 3] = 255
        return Image.fromarray(a, "RGBA")

    def nachtbild(self):
        """Nur die leuchtenden Pixel: Farben der Reihe `licht` und alles aus leucht()."""
        a = np.zeros((self.h, self.w, 4), np.uint8)
        hell = np.zeros((self.h, self.w), bool)
        for i in range(6):
            hell |= (self.c == F[f"x{i}"]).all(-1)
        hell &= self.da
        a[hell, :3], a[hell, 3] = self.c[hell], 255
        lm = self.lm & self.da
        a[lm, :3], a[lm, 3] = self.lc[lm], 255
        return Image.fromarray(a, "RGBA")


NACHT = {F[a]: b for a, b in {"m0": "x1", "m1": "x1", "m2": "x0", "u0": "x2", "w0": "x0", "w1": "x1", "b1": "x2", "b0": "x2", "t13": "x2", "h3": "x2",
                              "t10": "x1", "g2": "x2", "g1": "x2", "t12": "x3", "t11": "x3"}.items()}
DUNKLER = {}
for _r in (CREME, SALBEI, BLAU, ROSA, OCKER, WEISS, BETON, HOLZ, DUNKEL, ZIEGEL, STAHL, GRAU, BRAUN, TUERKIS, ROT, MARINE, ("z4", "z3"), ("g5", "g4", "g3", "g2", "g1", "g0"),
           ("l4", "l3", "l2", "l1", "l0"), ("e4", "e3", "e2", "e1", "e0", "h0"), ("m1", "m0"), ("a3", "a2", "a1", "a0", "u0"), ("k5", "k4", "k3", "k2", "k1", "k0"),
           ("t13", "h3"), ("t12", "t11", "u1"), ("t10", "t9", "l0"), ("u2", "u1", "u0"), ("x0", "x1", "x2", "z2"), ("x3", "t7"), ("x4", "t12"), ("x5", "m2")):
    for _a, _b in zip(_r, _r[1:]):
        DUNKLER.setdefault(F[_a], F[_b])


# ---------------------------------------------------------------- Flächen mit Struktur


def schindeln(b, x, y, w, h, ramp=GRAU, reihe=4, breite=7, flick=1, maske=None):
    """Schindelreihen: helle Oberkante gibt es nicht, dafür dunkle Unterkante, versetzte Fugen, einzelne abweichende Schindeln."""
    hell, mitte, dunkel, tief = ramp
    q = B(b.w, b.h)
    for j, yy in enumerate(range(y + h - reihe, y - reihe, -reihe)):
        q.r(x, yy, w, reihe, mitte)
        q.r(x, yy + reihe - 1, w, 1, dunkel)
        xx = x - (j * 5 + R.randrange(2)) % breite
        while xx < x + w:
            bb = breite + R.choice((-1, 0, 0, 1, 2))
            z = R.random()
            if z < .12:
                q.r(max(x, xx + 1), yy, bb - 1, reihe - 1, hell)
            if R.random() < .75:
                q.r(xx, yy + 1, 1, reihe - 1, dunkel)
            if z > .8:
                q.r(xx + 1, yy + reihe - 1, bb - 1, 1, tief)
            xx += bb
    for _ in range(flick):      # Flicken aus neueren, dunkleren Schindeln
        fx, fy = R.randrange(x + 4, max(x + 5, x + w - 20)), y + h - reihe * R.randrange(2, max(3, h // reihe))
        q.r(fx, fy, 13, reihe - 1, dunkel)
        q.r(fx + 5, fy + reihe, 12, reihe - 1, dunkel)
        for k in (0, 6, 12):
            q.r(fx + k, fy, 1, reihe, tief)
            q.r(fx + 4 + k, fy + reihe, 1, reihe, tief)
    m = q.da & q.rm(x, y, w, h)
    if maske is not None:
        m &= maske
    b.aus(q, m)


def bretter(b, x, y, w, h, ramp=CREME, reihe=4, maske=None):
    """Stülpschalung: helle Bretter, dunkle Unterkante, einzelne Stöße."""
    q = B(b.w, b.h)
    q.r(x, y, w, h, ramp[0])
    for j, yy in enumerate(range(y + reihe - 1, y + h, reihe)):
        q.r(x, yy, w, 1, ramp[1])
        if w > 20 and j % 2 == 0:
            q.r(x + R.randrange(4, w - 4), yy - reihe + 1, 1, reihe, ramp[1])
    m = q.da if maske is None else q.da & maske
    b.aus(q, m)


def putz(b, x, y, w, h, ramp=CREME, flecken=3):
    """Glatte Putzwand mit wenigen verwitterten Stellen (kleine, handgesetzte Formen)."""
    b.r(x, y, w, h, ramp[0])
    formen = ("##..\n.###", "###\n.#.", ".##.\n####\n..#.", "#\n#\n##")
    for _ in range(flecken):
        f = R.choice(formen)
        b.karte(R.randrange(x + 1, max(x + 2, x + w - 5)), R.randrange(y + h // 3, max(y + h // 3 + 1, y + h - 4)), f, {"#": ramp[1]})


def ziegelwand(b, x, y, w, h, ramp=ZIEGEL, reihe=3, breite=6):
    """Mauerwerk: Fugen in der dunklen Stufe, einzelne helle und dunkle Steine."""
    b.r(x, y, w, h, ramp[2])
    for j in range(math.ceil(h / reihe)):
        yy = y + j * reihe
        xx = x - (breite // 2 if j % 2 else 0)
        while xx < x + w:
            l, rr = max(x, xx), min(x + w, xx + breite - 1)
            if rr > l:
                z = R.random()
                b.r(l, yy, rr - l, min(reihe - 1, y + h - yy), ramp[0] if z < .13 else ramp[2] if z < .2 else ramp[1])
            xx += breite


def dielen(b, x, y, w, h, ramp=HOLZ, breite=5):
    """Senkrechte Bretter / Dielen."""
    for i, xx in enumerate(range(x, x + w, breite)):
        ww = min(breite, x + w - xx)
        b.r(xx, y, ww, h, ramp[1] if (i * 7) % 5 else ramp[0])
        b.r(xx + ww - 1, y, 1, h, ramp[2])


# ---------------------------------------------------------------- Laub

BUESCHEL = (".##.\n####\n.##.", ".#.\n###\n##.", "##..\n####\n.##.", ".##\n###\n.#.")
LAUB, OLIV, KIEFER, STAUB = ("l0", "l1", "l2", "l3", "l4"), ("l0", "g1", "g2", "g3", "g4"), ("l0", "l0", "l1", "l2", "l3"), ("g0", "g1", "g2", "g3", "g4")


GROSS = (".###.\n#####\n.####\n..##.", "..##.\n.####\n#####\n.###.", ".##..\n#####\n####.\n.#...", "..#..\n.####\n#####\n.##.#")


def stempeln(b, m, f, dicht=3):
    """Füllt die Maske mit kleinen Blattbüscheln, so entstehen gezackte Laubränder."""
    ys, xs = np.nonzero(m)
    if not len(ys):
        return
    for j, y in enumerate(range(ys.min(), ys.max() + 1, dicht - 1)):
        for x in range(xs.min() + (j % 2) * (dicht // 2 + 1), xs.max() + 1, dicht):
            xx, yy = x + R.choice((0, 0, 1)), y + R.choice((0, 0, 1))
            if 0 <= yy < b.h and 0 <= xx < b.w and m[yy, xx]:
                b.karte(xx - dicht // 2, yy - dicht // 2, R.choice(GROSS if dicht > 3 else BUESCHEL), {"#": f})
    b.maske(m, f)


ROSETTEN = {3: ("..#.#..\n.#####.\n#######\n#.###.#\n...#...", ".#..#..\n#####..\n######.\n.##.##.\n.#...#.", "..#..#.\n..#####\n.######\n.##.##.\n.#...#."),
            4: ("...#.#...\n.#######.\n#########\n#########\n##.###.##\n#...#...#", "..#..#...\n.######..\n#########\n########.\n.###.###.\n.#....#..",
                "...#..#..\n..######.\n#########\n.########\n.###.###.\n..#....#.")}


def laub(b, ballen, ramp=LAUB, dicht=3):
    """Krone aus Ballen [(x, y, rx, ry)]. Schuppig von hinten nach vorn gelegte Blattrosetten, je Ballen Licht links oben."""
    alle = np.zeros((b.h, b.w), bool)
    for x, y, rx, ry in ballen:
        alle |= b.ellipse(x, y, rx, ry)
    stempeln(b, alle, ramp[0], dicht)
    ys, xs = np.nonzero(alle)
    dx, dy = (6, 4) if dicht > 3 else (5, 3)
    hoch = max(1, ys.max() - ys.min())
    for j, y in enumerate(range(ys.min() + 1, ys.max(), dy)):
        reihe = list(range(xs.min() + (j % 2) * dx // 2, xs.max() + 1, dx))
        R.shuffle(reihe)
        for x in reihe:
            px, py = x + R.choice((-1, 0, 0, 1)), y + R.choice((0, 0, 1))
            if not (0 <= py < b.h and 0 <= px < b.w and alle[py, px]):
                continue
            # vorderster Ballen, in dem der Punkt liegt, bestimmt das Licht
            drin = [(q[1], (px - q[0]) / q[2], (py - q[1]) / q[3]) for q in ballen if ((px - q[0]) / q[2]) ** 2 + ((py - q[1]) / q[3]) ** 2 <= 1.1]
            _, nx, ny = max(drin, default=(0, 0, 0))
            hell = -.45 * nx - .85 * ny + .35 * (1 - 2 * (py - ys.min()) / hoch) + R.uniform(-.16, .16)
            stufe = 4 if hell > .85 else 3 if hell > .3 else 2 if hell > -.25 else 1
            form = R.choice(ROSETTEN[dicht])
            ox, oy = px - (4 if dicht > 3 else 3), py - 2
            b.karte(ox, oy + 1, form, {"#": ramp[max(0, stufe - 2)]})
            b.karte(ox, oy, form, {"#": ramp[stufe]})
            if stufe < 4 and stufe > 1:       # Lichtkante der Rosette
                b.karte(ox + 1, oy + 1, "##\n#" if dicht > 3 else "##", {"#": ramp[stufe + 1]})


def busch(b, x, y, w=16, h=11, ramp=LAUB, blueten=None):
    """Strauch mit Unterkante y, Mitte x."""
    q = B(w + 10, h + 8, (w + 10) // 2, h + 6)
    cx, u = q.ax, q.ay
    n = max(2, w // 7)
    ballen = [(cx, u - h * .6, w * .34, h * .4)]
    for i in range(n):
        ballen.append((cx - w / 2 + w * (i + .5) / n, u - h * .33, w / n * .72, h * .36))
    laub(q, ballen, ramp)
    q.r(0, u + 1, q.w, 9, ramp[0])
    q.da[u + 1:] = False
    if blueten:
        for i in range(max(3, w // 4)):
            fx, fy = cx - w // 2 + 2 + (i * 5) % max(1, w - 3), u - 3 - (i * 7) % max(1, h - 4)
            if q.da[fy, fx]:
                q.karte(fx, fy, "#.\n##", {"#": blueten[i % len(blueten)]})
    q.umriss("l0")
    b.sch |= b.ellipse(x + 3, y, w * .55 + .5, 3.5)
    b.stell(q, x, y)


def halme(b, x, y, n=1, ramp=("g2", "g3", "g4")):
    """Grasbüschel, handgesetzt."""
    for i in range(n):
        b.karte(x + i * 5, y - 4, R.choice(("#..o.\n#.#o.\n.##.#\n.###.", ".o..#\n.o.#.\n#.##.\n.##..", "..o..\n#.o.#\n##.#.\n.###.")), {"#": ramp[1], "o": ramp[2]})


AGAVE_K = """
......a......
..a...b...a..
..b..ab..ab..
a..b.ab.ab..a
.b.ab.b.b..b.
..bcab.bbabb.
.a.bcabbabc..
..bbccbbcbbb.
...bccccccb..
"""


def agave(b, x, y, farben=("w2", "w3", "g1")):
    q = B(15, 12, 7, 10)
    q.karte(1, 1, AGAVE_K, dict(zip("abc", farben)))
    q.umriss("l0")
    b.sch |= b.ellipse(x + 2, y, 7.5, 2.4)
    b.stell(q, x, y)


KAKTUS_K = """
......aab.........
.....aabbc...aab..
.....abbbc..abbbc.
.....abbbc..abbbc.
.aab..bbc...abbbc.
abbbc.abb.aab.bc..
abbbc.abbbabbbc...
abbbcaabbbbbbc....
.bbc.abbbbbbc.....
..bbbabbbbbc......
....bbbbbbbc......
.....abbbbc.......
......bbcc........
"""


def kaktus_feige(b, x, y):
    q = B(20, 16, 9, 14)
    q.karte(1, 1, KAKTUS_K, {"a": "g4", "b": "g3", "c": "g1"})
    for px, py in ((8, 4), (3, 7), (15, 5), (9, 10), (12, 8), (7, 9)):
        q.p(px, py, "g5")
    for px, py in ((7, 0), (15, 1), (3, 4)):
        q.karte(px, py, "##", {"#": "t7"})
    q.umriss("l0")
    b.sch |= b.ellipse(x + 2, y, 8.5, 2.4)
    b.stell(q, x, y)


# ---------------------------------------------------------------- Bauteile


def gaubendach(b, x, y, w, h, ramp, holz):
    """Schleppdach einer Gaube: eigenes Feld mit Ortgang, das sich vom Hauptdach absetzt."""
    b.r(x - 1, y - 1, w + 2, h + 4, ramp[3])
    schindeln(b, x, y, w, h, ramp, flick=0)
    b.r(x, y, w, 1, ramp[0])
    dachkante(b, x, y + h, w, holz)
    for xx in (x, x + w - 1):
        b.r(xx, y, 1, h, holz[0] if xx == x else holz[2])


def dachkante(b, x, y, w, ramp, h=3, sparren=None):
    """Traufbrett mit heller Oberkante; darunter Sparrenköpfe."""
    if sparren:
        for xx in range(x + 3, x + w - 3, sparren):
            b.r(xx, y + h, 2, 2, ramp[2])
    b.r(x, y, w, h, ramp[1])
    b.r(x, y, w, 1, ramp[0])
    b.r(x, y + h - 1, w, 1, ramp[2])


def fenster(b, x, y, w, h, rahmen=WEISS, vorhang=CREME, licht=False, gitter=False, sims=True, teil=True, nachts=None):
    """Schiebefenster, x/y = linke obere Ecke der Öffnung; Rahmen 1 px außen, Sturz und Sims."""
    b.r(x - 2, y - 2, w + 4, h + 3, rahmen[2])
    b.r(x - 1, y - 1, w + 2, h + 2, rahmen[0])
    b.r(x + w, y - 1, 1, h + 2, rahmen[1])
    b.r(x, y, w, h, "x1" if licht else "m0")
    if licht:
        b.r(x, y, w, 2, "x2")
        b.r(x + w // 2 - 1, y + h // 2, 2, h - h // 2, "x0")
    else:
        b.r(x, y, w, 1, "u0")
        for k in range(h // 2):     # schräger Reflex
            xx = x + w - 3 - k // 2
            if xx >= x:
                b.p(xx, y + 1 + k, "m2")
                b.p(max(x, xx - 1), y + 2 + k, "m1")
    if vorhang:
        for s, xx in ((0, x), (1, x + w - max(2, w // 5))):
            v = max(2, w // 5)
            b.r(xx, y, v, h, vorhang[1] if s else vorhang[0])
            b.r(xx + (v - 1 if not s else 0), y, 1, h, vorhang[2])
    if teil:
        b.r(x, y + h // 2, w, 1, rahmen[0])
        b.r(x, y + h // 2 + 1, w, 1, "u0" if not licht else "x2")
        if w >= 9:
            b.r(x + w // 2, y, 1, h // 2, rahmen[1])
    if nachts or nachts is None and R.random() < .65:
        b.leucht(x, y, w, h)
    if gitter:
        for xx in range(x + 1, x + w, 3):
            b.r(xx, y - 1, 1, h + 2, "t1")
        b.r(x - 1, y + h // 2 - 1, w + 2, 1, "t1")
    if sims:
        b.r(x - 2, y + h + 1, w + 4, 1, rahmen[0])
        b.r(x - 2, y + h + 2, w + 4, 1, rahmen[2])


def tuer(b, x, y, w=12, h=28, blatt=("t7", "t6", "z0"), rahmen=WEISS, flieg=True, gitter=False):
    """Haustür, x/y = linke obere Ecke der Öffnung, darin Füllungen; flieg = halb offene Fliegengittertür."""
    b.r(x - 2, y - 3, w + 4, h + 3, rahmen[2])
    b.r(x - 2, y - 2, w + 4, h + 2, rahmen[0])
    b.r(x + w + 1, y - 2, 1, h + 2, rahmen[1])
    b.r(x, y, w, h, blatt[1])
    b.r(x, y, w, 1, "u0")
    b.r(x, y, 1, h, blatt[2])
    m = w // 2
    for yy, hh in ((y + 3, 7), (y + 12, 5), (y + 19, h - 22)):
        for xx in (x + 2, x + m + 1):
            b.r(xx, yy, m - 3, hh, blatt[2])
            b.r(xx, yy + hh, m - 3, 1, blatt[0])
            b.r(xx + m - 3, yy, 1, hh, blatt[0])
    b.p(x + w - 2, y + 15, "t13")
    if gitter:
        for xx in range(x + 1, x + w, 3):
            b.r(xx, y, 1, h, "t1")
        for yy in (y + 2, y + h // 2, y + h - 3):
            b.r(x, yy, w, 1, "t1")
    if flieg:       # nach außen geöffnet, von der Kante gesehen
        b.r(x + w + 1, y, 5, h + 1, rahmen[1])
        b.r(x + w + 2, y + 2, 3, 11, "a2")
        b.r(x + w + 2, y + 15, 3, h - 17, "a2")
        for k in range(3):
            b.p(x + w + 2 + k, y + 3 + k * 2, "a3")
            b.p(x + w + 2 + k, y + 17 + k * 2, "a3")
        b.r(x + w + 6, y, 1, h + 1, rahmen[2])


def pfeiler(b, x, y0, ym, y1, ramp, w=9, sockel=ZIEGEL):
    """Craftsman-Pfeiler: Ziegelsockel ym..y1, darüber schlanker werdender Schaft ab y0; x = Mitte."""
    l = x - w // 2
    ziegelwand(b, l, ym, w, y1 - ym, sockel, 3, 5)
    b.r(l, ym, 1, y1 - ym, sockel[0])
    b.dunkler(b.rm(l + w - 2, ym, 2, y1 - ym))
    b.r(l - 1, ym - 2, w + 2, 2, BETON[0])
    b.r(l - 1, ym - 1, w + 2, 1, BETON[2])
    n = ym - 2 - y0
    for i in range(n):
        hw = 2 + round(i / n * (w / 2 - 3))
        b.r(x - hw - 1, y0 + i, 1, 1, "u1")
        b.r(x - hw, y0 + i, 2 * hw + 1, 1, ramp[1])
        b.p(x - hw, y0 + i, ramp[0])
        b.p(x + hw, y0 + i, ramp[2])
    b.r(x - 4, y0, 9, 2, ramp[0])
    b.r(x - 4, y0 + 2, 9, 1, ramp[2])


def treppe(b, x, y, w, n=3, ramp=BETON, h=3):
    """Stufen; y = Unterkante, x = linke Kante der obersten Stufe."""
    for i in range(n):
        yy = y - (n - i) * h
        b.r(x - i, yy, w + 2 * i, h, ramp[2])
        b.r(x - i, yy, w + 2 * i, h - 1, ramp[1] if i else ramp[1])
        b.r(x - i, yy, w + 2 * i, 1, ramp[0])


def schornstein(b, x, y, h=14, w=9):
    ziegelwand(b, x, y, w, h, ZIEGEL, 3, 5)
    b.r(x - 1, y - 2, w + 2, 2, "b2")
    b.r(x - 1, y - 1, w + 2, 1, "b0")
    b.r(x + 2, y - 4, w - 4, 2, "z2")
    b.r(x + 3, y - 4, w - 6, 1, "u0")
    b.dunkler(b.rm(x + w - 2, y, 2, h))


def schuessel(b, x, y):
    b.karte(x, y, """
..aaa..
.aaaab.
aaadab.
aadaab.
aaaabb.
.abbb..
...c...
..ccc..
""", {"a": "t0", "b": "t1", "c": "a1", "d": "a1"})


def antenne(b, x, y, h=12):
    b.r(x, y - h, 1, h, "a1")
    b.r(x - 6, y - h + 1, 13, 1, "a2")
    for i, xx in enumerate((x - 6, x - 3, x + 3, x + 6)):
        b.r(xx, y - h - 1 + (i > 1), 1, 5 - 2 * (i > 1), "a2")


def bodenschatten(b, x0, x1, y, h, tiefe=9):
    """Schlagschatten eines Hauses nach rechts unten: hart, einfarbig."""
    b.wurf([(x0 + 3, y - 2), (x0 + 6, y + 3), (x1 + tiefe, y + 3), (x1 + tiefe, y - h + tiefe), (x1 - 1, y - h)])


# ---------------------------------------------------------------- Weitere Bauteile und Kleinkram


def spanisch(b, x, y, w, h, maske=None, ramp=("z3", "z2", "z1", "z0")):
    """Mönch-und-Nonne-Ziegel: senkrechte Wülste, versetzte Reihen."""
    q = B(b.w, b.h)
    for i, xx in enumerate(range(x, x + w, 4)):
        hell = R.random() < .15
        q.r(xx, y, 1, h, ramp[0])
        q.r(xx + 1, y, 1, h, ramp[0] if hell else ramp[1])
        q.r(xx + 2, y, 1, h, ramp[1])
        q.r(xx + 3, y, 1, h, ramp[2])
        for yy in range(y + 4 + (i % 2) * 2, y + h, 6):
            q.r(xx, yy, 3, 1, ramp[2])
            q.p(xx, yy + 1, "z4")
    m = q.da & q.rm(x, y, w, h)
    if maske is not None:
        m &= maske
    b.aus(q, m)


def spanischkante(b, x, y, w):
    """Untere Ziegelreihe als Bogenkante, y = oberste Zeile."""
    for xx in range(x, x + w, 4):
        b.karte(xx, y, "abbc\nabbc\n.cc.", {"a": "z4", "b": "z2", "c": "z0"})


def bogenoeffnung(b, x, y, w, h, f):
    """Öffnung mit halbrundem Abschluss; y = Scheitel."""
    r = w / 2
    m = b.ellipse(x + r - .5, y + r, r, r) & b.rm(x, y, w, math.ceil(r)) | b.rm(x, y + int(r), w, h - int(r))
    b.maske(m, f)
    return m


def klima(b, x, y):
    """Fensterklimagerät."""
    b.r(x, y, 11, 7, "t0")
    b.r(x, y + 6, 11, 1, "t2")
    b.r(x + 10, y, 1, 7, "t1")
    for i in range(3):
        b.r(x + 1, y + 1 + i * 2, 6, 1, "a2")
    b.r(x + 8, y + 2, 1, 2, "a1")


def brett_vor(b, x, y, w, winkel=0, ramp=HOLZ):
    """Quer genageltes Brett."""
    for i in range(w):
        yy = y + round(i * winkel)
        b.r(x + i, yy, 1, 3, ramp[1])
        b.p(x + i, yy, ramp[0])
        b.p(x + i, yy + 2, ramp[3])
    b.p(x + 1, y + 1, "u1")
    b.p(x + w - 2, y + round((w - 1) * winkel) + 1, "u1")


def markise(b, x, y, w, h=9, f=("t7", "t0"), breite=5):
    """Gestreifte Markise mit Bogenkante."""
    for i, xx in enumerate(range(x, x + w, breite)):
        ww = min(breite, x + w - xx)
        b.r(xx, y, ww, h, f[i % 2])
        b.r(xx + 1, y + h, max(1, ww - 2), 1, f[i % 2])
    b.dunkler(b.rm(x, y + h - 3, w, 4))
    b.r(x, y, w, 1, "t0")


def schaufenster(b, x, y, w, h, rahmen=STAHL, licht=False, innen="m0"):
    b.r(x - 1, y - 1, w + 2, h + 2, rahmen[1])
    b.r(x - 1, y - 1, w + 2, 1, rahmen[0])
    b.r(x - 1, y + h, w + 2, 1, rahmen[2])
    b.r(x, y, w, h, "x1" if licht else innen)
    if licht:
        b.r(x, y, w, 2, "x0")


def reflex(b, x, y, w, h, f="m2"):
    """Zwei schräge Lichtstreifen auf Glas."""
    for a, d in ((.35, 3), (.62, 1)):
        for j in range(h):
            for k in range(d):
                xx = x + round(w * a + h * .25) - round(j * .5) + k
                if x <= xx < x + w:
                    b.p(xx, y + j, f)


def flachdach(h, x, y, w, t, kante=BETON, belag="b1", korn=("b2", "b0")):
    """Aufsicht auf ein Flachdach mit Brüstung; y = hintere Kante, t = sichtbare Tiefe."""
    h.r(x, y, w, t, belag)
    for i in range(w * t // 70):
        h.karte(x + 4 + (i * 37) % max(1, w - 9), y + 4 + (i * 11) % max(1, t - 6), "##" if i % 3 else "#", {"#": korn[i % 2]})
    h.r(x, y, w, 2, kante[0])
    h.r(x, y + 2, w, 1, kante[2])
    for xx in (x, x + w - 3):
        h.r(xx, y, 3, t, kante[0] if xx == x else kante[1])
    h.r(x + 3, y + 3, 3, t - 3, "b0")
    h.r(x, y + t, w, 3, kante[0])
    h.r(x, y + t + 2, w, 1, kante[2])


def dachgeraet(h, x, y):
    """Klimakasten auf dem Flachdach."""
    h.dunkler(h.rm(x + 14, y + 3, 4, 7) | h.rm(x + 2, y + 9, 15, 2))
    h.r(x, y, 14, 9, "t1")
    h.r(x, y, 14, 2, "t0")
    h.r(x + 13, y, 1, 9, "t2")
    for i in range(3):
        h.r(x + 2, y + 3 + i * 2, 9, 1, "a1")
    h.r(x, y + 8, 14, 1, "a1")


def ding(b, x, y, zeilen, farben, umriss=None, schatten=None, spiegel=False):
    """Gegenstand aus einer Pixelkarte: Umriss, Schatten, Unterkante auf y, Mitte auf x."""
    z = zeilen.strip("\n").split("\n")
    w = max(map(len, z))
    z = [s.ljust(w, ".") for s in z]
    q = B(w + 2, len(z) + 2, w // 2 + 1, len(z) + 1)
    q.karte(1, 1, z, farben, spiegel)
    q.umriss(umriss)
    rx, ry = schatten or (w * .52, 2.4)
    b.sch |= b.ellipse(x + 2, y - 1, rx, ry)
    b.stell(q, x, y)


def reifen(b, x, y, r=6):
    q = B(2 * r + 6, 12, r + 2, 10)
    q.e(r + 2, 7, r, 3.2, "a0")
    q.e(r + 2, 5, r, 3.2, "a1")
    q.e(r + 2, 5, r - 2.5, 1.5, "u0")
    q.l(r - 2, 3, r + 3, 2, "a2")
    q.umriss("u0")
    b.sch |= b.ellipse(x + 2, y, r + 1.5, 2.4)
    b.stell(q, x, y)


def muellsack(b, x, y):
    ding(b, x, y, """
....a.a....
.....a.....
....bbb....
...bbbab...
..bbabbbb..
.babbbbbbc.
.babbabbbc.
bbbbbabbbcc
bbabbbbbccc
bbbabbbcccc
.bbbbbcccc.
""", {"a": "t2", "b": "u2", "c": "u1"}, "u0")


def muelltonne_(b, x, y):
    ding(b, x, y, """
.....aaa.....
....a...b....
..aaaaaaabb..
.aabbbbbbbbc.
.ccccccccccc.
..abababbcb..
..abababbcb..
..abababbcb..
..ccccccccc..
..abababbcb..
..abababbcb..
..abababbcb..
..abababbcb..
..ccccccccc..
..abababbcb..
...ababbcb...
...bbbbbcc...
""", {"a": "t1", "b": "a3", "c": "a2"}, "u1")


def zeitung(b, x, y, f="t4"):
    """Zeitungskasten."""
    ding(b, x, y, """
aaaaaaaa
bbbbbbbb
bwwwwwwb
bwggwggb
bwwwwwwb
bwgggggb
bwwwwwwb
bbbbbbbb
bbbbbxbb
bbbbbbbb
bbbbbbbb
bbbbbbbb
..kkkk..
..kkkk..
..kkkk..
.kkkkkk.
""", {"a": "t5" if f == "t4" else "t10" if f == "t9" else "t8", "b": f, "w": "t0", "g": "t1", "x": "t13", "k": "a1"}, "u1")


SOFA_GROSS = """
...aaaaaaaaaaaaaaaaaaaaaaaaaaaaa...
..abbabbabbabbabbabbabbabbabbabba..
..abbabbabbabbabbabbabbabbabbabba..
..abbabbabbabbabbabbabbabbabbabba..
..abbabbabbabbabbabbabbabbabbabba..
.aabbabbabbabbabbabbabbabbabbabbca.
aaaccccccccccccccccccccccccccccaaac
abaaaaaaaaaaaaaaacaaaaaaaaaaaaacabc
abaabbabbabbabbabcabbabbabbabbacabc
abaccccccccccccccccccccccccccccdabc
abacbbabbabbabbabbabbabbabbabbcdabc
abacbbabbabbabbabbabbabbabbabbcdabc
acccccccccccccccccccccccccccccccccd
dddddddddddddddddddddddddddddddddd.
..oo...........................oo..
"""


def sofa_(b, x, y, f=("h4", "h3", "h2", "h1", "h0")):
    ding(b, x, y, SOFA_GROSS, dict(zip("abcdo", f)), "u1")


def hantelbank_(b, x, y):
    ding(b, x, y, """
....kk........................
...kkkk..................kk...
.k.kmmkk................kkkk.k
.kkkmmkkssssssssssssssskkmmkkk
.kkkmmkk..s........s...kkmmkkk
.k.kmmkk..s........s...kkmmk.k
...kkkk...s........s....kkkk..
....kk....srrrrrrrrs.....kk...
..........srrqqqqrrs..........
..........srqqqqqqrs..........
..........srqqqqqqrs..........
..........srqqqqqqps..........
..........srqqqqqqps..........
..........srrqqqqpps..........
...........pppppppp...........
...........p.s..s.p...........
.............s..s.............
............ssssss............
""", {"k": "a0", "m": "a2", "s": "t1", "r": "t8", "q": "t7", "p": "t6"}, "u0", (12, 2.6))


def einkaufswagen_(b, x, y, spiegel=False):
    ding(b, x, y, """
rr.................
.ssttttttttttttttt.
..stststststststst.
..stststststststst.
..sssssssssssssst..
...tststststststt..
...tststststststs..
...ssssssssssssss..
....t.........t....
....ssssssssssss...
...t...........t...
..ssssssssssssss...
...kk........kk....
...kk........kk....
""", {"s": "t0", "t": "t1", "r": "t7", "k": "a0"}, "u1", None, spiegel)


# ================================================================ Häuser


SOFA_K = """
.aaaaaaaaaaaaaaaaaa.
abababababababababac
abababababababababac
aaabababababababaacc
adaaaaaaaaaaaaaaadac
adababababababababac
adcccccccccccccccdac
.dddddddddddddddddd.
.o................o.
"""


def sofa_klein(h, x, y, farben=("h3", "h4", "h2", "h2", "h0")):
    s = B(22, 12)
    s.karte(1, 1, SOFA_K, dict(zip("abcdo", farben)))
    s.umriss("u1")
    h.drauf(s, x, y)


def veranda(h, x, w, y0, y1, u, wand, tief=8):
    """Zurückgesetzte Wand im Schatten, ein Streifen Abendsonne fällt schräg hinein; davor Dielenboden bis u-6."""
    h.dunkler(h.rm(x, y0, w, y1 - y0))
    h.dunkler(h.rm(x, y0, w, 7))


@sprite(4, 3)
def haus_a():
    """Craftsman-Bungalow: graues Schindeldach, breite Gaube, tiefe Veranda mit Pfeilern."""
    b = B(126, 130, 58, 116)
    x0, x1, u = 14, 102, 116       # Wände, Bodenlinie
    bodenschatten(b, x0, x1 + 2, u, 66)
    h = B(b.w, b.h)
    holz = BLAU
    putz(h, x0, 60, x1 - x0, 50, CREME, 0)
    # Verandawand
    fenster(h, 25, 73, 16, 19, holz, CREME, licht=True)
    tuer(h, 55, 72, 11, 30, ("t8", "t7", "t6"), holz)
    h.dunkler(h.rm(x0, 60, 62, 42) & ~h.rm(24, 72, 18, 21))
    h.dunkler(h.rm(x0, 60, 62, 7))
    dielen(h, x0, 102, 62, 8, ("h3", "h2", "h1"), 4)
    h.r(x0, 102, 62, 1, "h1")
    ziegelwand(h, x0, 110, 62, 6)
    h.r(x0, 109, 62, 1, "b2")
    # Zimmer rechts, in der Sonne
    ziegelwand(h, 76, 106, x1 - 76, 10)
    h.r(76, 105, x1 - 76, 1, "b2")
    h.r(75, 62, 1, 48, "b0")
    h.dunkler(h.rm(76, 60, x1 - 76, 5))
    fenster(h, 82, 74, 7, 21, holz, CREME)
    fenster(h, 92, 74, 7, 21, holz, CREME)
    sofa_klein(h, 22, 93)
    # Brüstung, Pfeiler
    ziegelwand(h, 19, 104, 27, 12)
    h.r(18, 102, 28, 2, "b3")
    h.r(18, 103, 28, 1, "b1")
    for x in (17, 47, 73):
        pfeiler(h, x, 62, 98, 116, holz)
    # Dach
    schindeln(h, 8, 18, 100, 41, GRAU, flick=1)
    h.r(8, 16, 100, 2, "s3")
    h.r(8, 18, 100, 1, "s1")
    for x in range(12, 108, 7):
        h.r(x, 16, 1, 2, "s2")
    dachkante(h, 8, 59, 100, holz, 3, 6)
    for x in (8, 106):
        h.r(x, 16, 2, 46, holz[1])
        h.r(x, 16, 1, 46, holz[0] if x == 8 else holz[2])
    # Gaube
    h.dunkler(h.vieleck([(80, 34), (89, 43), (89, 51), (80, 51)]))
    h.dunkler(h.rm(38, 48, 45, 3))
    putz(h, 36, 34, 44, 14, CREME, 0)
    for i in range(4):
        x = 39 + i * 10
        h.r(x - 1, 37, 10, 9, holz[1])
        h.r(x, 38, 8, 7, "m0")
        h.karte(x, 38, "...##...\n..#..#..\n.#....#.\n#......#\n.#....#.\n..#..#..\n...##...", {"#": holz[0]})
    h.r(36, 34, 44, 2, "b1")
    gaubendach(h, 30, 20, 56, 11, GRAU, holz)
    for x in (33, 81):
        h.karte(x, 34, "##\n##\n.#", {"#": holz[2]}, spiegel=x > 50)
    schornstein(h, 92, 9, 15)
    schuessel(h, 96, 33)
    antenne(h, 20, 16)
    h.umriss()
    treppe(h, 53, 119, 14, 3)
    b.drauf(h)
    agave(b, 27, 118)
    kaktus_feige(b, 39, 119)
    busch(b, 83, 119, 14, 10, OLIV)
    busch(b, 98, 119, 14, 13, LAUB)
    halme(b, 70, 119)
    stuhl(b, 9, 122)
    stuhl(b, 22, 123)
    return b


def giebeldach(h, xm, hw, ye, steig, tiefe, ramp=GRAU, holz=WEISS, brett=3, reihe=4):
    """Giebel zur Straße: zwei Dachflächen, die nach hinten laufen; Schindelreihen parallel zum First.
    ye = Traufhöhe vorn, steig = Höhe des Giebels, tiefe = sichtbare Dachtiefe."""
    hell, mitte, dunkel, tief = ramp
    zz = {}
    for x in range(xm - hw, xm + hw + 1):
        a = abs(x - xm)
        yf = ye - steig + round(a / hw * steig)
        k = a // reihe
        for v in range(1, tiefe + 1):
            y = yf - v
            fuge = (v + k * 5) % 8 == 0
            nr = (k, (v + k * 5) // 8, x < xm)
            if nr not in zz:
                zz[nr] = R.random()
            stufe = (hell, mitte, dunkel, tief) if x <= xm else (mitte, dunkel, tief, tief)
            f = stufe[1]
            if zz[nr] < .1:
                f = stufe[0]
            if a % reihe == reihe - 1 or fuge and zz[nr] < .8:
                f = stufe[2]
            h.p(x, y, f)
        for v in range(brett):          # Ortgangbrett
            h.p(x, yf + v, holz[0] if v == 0 else holz[1] if x <= xm else holz[2])
    for v in range(1, tiefe + 1):
        h.p(xm, ye - steig - v, hell)
        h.p(xm + 1, ye - steig - v, tief)
    h.r(xm - hw, ye - tiefe, 1, tiefe, holz[1])
    h.r(xm + hw, ye - tiefe, 1, tiefe, holz[2])


def dreieck(h, xm, hw, ye, steig):
    return h.vieleck([(xm - hw, ye + 1), (xm + .5, ye - steig), (xm + hw + 1, ye + 1)])


def rundsaeule(h, x, y0, y1, w=6, ramp=WEISS):
    h.r(x, y0, w, y1 - y0, ramp[0])
    h.r(x + w - 2, y0, 2, y1 - y0, ramp[1])
    h.r(x + w - 1, y0, 1, y1 - y0, ramp[2])
    for y, hh in ((y0, 3), (y1 - 4, 4)):
        h.r(x - 1, y, w + 2, hh, ramp[0])
        h.r(x - 1, y + hh - 1, w + 2, 1, ramp[2])


def stuhl(b, x, y, ramp=("w4", "w5", "t3"), spiegel=False):
    """Schwingstuhl aus Blech."""
    q = B(15, 20, 7, 18)
    q.karte(1, 1, """
..aaaaa....
.aababab...
aababababb.
aababababb.
aababababb.
aababababb.
.aabababb..
.aaaaaabbd.
d.aaaaaaad.
daaaaaaabdd
dbbbbbbbc.d
d.d.....d.d
d.d.....d.d
ddd.....ddd
.dddddddd..
""", {"a": ramp[0], "b": ramp[1], "c": ramp[2], "d": "t1"}, spiegel)
    q.umriss("u1")
    b.sch |= b.ellipse(x + 2, y, 7.5, 2.4)
    b.stell(q, x, y)


def ranken(h, x, y, w, n, ramp=LAUB, blueten=("t8", "t7")):
    q = B(h.w, h.h)
    laub(q, [(x + (i * 7) % w, y + i * n / 6, 5, 4) for i in range(6)] + [(x + i, y, 4, 4) for i in range(2, w, 6)], ramp)
    for i in range(12):
        fx, fy = x + (i * 11) % w, y + (i * 5) % n
        if q.da[fy, fx]:
            q.karte(fx, fy, "#o\n.#", {"#": blueten[0], "o": blueten[1]})
    q.umriss("l0")
    h.drauf(q)


def gartenzwerg(b, x, y):
    b.karte(x - 2, y - 8, "..#..\n.##..\n.###.\n.ooo.\n.www.\n.bwb.\n.bbb.\n.ddd.", {"#": "t7", "o": "k4", "w": "t0", "b": "t4", "d": "u1"})


@sprite(4, 3)
def haus_b():
    """Grünes Holzhaus: Querdach, kleiner Giebel über dem Eingang, runde Säulen, grüne Treppe, Ranken."""
    b = B(124, 122, 60, 112)
    x0, x1, u = 16, 104, 112
    bodenschatten(b, x0, x1 + 2, u, 62)
    h = B(b.w, b.h)
    g = ("g3", "g2", "g1", "g0")
    bretter(h, x0, 58, x1 - x0, 48, ("g3", "g2"), 4)
    fenster(h, 24, 72, 19, 17, WEISS, CREME)
    tuer(h, 55, 69, 12, 30, ("t0", "t1", "t2"), WEISS, flieg=False, gitter=True)
    fenster(h, 82, 72, 15, 17, WEISS, ("t13", "h3", "h2"))
    h.dunkler(h.rm(x0, 58, x1 - x0, 41))
    h.dunkler(h.rm(x0, 58, x1 - x0, 7))
    # Boden der Veranda, Sockel
    dielen(h, x0, 99, x1 - x0, 7, ("b2", "b1", "b0"), 6)
    h.r(x0, 106, x1 - x0, 6, "b1")
    h.r(x0, 106, x1 - x0, 1, "b3")
    for x in range(x0 + 6, x1, 12):
        h.r(x, 107, 1, 5, "b0")
    # Brüstung rechts mit Bretterkasten, Säulen
    dielen(h, 78, 92, 22, 14, ("h4", "h3", "h2"), 5)
    h.r(77, 91, 24, 2, "h4")
    for x in (17, 45, 71, 97):
        rundsaeule(h, x, 60, 108)
    # Hauptdach
    schindeln(h, 9, 20, 102, 37, GRAU, flick=2)
    h.r(9, 18, 102, 2, "s3")
    h.r(9, 20, 102, 1, "s1")
    dachkante(h, 9, 57, 102, WEISS, 3)
    for x in (9, 109):
        h.r(x, 18, 2, 42, WEISS[0] if x == 9 else WEISS[1])
    # Giebel über dem Eingang
    h.dunkler(h.vieleck([(62, 34), (94, 61), (100, 61), (66, 28)]))
    m = dreieck(h, 60, 26, 59, 19)
    bretter(h, 30, 38, 62, 24, ("w4", "w5"), 4, m)
    h.dunkler(m & h.rm(30, 38, 62, 6))
    h.r(32, 59, 57, 3, WEISS[0])
    h.r(32, 61, 57, 1, WEISS[2])
    h.e(60, 52, 3, 3, WEISS[0])
    h.e(60, 52, 2, 2, "u1")
    giebeldach(h, 60, 29, 60, 21, 15, GRAU)
    antenne(h, 28, 18, 11)
    h.r(88, 12, 4, 7, "a2")                                             # Lüftungsrohr
    h.r(87, 11, 6, 2, "a3")
    h.umriss()
    ranken(h, 80, 62, 20, 26)
    treppe(h, 51, 116, 19, 3, g)
    b.drauf(h)
    busch(b, 24, 115, 15, 13, LAUB)
    busch(b, 38, 115, 13, 9, OLIV)
    busch(b, 86, 115, 17, 10, LAUB)
    agave(b, 102, 115)
    halme(b, 74, 115)
    gartenzwerg(b, 46, 116)
    return b


@sprite(4, 3)
def haus_c():
    """Rosa Putzbungalow, Giebel zur Straße, braunes Dach, vergitterte Fenster, Anbau mit Veranda."""
    b = B(126, 124, 60, 114)
    x0, x1, u = 16, 104, 114
    bodenschatten(b, x0, x1, u, 56)
    h = B(b.w, b.h)
    tk = TUERKIS
    # Anbau links mit Pultdach
    putz(h, x0, 72, 40, 36, ROSA, 0)
    tuer(h, 38, 75, 11, 29, ("m3", "m2", "m1"), WEISS, flieg=False)
    fenster(h, 22, 79, 9, 13, WEISS, CREME, licht=True)
    h.dunkler(h.rm(x0, 72, 40, 32) & ~h.rm(20, 77, 13, 18))
    h.dunkler(h.rm(x0, 72, 40, 5))
    dielen(h, x0, 104, 40, 5, ("b2", "b1", "b0"), 8)
    h.r(x0, 109, 40, 5, "b1")
    h.r(x0, 109, 40, 1, "b3")
    for x in (x0 + 1, 34):
        h.r(x, 74, 4, 36, WEISS[0])
        h.r(x + 3, 74, 1, 36, WEISS[2])
    schindeln(h, 10, 50, 50, 21, BRAUN, flick=0)
    dachkante(h, 10, 71, 50, WEISS, 3, 7)
    h.r(10, 50, 2, 24, WEISS[0])
    # Giebelhaus rechts
    putz(h, 52, 60, x1 - 52, 54, ROSA, 4)
    h.r(52, 108, x1 - 52, 6, "b1")
    h.r(52, 108, x1 - 52, 1, "b2")
    m = dreieck(h, 78, 30, 62, 25)
    bretter(h, 46, 36, 66, 27, ("w0", "w1"), 4, m)
    h.r(73, 48, 11, 9, "b0")
    for y in range(49, 57, 2):
        h.r(74, y, 9, 1, "b2")
    h.r(50, 62, 56, 2, WEISS[0])
    h.r(50, 64, 56, 1, "w7")
    fenster(h, 62, 74, 13, 21, WEISS, CREME, gitter=True)
    fenster(h, 84, 74, 13, 21, WEISS, CREME, gitter=True)
    h.r(60, 100, 17, 5, "h2")                                           # Blumenkasten
    h.r(60, 100, 17, 1, "h3")
    h.dunkler(h.vieleck([(52, 64), (60, 64), (52, 74)]))
    giebeldach(h, 78, 33, 64, 28, 21, BRAUN)
    schornstein(h, 92, 14, 18)
    h.umriss()
    q = B(b.w, b.h)
    busch(q, 68, 103, 15, 7, LAUB, ("t8", "t13", "t0"))
    h.drauf(q)
    treppe(h, 36, 117, 15, 3)
    b.drauf(h)
    kaktus_feige(b, 24, 117)
    busch(b, 60, 117, 13, 9, OLIV)
    agave(b, 88, 117)
    agave(b, 100, 118, ("g4", "g3", "g1"))
    halme(b, 73, 117, 2)
    return b


# ================================================================ Natur


def stamm(b, x, y, h, w=6, ramp=("e2", "e1", "e0", "h0"), wurzeln=True):
    """Baumstamm mit ausgestellten Wurzeln; x = Mitte, y = Boden."""
    for i in range(h):
        t = i / h
        hw = w / 2 * (1 + (.9 * max(0, 1 - i / 5) if wurzeln else 0) + .25 * max(0, t - .75))
        l, r = round(x - hw), round(x + hw)
        b.r(l, y - i, r - l + 1, 1, ramp[1])
        b.r(l, y - i, max(1, w // 4), 1, ramp[0])
        b.r(r - max(1, w // 3) + 1, y - i, max(1, w // 3), 1, ramp[2])
    for i in range(3, h - 2, 5):        # Rindenrisse
        b.r(x - w // 4 + (i * 3) % max(2, w // 2), y - i - 2, 1, 3, ramp[2])
    if wurzeln:
        for s in (-1, 1):
            b.l(x + s * w * .8, y, x + s * (w + 2), y + 1, ramp[1] if s < 0 else ramp[2])


def baum(b, x, y, th, tw, ballen, ramp, rinde=("e2", "e1", "e0", "h0"), aeste=(), schatten=None):
    q = B(b.w, b.h)
    stamm(q, x, y, th, tw, rinde)
    for x0, y0, x1, y1 in aeste:
        q.l(x + x0, y + y0, x + x1, y + y1, rinde[2], 2)
        q.l(x + x0, y + y0, x + x1, y + y1, rinde[1], 1)
    q.umriss()
    k = B(b.w, b.h)
    laub(k, [(x + bx, y + by, rx, ry) for bx, by, rx, ry in ballen], ramp, 4)
    k.umriss("l0")
    q.dunkler(np.roll(k.da, 4, 0) & ~k.da)
    q.drauf(k)
    rx = max(abs(bx) + r for bx, _, r, _ in ballen)
    b.sch |= b.ellipse(x + 5, y, *(schatten or (rx * .85, rx * .3)))
    b.drauf(q)


@sprite(1, 1)
def baum_a():
    """Laubbaum, mittelgroß."""
    b = B(90, 90, 42, 80)
    baum(b, 42, 80, 34, 7, [(-13, -34, 14, 11), (13, -35, 14, 11), (0, -30, 13, 9), (-9, -47, 14, 12), (10, -49, 13, 11), (0, -58, 12, 10)], LAUB,
         aeste=((0, -20, -10, -31), (0, -18, 11, -30)))
    return b


@sprite(1, 1)
def baum_b():
    """Pfefferbaum: breit, olivgrün, hängende Zweige."""
    b = B(100, 84, 46, 74)
    baum(b, 46, 74, 30, 7, [(-22, -26, 10, 11), (22, -27, 10, 11), (-14, -36, 14, 11), (14, -37, 14, 11), (0, -32, 13, 10), (-5, -48, 14, 10), (9, -47, 11, 9)], OLIV,
         ("e3", "e2", "e1", "h0"), ((0, -14, -14, -28), (1, -12, 14, -28)))
    return b


@sprite(2, 2)
def baum_gross():
    """Alte Feige: sehr groß und dunkel, mächtiger Stamm."""
    b = B(150, 140, 68, 126)
    baum(b, 68, 126, 50, 15, [(-38, -50, 17, 14), (38, -52, 17, 14), (-22, -46, 18, 14), (22, -46, 18, 14), (0, -48, 18, 13), (-30, -70, 19, 15), (30, -71, 19, 15),
         (0, -68, 20, 15), (-15, -88, 19, 14), (16, -90, 18, 14), (0, -102, 15, 11)], KIEFER, ("e2", "e1", "e0", "h0"),
         ((-3, -30, -22, -48), (4, -28, 24, -48), (0, -30, 2, -50)), (40, 13))
    for s, l in ((-1, 14), (1, 15), (-1, 9), (1, 8)):       # Brettwurzeln
        b.l(68 + s * 6, 121, 68 + s * l, 127, "e1" if s < 0 else "e0", 2)
    return b


def wedel(q, x, y, wx, wy, haeng, ramp, l=5):
    """Fiederblatt von x, y nach x+wx, y+wy, in der Mitte nach oben gewölbt, Fiedern hängen."""
    n = max(abs(wx), abs(wy), 1) + 3
    pts = [(x + wx * t, y + wy * t - haeng * 4 * t * (1 - t)) for t in (i / n for i in range(n + 1))]
    r = 1 if wx >= 0 else -1
    for i, (px, py) in enumerate(pts):
        t = i / n
        ll = l * math.sin(math.pi * min(1, .2 + t * .8)) + 1
        if i % 2 == 0:
            q.l(px, py, px + r * ll * .55, py + ll, ramp[1] if t > .3 else ramp[0])
            if ll > 3:
                q.p(round(px + r * ll * .55), round(py + ll), ramp[0])
    for i, (px, py) in enumerate(pts):
        q.p(round(px), round(py), ramp[2] if i % 5 else ramp[3])
        if i % 2:
            q.p(round(px), round(py) - 1, ramp[2])


PALME = ("l1", "l2", "l3", "l4")


def palme(b, x, y, h, bieg=4, gr=1.0, ramp=PALME, dick=4, nuss=True):
    q = B(b.w, b.h)
    for i in range(h + 1):
        t = i / h
        xx = round(x + bieg * t * t)
        w = dick + (2 if i < 3 else 0) - (1 if t > .7 else 0)
        q.r(xx - w // 2, y - i, w, 1, "e2" if i % 5 else "e0")
        q.p(xx - w // 2, y - i, "e3" if i % 5 else "e1")
        q.p(xx - w // 2 + w - 1, y - i, "e0")
    q.umriss("h0")
    kx, ky = x + bieg, y - h
    k = B(b.w, b.h)
    for wx, wy, ha in ((-9, -16, 1), (9, -17, 1), (-17, -11, 4), (17, -12, 4), (-24, 0, 7), (24, -1, 7), (-21, 11, 9), (21, 11, 9), (-12, 16, 7), (12, 17, 7)):
        wedel(k, kx, ky, round(wx * gr), round(wy * gr), ha * gr, ramp, 6 * gr)
    if nuss:
        for dx, dy in ((-3, 2), (1, 3), (-1, 5)):
            k.karte(kx + dx, ky + dy, "oo.\n###\n.#.", {"o": "h3", "#": "h1"})
    k.umriss("l0")
    q.drauf(k)
    b.sch |= b.ellipse(x + 6, y, 16 * gr, 5 * gr)
    b.drauf(q)


@sprite(1, 1)
def palme_a():
    b = B(76, 100, 34, 92)
    palme(b, 34, 92, 58, 4)
    return b


@sprite(1, 1)
def palme_b():
    """Dattelpalme: kürzer, dicker Stamm, graugrün."""
    b = B(76, 80, 38, 70)
    palme(b, 38, 70, 34, -2, 1.05, ("l0", "g1", "g3", "g4"), 7, False)
    return b


def faecherkrone(k, x, y, r=12):
    """Krone einer Washingtonia: dichte Fächer, darunter brauner Bart."""
    for i in range(9):
        k.r(x - 4 + (i % 3 == 0), y + 3 + i, 8 - (i > 5) - 2 * (i % 3 == 0), 1, ("e2", "e1", "e1")[i % 3])
        k.p(x + 3, y + 3 + i, "e0")
    k.e(x, y, 5, 4, "l1")
    for i in range(30):
        a = 90 + (i // 2 + 1) * 12 * (1 if i % 2 else -1)      # von unten nach oben, damit die hellen Fächer oben liegen
        w = math.radians(a)
        l = r * (1.12, .82, .98)[i // 2 % 3]
        ex, ey = x + math.cos(w) * l, y + math.sin(w) * l * .92 + 1.5
        f = "l3" if math.sin(w) < -.45 and math.cos(w) < .35 else "l2" if math.sin(w) < .3 else "l1"
        k.l(x + math.cos(w) * 2, y + math.sin(w) * 2, ex, ey, f)
        if f != "l1":
            k.p(round(ex), round(ey), "l4" if f == "l3" else "l3")
        if i // 2 % 3 == 0:
            k.l(x + math.cos(w) * 3, y + math.sin(w) * 3 + 1, ex, ey + 1, "l0")


@sprite(1, 1)
def palme_hoch():
    """Die hohen dünnen Fächerpalmen der Alleen."""
    b = B(50, 140, 22, 132)
    q = B(b.w, b.h)
    for i in range(112):
        xx = 22 + round(2 * math.sin(i / 112 * 2.6))
        q.r(xx - 1, 132 - i, 3, 1, "e2" if i % 4 else "e1")
        q.p(xx - 1, 132 - i, "e3" if i % 4 else "e2")
        q.p(xx + 1, 132 - i, "e1")
    q.r(20, 130, 5, 3, "e1")
    k = B(b.w, b.h)
    faecherkrone(k, 23, 16)
    q.umriss("h0")
    k.umriss("l0")
    q.drauf(k)
    b.sch |= b.ellipse(27, 132, 11, 3.5)
    b.drauf(q)
    return b


@sprite(1, 1)
def busch_a():
    b = B(38, 30, 17, 25)
    busch(b, 17, 25, 24, 18, LAUB)
    return b


@sprite(1, 1)
def busch_b():
    """Bougainvillea."""
    b = B(38, 32, 17, 27)
    busch(b, 17, 27, 23, 19, OLIV, ("t12", "t8", "t12", "w6"))
    return b


def blume(b, x, y, f, mitte="t13", g="g2"):
    b.r(x, y - 5, 1, 5, g)
    b.p(x + 1, y - 2, g)
    b.karte(x - 1, y - 8, ".#.\n#o#\n.#.", {"#": f, "o": mitte})


@sprite(1, 1)
def blumen():
    b = B(26, 18, 13, 15)
    for x, y, f in ((4, 10, "t8"), (11, 9, "t0"), (18, 10, "t12"), (22, 13, "t0"), (7, 14, "t13"), (14, 14, "t7"), (19, 15, "t8")):
        halme(b, x - 3, y)
        blume(b, x, y, f)
    b.umriss("l0")
    return b


@sprite(1, 1)
def fels():
    b = B(34, 26, 15, 22)
    q = B(34, 26)
    q.poly([(3, 23), (3, 15), (8, 7), (16, 4), (23, 8), (27, 16), (27, 23)], "s2")
    q.poly([(5, 15), (9, 8), (16, 5), (19, 8), (14, 13), (10, 17)], "s3")
    q.poly([(20, 23), (22, 13), (25, 13), (28, 17), (28, 23)], "s1")
    q.l(14, 13, 18, 20, "s1")
    q.l(18, 20, 17, 22, "s1")
    q.karte(8, 9, "##\n#", {"#": "b1"})
    q.r(3, 21, 6, 2, "g2")
    q.r(4, 20, 3, 1, "g3")
    q.umriss("s0")
    b.sch |= b.ellipse(18, 22, 15, 3.5)
    b.drauf(q)
    halme(b, 23, 24)
    return b


@sprite(1, 1)
def kaktus():
    """Säulenkaktus."""
    b = B(30, 44, 13, 40)
    q = B(30, 44)
    for x, y0, y1, w in ((10, 4, 40, 7), (2, 14, 25, 5), (20, 10, 22, 5)):
        q.r(x, y0 + 1, w, y1 - y0 - 1, "g2")
        q.r(x + 1, y0, w - 2, 1, "g3")
        q.r(x, y0 + 1, 1, y1 - y0 - 1, "g3")
        q.r(x + w // 2, y0 + 1, 1, y1 - y0 - 1, "g1")
        q.r(x + w - 1, y0 + 1, 1, y1 - y0 - 1, "g1")
        for y in range(y0 + 2, y1, 4):
            q.p(x + w // 2 - 1, y, "g5")
    q.r(3, 22, 8, 4, "g2")
    q.r(4, 26, 7, 1, "g1")
    q.r(16, 19, 6, 4, "g2")
    q.r(16, 23, 6, 1, "g1")
    q.karte(12, 2, "#o#\n.#.", {"#": "t8", "o": "t13"})
    q.umriss("l0")
    b.sch |= b.ellipse(16, 40, 9, 2.5)
    b.drauf(q)
    halme(b, 16, 41)
    return b


def bananenblatt(q, x, y, wx, wy, haeng, br=5, ramp=("l1", "g2", "g3", "g4")):
    """Breites Blatt mit heller Mittelrippe; die Ränder sind zwischen den Fiedern eingerissen."""
    n = (max(abs(wx), abs(wy)) + 3) * 2
    pts = [(x + wx * t, y + wy * t - haeng * 4 * t * (1 - t)) for t in (i / n for i in range(n + 1))]
    r = 1 if wx >= 0 else -1
    for i, (px, py) in enumerate(pts):
        t = i / n
        if t < .14:
            continue
        w = br * math.sin(math.pi * min(1, .1 + (t - .14) * 1.03)) ** .55
        if i % 9 in (0, 1) and .3 < t < .95:
            w *= .3
        for s in (-1, 1):       # Fiedern schräg zur Spitze
            steil = abs(wy) > abs(wx) * 1.2
            zx, zy = (s * w, abs(w) * .45) if steil else (r * w * .45, s * w * (1 if s > 0 else .8))
            q.l(px, py, px + zx, py + zy, ramp[2] if (s < 0) == (not steil or True) else ramp[1], 1)
    for i, (px, py) in enumerate(pts):
        q.p(round(px), round(py), ramp[3])


def bananenstaude(b, x, y):
    q = B(b.w, b.h)
    for dx, dx2, h, w in ((-4, -2, 17, 3), (4, 2, 18, 3), (0, 0, 22, 4)):      # Bündel aus Scheinstämmen
        k = B(b.w, b.h)
        for i in range(h):
            xx = x + dx + round((dx2 - dx) * i / h) - w // 2
            k.r(xx, y - i, w, 1, "e3" if (i + dx) % 7 else "e2")
            k.p(xx, y - i, "g4")
            k.p(xx + w - 1, y - i, "e1")
        k.umriss("h0")
        q.drauf(k)
    for wx, wy, ha in ((-23, 13, 11), (23, 12, 11), (-26, -2, 8), (26, -3, 8), (-18, -16, 4), (19, -17, 4), (-7, -25, 0), (8, -24, 0), (-10, 14, 7), (13, 15, 7)):
        k = B(b.w, b.h)
        bananenblatt(k, x, y - 21, wx, wy, ha)
        k.umriss("l0")
        q.drauf(k)
    k = B(b.w, b.h)         # Fruchtstand
    k.karte(x - 2, y - 19, ".##.\n#o#o\no#o#\n.o#.\n..r.", {"#": "t13", "o": "h4", "r": "t6"})
    k.umriss("h0")
    q.drauf(k)
    b.sch |= b.ellipse(x + 4, y, 14.5, 4.4)
    b.drauf(q)


@sprite(1, 1)
def banane():
    b = B(70, 66, 33, 58)
    bananenstaude(b, 33, 58)
    halme(b, 22, 59)
    halme(b, 38, 59)
    return b


@sprite(1, 1)
def yucca():
    b = B(36, 46, 16, 41)
    q = B(36, 46)
    stamm(q, 16, 41, 16, 4, ("e3", "e2", "e1", "e0"))
    q.umriss("h0")
    k = B(36, 46)
    for i, a in enumerate((195, 345, 170, 10, 215, 325, 235, 305, 255, 285, 270)):
        w = math.radians(a)
        l = 12 if i > 3 else 10
        f = ("g1", "g2", "w3", "w2")[min(3, i // 3)]
        q2 = B(36, 46)
        q2.l(16, 24, 16 + math.cos(w) * l, 24 + math.sin(w) * l, f)
        q2.l(17, 24, 17 + math.cos(w) * (l - 4), 24 + math.sin(w) * (l - 4), f)
        if i % 2:
            q2.umriss("l0")
        k.drauf(q2)
    k.umriss("l0")
    q.drauf(k)
    b.sch |= b.ellipse(20, 41, 9, 2.6)
    b.drauf(q)
    return b


@sprite(1, 1)
def _agave():
    b = B(22, 16, 10, 13)
    agave(b, 10, 13)
    return b


SPRITES["agave"] = (SPRITES.pop("_agave")[0], (1, 1), {})


# ================================================================ Versteck und Eckladen


def fahrrad(b, x, y):
    ding(b, x, y, """
.....ss..........rr..
......s........ttr...
......rrrrrrrrrr.....
......rr.....rr......
..kkk..rr...rrkkkk...
.k...k.r.r.rr.k...k..
k..t..kr..rr.k..t..k.
k.ttrrrrrrr..k.ttt.k.
k..t..k..s...k..t..k.
.k...k..s.....k...k..
..kkk..........kkk...
""", {"k": "a0", "t": "t1", "r": "t7", "s": "h1"}, "u1", (11, 2))


def blumentopf(b, x, y, f="t8", hoch=0):
    q = B(16, 22, 7, 19)
    q.karte(3, 13, "aaaaaaaa\n.bbbbbc.\n.bbbbbc.\n..bbbc..\n..bbbc..", {"a": "z3", "b": "z2", "c": "z1"})
    k = B(16, 22)
    laub(k, [(7, 9 - hoch, 4, 4), (5, 11, 3, 2), (10, 11, 3, 2)], LAUB)
    for px, py in ((5, 7), (9, 6), (7, 10), (11, 10), (3, 11)):
        k.karte(px, py - hoch * (py < 9), "#o\n.#", {"#": f, "o": "t0"})
    q.drauf(k)
    q.umriss("u1")
    b.sch |= b.ellipse(x + 2, y - 1, 6, 1.8)
    b.stell(q, x, y)


def waescheleine(b, x0, x1, y, h=30):
    """Leine zwischen Hauswand (x0) und Pfosten (x1); y = Boden."""
    q = B(b.w, b.h)
    q.r(x1, y - h, 2, h, "h3")
    q.r(x1 + 1, y - h, 1, h, "h1")
    q.r(x1 - 4, y - h, 10, 2, "h2")
    q.umriss("h0")
    for x in range(x0, x1):
        t = (x - x0) / (x1 - x0)
        q.p(x, y - h + 2 + round(3 * 4 * t * (1 - t)), "t0")
    b.sch |= b.ellipse(x1 + 3, y, 5.5, 1.8)
    b.drauf(q)
    stuecke = (("aaaaaa\naaaaab\naaaaab\naaaaab\naaaaab\naaaaab\naaaaab\nbbbbbb", "t0", "t1"),
               ("aa..ab\naaaaab\n.aaab.\n.aaab.\n.aaab.\n.aaab.\n.bbbb.", "t8", "t7"),
               ("aaaab\naaaab\naa.ab\naa.ab\naa.ab\naa.ab\naa.ab", "t5", "t4"))
    x = x0 + 3
    for i, (z, h1, h2) in enumerate(stuecke):
        k = B(9, 11)
        k.karte(1, 1, z, {"a": h1, "b": h2})
        k.umriss("u1")
        t = (x + 3 - x0) / (x1 - x0)
        b.drauf(k, x - 1, y - h + 1 + round(12 * t * (1 - t)))
        x += 8
        if x > x1 - 6:
            break


@sprite(4, 3)
def versteck():
    """Zuhause der Familie: bescheidener, gepflegter gelber Bungalow mit Blumentöpfen, Wäscheleine, Fahrrad und warmem Licht."""
    b = B(134, 124, 62, 110)
    x0, x1, u = 16, 88, 110
    bodenschatten(b, x0, x1 + 2, u, 54)
    h = B(b.w, b.h)
    bretter(h, x0, 58, x1 - x0, 52, ("w8", "h3"), 4)
    fenster(h, 23, 69, 17, 17, WEISS, CREME, licht=True)
    tuer(h, 48, 67, 12, 30, ("m3", "m2", "m1"), WEISS, flieg=True)
    h.dunkler(h.rm(x0, 58, 50, 39) & ~h.rm(21, 67, 21, 22))
    h.dunkler(h.rm(x0, 58, x1 - x0, 6))
    h.karte(66, 71, "aa\naa\nbb", {"a": "a1", "b": "x0"})            # Lampe neben der Tür
    fenster(h, 72, 71, 11, 17, WEISS, ("w6", "w7", "h2"))
    h.r(63, 104, 0, 0, "b1")
    dielen(h, x0, 97, 50, 6, ("b2", "b1", "b0"), 6)
    h.r(x0, 103, x1 - x0, 7, "b1")
    h.r(x0, 103, x1 - x0, 1, "b3")
    for x in range(x0 + 5, x1, 11):
        h.r(x, 105, 1, 5, "b0")
    h.r(66, 97, x1 - 66, 6, "h3")
    h.r(66, 97, x1 - 66, 1, "h2")
    for x in range(18, 44, 4):              # Geländer, frisch gestrichen, eine Latte fehlt
        if x != 34:
            h.r(x, 93, 2, 10, WEISS[0])
            h.p(x + 1, 102, WEISS[1])
    h.r(17, 91, 28, 2, WEISS[0])
    h.r(17, 93, 28, 1, WEISS[2])
    for x in (17, 43, 64):
        rundsaeule(h, x, 60, 104, 4)
    # Dach: alt, sauber geflickt
    schindeln(h, 9, 20, 86, 37, BRAUN, flick=0)
    for x, y in ((24, 33), (31, 33), (28, 37), (68, 45), (75, 45)):
        h.r(x, y, 6, 3, "s2")
        h.r(x, y, 6, 1, "s3")
        h.r(x - 1, y, 1, 4, "s4")
    h.r(9, 18, 86, 2, "s5")
    h.r(9, 18, 86, 1, "e2")
    dachkante(h, 9, 57, 86, WEISS, 3)
    for x in (9, 93):
        h.r(x, 18, 2, 42, WEISS[0] if x == 9 else WEISS[1])
    schornstein(h, 72, 10, 15)
    antenne(h, 26, 18, 11)
    h.umriss()
    treppe(h, 47, 113, 15, 3)
    b.drauf(h)
    waescheleine(b, 90, 118, 109)
    # Mutters Blumentöpfe, Beet, Stühle, Fahrrad
    stuhl(b, 25, 104, ("t10", "t9", "l0"))
    stuhl(b, 38, 104, ("t10", "t9", "l0"))
    blumentopf(b, 45, 116, "t8")
    blumentopf(b, 67, 116, "t12", 2)
    q = B(b.w, b.h)
    busch(q, 25, 115, 24, 8, LAUB, ("t8", "t0", "t13", "t12"))
    b.drauf(q)
    fahrrad(b, 86, 114)
    halme(b, 106, 113)
    halme(b, 11, 114)
    return b


@sprite(4, 3)
def eckladen():
    """Schnaps- und Lebensmittelladen: Neonflasche auf dem Dach, volle Schaufenster, Eistruhe, Zeitungskästen."""
    b = B(130, 134, 60, 122)
    x0, x1, u = 14, 106, 122
    bodenschatten(b, x0, x1, u, 58)
    h = B(b.w, b.h)
    ziegelwand(h, x0, 62, x1 - x0, 60, ("z3", "z2", "z1", "z0"))
    h.r(x0, 117, x1 - x0, 5, "b0")
    for x, w in ((19, 30), (71, 30)):       # Schaufenster mit Flaschenregalen
        schaufenster(h, x, 83, w, 27, STAHL, True)
        for j, y in enumerate((92, 101, 110)):
            h.r(x, y - 1, w, 1, "h2")
            for i, xx in enumerate(range(x + 1, x + w - 1, 3)):
                f = ("t9", "t7", "h2", "t5", "z3", "t10", "t0")[(i * 3 + j * 2 + x) % 7]
                o = (i + j) % 2
                h.r(xx, y - 6 + o, 2, 5 - o, f)
                h.p(xx, y - 7 + o, "u1" if (i + j) % 3 else f)
        for xx in range(x + 7, x + w, 8):
            h.r(xx, 83, 1, 27, "t2")
    h.r(23, 95, 13, 13, "t0")               # Plakat: Frucht
    h.r(23, 95, 13, 3, "t7")
    h.karte(27, 100, "..g..\n.###.\n#####\n#####\n.###.", {"#": "t13", "g": "t9"})
    h.r(52, 80, 16, 37, STAHL[1])           # Eingang
    h.r(53, 81, 14, 36, "x1")
    h.r(53, 81, 14, 3, "x0")
    h.r(59, 81, 2, 36, STAHL[1])
    h.r(54, 105, 5, 11, "x2")
    h.r(61, 105, 5, 11, "x2")
    h.r(58, 97, 1, 5, "t0")
    h.r(61, 97, 1, 5, "t0")
    h.r(50, 117, 20, 5, "b2")
    h.r(50, 117, 20, 1, "b3")
    markise(h, x0 - 2, 71, x1 - x0 + 4, 9, ("t9", "t0"), 6)
    h.dunkler(h.rm(x0, 81, x1 - x0, 2))
    h.r(x0 - 2, 60, x1 - x0 + 4, 11, "t6")
    h.r(x0 - 2, 60, x1 - x0 + 4, 1, "t8")
    h.r(x0 - 2, 70, x1 - x0 + 4, 1, "u1")
    for x in range(x0 + 2, x1, 5):          # Glühbirnenreihe
        h.r(x, 65, 2, 2, "x1")
        h.p(x, 65, "x0")
    flachdach(h, x0 - 2, 34, x1 - x0 + 4, 23, ZIEGEL)
    dachgeraet(h, 84, 42)
    h.r(22, 41, 5, 8, "a2")
    h.r(21, 40, 7, 2, "a3")
    for x in (45, 70):                      # Neonschild auf Gestell
        h.r(x, 34, 2, 14, "a1")
    h.r(39, 4, 40, 33, "u1")
    h.r(39, 4, 40, 1, "t2")
    h.rahmen(41, 6, 36, 29, "x3")
    h.karte(46, 12, "..##..\n..##..\n..##..\n..##..\n.#..#.\n.#..#.\n#....#\n#....#\n#++++#\n#++++#\n#++++#\n#++++#\n#++++#\n#++++#\n#....#\n#....#\n#....#\n######".replace(" ", ""), {"#": "x5", "+": "x2"})
    h.karte(60, 21, "#######\n#+++++#\n.#+++#.\n..#+#..\n...#...\n...#...\n...#...\n...#...\n..###..", {"#": "x4", "+": "x1"})
    h.karte(65, 11, "...#...\n...#...\n.#####.\n..###..\n..#.#..\n.#...#.", {"#": "x1"})
    h.karte(57, 13, "..#\n.#.\n###\n.#.\n#..", {"#": "x1"})
    h.umriss()
    b.drauf(h)
    ding(b, 28, 126, """
wwwwwwwwwwwwwwwwwwwwww
llllllllllllllllllllsw
wwwwwwwwwwwwwwwwwwwwss
wwwwwwwb..b..bwwwwwwss
wwwwwwb.b.b.b.bwwwwwss
wwwwwwwb.bbb.bwwwwwwss
wwwwwwbbbbbbbbbwwwwwss
wwwwwwwb.bbb.bwwwwwwss
wwwwwwb.b.b.b.bwwwwwss
wwwwwwwb..b..bwwwwwwss
wwwwwwwwwwwwwwwwwwwwss
ssssssssssssssssssssss
dddddddddddddddddddddd
""".replace(".", "W"), {"w": "t0", "W": "t0", "l": "w4", "s": "t1", "d": "t2", "b": "t5"}, "u1")
    zeitung(b, 76, 126)
    zeitung(b, 86, 126, "t7")
    muelltonne_(b, 99, 126)
    return b


@sprite(1, 1)
def einkaufswagen():
    b = B(28, 22, 13, 18)
    einkaufswagen_(b, 13, 18)
    return b


@sprite(1, 1)
def muelltonne():
    b = B(22, 24, 10, 21)
    muelltonne_(b, 10, 21)
    return b


@sprite(2, 1)
def sofa():
    b = B(46, 24, 21, 19)
    sofa_(b, 21, 19)
    return b


@sprite(2, 1)
def hantelbank():
    b = B(42, 26, 19, 22)
    hantelbank_(b, 19, 22)
    return b


@sprite(1, 1)
def gartenstuhl():
    b = B(22, 24, 9, 20)
    stuhl(b, 9, 20)
    return b


# ================================================================ Villa und Apartments


def liege(b, x, y, f=("t0", "t8", "t1")):
    ding(b, x, y, """
.aab..............
aaabb.............
abbaab............
.aabbaab..........
..bbaabbaaabbaaabb
...aabbaaabbaaabbc
...dccccccccccccdd
...d...d........d.
""", {"a": f[0], "b": f[1], "c": f[2], "d": "t2"}, "u1")


def sonnenschirm(b, x, y, h=34, f=("t7", "t0")):
    q = B(34, h + 8, 16, h + 4)
    q.r(16, 8, 1, h - 4, "t1")
    m = q.ellipse(16, 14, 14, 11) & q.rm(0, 0, 34, 14)
    for i, xx in enumerate((2, 7, 13, 20, 26)):
        q.maske(m & q.rm(xx, 0, 8, 20), f[i % 2])
    q.dunkler(m & q.rm(21, 0, 14, 20))
    q.dunkler(m & q.rm(0, 12, 34, 2))
    q.p(16, 2, "t13")
    q.umriss("u1")
    b.sch |= b.ellipse(x + 6, y, 14.5, 4.5)
    b.stell(q, x, y)


def arkade(h, x, y, w, hoch, n, bw, kante="w1"):
    """n Bögen der Breite bw; gibt die Maske der Öffnungen zurück."""
    innen = np.zeros((h.h, h.w), bool)
    ab = (w - n * bw) / (n + 1)
    r = bw / 2
    for i in range(n):
        xx = round(x + ab + i * (bw + ab))
        innen |= bogenoeffnung(h, xx, y, bw, hoch, "b0")
        k = h.ellipse(xx + r - .5, y + r, r + 1.9, r + 1.9) & ~h.ellipse(xx + r - .5, y + r, r, r) & h.rm(0, 0, h.w, y + math.ceil(r))
        h.maske(k, kante)
    return innen


@sprite(6, 4)
def villa():
    """Spanische Villa am Hang: Ziegeldächer, Arkade, Turm mit Balkon, Pool davor."""
    b = B(182, 154, 86, 143)
    x0, xt, x1, u = 16, 116, 156, 114
    bodenschatten(b, x0, x1 + 1, u, 60)
    h = B(b.w, b.h)
    w = ("t0", "w0", "w1", "b1")
    putz(h, x0, 62, xt - x0, 52, w, 3)
    h.r(x0, 108, x1 - x0, 6, "b1")
    h.r(x0, 108, x1 - x0, 1, "b3")
    innen = arkade(h, x0, 70, xt - x0, 38, 4, 19)
    q = B(b.w, b.h)     # Rückwand der Arkade
    q.r(x0, 62, 100, 46, "w8")
    for x in (24, 72, 96):
        fenster(q, x, 81, 13, 16, HOLZ, CREME, licht=x != 72)
    tuer(q, 49, 79, 11, 26, HOLZ[1:], HOLZ, flieg=False)
    q.dunkler(q.rm(x0, 62, 100, 17))
    q.r(x0, 104, 100, 4, "z2")
    for x in range(x0, xt, 6):
        q.r(x, 104, 1, 4, "z1")
    h.aus(q, innen)
    putz(h, xt, 36, x1 - xt, 78, w, 4)      # Turm rechts, zweistöckig
    h.r(xt - 1, 60, 1, 54, "b0")
    h.dunkler(h.rm(xt, 36, x1 - xt, 5))
    for x in (xt + 7, xt + 23):
        m = bogenoeffnung(h, x, 45, 10, 19, "m0")
        h.maske(m & h.vieleck([(x + 6, 45), (x + 10, 45), (x + 4, 64), (x, 64)]), "m2")
        h.r(x + 4, 45, 1, 19, "h2")
        h.r(x, 54, 10, 1, "h2")
        h.leucht(x, 45, 10, 19)
    h.r(xt + 2, 65, 36, 3, "w1")            # Balkon
    h.r(xt + 2, 67, 36, 1, "b0")
    for x in range(xt + 3, xt + 37, 3):
        h.r(x, 57, 1, 8, "u1")
    h.r(xt + 2, 56, 36, 1, "u1")
    h.dunkler(h.rm(xt + 2, 68, 36, 4))
    fenster(h, xt + 9, 80, 22, 18, HOLZ, CREME)
    m = h.vieleck([(8, 62), (20, 32), (xt, 32), (xt + 2, 62)])
    spanisch(h, 8, 32, xt - 4, 30, m)
    spanischkante(h, 8, 60, xt - 8)
    h.r(20, 30, xt - 20, 2, "z3")
    h.r(20, 32, xt - 20, 1, "z0")
    m = h.vieleck([(xt - 6, 37), (xt + 8, 12), (xt + 33, 12), (xt + 47, 37)])
    spanisch(h, xt - 6, 12, 54, 25, m)
    h.r(xt + 8, 10, 25, 2, "z3")
    h.r(xt + 8, 12, 25, 1, "z0")
    spanischkante(h, xt - 6, 35, 52)
    h.r(66, 19, 10, 14, "t0")           # Schornstein mit Ziegelhut
    h.r(73, 19, 3, 14, "w1")
    h.r(64, 16, 14, 3, "z2")
    h.r(64, 16, 14, 1, "z3")
    h.r(64, 18, 14, 1, "z0")
    h.umriss()
    q = B(b.w, b.h)     # Bougainvillea an der Ecke
    laub(q, [(20, 67, 9, 6), (17, 77, 7, 7), (28, 65, 8, 4), (16, 89, 6, 8)], LAUB)
    for i in range(26):
        fx, fy = 11 + (i * 9) % 24, 63 + (i * 7) % 32
        if q.da[fy, fx]:
            q.karte(fx, fy, "#o\n##", {"#": "t12", "o": "t8"})
    q.umriss("l0")
    h.drauf(q)
    b.drauf(h)
    q = B(b.w, b.h)     # Terrasse mit Pool
    q.r(20, 115, 132, 28, "b2")
    for x in range(20, 152, 12):
        q.r(x, 115, 1, 28, "b1")
    for y in (123, 133):
        q.r(20, y, 132, 1, "b1")
    q.r(20, 141, 132, 2, "b0")
    for f, d in (("b3", 0), ("m1", 2), ("m3", 4)):
        q.maske(q.ellipse(66, 128, 32 - d, 11 - d * .8) | q.ellipse(90, 130, 22 - d, 10 - d * .8), f)
    for x, y in ((48, 125), (66, 123), (82, 126), (56, 132), (74, 133), (96, 131), (62, 128)):
        q.karte(x, y, ".##..\n#..##", {"#": "t0"})
    for x, y in ((58, 125), (78, 129), (90, 134), (46, 129)):
        q.karte(x, y, ".##..\n#..##", {"#": "m4"})
    for x in (39, 43):
        q.karte(x, 118, ".##\n#..\n#..\n#..\n#..\n#..", {"#": "t0"})
    q.umriss("b0")
    b.drauf(q)
    liege(b, 126, 137)
    sonnenschirm(b, 144, 137, 27)
    agave(b, 27, 144)
    busch(b, 13, 144, 14, 11, OLIV)
    return b


def apartment(ramp, holz, tueren):
    """Zweistöckiges 60er-Apartmenthaus mit Laubengang und Flachdach -> (Leinwand, Hausebene)."""
    b = B(154, 150, 73, 136)
    x0, x1, u = 13, 133, 136
    bodenschatten(b, x0, x1, u, 82, 11)
    h = B(b.w, b.h)
    putz(h, x0, 48, x1 - x0, 88, ramp, 0)
    for j, y in enumerate((58, 100)):        # zwei Geschosse
        for i in range(3):
            x = 19 + i * 37
            tuer(h, x + 21, y, 10, 28, tueren[(i + j) % len(tueren)], WEISS, flieg=False)
            fenster(h, x, y + 4, 15, 13, WEISS, (CREME, ("t12", "t11", "u1"), ("t10", "g2", "g1"))[(i + 2 * j) % 3], licht=(i + j * 2) in (1, 4))
            if (i + j) % 2:
                klima(h, x + 2, y + 18)
        h.dunkler(h.rm(x0, y - 9, x1 - x0, 8))
    h.r(x0 - 3, 86, x1 - x0 + 6, 5, "b2")     # Laubengang mit Geländer
    h.r(x0 - 3, 86, x1 - x0 + 6, 1, "b3")
    h.r(x0 - 3, 90, x1 - x0 + 6, 1, "b0")
    for x in range(x0 - 2, x1 + 2, 4):
        h.r(x, 76, 1, 10, holz[1])
    h.r(x0 - 3, 75, x1 - x0 + 6, 2, holz[0])
    h.r(x0 - 3, 77, x1 - x0 + 6, 1, holz[2])
    h.r(x0, 128, x1 - x0, 8, "b1")
    h.r(x0, 128, x1 - x0, 1, "b3")
    h.r(x0, 129, x1 - x0, 1, "b2")
    for x in (x0 - 2, 53, 90, x1):             # dünne Stahlstützen
        h.r(x, 48, 3, 87, holz[1])
        h.r(x, 48, 1, 87, holz[0])
        h.r(x + 2, 48, 1, 87, holz[2])
    h.r(6, 16, 134, 26, "b1")                  # Kiesdach mit breiter Blende
    for i in range(46):
        h.karte(9 + (i * 37) % 126, 19 + (i * 13) % 20, "##" if i % 3 else "#", {"#": "b2" if i % 2 else "b0"})
    h.r(6, 16, 134, 2, "b3")
    h.r(6, 40, 134, 8, holz[1])
    h.r(6, 40, 134, 1, holz[0])
    h.r(6, 47, 134, 1, holz[2])
    for x in range(6, 140, 12):
        h.r(x, 41, 1, 6, holz[2])
    return b, h


def aussentreppe(h, x, y0, y1, n=12):
    """Gerade Treppe vom Boden links unten zum Laubengang rechts oben."""
    st = (y1 - y0) / n
    for i in range(n):
        xx, yy = x + i * 3, y1 - 3 - round(i * st)
        h.r(xx, yy, 9, 2, "b3")
        h.r(xx, yy + 2, 9, 1, "b0")
        h.r(xx + 1, yy + 3, 8, 1, "u1")
    for i in range(n * 3):
        yy = y1 - 5 - round(i / 3 * st)
        if i % 6 == 0:
            h.r(x + i, yy - 10, 1, 11, "t1")
        h.r(x + i, yy - 11, 1, 2, "t0")
        h.p(x + i, yy - 9, "t2")


@sprite(5, 4)
def wohnblock_a():
    b, h = apartment(("w4", "w5", "t3", "u1"), WEISS, (("t8", "t7", "t6"), ("t13", "h3", "h2"), ("m3", "m2", "m1")))
    dachgeraet(h, 25, 21)
    dachgeraet(h, 93, 24)
    schuessel(h, 63, 22)
    antenne(h, 123, 26, 14)
    aussentreppe(h, 93, 88, 136)
    h.umriss()
    b.drauf(h)
    busch(b, 25, 139, 16, 11, LAUB)
    agave(b, 43, 139)
    busch(b, 68, 139, 14, 9, OLIV)
    muelltonne_(b, 86, 140)
    halme(b, 128, 139)
    return b


@sprite(5, 4)
def wohnblock_b():
    b, h = apartment(("w0", "w1", "b1", "b0"), TUERKIS, (("z3", "z2", "z1"), ("m3", "m2", "m1"), ("t10", "t9", "l0")))
    dachgeraet(h, 105, 21)
    schuessel(h, 41, 20)
    schuessel(h, 53, 26)
    antenne(h, 21, 24, 14)
    aussentreppe(h, 15, 88, 136)
    for x, f in ((72, "t7"), (80, "t0"), (105, "t5")):       # Wäsche am Geländer
        h.r(x, 76, 6, 9, f)
        h.dunkler(h.rm(x + 4, 76, 2, 9))
    h.umriss()
    b.drauf(h)
    bananenstaude(b, 128, 139)
    busch(b, 64, 139, 15, 10, LAUB, ("t8", "t13"))
    busch(b, 101, 139, 14, 10, OLIV)
    stuhl(b, 83, 140, ("z3", "z2", "z1"))
    return b


# ================================================================ Fahrzeuge
# Ansichten: _s Seite (fährt nach rechts), _u fährt nach unten (Front sichtbar), _o fährt nach oben (Heck sichtbar)


def rad(q, x, y, r=5, kappe="t1"):
    q.e(x, y - 1, r + 1.4, r + 1.2, "u0")
    q.e(x, y, r, r, "a0")
    q.e(x, y, r - 2, r - 2, kappe)
    q.e(x, y, r - 3.6, r - 3.6, "a2")
    q.p(x - 1, y - 2, "t0")


def pkw_s(L, f, c0, r0, r1, c1, dach=None, streifen="t1", holzig=False, tueren=2, kappe="t1", cabrio=False, pickup=None, flosse=False, flach=0):
    """Seitenansicht. c0/c1 = Scheibenfuß hinten/vorn, r0/r1 = Dachkante hinten/vorn (von links)."""
    g, x0 = 40, 4
    q = B(L + 10, 48, x0 + L // 2, g)
    x1, d, k = x0 + L, dach or f, flach
    c0, r0, r1, c1 = (x0 + v for v in (c0, r0, r1, c1))
    q.poly([(x0 + 2, 18 + k), (x1 - 3, 18 + k), (x1, 25), (x0, 25)], f[0])         # Haube und Heck von oben
    q.l(x1 - 14, 18 + k, x1 - 12, 24, f[1])
    if pickup is not None:
        q.r(x0 + 2, 18, c0 - x0 - 3, 7, "u1")
        q.r(x0 + 1, 18, c0 - x0 - 2, 1, f[0])
        pickup(q, x0 + 3, 25)
    if flosse:
        q.poly([(x0, 20), (x0 + 12, 24), (x0, 25)], f[1])
        q.poly([(x0, 15), (x0 + 12, 18), (x0 + 2, 19)], f[1])
    q.r(x0, 25, L, 10, f[1])                                                        # Flanke
    q.r(x0, 25, L, 1, f[0])
    q.r(x0 + 1, 32, L - 2, 3, f[2])
    if holzig:
        q.r(x0 + 2, 27, L - 6, 5, "h3")
        q.r(x0 + 2, 29, L - 6, 1, "h2")
    q.r(x0 + 1, 29, L - 2, 1, streifen)
    if cabrio:
        q.r(c0, 20, c1 - c0 - 3, 5, "u1")
        for xx in (c0 + 2, c0 + 12):
            q.r(xx, 17, 3, 7, "t0")
            q.r(xx, 21, 8, 3, "t0")
            q.r(xx, 23, 8, 1, "t1")
        q.poly([(c1 - 7, 13), (c1 - 5, 13), (c1 + 1, 24), (c1 - 2, 24)], "m3")
        q.l(c1 - 7, 13, c1 - 1, 24, "t0")
        q.r(c1 - 9, 19, 1, 4, "a1")
    else:
        t = 8 + k
        q.poly([(r1 - 1, t), (r1 + 1, t + 6), (c1 + 1, 25), (c1 - 1, 18 + k)], "m3")            # Frontscheibe
        q.poly([(r0 + 1, t), (r0, t + 6), (c0, 25), (c0 + 2, 18 + k)], "m1")
        q.poly([(c0 + 2, 25), (r0 + 2, t + 6), (r1 - 1, t + 6), (c1 - 1, 25)], "m0")
        q.l(r1 - 8, t + 7, r1 - 12, 24, "m2")
        q.l(r1 - 7, t + 7, r1 - 11, 24, "m2")
        q.r(r0, t, r1 - r0 + 1, 6, d[0])
        q.r(r0, t + 5, r1 - r0 + 1, 1, d[1])
        q.l(r1, t + 6, c1, 24, d[1])
        q.l(r0, t + 6, c0, 24, d[2])
        for i in range(1, tueren):
            q.r(r0 + round((r1 - r0) * i / tueren), t + 6, 2, 25 - t - 6, d[1])
    for i in range(tueren + 1):                                                     # Türfugen, Griffe
        xx = c0 + 3 + round((c1 - c0 - 6) * i / tueren)
        if pickup is None or i:
            q.r(xx, 26, 1, 7, f[2])
        if i:
            q.r(xx - 1 - (c1 - c0) // tueren // 4, 27, 3, 1, "t0")
    q.r(x1 - 2, 26, 2, 3, "x0")                                                    # Lichter, Stoßstangen
    q.r(x1 - 4, 26, 2, 2, "t13")
    q.r(x0, 26, 2, 3, "x3")
    q.r(x1 - 3, 31, 5, 2, "t1")
    q.r(x0 - 2, 31, 5, 2, "t1")
    q.r(x1 - 3, 31, 5, 1, "t0")
    q.r(x0 - 2, 31, 5, 1, "t0")
    for xx in (x0 + round(L * .2), x0 + round(L * .79)):
        rad(q, xx, 35, 5, kappe)
    q.umriss("u1")
    q.sch |= q.vieleck([(x0, 38), (x1 + 4, 38), (x1 + 5, 43), (x0 + 4, 43)])
    return q


def dachsaeume(q, x, y, W, l, f):
    """Seitenscheiben als dunkle Säume links und rechts des Dachs, damit die Kabine sich abhebt."""
    for xx in (x + 1, x + W - 3):
        q.r(xx, y, 2, l, "m0")
        q.r(xx, y + l // 2, 2, 1, f[2])


def pkw_u(f, l=(7, 3, 11, 8, 11), W=26, dach=None, streifen=None, front="t1", cabrio=False, licht_eckig=True, pickup=None):
    """Von vorn (fährt nach unten). l = Heck, Heckscheibe, Dach, Frontscheibe, Haube."""
    h = sum(l)
    q = B(W + 12, h + 18, 5 + W // 2, h + 13)
    x, d, y = 5, dach or f, 3
    for xx in (x - 1, x + W - 3):       # Reifen
        q.r(xx, h + 6, 4, 8, "a0")
        q.r(xx, 7, 4, 8, "a0")
    q.r(x, y + 1, W, h, f[1])
    q.r(x + 1, y, W - 2, 1, f[1])
    q.r(x + W - 2, y + 1, 2, h, f[2])
    q.r(x, y + 1, 1, h, f[0])
    q.r(x + 3, y + 1, W - 7, l[0] - 1, f[0])                                     # Kofferraum
    y2 = y + l[0]
    if pickup is not None:
        q.r(x + 2, y + 1, W - 4, l[0] + l[1] - 2, "u1")
        pickup(q, x + 4, y + l[0] + l[1] - 1)
    elif cabrio:
        q.r(x + 3, y2, W - 6, l[1] + l[2], "u1")
        for xx in (x + 4, x + W // 2 + 1):
            q.r(xx, y2 + 1, 8, 5, "t0")
            q.r(xx, y2 + 6, 8, 4, "t1")
    else:
        q.r(x + 3, y2, W - 6, l[1], "m1")
    y3 = y2 + l[1]
    if not cabrio:
        q.r(x + 2, y3, W - 4, l[2], d[0])                                        # Dach
        q.r(x + W - 4, y3, 2, l[2], d[1])
        q.r(x + 2, y3 + l[2] - 1, W - 4, 1, d[1])
        dachsaeume(q, x, y3, W, l[2], f)
    y4 = y3 + l[2]
    m = q.vieleck([(x + 3, y4), (x + W - 3, y4), (x + W - 2, y4 + l[3]), (x + 1, y4 + l[3])])
    q.maske(m, "m0")
    q.maske(m & q.vieleck([(x + 9, y4), (x + 14, y4), (x + 9, y4 + l[3]), (x + 4, y4 + l[3])]), "m2")
    q.r(x, y4 + l[3] - 1, 2, 3, f[0])
    q.r(x + W - 2, y4 + l[3] - 1, 2, 3, f[1])
    y5 = y4 + l[3]
    q.r(x + 1, y5, W - 3, l[4], f[0])                                            # Haube
    q.r(x + 5, y5, 1, l[4], f[1])
    q.r(x + W - 6, y5, 1, l[4], f[1])
    if streifen:
        q.r(x + W // 2 - 3, y + 1, 2, l[0] - 1, streifen)
        q.r(x + W // 2 + 1, y + 1, 2, l[0] - 1, streifen)
        for xx in (x + W // 2 - 3, x + W // 2 + 1):
            q.r(xx, y3, 2, l[2], streifen)
            q.r(xx, y5, 2, l[4], streifen)
    y6 = y5 + l[4]
    q.r(x, y6, W, 9, f[1])                                                      # Front
    q.r(x, y6, W, 1, f[2])
    q.r(x + 6, y6 + 1, W - 12, 4, "u1")
    for xx in range(x + 7, x + W - 7, 2):
        q.r(xx, y6 + 1, 1, 4, front)
    for xx in (x + 1, x + W - 5):
        q.r(xx, y6 + 1, 4, 3 if licht_eckig else 4, "x0")
        q.r(xx, y6 + 4, 4, 1, "t13")
    q.r(x - 1, y6 + 6, W + 2, 2, "t1")
    q.r(x - 1, y6 + 6, W + 2, 1, "t0")
    q.r(x + W // 2 - 4, y6 + 5, 8, 3, "w0")
    q.r(x + W // 2 - 3, y6 + 6, 6, 1, "t4")
    q.r(x + 1, y6 + 8, W - 2, 1, "u1")
    q.umriss("u1")
    q.sch |= q.rm(x + 4, 8, W + 3, h + 8)
    return q


def pkw_o(f, l=(9, 2, 11, 7, 8), W=26, dach=None, streifen=None, cabrio=False, pickup=None, flosse=False):
    """Von hinten (fährt nach oben). l = Haube, Frontscheibe, Dach, Heckscheibe, Heck."""
    h = sum(l)
    q = B(W + 12, h + 18, 5 + W // 2, h + 13)
    x, d, y = 5, dach or f, 3
    for xx in (x - 1, x + W - 3):
        q.r(xx, h + 6, 4, 8, "a0")
        q.r(xx, 7, 4, 8, "a0")
    q.r(x, y + 1, W, h, f[1])
    q.r(x + 1, y, W - 2, 1, f[1])
    q.r(x + W - 2, y + 1, 2, h, f[2])
    q.r(x, y + 1, 1, h, f[0])
    q.r(x + 2, y + 1, W - 5, l[0] - 1, f[0])
    q.r(x + 6, y + 1, 1, l[0] - 1, f[1])
    q.r(x + W - 7, y + 1, 1, l[0] - 1, f[1])
    y2 = y + l[0]
    q.r(x + 2, y2, W - 4, l[1], "m1")
    y3 = y2 + l[1]
    if cabrio:
        q.r(x + 3, y3, W - 6, l[2] + l[3], "u1")
        for xx in (x + 4, x + W // 2 + 1):
            q.r(xx, y3 + 5, 8, 9, "t0")
            q.r(xx, y3 + 12, 8, 2, "t1")
            q.r(xx + 2, y3 + 7, 1, 5, "t1")
            q.r(xx + 5, y3 + 7, 1, 5, "t1")
    else:
        q.r(x + 2, y3, W - 4, l[2], d[0])
        q.r(x + W - 4, y3, 2, l[2], d[1])
        q.r(x + 2, y3 + l[2] - 1, W - 4, 1, d[1])
        dachsaeume(q, x, y3, W, l[2], f)
        y4 = y3 + l[2]
        m = q.vieleck([(x + 3, y4), (x + W - 3, y4), (x + W - 2, y4 + l[3]), (x + 2, y4 + l[3])])
        q.maske(m, "m0")
        q.maske(m & q.vieleck([(x + 9, y4), (x + 13, y4), (x + 9, y4 + l[3]), (x + 5, y4 + l[3])]), "m1")
    y5 = y3 + l[2] + l[3]
    if pickup is not None:
        q.r(x + 2, y5, W - 4, l[4], "u1")
        pickup(q, x + 4, y5 + l[4])
    else:
        q.r(x + 2, y5, W - 5, l[4], f[0])
    if streifen:
        for xx in (x + W // 2 - 3, x + W // 2 + 1):
            q.r(xx, y + 1, 2, l[0] - 1, streifen)
            q.r(xx, y3, 2, l[2], streifen)
            q.r(xx, y5, 2, l[4], streifen)
    y6 = y5 + l[4]
    q.r(x, y6, W, 9, f[1])
    q.r(x, y6, W, 1, f[0])
    q.r(x + 5, y6 + 2, W - 10, 1, f[2])
    for xx in (x + 1, x + W - 6):
        q.r(xx, y6 + 2, 5, 3, "x3")
        q.r(xx + (3 if xx < x + 9 else 0), y6 + 2, 2, 3, "x2")
    if flosse:
        for xx in (x, x + W - 3):
            q.r(xx, y5 - 2, 3, l[4] + 4, f[0])
            q.r(xx + 2, y5 - 2, 1, l[4] + 4, f[2])
            q.r(xx, y6 + 1, 3, 4, "x3")
    q.r(x - 1, y6 + 6, W + 2, 2, "t1")
    q.r(x - 1, y6 + 6, W + 2, 1, "t0")
    q.r(x + W // 2 - 4, y6 + 3, 8, 3, "w0")
    q.r(x + W // 2 - 3, y6 + 4, 6, 1, "t4")
    q.r(x + 1, y6 + 8, W - 2, 1, "u1")
    q.r(x + 4, y6 + 8, 3, 1, "a2")
    q.umriss("u1")
    q.sch |= q.rm(x + 4, 8, W + 3, h + 8)
    return q


def eintrag(name, f, felder):
    SPRITES[name] = (f, felder, {})


def rost(q, stellen):
    for x, y, form in stellen:
        for j, z in enumerate(form.split("/")):
            for i, k in enumerate(z):
                if k == "#" and 0 <= y + j < q.h and q.da[y + j, x + i]:
                    q.p(x + i, y + j, "z1" if (i + j) % 3 else "h2")
    return q


def ladung(q, x, y):
    """Kisten und Sack auf der Pritsche."""
    for dx, w, h, f in ((0, 9, 8, HOLZ), (10, 7, 6, ("e4", "e3", "e2", "e1"))):
        q.r(x + dx, y - h, w, h, f[1])
        q.r(x + dx, y - h, w, 2, f[0])
        q.r(x + dx + w - 1, y - h, 1, h, f[2])
        q.r(x + dx, y - 3, w, 1, f[2])


def lichtbalken_s(q):
    q.r(26, 4, 13, 4, "a1")
    q.r(26, 3, 5, 4, "x3")
    q.r(34, 3, 5, 4, "x5")
    q.r(31, 4, 3, 3, "t1")
    q.umriss("u1")


GELB, WEISSB, SCHWARZ, SILBER = ("x1", "t13", "h3", "h1"), ("t0", "t1", "t2", "u2"), ("a2", "a1", "a0", "u0"), ("t1", "s3", "a2", "a1")
BLAUW, ORANGE, OLIVW, PETROL = ("t5", "t4", "t3", "u0"), ("z4", "z3", "z2", "z1"), ("g3", "g2", "g1", "g0"), ("m3", "m2", "m1", "m0")


def polizei_s():
    q = pkw_s(56, SCHWARZ, 9, 16, 34, 42, dach=WEISSB, streifen="a2", tueren=2)
    q.r(17, 26, 24, 6, "t0")
    q.r(17, 31, 24, 1, "t1")
    q.r(29, 26, 1, 6, "t1")
    q.karte(33, 26, "..#..\n.###.\n#####\n.###.\n.#.#.", {"#": "t13"})
    lichtbalken_s(q)
    return q


def balken(q, y):
    q.r(9, y, 18, 4, "a1")
    q.r(9, y, 7, 3, "x3")
    q.r(20, y, 7, 3, "x5")
    q.r(16, y, 4, 3, "t1")
    return q


def schrott_s():
    q = pkw_s(52, ("w5", "t2", "a1", "u1"), 8, 14, 31, 39, kappe="a1")
    q.r(24, 26, 9, 7, "e2")         # Tür vom Schrottplatz
    q.r(24, 26, 9, 1, "e3")
    return rost(q, ((7, 27, "###/.##/##"), (46, 27, ".##/####/.##"), (18, 31, "####/.##"), (40, 19, "##/###"), (20, 9, "###/.#"), (38, 32, "###")))


def limo_teile(name):
    eintrag("limousine_s", lambda: pkw_s(76, SCHWARZ, 10, 17, 53, 61, tueren=4, streifen="t1"), (3, 1))
    eintrag("limousine_u", lambda: pkw_u(SCHWARZ, (8, 3, 28, 8, 12)), (1, 3))
    eintrag("limousine_o", lambda: pkw_o(SCHWARZ, (11, 2, 28, 7, 9)), (1, 3))


eintrag("auto_a", lambda: pkw_s(54, ROT, 9, 15, 32, 41, dach=("w0", "w1", "b1", "b0")), (2, 1))
eintrag("auto_b", lambda: pkw_s(56, TUERKIS, 14, 20, 36, 42, cabrio=True, flosse=True, streifen="t0", kappe="t0"), (2, 1))
eintrag("auto_c", lambda: pkw_s(56, GELB, 21, 24, 37, 44, tueren=1, pickup=ladung, streifen="t0"), (2, 1))
eintrag("auto_v", lambda: pkw_u(BLAUW, dach=WEISSB), (1, 2))
eintrag("auto_s", lambda: pkw_s(56, ("w8", "h3", "h2", "h1"), 3, 6, 34, 42, holzig=True, tueren=3), (2, 1))       # Kombi mit Holzdekor
eintrag("auto_u", lambda: pkw_u(("w8", "h3", "h2", "h1"), (2, 2, 18, 8, 11)), (1, 2))
eintrag("auto_o", lambda: pkw_o(("w8", "h3", "h2", "h1"), (10, 2, 18, 8, 2)), (1, 2))
eintrag("polizeiauto", polizei_s, (2, 1))
eintrag("polizeiauto_s", polizei_s, (2, 1))
eintrag("polizeiauto_u", lambda: balken(pkw_u(SCHWARZ, dach=WEISSB), 17), (1, 2))
eintrag("polizeiauto_o", lambda: balken(pkw_o(SCHWARZ, dach=WEISSB), 19), (1, 2))
eintrag("schrottkarre_s", schrott_s, (2, 1))
eintrag("schrottkarre_u", lambda: rost(pkw_u(("w5", "t2", "a1", "u1")), ((8, 36, "####/.###/##"), (22, 40, "##/###/.#"), (10, 15, "##/.#"), (24, 20, "##/##"))), (1, 2))
eintrag("schrottkarre_o", lambda: rost(pkw_o(("w5", "t2", "a1", "u1")), ((9, 34, "###/.###/##"), (20, 6, "####/###/.#"), (20, 18, "##/.#"), (8, 42, "###/#"))), (1, 2))
limo_teile("limousine")
eintrag("sportwagen_s", lambda: pkw_s(56, ROT, 7, 20, 29, 43, tueren=1, flach=5, streifen="u1", kappe="t13"), (2, 1))
eintrag("sportwagen_u", lambda: pkw_u(ROT, (9, 4, 7, 9, 13), streifen="t0", front="a1"), (1, 2))
eintrag("sportwagen_o", lambda: pkw_o(ROT, (13, 4, 7, 7, 9), streifen="t0"), (1, 2))


# ---------------------------------------------------------------- Lieferwagen, Laster, Busse


def zwilling(q, x, y):
    rad(q, x, y)
    rad(q, x + 11, y)


def kasten_s(L, kab, kf, box, H=22, tief=9, vorn=0, zier=None, fenster_=None, haube=0):
    """Lastwagen von der Seite: Kabine (Länge kab) rechts, Kasten der Höhe H links; haube = Länge einer Motorhaube."""
    g, x0 = H + tief + 21, 4
    q = B(L + 10, g + 8, x0 + L // 2, g)
    x1 = x0 + L
    xk = x1 - kab
    y = g - 9                       # Unterkante Aufbau
    q.r(x0 + 2, y, L - 4, 4, "a0")
    kh = H - vorn
    # Kabine
    ko = y + 1 - kh
    q.poly([(xk, ko - tief + 3), (x1 - haube - 4, ko - tief + 3), (x1 - haube - 2, ko), (xk, ko)], kf[0])
    q.poly([(xk, ko), (x1 - haube - 3, ko), (x1 - haube, ko + 9), (x1 - haube, y + 2), (xk, y + 2)], kf[1])
    if haube:
        q.poly([(x1 - haube, y - 11), (x1 - 2, y - 11), (x1, y - 7), (x1 - haube, y - 7)], kf[0])
        q.r(x1 - haube, y - 7, haube, 9, kf[1])
    q.r(xk, y - 1, kab, 3, kf[2])
    q.poly([(xk + 3, ko + 2), (x1 - haube - 5, ko + 2), (x1 - haube - 2, ko + 10), (xk + 3, ko + 10)], "m0")
    q.l(x1 - haube - 7, ko + 3, x1 - haube - 10, ko + 9, "m2")
    q.r(xk + 3, ko + 11, 1, y - ko - 11, kf[2])
    q.r(xk + 5, ko + 12, 3, 1, "t0")
    q.r(x1 - 2, y - 4, 2, 4, "x0")
    q.r(x1 - 4, y + 2, 6, 2, "t1")
    if box:
        bo = y - H
        q.r(x0, bo - tief, xk - x0 - 1, tief, box[0])
        q.r(x0, bo - 1, xk - x0 - 1, 1, box[1])
        q.r(x0, bo, xk - x0 - 1, H + 1, box[1])
        q.r(x0, bo, xk - x0 - 1, 1, box[0])
        q.r(x0, y - 2, xk - x0 - 1, 3, box[2])
        q.r(xk - 1, bo + 2, 1, H, "u1")
    if zier:
        zier(q, x0, y - H, xk - x0 - 1, H)
    q.r(x0, y - 3, 2, 3, "x3")
    rad(q, x1 - max(9, haube // 2 + 3), g - 5)
    if L > 62:
        zwilling(q, x0 + 11, g - 5)
    else:
        rad(q, x0 + 12, g - 5)
    q.umriss("u1")
    q.sch |= q.vieleck([(x0, g - 2), (x1 + 6, g - 2), (x1 + 7, g + 4), (x0 + 5, g + 4)])
    return q


def kasten_uo(L, kf, box, W=28, vorn=True, H=16, haube=0, zier=None, kab=12, dachzier=None):
    """Lastwagen von vorn (vorn=True, fährt nach unten) oder hinten; H = Höhe der sichtbaren Stirnseite."""
    q = B(W + 14, L + H + 14, 5 + W // 2, L + H + 8)
    x, y = 5, 3
    for yy in (8, L + H - 4):
        for xx in (x - 1, x + W - 3):
            q.r(xx, yy, 4, 9, "a0")
    if vorn:
        lk = L - kab - haube
        b_ = box or kf
        q.r(x, y, W, lk, b_[0])
        q.r(x + W - 2, y, 2, lk, b_[1])
        q.r(x, y + lk - 1, W, 1, b_[2])
        yk = y + lk
        q.r(x + 2, yk, W - 4, kab, kf[0])
        q.r(x + W - 4, yk, 2, kab, kf[1])
        yf = yk + kab
        m = q.vieleck([(x + 2, yf), (x + W - 2, yf), (x + W - 1, yf + 8), (x + 1, yf + 8)])
        q.r(x + 1, yf, W - 2, H if not haube else 8, kf[1])
        q.maske(m & q.rm(x + 3, yf, W - 6, 7), "m0")
        q.maske(m & q.rm(x + 3, yf, W - 6, 7) & q.vieleck([(x + 10, yf), (x + 15, yf), (x + 11, yf + 8), (x + 6, yf + 8)]), "m2")
        q.r(x + W // 2 - 1, yf, 1, 7, kf[1])
        yg = yf + 8
        if haube:
            q.r(x + 3, yg, W - 6, haube, kf[0])
            q.r(x + W - 5, yg, 2, haube, kf[1])
            q.r(x, yg + 3, 3, haube, kf[1])
            q.r(x + W - 3, yg + 3, 3, haube, kf[2])
            yg += haube
        q.r(x, yg, W, 9, kf[1])
        q.r(x, yg, W, 1, kf[0])
        q.r(x + 7, yg + 2, W - 14, 4, "u1")
        for yy in (yg + 2, yg + 4):
            q.r(x + 7, yy, W - 14, 1, "t1")
        for xx in (x + 2, x + W - 6):
            q.r(xx, yg + 2, 4, 3, "x0")
        q.r(x - 1, yg + 7, W + 2, 2, "t1")
        for xx in (x - 3, x + W + 1):           # Spiegel
            q.r(xx, yf + 1, 2, 5, "a1")
        unten = yg + 9
    else:
        q.r(x + 2, y, W - 4, kab, kf[0])
        q.r(x + 2, y, W - 4, 2, "m1")
        b_ = box or kf
        q.r(x, y + kab, W, L - kab, b_[0])
        q.r(x + W - 2, y + kab, 2, L - kab, b_[1])
        q.r(x, y + kab, W, 1, b_[0])
        yr = y + L
        q.r(x, yr, W, H, b_[1])
        q.r(x, yr, W, 1, b_[0])
        q.r(x + W // 2, yr + 2, 1, H - 6, b_[2])
        q.r(x + W // 2 - 3, yr + H // 2, 2, 3, "t0")
        q.r(x + W // 2 + 2, yr + H // 2, 2, 3, "t0")
        q.r(x, yr + H - 4, W, 4, b_[2])
        for xx in (x + 1, x + W - 5):
            q.r(xx, yr + H - 4, 4, 3, "x3")
        q.r(x + W // 2 - 4, yr + H - 4, 8, 3, "w0")
        q.r(x - 1, yr + H, W + 2, 2, "t1")
        unten = yr + H + 2
    if dachzier:
        dachzier(q, x, y)
    else:                   # Sicken und Lüftungsklappe
        y0, l = (y, L - kab - haube) if vorn else (y + kab, L - kab)
        for yy in range(y0 + 7, y0 + l - 3, 8):
            q.r(x + 2, yy, W - 5, 1, b_[1])
        q.r(x + W // 2 - 4, y0 + 11, 8, 7, b_[2])
        q.r(x + W // 2 - 4, y0 + 11, 7, 6, "t1")
        q.r(x + W // 2 - 3, y0 + 13, 5, 1, "a2")
    if zier:
        zier(q, x, y)
    q.umriss("u1")
    q.ay = unten + 1
    q.sch |= q.rm(x + 5, 8, W + 3, unten - 5)
    return q


def lw_zier(q, x, y, w, h):
    q.r(x, y + 12, w, 3, "t4")
    q.r(x + 9, y + 2, 13, 9, "h4")          # Paketzeichen
    q.r(x + 9, y + 2, 13, 1, "w0")
    q.r(x + 14, y + 2, 3, 9, "t7")
    q.r(x + w - 14, y + 4, 1, h - 5, "t2")


def laster_zier(q, x, y, w, h):
    for xx in range(x + 4, x + w, 6):
        q.r(xx, y + 1, 1, h - 3, "w1")
    q.r(x, y + 8, w, 5, "t7")
    q.r(x, y + 12, w, 1, "t6")
    q.karte(x + w // 2 - 6, y + 5, "....##......\n..######....\n.########...\n############\n############\n.########...\n..######....\n....##......", {"#": "t13"})


def eis_zier(q, x, y, w, h):
    """Eiswagen: Verkaufsluke mit Markise, Tupfen, Riesenwaffel auf dem Dach."""
    for i, xx in enumerate(range(x + 1, x + w + 14, 5)):
        q.r(xx, y + h - 4 - (i % 2), 3, 2, ("t12", "t13", "m3")[i % 3])
    q.r(x + 8, y + 5, 22, 10, "u1")
    for i, f in enumerate(("t8", "w0", "h2", "m4")):
        q.r(x + 10 + i * 5, y + 11, 3, 4, "h4")
        q.r(x + 9 + i * 5, y + 8, 4, 3, f)
    q.r(x + 7, y + 15, 24, 2, "t1")
    markise(q, x + 6, y + 1, 26, 4, ("t8", "t0"), 4)
    e = B(q.w, q.h)
    e.karte(x + 12, 1, """
....rr....
...ttt....
..tttttt..
..wwwwww..
.wwwwwwww.
.pppppppp.
pppppppppp
.hchchchc.
.chchchch.
..hchchc..
..chchch..
...hchc...
...chch...
....hc....
""", {"r": "t7", "t": "h2", "w": "w0", "p": "t8", "h": "h4", "c": "h3"})
    e.umriss("u1")
    q.drauf(e)


def eis_dach(q, x, y):
    e = B(q.w, q.h)
    e.karte(x + 9, y + 14, ".rr.......\n.tttt.....\ntttttt....\nwwwwwwww..\nwwwwwwwww.\npppppppppp\npppppppppp\n.hchchchc.\n.chchchch.\n..hchchc..\n..chchch..\n...hchc...\n....hc....",
            {"r": "t7", "t": "h2", "w": "w0", "p": "t8", "h": "h4", "c": "h3"})
    e.umriss("u1")
    q.drauf(e)


ROSAW, WEISSC, OLIVP = ("t0", "w6", "w7", "h2"), ("t0", "w0", "w1", "b1"), ("g3", "g2", "g1", "g0")


def bus_s():
    L, g, x0 = 80, 52, 4
    q = B(L + 10, 60, x0 + L // 2, g)
    y = g - 9
    q.r(x0 + 2, y, L - 4, 4, "a0")
    q.r(x0 + 1, y - 38, L - 3, 11, "t0")
    q.r(x0 + 1, y - 28, L - 3, 1, "t1")
    q.r(x0, y - 27, L, 28, "w0")
    q.r(x0, y - 12, L, 13, "z3")
    q.r(x0, y - 12, L, 1, "t13")
    q.r(x0, y - 2, L, 3, "z1")
    for i in range(6):
        xx = x0 + 3 + i * 11
        q.r(xx, y - 24, 9, 10, "m0")
        q.l(xx + 6, y - 23, xx + 2, y - 15, "m2")
        q.leucht(xx, y - 24, 9, 10)
        if i % 2 == 0:
            q.r(xx + 2, y - 19, 4, 5, ("k3", "k2", "k4")[i // 2])
            q.r(xx + 2, y - 20, 4, 2, "h0")
    q.r(x0 + 69, y - 24, 8, 23, "m0")               # Tür
    q.r(x0 + 73, y - 24, 1, 23, "t1")
    q.r(x0 + 70, y - 22, 2, 8, "m2")
    for i, xx in enumerate((8, 20, 31, 44)):          # Gepäck auf dem Dach
        q.r(x0 + xx, y - 41 - i % 2 * 2, 9, 7 + i % 2 * 2, ("h3", "t4", "t10", "t7")[i])
        q.r(x0 + xx, y - 41 - i % 2 * 2, 9, 1, ("h4", "t5", "g4", "t8")[i])
        q.r(x0 + xx + 4, y - 41 - i % 2 * 2, 1, 7, "u1")
    q.r(x0 + L - 2, y - 5, 2, 4, "x0")
    q.r(x0, y - 5, 2, 4, "x3")
    q.r(x0 + L - 4, y + 1, 6, 2, "t1")
    q.r(x0 - 2, y + 1, 6, 2, "t1")
    rad(q, x0 + 17, g - 5)
    rad(q, x0 + 60, g - 5)
    q.umriss("u1")
    q.sch |= q.vieleck([(x0, g - 2), (x0 + L + 6, g - 2), (x0 + L + 7, g + 4), (x0 + 5, g + 4)])
    return q


def bus_dach(q, x, y):
    for i, (dx, dy) in enumerate(((4, 12), (14, 16), (5, 24), (15, 30))):
        q.r(x + dx, y + dy, 9, 8, ("h3", "t4", "t10", "t7")[i])
        q.r(x + dx, y + dy, 9, 1, ("h4", "t5", "g4", "t8")[i])
        q.r(x + dx, y + dy + 6, 9, 2, "u1")
        q.r(x + dx + 4, y + dy, 1, 7, "u1")


def bus_u():
    q = kasten_uo(66, WEISSC, WEISSC, 30, True, 16, dachzier=bus_dach)
    y = q.ay - 10
    q.r(5, y - 1, 30, 2, "t13")
    q.r(5, y + 1, 30, 1, "z3")
    q.r(12, y - 13, 16, 3, "u1")
    q.r(14, y - 12, 12, 1, "x2")
    return q


def bus_o():
    q = kasten_uo(62, WEISSC, WEISSC, 30, False, 20, dachzier=bus_dach)
    y = q.ay - 23
    q.r(8, y + 3, 24, 7, "m0")
    q.leucht(8, y + 3, 24, 7)
    q.r(5, y + 12, 30, 5, "z3")
    q.r(5, y + 12, 30, 1, "t13")
    return q


def plane_zier(q, x, y, w, h):
    """Militärplane: gewölbte Bögen, Schnürung unten."""
    for i, xx in enumerate(range(x, x + w, 9)):
        q.r(xx, y - 8, 1, h + 4, "g1")
        q.r(xx + 1, y - 9, 3, h + 3, "g3" if i % 2 == 0 else "g2")
    q.r(x, y + h - 8, w, 8, "g1")
    q.r(x, y + h - 8, w, 1, "g2")
    q.r(x, y + h - 9, w, 1, "g0")
    for xx in range(x + 2, x + w, 5):
        q.p(xx, y + h - 10, "e4")
    q.p(x, y - 9, "g1")
    q.da[y - 9, x] = q.da[y - 9, x + w - 1] = False


def nach(q, f):
    f(q, 5, 3)
    return q


def blau(q, x, y):
    """Blauer Streifen rund um den Lieferwagen."""
    m = q.rm(x, q.ay - 12, 28, 2) & q.da
    for yy, xx in zip(*np.nonzero(m)):
        if tuple(q.c[yy, xx]) in (F["w0"], F["t0"], F["w1"]):
            q.p(xx, yy, "t4")


def heckplane(q, x, y):
    """Offene Plane hinten: dunkles Inneres über der Ladeklappe."""
    yr = q.ay - 23
    q.r(x + 4, yr + 1, 22, 9, "u1")
    q.r(x + 14, yr + 1, 2, 9, "g1")
    q.r(x + 4, yr + 10, 22, 1, "g3")


def plane_dach(q, x, y):
    for yy in range(y + 3, y + 38, 8):
        q.r(x + 1, yy, 26, 1, "g1")
        q.r(x + 1, yy + 1, 24, 2, "g4")


OLIVD = ("g2", "g1", "g0", "l0")
for _n, _s, _u, _o, _f in (
    ("lieferwagen", lambda: kasten_s(58, 19, WEISSC, WEISSC, 21, 9, zier=lw_zier), lambda: nach(kasten_uo(52, WEISSC, WEISSC, 28, True), blau), lambda: nach(kasten_uo(48, WEISSC, WEISSC, 28, False), blau), 2),
    ("laster", lambda: kasten_s(76, 20, ROT, WEISSC, 26, 9, 5, laster_zier), lambda: kasten_uo(64, ROT, WEISSC, 30, True), lambda: kasten_uo(58, ROT, WEISSC, 30, False, 22), 3),
    ("tarnlaster", lambda: kasten_s(62, 18, ROSAW, ROSAW, 23, 9, zier=eis_zier), lambda: kasten_uo(56, ROSAW, ROSAW, 28, True, dachzier=eis_dach),
     lambda: kasten_uo(52, ROSAW, ROSAW, 28, False, 18, dachzier=eis_dach), 3),
    ("bus", bus_s, bus_u, bus_o, 3),
    ("militaer", lambda: kasten_s(76, 26, OLIVD, OLIVP, 24, 9, 7, plane_zier, haube=12), lambda: kasten_uo(66, OLIVD, OLIVP, 30, True, haube=9, dachzier=plane_dach),
     lambda: nach(kasten_uo(60, OLIVD, OLIVP, 30, False, 20, dachzier=lambda q, x, y: plane_dach(q, x, y + 14)), heckplane), 3)):
    eintrag(_n + "_s", _s, (_f, 1))
    eintrag(_n + "_u", _u, (1, _f))
    eintrag(_n + "_o", _o, (1, _f))


# ---------------------------------------------------------------- Boote, Flugzeug, Bahn


def gischt(q, x0, x1, y):
    for x in range(x0, x1, 7):
        q.karte(x, y, R.choice(("###..\n..###", ".###.\n##..#", "####.\n.###.")), {"#": "t0"})
    for x in range(x0 + 3, x1 - 3, 9):
        q.karte(x, y + 2, ".###", {"#": "m4"})


@sprite(3, 1)
def boot():
    """Schnellboot mit Außenborder, Bug nach rechts."""
    q = B(80, 42, 36, 34)
    q.poly([(10, 16), (54, 14), (72, 11), (60, 22), (56, 24), (10, 24)], "t0")       # Deck
    q.poly([(9, 23), (52, 23), (74, 11), (64, 28), (54, 34), (13, 34)], "t0")
    q.poly([(9, 26), (60, 26), (69, 20), (64, 28), (54, 34), (13, 34)], "t7")
    q.poly([(11, 30), (61, 30), (54, 34), (13, 34)], "t6")
    q.l(9, 25, 58, 25, "t13")
    q.l(58, 25, 72, 13, "t13")
    q.poly([(14, 16), (42, 15), (42, 22), (14, 22)], "h1")                             # Cockpit
    for x in (16, 26):
        q.r(x, 12, 4, 9, "t0")
        q.r(x, 17, 8, 4, "t0")
        q.r(x, 20, 8, 1, "t1")
        q.r(x + 1, 13, 1, 5, "t8")
    q.poly([(39, 8), (41, 8), (50, 17), (43, 19)], "m3")
    q.l(39, 8, 49, 17, "t1")
    q.r(35, 14, 1, 5, "a1")
    q.r(50, 17, 9, 1, "t1")
    q.r(3, 14, 8, 8, "a1")                                                            # Motor
    q.r(3, 14, 8, 2, "t7")
    q.r(3, 13, 7, 1, "a2")
    q.r(5, 22, 3, 12, "a2")
    q.r(13, 6, 1, 10, "t1")
    q.r(5, 6, 8, 5, "t13")
    q.r(5, 9, 8, 2, "h3")
    q.umriss("u1")
    q.r(0, 35, 80, 7, "u1")
    q.da[35:] = False
    gischt(q, 2, 66, 33)
    return q


def container(q, x, y, w, h, f, tief=6):
    """Container, x/y = linke obere Ecke der Vorderseite."""
    q.r(x, y - tief, w, tief, f[0])
    for xx in range(x + 2, x + w - 1, 4):
        q.r(xx, y - tief + 1, 1, tief - 1, f[1])
    q.r(x, y, w, h, f[1])
    q.r(x, y, w, 1, f[0])
    for xx in range(x + 2, x + w - 1, 3):
        q.r(xx, y + 2, 1, h - 3, f[2])
    q.r(x, y + h - 1, w, 1, f[2])
    q.r(x + w - 1, y - tief, 1, h + tief, f[2])
    q.r(x - 1, y - tief, 1, h + tief, "u1")


CF = (ROT, ("m4", "m3", "m2", "m1"), ("t13", "h3", "h2", "h1"), ("t10", "t9", "l0", "u1"), MARINE, ORANGE)


@sprite(8, 3)
def frachter():
    """Küstenfrachter: Aufbau links, Ladekran, Container, Bug nach rechts."""
    q = B(212, 128, 100, 112)
    dk = 78         # Deckhöhe vorn
    q.poly([(10, dk - 20), (160, dk - 20), (190, dk - 14), (200, dk - 12), (176, dk), (10, dk)], "e1")      # Deck
    for x in range(14, 176, 6):
        q.l(x, dk - 19, x, dk - 1, "e0")
    q.poly([(8, dk), (170, dk), (203, dk - 14), (190, 100), (178, 112), (16, 112), (8, 100)], "t4")         # Rumpf
    q.poly([(8, 97), (192, 97), (178, 112), (16, 112), (10, 104)], "z1")
    q.poly([(12, 106), (184, 106), (178, 112), (16, 112)], "z0")
    q.maske(q.vieleck([(8, 93), (195, 93), (192, 97), (8, 97)]), "t0")
    q.l(8, dk, 170, dk, "t0")
    q.l(170, dk, 203, dk - 14, "t0")
    q.l(8, dk + 1, 170, dk + 1, "t5")
    for x in range(58, 160, 14):
        q.r(x, 84, 4, 4, "t1")
        q.r(x + 1, 85, 2, 2, "m0")
        if x % 4 == 0:
            q.leucht(x + 1, 85, 2, 2)
    for x, y, h in ((40, 82, 8), (96, 90, 5), (150, 83, 9), (128, 99, 5)):      # Roststreifen
        q.r(x, y, 1, h, "z1")
        q.r(x + 1, y + 1, 1, h - 3, "z1")
    q.r(178, 80, 2, 9, "a1")                                                   # Anker
    q.karte(174, 87, "#...#...#\n##..#..##\n.#######.\n...###...", {"#": "a1"})
    for x in range(12, 170, 6):                                                # Reling hinten
        q.r(x, dk - 26, 1, 6, "t0")
    q.r(12, dk - 27, 150, 1, "t0")
    # Container
    for i, (x, y) in enumerate(((66, 58), (92, 58), (144, 60), (66, 44), (92, 44), (66, 72), (92, 72), (144, 72), (79, 30))):
        container(q, x, y, 25, 13, CF[(i * 5 + 1) % 6])
    # Aufbau
    for x, y, w, h in ((12, 50, 46, 28), (16, 32, 38, 18), (12, 16, 44, 16)):
        q.r(x, y, w, h, "t0")
        q.r(x + w - 4, y, 4, h, "t1")
        q.r(x, y + h - 1, w, 1, "t2")
        q.r(x - 2, y - 2, w + 4, 3, "z3")
        q.r(x - 2, y - 2, w + 4, 1, "z4")
    q.r(12, 6, 44, 8, "t1")
    q.r(15, 20, 38, 8, "m0")
    for x in range(22, 52, 8):
        q.r(x, 20, 1, 8, "t0")
    q.leucht(15, 20, 38, 8)
    for y in (38, 57, 66):
        for x in range(18, 50, 9):
            q.r(x, y, 5, 5, "m0")
            q.r(x, y, 5, 1, "u0")
            q.p(x + 3, y + 1, "m2")
            if (x + y) % 5 < 3:
                q.leucht(x, y, 5, 5)
    q.r(22, 0, 13, 12, "z3")                                                # Schornstein
    q.r(22, 4, 13, 3, "t0")
    q.r(33, 0, 2, 12, "z2")
    q.r(23, 0, 11, 1, "u0")
    q.r(46, 0, 1, 9, "t1")
    q.r(43, 2, 7, 1, "t1")
    # Ladekran
    q.r(122, 38, 7, 40, "t13")
    q.r(122, 38, 2, 40, "h4")
    q.r(127, 38, 2, 40, "h3")
    q.r(119, 34, 13, 10, "t13")
    q.r(120, 36, 6, 5, "m1")
    q.l(130, 36, 172, 14, "t13", 3)
    q.l(130, 39, 172, 17, "h3")
    for i in range(6):
        q.r(135 + i * 6, 34 - i * 3, 1, 3, "h2")
    q.l(125, 26, 172, 14, "a1")
    q.r(125, 25, 1, 10, "a1")
    q.r(173, 17, 1, 28, "a1")
    q.r(171, 45, 5, 4, "t7")
    q.umriss("u1")
    q.da[113:] = False
    gischt(q, 4, 186, 110)
    return q


@sprite(5, 4)
def flugzeug():
    """Zweimotoriges Frachtflugzeug, Nase nach rechts, von schräg oben."""
    q = B(140, 116, 64, 92)
    # hinterer Flügel (oben)
    q.poly([(56, 48), (84, 48), (76, 8), (62, 8)], "t0")
    q.poly([(56, 48), (61, 48), (65, 8), (62, 8)], "t1")
    q.r(62, 5, 15, 8, "t7")
    q.r(62, 5, 15, 2, "t8")
    q.poly([(12, 50), (24, 50), (22, 34), (14, 34)], "t0")
    q.r(14, 32, 9, 5, "t7")
    # Rumpf
    r = q.vieleck([(8, 47), (30, 42), (96, 40), (112, 44), (122, 51), (112, 60), (96, 64), (40, 62), (10, 54)])
    q.maske(r, "t0")
    q.maske(r & q.vieleck([(8, 52), (122, 53), (122, 70), (8, 70)]), "t1")
    q.maske(r & q.vieleck([(8, 60), (122, 60), (122, 70), (8, 70)]), "t2")
    q.maske(r & q.rm(0, 53, 140, 3), "t7")
    q.maske(r & q.rm(112, 40, 20, 24), "t7")
    q.maske(r & q.rm(112, 40, 20, 9), "t8")
    for x in range(42, 92, 8):
        q.r(x, 48, 4, 4, "m0")
        q.p(x + 2, 48, "m2")
        if x % 3:
            q.leucht(x, 48, 4, 4)
    q.poly([(97, 43), (107, 44), (110, 51), (98, 51)], "m1")
    q.l(100, 44, 104, 50, "m3")
    q.r(102, 43, 1, 8, "t1")
    q.r(30, 48, 9, 12, "t1")                    # Ladetür
    q.rahmen(30, 48, 9, 12, "t2")
    # Leitwerk
    q.poly([(6, 48), (24, 46), (12, 18), (4, 18)], "t7")
    q.poly([(6, 48), (9, 48), (7, 18), (4, 18)], "t6")
    q.poly([(5, 28), (15, 28), (17, 33), (5, 33)], "t0")
    # vorderer Flügel
    f = q.vieleck([(54, 58), (86, 58), (77, 100), (62, 100)])
    q.maske(f, "t0")
    q.maske(q.vieleck([(54, 58), (62, 58), (66, 100), (62, 100)]), "t1")
    q.l(58, 62, 64, 96, "t2")
    q.r(62, 96, 16, 7, "t7")
    q.r(62, 101, 16, 2, "t6")
    q.maske(q.vieleck([(8, 56), (22, 55), (19, 70), (12, 70)]), "t0")
    q.r(12, 68, 8, 4, "t7")
    # Motoren mit Propellern
    for y in (24, 76):
        q.r(68, y, 26, 9, "t4")
        q.r(68, y, 26, 2, "t5")
        q.r(68, y + 7, 26, 2, "t3")
        q.r(94, y + 1, 3, 7, "a1")
        q.r(97, y + 3, 3, 3, "t7")
        q.r(98, y - 7, 2, 10, "a1")
        q.r(98, y + 6, 2, 10, "a1")
        q.r(98, y - 7, 2, 2, "t13")
        q.r(98, y + 14, 2, 2, "t13")
    q.umriss("u1")
    q.sch |= np.roll(np.roll(q.da, 7, 1), 7, 0)
    return q


def gleisfahrgestell(q, xs, y):
    for x in xs:
        q.r(x - 10, y - 8, 20, 4, "a0")
        for dx in (-6, 6):
            q.e(x + dx, y - 4, 4, 4, "a1")
            q.e(x + dx, y - 4, 2, 2, "a3")


def bahn_s(L, H, wand, dach, zier, tief=9):
    g = H + tief + 14
    q = B(L + 12, g + 8, 6 + L // 2, g)
    x, y = 6, g - 7
    q.r(x, y - 2, L, 4, "a0")
    q.r(x - 4, y - 1, 4, 3, "a1")
    q.r(x + L, y - 1, 4, 3, "a1")
    gleisfahrgestell(q, (x + 14, x + L - 14), g)
    q.r(x, y - 2 - H, L, H, wand[1])
    q.r(x, y - 5, L, 3, wand[2])
    q.r(x - 1, y - 2 - H - tief, L + 2, tief, dach[0])
    q.r(x - 1, y - 3 - H - tief // 2, L + 2, tief // 2, dach[1])
    q.r(x - 1, y - 3 - H, L + 2, 1, dach[2])
    zier(q, x, y - 2 - H, L, H)
    q.umriss("u1")
    q.sch |= q.rm(x + 4, g - 2, L + 5, 7)
    return q


def lok_s():
    """Diesellok: rote Motorhaube, erhöhte Kabine, gelber Streifen, Warnlichter."""
    L, g, x = 90, 50, 6
    q = B(L + 12, 58, 6 + L // 2, g)
    q.r(x, 41, L, 4, "a0")
    gleisfahrgestell(q, (x + 16, x + L - 16), g)
    q.r(x - 4, 42, 4, 3, "a1")
    q.r(x + L, 42, 4, 3, "a1")
    q.r(x + 38, 44, 14, 5, "a1")
    q.r(x + 1, 13, 55, 8, "t8")                 # Haubendach
    for xx in (x + 8, x + 24, x + 40):
        q.r(xx, 14, 10, 5, "t6")
        q.r(xx + 1, 15, 8, 1, "a1")
        q.r(xx + 1, 17, 8, 1, "a1")
    q.r(x + 1, 21, 55, 20, "t7")
    for i in range(9):
        q.r(x + 5 + i * 5, 24, 3, 7, "t6")
    q.r(x + 78, 18, 11, 6, "t8")
    q.r(x + 78, 24, 12, 17, "t7")
    q.r(x + 54, 4, 26, 9, "w0")                 # Kabine
    q.r(x + 54, 11, 26, 2, "w1")
    q.r(x + 55, 13, 24, 28, "t7")
    q.r(x + 55, 13, 24, 1, "t6")
    for xx in (x + 57, x + 68):
        q.r(xx, 15, 9, 9, "m0")
        q.l(xx + 6, 16, xx + 3, 23, "m2")
        q.leucht(xx, 15, 9, 9)
    q.r(x + 59, 27, 7, 14, "t6")
    q.r(x + 1, 33, L - 1, 3, "t13")
    q.r(x + 1, 38, L - 1, 3, "t6")
    for xx in range(x + 3, x + 55, 7):          # Geländer
        q.r(xx, 31, 1, 10, "t0")
    q.r(x + 2, 30, 52, 1, "t0")
    q.r(x + L - 2, 26, 2, 4, "x0")
    q.r(x + 1, 26, 2, 3, "x3")
    q.r(x + 66, 1, 4, 3, "x2")
    q.umriss("u1")
    q.sch |= q.rm(x + 4, g - 2, L + 5, 7)
    return q


def bahn_uo(L, W, H, dach, stirn, zier):
    """Bahnfahrzeug längs gesehen; Stirnseite unten."""
    q = B(W + 12, L + H + 14, 5 + W // 2, L + H + 8)
    x, y = 5, 3
    q.r(x, y, W, L, dach[0])
    q.r(x, y, 2, L, dach[1])
    q.r(x + W - 4, y, 4, L, dach[1])
    q.r(x + W - 1, y, 1, L, dach[2])
    q.r(x, y + L, W, H, stirn[1])
    q.r(x, y + L, W, 1, stirn[0])
    q.r(x + W - 2, y + L, 2, H, stirn[2])
    q.r(x + 1, y + L + H, W - 2, 4, "a0")
    for xx in (x + 3, x + W - 7):
        q.r(xx, y + L + H, 4, 3, "a2")
    zier(q, x, y, y + L)
    q.umriss("u1")
    q.sch |= q.rm(x + 5, 8, W + 3, L + H)
    return q


def lok_u_zier(q, x, y, ys):
    for yy in (y + 5, y + 17, y + 29):
        q.r(x + 7, yy, 16, 8, "t6")
        q.r(x + 9, yy + 2, 12, 1, "a1")
        q.r(x + 9, yy + 5, 12, 1, "a1")
    q.r(x - 1, y + 42, 32, 20, "w0")
    q.r(x + 27, y + 42, 4, 20, "w1")
    q.r(x + 13, y + 46, 4, 4, "x2")
    q.r(x, y + 62, 30, 9, "t7")
    for xx in (x + 3, x + 16):
        q.r(xx, y + 63, 11, 7, "m0")
        q.l(xx + 6, y + 63, xx + 3, y + 69, "m2")
        q.leucht(xx, y + 63, 11, 7)
    q.r(x + 2, y + 71, 24, ys - y - 71, "t8")
    q.r(x + 5, ys + 3, 4, 4, "x0")
    q.r(x + 21, ys + 3, 4, 4, "x0")
    q.r(x, ys + 9, 30, 3, "t13")
    for i in range(5):
        q.poly([(x + 1 + i * 6, ys + 17), (x + 4 + i * 6, ys + 13), (x + 7 + i * 6, ys + 13), (x + 4 + i * 6, ys + 17)], "t13")


def lok_o_zier(q, x, y, ys):
    q.r(x + 2, y, 24, 9, "t8")
    q.r(x - 1, y + 9, 32, 20, "w0")
    q.r(x + 27, y + 9, 4, 20, "w1")
    q.r(x + 13, y + 14, 4, 4, "x2")
    for yy in (y + 34, y + 47, y + 60):
        q.r(x + 7, yy, 16, 9, "t6")
        q.r(x + 9, yy + 2, 12, 1, "a1")
        q.r(x + 9, yy + 5, 12, 1, "a1")
    q.r(x + 4, ys + 3, 4, 3, "x3")
    q.r(x + 22, ys + 3, 4, 3, "x3")
    q.r(x + 11, ys + 2, 8, 7, "t6")
    q.r(x, ys + 10, 30, 3, "t13")


def gw_zier(q, x, y, w, h):
    for xx in range(x + 3, x + w, 4):
        q.r(xx, y, 1, h, "s4")
    q.r(x + 27, y + 1, 26, h - 1, "z2")
    for xx in range(x + 31, x + 53, 4):
        q.r(xx, y + 1, 1, h - 1, "z1")
    q.l(x + 28, y + h - 4, x + 51, y + 3, "z0", 2)
    q.r(x + 26, y, 1, h, "u1")
    q.r(x + 53, y, 1, h, "u1")
    q.r(x + 48, y + h // 2, 2, 4, "t1")
    q.r(x + 15, y, 64, 1, "t1")
    for xx in (x + 1, x + w - 3):
        q.r(xx, y, 2, h, "s4")
    q.r(x + 7, y + 6, 11, 7, "w0")
    q.r(x + 9, y + 8, 7, 1, "s4")
    q.r(x + 9, y + 10, 5, 1, "s4")


def pw_zier(q, x, y, w, h):
    q.r(x, y, w, h - 13, "w0")
    q.r(x, y + h - 13, w, 1, "t13")
    for i in range(7):
        xx = x + 11 + i * 10
        q.r(xx, y + 3, 8, 8, "m0")
        q.l(xx + 5, y + 3, xx + 2, y + 10, "m2")
        q.leucht(xx, y + 3, 8, 8)
    for xx in (x + 2, x + w - 9):
        q.r(xx, y + 2, 7, h - 2, "t6")
        q.r(xx + 2, y + 4, 3, 7, "m0")


def dachluken(f):
    def zier(q, x, y, ys):
        for yy in range(y + 8, ys - 6, 14):
            q.r(x + 2, yy, 25, 1, f)
            q.r(x + 11, yy + 4, 8, 5, f)
            q.r(x + 11, yy + 4, 7, 4, "t1")
        q.r(x + 10, ys + 3, 10, 14, "u1")
        q.r(x + 11, ys + 4, 8, 13, f)
        q.r(x + 3, ys + 13, 3, 3, "x3")
        q.r(x + 24, ys + 13, 3, 3, "x3")
    return zier


ROSTB = ("s5", "s5", "s4", "h0")
eintrag("lok_s", lok_s, (4, 1))
eintrag("lok_u", lambda: bahn_uo(82, 30, 19, ROT, ROT, lok_u_zier), (1, 4))
eintrag("lok_o", lambda: bahn_uo(78, 30, 19, ROT, ROT, lok_o_zier), (1, 4))
eintrag("gueterwagen_s", lambda: bahn_s(80, 26, ROSTB, GRAU, gw_zier), (4, 1))
eintrag("gueterwagen_u", lambda: bahn_uo(72, 30, 21, GRAU, ROSTB, dachluken("s1")), (1, 4))
eintrag("personenwagen_s", lambda: bahn_s(90, 27, ROT, STAHL, pw_zier), (4, 1))
eintrag("personenwagen_u", lambda: bahn_uo(82, 30, 21, STAHL, ROT, dachluken("t2")), (1, 4))


# ================================================================ Zäune (genau ein Feld lang, nahtlos)


def zaunfeld(hoch):
    return B(24, hoch + 5, 12, hoch + 2)


def lattenzaun(ramp, hoch, breite, spitz=True, luecke=1, riegel=(5, 13)):
    q = zaunfeld(hoch)
    g = q.ay
    for y in riegel:
        q.r(0, g - y - 2, 24, 2, ramp[2])
        q.r(0, g - y, 24, 1, "u1")
    for i, x in enumerate(range(0, 24, breite)):
        d = (0, 1, 0, 0, 1, 0)[i % 6] if not spitz else 0
        w = breite - luecke
        q.r(x, g - hoch + d + 1, w, hoch - 1 - d, ramp[1] if i % 4 != 2 else ramp[0])
        q.r(x, g - hoch + d + 1, 1, hoch - 1 - d, ramp[0])
        q.r(x + w - 1, g - hoch + d + 1, 1, hoch - 1 - d, ramp[2])
        if spitz:
            q.r(x + 1, g - hoch, w - 2, 1, ramp[0])
        q.r(x, g - hoch + d, w, 1, "u1")
        if spitz:
            q.r(x + 1, g - hoch - 1, w - 2, 1, "u1")
        if luecke:
            q.r(x + w, g - hoch + 2 + d, luecke, hoch - 2 - d, "u1") if not spitz else None
        q.r(x, g - 1, w, 1, ramp[3])
    q.sch |= q.rm(0, g, 24, 3)
    return q


def zaun_laengs(ramp, hoch, w=5, muster=None):
    """Zaun in y-Richtung von oben gesehen: Oberkante als Streifen, das vordere Stirnstück zeigt die Höhe."""
    q = B(w + 12, 24 + hoch + 4, w // 2 + 2, 24 + hoch + 1)
    g = q.ay
    x = 2
    q.r(x - 1, g - 24 - hoch, w + 2, 24 + hoch, "u1")
    q.r(x, g - 24 - hoch, w, 24, ramp[1])
    q.r(x, g - 24 - hoch, 1, 24, ramp[0])
    q.r(x + w - 1, g - 24 - hoch, 1, 24, ramp[2])
    for y in range(g - 24 - hoch, g - hoch, 4 if muster is None else muster):
        q.r(x, y, w, 1, ramp[3])
    q.r(x, g - hoch, w, hoch - 1, ramp[2])
    q.r(x, g - hoch, 1, hoch - 1, ramp[1])
    q.sch |= q.rm(x + w + 1, g - 24, 5, 24)
    return q


@sprite(1, 1)
def zaun_h():
    """Weißer Lattenzaun."""
    return lattenzaun(WEISS, 18, 6, True, 2, (4, 11))


@sprite(1, 1)
def zaun_v():
    return zaun_laengs(WEISS, 17, 4, 6)


@sprite(1, 1)
def zaun_brett():
    """Hoher Bretterzaun in verblichenem Orange."""
    q = lattenzaun(("z4", "z3", "z2", "z1"), 30, 6, False, 1, (6, 22))
    for x, y in ((2, 8), (8, 9), (14, 8), (20, 9), (3, 24), (15, 25)):
        q.p(x, y, "z1")
    q.r(9, 14, 1, 5, "z2")
    return q


@sprite(1, 1)
def zaun_brett_v():
    return zaun_laengs(("z4", "z3", "z2", "z1"), 29, 4, 6)


@sprite(1, 1)
def zaun_draht():
    """Maschendraht zwischen Rohrpfosten."""
    q = zaunfeld(27)
    g = q.ay
    for y in range(g - 24, g - 1):
        for x in range(24):
            if (x + y) % 6 == 0 or (x - y) % 6 == 0:
                q.p(x, y, "a3" if (x + y) % 6 else "t1")
    q.r(0, g - 26, 24, 2, "t1")
    q.r(0, g - 25, 24, 1, "a2")
    q.r(0, g - 2, 24, 1, "a2")
    q.r(0, g - 27, 3, 27, "t1")
    q.r(2, g - 27, 1, 27, "a2")
    q.r(0, g - 28, 3, 1, "u1")
    q.r(3, g - 24, 1, 23, "u1")
    q.sch |= q.rm(0, g, 24, 1) | q.rm(2, g, 6, 3)
    return q


@sprite(1, 1)
def zaun_draht_v():
    return zaun_laengs(STAHL, 26, 2, 8)


@sprite(1, 1)
def zaun_stein():
    """Lochsteinmauer der 60er."""
    q = zaunfeld(21)
    g = q.ay
    q.r(0, g - 21, 24, 21, "b2")
    for x in (0, 12):
        for y in (g - 18, g - 9):
            q.r(x, y, 12, 9, "b2")
            q.r(x, y, 12, 1, "b3")
            q.r(x + 11, y, 1, 9, "b1")
            q.karte(x + 1, y + 1, ".aaa..aaa.\naa.a..a.aa\na........a\n....bb....\na........a\naa.a..a.aa\n.aaa..aaa.", {"a": "u2", "b": "b1"})
    q.r(0, g - 21, 24, 3, "b3")
    q.r(0, g - 19, 24, 1, "b1")
    q.r(0, g - 22, 24, 1, "u1")
    q.r(0, g - 1, 24, 1, "b0")
    q.sch |= q.rm(0, g, 24, 3)
    return q


@sprite(1, 1)
def zaun_stein_v():
    return zaun_laengs(BETON, 20, 6, 12)


# ================================================================ Straße und Kleinkram


@sprite(1, 1)
def strommast():
    """Holzmast, Kopf 75 Kunstpixel über dem Anker."""
    q = B(60, 100, 26, 92)
    q.r(24, 10, 5, 82, "h2")
    q.r(24, 10, 1, 82, "h3")
    q.r(27, 10, 2, 82, "h1")
    for y in range(18, 90, 11):
        q.r(25, y, 1, 4, "h1")
    for y, w in ((17, 38), (27, 26)):
        q.r(26 - w // 2, y, w, 3, "h3")
        q.r(26 - w // 2, y + 2, w, 1, "h1")
        for x in (26 - w // 2 + 1, 26 - w // 2 + 7, 26 + w // 2 - 9, 26 + w // 2 - 3):
            q.r(x, y - 4, 2, 4, "w4")
            q.p(x, y - 4, "t0")
    q.l(19, 20, 25, 27, "h1")
    q.l(33, 20, 27, 27, "h1")
    q.r(29, 32, 8, 13, "a3")                # Trafo
    q.r(29, 32, 2, 13, "t1")
    q.r(29, 34, 8, 1, "a1")
    q.r(29, 42, 8, 1, "a1")
    q.r(23, 78, 7, 4, "t13")
    q.r(23, 78, 7, 1, "h4")
    q.umriss("u1")
    q.sch |= q.ellipse(30, 92, 8.5, 2.6)
    return q


def lampe(q, x, y):
    q.karte(x - 4, y, "..aaaa...\n.aaaaaab.\naaaaaaabb\n.xxxxxxx.\n..xyyxx..", {"a": "a2", "b": "a1", "x": "x1", "y": "x0"})


@sprite(1, 1)
def laterne():
    """Peitschenlaterne."""
    q = B(40, 80, 12, 74)
    q.r(11, 12, 3, 62, "a2")
    q.r(11, 12, 1, 62, "a3")
    q.r(13, 12, 1, 62, "a1")
    q.r(9, 68, 7, 6, "a1")
    q.r(9, 68, 7, 1, "a3")
    q.l(12, 12, 16, 7, "a2", 2)
    q.l(16, 7, 26, 6, "a2", 2)
    lampe(q, 27, 6)
    q.umriss("u1")
    q.sch |= q.ellipse(16, 74, 8.5, 2.4)
    return q


@sprite(1, 1)
def ampel():
    q = B(24, 64, 10, 59)
    q.r(9, 24, 3, 35, "a2")
    q.r(9, 24, 1, 35, "a3")
    q.r(7, 55, 7, 4, "a1")
    q.r(5, 3, 11, 24, "t13")
    q.r(14, 3, 2, 24, "h3")
    for y, f in ((5, "x3"), (12, "x2"), (19, "x5")):
        q.e(10, y + 3, 3, 3, "u1")
        q.r(8, y + 1, 4, 4, f)
        q.r(7, y - 1, 7, 1, "a1")
    q.umriss("u1")
    q.sch |= q.ellipse(14, 59, 8.5, 2.4)
    return q


def einfach(name, felder, zeilen, farben, umriss="u1", schatten=None):
    z = zeilen.strip("\n").split("\n")
    w = max(map(len, z))

    def f():
        q = B(w + 14, len(z) + 8, w // 2 + 4, len(z) + 4)
        ding(q, q.ax, q.ay, zeilen, farben, umriss, schatten)
        return q
    SPRITES[name] = (f, felder, {})


einfach("bank", (1, 1), """
.aaaaaaaaaaaaaaaaaaaaaaaaaaa.
.bbbbbbbbbbbbbbbbbbbbbbbbbbb.
...k.....................k...
.aaaaaaaaaaaaaaaaaaaaaaaaaaa.
.bbbbbbbbbbbbbbbbbbbbbbbbbbb.
...k.....................k...
aaaaaaaaaaaaaaaaaaaaaaaaaaaaa
ccccccccccccccccccccccccccccc
aaaaaaaaaaaaaaaaaaaaaaaaaaaaa
bbbbbbbbbbbbbbbbbbbbbbbbbbbbb
.kk.......................kk.
.kk.......................kk.
.kkk......................kkk
""", {"a": "h4", "b": "h3", "c": "h2", "k": "a1"})
einfach("muell", (1, 1), """
..gggggggggg..
.gGGGGGGGGGGg.
.uuuuuuuuuuuu.
..gaGaGaGaGG..
..gaGaGaGaGG..
..gawwwwwaGG..
..gawGGwwaGG..
..gawwGwwaGG..
..gawwwwwaGG..
..gaGaGaGaGG..
..gaGaGaGaGG..
..gaGaGaGaGG..
..gaGaGaGaGG..
...GGGGGGGG...
""", {"g": "t10", "G": "t9", "a": "g2", "w": "t0", "u": "u1"})
einfach("hydrant", (1, 1), """
....aa....
...abbc...
..abbbcc..
.aaaaaaaa.
...abbc...
...abbc...
.kkabbckk.
kkkabbckkk
.kkabbckk.
...abbc...
...abbc...
...abbc...
..aaaaaa..
..bbbbcc..
""", {"a": "t8", "b": "t7", "c": "t6", "k": "t13"})
einfach("briefkasten", (1, 1), """
...aaaaaa...r.
..aaaaaabb..r.
.aaaaaabbbb.r.
.ccccccbbbbrr.
.cccccccbbb...
.cuuuuccbbb...
.cccccccbbb...
.cccccccbbb...
.ddddddddd....
....hh........
....hi........
....hi........
....hi........
....hi........
....hi........
....hi........
....hi........
""", {"a": "t0", "b": "t1", "c": "w4", "d": "w5", "r": "t7", "h": "h3", "i": "h1", "u": "u1"}, "u1", (5, 1.8))


def kiste_(q, x, y, w=18, h=15, tief=7, ramp=HOLZ):
    """Holzkiste, x = linke Kante, y = Unterkante."""
    y0 = y - h
    q.r(x, y0 - tief, w, tief, ramp[0])
    for yy in range(y0 - tief + 2, y0, 3):
        q.r(x, yy, w, 1, ramp[1])
    q.r(x, y0, w, h, ramp[1])
    for yy in range(y0 + 4, y, 4):
        q.r(x, yy, w, 1, ramp[2])
    q.l(x + 2, y - 3, x + w - 4, y0 + 2, ramp[0], 2)
    for xx in (x, x + w - 2):
        q.r(xx, y0, 2, h, ramp[0] if xx == x else ramp[2])
    q.r(x, y0, w, 2, ramp[0])
    q.r(x, y - 2, w, 2, ramp[2])
    q.r(x, y0 + 2, w, 1, ramp[2])
    for xx, yy in ((x + 1, y0 + 1), (x + w - 2, y0 + 1), (x + 1, y - 2), (x + w - 2, y - 2)):
        q.p(xx, yy, "a1")
    q.r(x - 1, y0 - tief, 1, h + tief, "u1")
    q.r(x + w, y0 - tief, 1, h + tief, "u1")
    q.r(x, y0 - tief - 1, w, 1, "u1")


@sprite(1, 1)
def kiste():
    q = B(30, 32, 12, 27)
    kiste_(q, 3, 27)
    q.umriss("u1")
    q.sch |= q.rm(6, 26, 21, 4)
    return q


@sprite(2, 2)
def kisten():
    q = B(54, 58, 24, 52)
    kiste_(q, 26, 44, 17, 14, 7, ("e4", "e3", "e2", "e1"))
    kiste_(q, 6, 42, 20, 17, 8)
    kiste_(q, 9, 24, 15, 11, 6, ("e4", "e3", "e2", "e1"))
    kiste_(q, 4, 52, 16, 13, 6, ("h3", "h2", "h1", "h0"))
    q.umriss("u1")
    k = B(54, 58)
    k.karte(22, 36, "....ab....\n...aabb...\n....bb....\n..aabbbb..\n.aaabbbbb.\naaaabbbbbb\naaabbbbbbb\naaabbbbbbc\n.aabbbbcc.\n..bbbbcc..", {"a": "e4", "b": "e3", "c": "e2"})
    k.umriss("h0")
    q.drauf(k, 0, 6)
    q.sch |= q.vieleck([(8, 50), (48, 42), (50, 50), (40, 56), (8, 56)])
    return q


def fass_(q, x, y, ramp=ORANGE, w=14, h=19):
    m = q.ellipse(x + w / 2 - .5, y - 3, w / 2, 3.2) | q.rm(x, y - h, w, h - 3)
    q.maske(m, ramp[1])
    q.maske(m & q.rm(x, 0, 3, q.h), ramp[0])
    q.maske(m & q.rm(x + w - 4, 0, 4, q.h), ramp[2])
    for yy in (y - 13, y - 7):
        q.maske(m & q.rm(x, yy, w, 1), ramp[2])
        q.maske(m & q.rm(x, yy - 1, w, 1), ramp[0])
    q.e(x + w / 2 - .5, y - h, w / 2, 3.2, ramp[0])
    q.e(x + w / 2 - .5, y - h, w / 2 - 1.4, 2, ramp[1])
    q.r(x + w - 6, y - h - 1, 2, 1, "u1")


@sprite(1, 1)
def fass():
    q = B(26, 32, 11, 27)
    fass_(q, 4, 27, ("t5", "t4", "t3", "u0"))
    q.umriss("u1")
    q.sch |= q.ellipse(14, 27, 9.5, 2.8)
    return q


def marktstand(q, x, y, w, farben, waren):
    """Marktstand: Tisch mit Ware, gestreiftes Dach auf Pfosten."""
    for xx in (x + 1, x + w - 3):
        q.r(xx, y - 40, 2, 40, "h3")
        q.r(xx + 1, y - 40, 1, 40, "h1")
    q.r(x + 3, y - 38, w - 6, 22, "h0")
    q.r(x, y - 22, w, 8, "h3")
    for i in range(4):
        waren(q, x + 2 + i * ((w - 4) // 4), y - 21, (w - 4) // 4 - 1, i)
    q.r(x, y - 14, w, 13, "h2")
    for xx in range(x, x + w, 6):
        q.r(xx, y - 14, 1, 13, "h1")
    q.r(x, y - 14, w, 2, "h4")
    for i, xx in enumerate(range(x - 3, x + w + 3, 6)):
        ww = min(6, x + w + 3 - xx)
        q.r(xx, y - 52, ww, 13, farben[i % 2])
        q.r(xx + 1, y - 39, max(1, ww - 2), 2, farben[i % 2])
        q.dunkler(q.rm(xx, y - 41, ww, 4))
    q.r(x - 3, y - 53, w + 6, 1, "t0")


def obst(q, x, y, w, i):
    f = (("t7", "t8"), ("t13", "h4"), ("t10", "g4"), ("z3", "z4"))[i]
    q.r(x, y + 1, w, 6, "h1")
    for j in range(3):
        for xx in range(x + (j % 2), x + w - 1, 3):
            q.r(xx, y - 1 + j * 2, 2, 2, f[0])
            q.p(xx, y - 1 + j * 2, f[1])


def tuecher(q, x, y, w, i):
    f = (("t4", "t5"), ("t12", "w6"), ("t0", "t1"), ("m3", "m4"))[i]
    for j in range(3):
        q.r(x, y - 2 + j * 3, w, 3, f[j % 2])
        q.r(x, y + j * 3, w, 1, "u2")


@sprite(2, 1)
def stand_a():
    q = B(66, 66, 30, 60)
    marktstand(q, 8, 60, 44, ("t7", "t0"), obst)
    q.umriss("u1")
    k = B(66, 66)
    k.karte(1, 50, "..oo.oo...\n.oOoOoOo..\nhhhhhhhhhh\nhiiiiiiiih\nhhhhhhhhhh\nhiiiiiiiih\nhhhhhhhhhh", {"o": "z4", "O": "z3", "h": "h3", "i": "h1"})
    k.umriss("u1")
    q.drauf(k, 1, 4)
    q.sch |= q.rm(12, 58, 48, 6)
    return q


@sprite(2, 1)
def stand_b():
    q = B(66, 66, 30, 60)
    marktstand(q, 8, 60, 44, ("m3", "t0"), tuecher)
    for x, f in ((14, "t8"), (24, "t13"), (34, "t11")):          # Hängende Hemden
        q.karte(x, 23, "ab.ba\naabaa\n.aaa.\n.aaa.\n.aaa.", {"a": f, "b": "t0"})
    q.umriss("u1")
    q.sch |= q.rm(12, 58, 48, 6)
    return q


@sprite(3, 2)
def brunnen():
    """Stadtbrunnen mit zwei Schalen."""
    q = B(84, 78, 38, 68)
    q.maske(q.ellipse(38, 50, 34, 17), "b1")
    q.maske(q.ellipse(38, 46, 34, 17), "b3")
    q.maske(q.ellipse(38, 46, 30, 14), "b0")
    q.maske(q.ellipse(38, 48, 29, 12), "m2")
    q.maske(q.ellipse(38, 50, 27, 9), "m3")
    for x in range(8, 70, 9):
        yy = 46 + round(17 * math.sqrt(max(0, 1 - ((x - 38) / 34) ** 2)))
        q.r(x, yy, 1, 5, "b0")
    q.r(35, 26, 7, 24, "b2")
    q.r(35, 26, 2, 24, "b3")
    q.r(40, 26, 2, 24, "b1")
    q.maske(q.ellipse(38, 27, 15, 5), "b1")
    q.maske(q.ellipse(38, 25, 15, 5), "b3")
    q.maske(q.ellipse(38, 25, 12, 3), "m3")
    q.r(37, 11, 4, 14, "b2")
    q.r(37, 11, 1, 14, "b3")
    q.maske(q.ellipse(38.5, 11, 7, 2.6), "b3")
    for x, y0, y1 in ((24, 29, 44), (28, 31, 47), (49, 31, 47), (53, 29, 44), (33, 13, 23), (45, 13, 23), (38, 32, 50)):
        q.r(x, y0, 1, y1 - y0, "m4")
        q.r(x + 1, y0 + 2, 1, y1 - y0 - 4, "t0")
        q.karte(x - 2, y1, "#.#.#\n.###.", {"#": "t0"})
    q.r(38, 4, 1, 7, "t0")
    q.karte(35, 3, "#..o..#\n.#...#.", {"#": "t0", "o": "m4"})
    q.umriss("u1")
    q.sch |= q.ellipse(43, 56, 36.5, 15)
    return q


@sprite(1, 1)
def schild():
    """Straßenschild: Pfeil auf grüner Tafel."""
    q = B(34, 48, 15, 43)
    q.r(14, 10, 2, 33, "t1")
    q.r(15, 10, 1, 33, "a2")
    q.r(3, 6, 24, 11, "t9")
    q.rahmen(4, 7, 22, 9, "t0")
    q.karte(9, 8, "......#...\n......##..\n#########.\n##########\n#########.\n......##..\n......#...", {"#": "t0"})
    q.umriss("u1")
    q.sch |= q.ellipse(18, 43, 6.5, 2)
    return q


@sprite(1, 1)
def liegestuhl():
    """Strandliege von vorn oben."""
    q = B(28, 48, 12, 42)
    for i, y in enumerate(range(4, 38, 4)):
        q.r(4, y, 16, 4, ("m3", "t0")[i % 2])
        q.r(18, y, 2, 4, ("m2", "t1")[i % 2])
    q.r(5, 5, 13, 6, "t0")
    q.r(5, 10, 13, 1, "t1")
    q.r(4, 17, 16, 1, "u2")
    for x in (3, 20):
        q.r(x, 4, 1, 36, "h3")
        q.r(x, 38, 1, 4, "h2")
    q.r(3, 37, 18, 2, "h3")
    q.umriss("u1")
    q.sch |= q.rm(8, 10, 17, 34)
    return q


@sprite(1, 1)
def telefonzelle():
    q = B(32, 64, 13, 58)
    q.r(4, 8, 19, 50, "t7")
    q.r(4, 8, 2, 50, "t8")
    q.r(20, 8, 3, 50, "t6")
    q.r(3, 4, 21, 5, "t7")
    q.r(3, 4, 21, 1, "t8")
    q.r(6, 11, 14, 6, "x0")
    q.karte(10, 11, "##...\n#.#..\n#....\n##.##\n.####", {"#": "t4"})
    q.r(6, 19, 14, 34, "m1")
    q.r(6, 19, 14, 34, "m2")
    q.leucht(6, 19, 14, 34)
    q.r(14, 26, 5, 10, "u1")
    q.r(15, 27, 3, 3, "t1")
    q.r(12, 26, 2, 7, "a0")
    q.l(13, 33, 15, 40, "a0")
    for y in (30, 41):
        q.r(6, y, 14, 1, "t7")
    q.r(12, 19, 1, 6, "t7")
    q.l(8, 21, 8, 28, "m4")
    q.r(4, 55, 19, 3, "t6")
    q.umriss("u1")
    q.sch |= q.rm(8, 56, 21, 5)
    return q


def _container(f):
    def bau():
        q = B(82, 48, 38, 42)
        container(q, 4, 18, 68, 24, f, 14)
        for x in (4, 69):
            q.r(x, 4, 3, 38, f[2] if x > 9 else f[0])
        q.r(56, 22, 9, 7, f[0])
        q.karte(58, 23, ".#.#\n####\n.#.#\n####\n.#.#", {"#": f[3]})
        for x, y in ((9, 38), (40, 40), (28, 20)):
            q.r(x, y, 4, 2, "z1")
        q.umriss("u1")
        q.sch |= q.rm(8, 40, 70, 6)
        return q
    return bau


SPRITES["container_a"] = (_container(("t8", "t7", "t6", "u1")), (3, 1), {})
SPRITES["container_b"] = (_container(("w4", "w5", "t3", "u1")), (3, 1), {})


@sprite(3, 2)
def kran():
    """Hafenkran auf vier Beinen, Ausleger nach rechts."""
    q = B(150, 168, 50, 158)
    g = ("h4", "t13", "h3", "h2")
    for x0, x1 in ((34, 22), (64, 76)):
        q.l(x0, 82, x1, 156, g[1], 5)
        q.l(x0 + 4, 82, x1 + 4, 156, g[2], 1)
        q.r(x1 - 3, 152, 12, 6, "a1")
        q.r(x1 - 3, 152, 12, 2, "a2")
    for y, a, c in ((106, 31, 72), (130, 27, 76)):
        q.r(a, y, c - a, 4, g[1])
        q.r(a, y + 3, c - a, 1, g[2])
    q.l(33, 109, 72, 131, g[2], 2)
    q.l(70, 109, 31, 131, g[2], 2)
    q.r(28, 76, 48, 7, g[1])
    q.r(28, 76, 48, 1, g[0])
    q.r(28, 81, 48, 2, g[2])
    q.r(34, 48, 34, 28, "t7")                       # Maschinenhaus
    q.r(34, 48, 34, 7, "t8")
    q.r(64, 55, 4, 21, "t6")
    for x in (38, 44, 50):
        q.r(x, 62, 3, 9, "t6")
    q.r(66, 58, 14, 15, "t0")                       # Führerkorb
    q.r(68, 60, 11, 8, "m0")
    q.l(75, 60, 72, 67, "m2")
    q.leucht(68, 60, 11, 8)
    q.l(52, 50, 138, 14, g[1], 3)                    # Ausleger als Fachwerk
    q.l(54, 58, 138, 20, g[2], 2)
    for i in range(12):
        xa = 58 + i * 7
        q.l(xa, 50 - round((xa - 54) * .42), xa + 4, 56 - round((xa - 54) * .42), g[2])
    q.r(46, 14, 4, 36, g[1])
    q.r(49, 14, 1, 36, g[2])
    q.l(48, 14, 138, 13, "a1")
    q.l(48, 14, 100, 29, "a1")
    q.l(47, 14, 34, 48, "a1")
    q.r(130, 20, 1, 62, "a1")
    q.r(134, 20, 1, 62, "a1")
    q.r(127, 82, 11, 6, "t7")
    q.karte(130, 88, ".##.\n.#..\n.#..\n.##.\n...#\n#..#\n.##.", {"#": "a1"})
    q.r(46, 11, 4, 3, "x3")
    q.umriss("u1")
    q.sch |= q.vieleck([(26, 154), (90, 154), (96, 163), (32, 163)])
    return q


einfach("koffer", (1, 1), """
....aaaa....
...a....a...
bbbbbbbbbbbb
baaaaaaaaaac
baaaaaaaaaac
bttaaaaaattc
baaaaaaaaaac
baaaaaaaaaac
cccccccccccc
""", {"a": "h1", "b": "h2", "c": "h0", "t": "t13"})
einfach("paket", (1, 1), """
aaaaapaaaaa
aaaaapaaaaa
bbbbbpbbbbb
bbbbbpbbbbc
ppppppppppp
bbbbbpbbbbc
bbbbbpbbbbc
bccccpccccc
""", {"a": "e4", "b": "e3", "c": "e2", "p": "h2"})
einfach("geld", (1, 1), """
...aaaaaaaa.
..aabwwbaad.
.aabbwwbbad.
.wwwwwwwwwd.
aaaaaaaaad..
aabwwbaaadd.
bbbbbbbbbbd.
aaaaaaaaaad.
bbbbbbbbbbd.
""", {"a": "g4", "b": "t10", "w": "t0", "d": "t9"})


@sprite(2, 1)
def buendel():
    """Verschnürte Plane."""
    q = B(52, 24, 23, 19)
    m = q.ellipse(23, 12, 20, 6.5) | q.ellipse(10, 13, 7, 5.5) | q.ellipse(36, 13, 7, 5.5)
    q.maske(m, "t4")
    q.maske(m & (q.ellipse(22, 9, 18, 4)), "t5")
    q.maske(m & ~q.ellipse(22, 9, 24, 8), "t3")
    for x in (11, 23, 35):
        q.maske(m & q.rm(x, 0, 2, 24), "e4")
        q.maske(m & q.rm(x + 1, 0, 1, 24), "e2")
        q.karte(x - 1, 6, "#.#\n.#.", {"#": "e4"})
    q.l(4, 12, 8, 15, "t3")
    q.l(40, 11, 44, 14, "t3")
    q.umriss("u1")
    q.sch |= q.ellipse(27, 17, 21, 4)
    return q


@sprite(2, 1)
def strassensperre():
    q = B(58, 34, 26, 28)
    for y, h in ((5, 6), (15, 5)):
        for i in range(12):
            for j in range(h):
                xx = 4 + i * 4 - j // 2
                for k in range(4):
                    if 4 <= xx + k < 48:
                        q.p(xx + k, y + j, ("t7", "t0")[i % 2])
        q.r(4, y + h - 1, 44, 1, "t2")
    for x in (9, 40):
        q.r(x, 3, 3, 23, "a2")
        q.r(x, 3, 1, 23, "a3")
        q.r(x - 4, 26, 11, 2, "a1")
        q.r(x - 1, 0, 5, 3, "x2")
        q.r(x, 0, 2, 1, "x0")
    q.umriss("u1")
    q.sch |= q.rm(8, 27, 46, 4)
    return q


@sprite(1, 1)
def schranke():
    """Bahnübergang: Pfosten mit Warnkreuz und Blinklichtern (der Balken kommt aus der Bühne)."""
    q = B(38, 60, 16, 54)
    q.r(15, 4, 3, 50, "t0")
    q.r(17, 4, 1, 50, "t1")
    for y in (36, 46):
        q.r(15, y, 3, 5, "t7")
    q.r(11, 48, 11, 6, "a2")
    q.r(11, 48, 11, 1, "a3")
    for s in (-1, 1):
        for i in range(-12, 13):
            q.r(16 + i, 12 + round(s * i * .62), 1, 5, "t7" if abs(i) > 8 else "t0")
            q.p(16 + i, 16 + round(s * i * .62), "t6" if abs(i) > 8 else "t1")
    q.r(7, 25, 19, 3, "a1")
    for x, f in ((9, "x3"), (23, "t6")):
        q.e(x, 26, 4, 4, "a0")
        q.e(x, 26, 2.3, 2.3, f)
    q.umriss("u1")
    q.sch |= q.ellipse(20, 54, 9.5, 2.6)
    return q


# ================================================================ Geschäfte und Nachtleben


def bau(fb, wandh, dach=26, oben=30, rand=0):
    """Grundgerüst eines Hauses über fb Felder: (Leinwand, Hausebene, linke Wand, rechte Wand, Boden, Wandoberkante)."""
    w = fb * 24
    u = oben + dach + wandh
    b = B(w + 40 + 2 * rand, u + 14, 14 + rand + w // 2, u)
    x0, x1 = 16 + rand, 12 + rand + w
    bodenschatten(b, x0, x1, u, wandh)
    return b, B(b.w, b.h), x0, x1, u, u - wandh


def sockel(h, x0, x1, u, t=4, f=BETON):
    h.r(x0, u - t, x1 - x0, t, f[2])
    h.r(x0, u - t, x1 - x0, 1, f[0])


def glastuer(h, x, y, w, hh, rahmen=STAHL, licht=True, doppelt=True):
    """Glastür, y = Oberkante."""
    h.r(x - 1, y - 1, w + 2, hh + 1, rahmen[1])
    h.r(x - 1, y - 1, w + 2, 1, rahmen[0])
    h.r(x, y, w, hh, "x1" if licht else "m0")
    if licht:
        h.r(x, y, w, 2, "x0")
        h.r(x, y + hh - 11, w, 11, "x2")
    else:
        reflex(h, x, y, w, hh)
        h.leucht(x, y, w, hh)
    if doppelt:
        h.r(x + w // 2 - 1, y, 2, hh, rahmen[1])
    for xx in ((x + w // 2 - 3, x + w // 2 + 2) if doppelt else (x + w - 3,)):
        h.r(xx, y + hh // 2 - 2, 1, 6, "t0")


def leuchtkasten(h, x, y, w, hh, rand="x4", grund="u1", stuetzen=0):
    """Dunkles Schild mit Neonrahmen."""
    if stuetzen:
        for xx in (x + 5, x + w - 7):
            h.r(xx, y + hh, 2, stuetzen, "a1")
    h.r(x, y, w, hh, grund)
    h.r(x, y, w, 1, "t2")
    if rand:
        h.rahmen(x + 2, y + 2, w - 4, hh - 4, rand)


def lichterkette(h, x0, x1, y, abst=4, f=("x1", "x0")):
    for i, x in enumerate(range(x0, x1, abst)):
        h.r(x, y, 2, 2, f[0])
        h.p(x, y, f[1])


def blende(h, x0, x1, y, hoch, ramp):
    h.r(x0 - 2, y, x1 - x0 + 4, hoch, ramp[1])
    h.r(x0 - 2, y, x1 - x0 + 4, 1, ramp[0])
    h.r(x0 - 2, y + hoch - 1, x1 - x0 + 4, 1, ramp[3])


def blumenkuebel(b, x, y, f=("t8", "t0")):
    q = B(b.w, b.h)
    q.r(x - 7, y - 7, 14, 7, "z2")
    q.r(x - 8, y - 8, 16, 2, "z3")
    q.r(x + 4, y - 6, 3, 6, "z1")
    q.umriss("u1")
    k = B(b.w, b.h)
    busch(k, x, y - 7, 13, 8, LAUB, f)
    k.sch[:] = False
    q.drauf(k)
    b.sch |= b.ellipse(x + 2, y, 9.5, 2.4)
    b.drauf(q)


@sprite(4, 3)
def laden_a():
    """Waschsalon: türkiser Putz, Reihe Waschmaschinen im hellen Fenster, Neonblase."""
    b, h, x0, x1, u, y = bau(4, 58, 24, 30)
    putz(h, x0, y, x1 - x0, 58, ("m4", "m3", "m2", "m1"), 0)
    sockel(h, x0, x1, u)
    schaufenster(h, x0 + 5, y + 20, 56, 30, STAHL, True)
    for i in range(5):
        x = x0 + 7 + i * 11
        h.r(x, y + 32, 10, 17, "t0")
        h.r(x + 9, y + 32, 1, 17, "t1")
        h.r(x, y + 32, 10, 3, "t1")
        h.p(x + 2, y + 33, "t7")
        h.e(x + 4.5, y + 41, 3.6, 3.6, "t2")
        h.e(x + 4.5, y + 41, 2.4, 2.4, "m2" if i % 2 else "t4")
        h.p(x + 3, y + 40, "t0")
    h.r(x0 + 32, y + 20, 1, 30, STAHL[1])
    glastuer(h, x1 - 21, y + 20, 15, 34)
    blende(h, x0, x1, y - 2, 14, WEISS)
    for i in range(9):
        h.e(x0 + 8 + i * 10, y + 5 - (i % 2) * 2, 2, 2, ("m3", "m2")[i % 2])
        h.p(x0 + 7 + i * 10, y + 4 - (i % 2) * 2, "t0")
    h.dunkler(h.rm(x0, y + 12, x1 - x0, 3))
    flachdach(h, x0 - 2, y - 26, x1 - x0 + 4, 21)
    dachgeraet(h, x0 + 10, y - 19)
    for x in (x0 + 34, x0 + 42):
        h.r(x, y - 20, 5, 9, "a2")
        h.r(x - 1, y - 21, 7, 2, "a3")
    leuchtkasten(h, x1 - 36, y - 42, 32, 20, "x5", stuetzen=9)
    h.karte(x1 - 30, y - 37, """
...xxxxxx.......y...
..x......x.....y.y..
.x..oooo..x.....y...
.x.o....o.x..y......
.x.o.oo.o.x.y.y.....
.x.o....o.x..y......
.x..oooo..x....yy...
..x......x....y..y..
...xxxxxx.....y..y..
...............yy...
""", {"x": "x5", "o": "x0", "y": "x4"})
    h.umriss()
    b.drauf(h)
    einkaufswagen_(b, x0 + 14, u + 4)
    muelltonne_(b, x1 - 28, u + 3)
    return b


@sprite(4, 3)
def laden_b():
    """Pfandhaus: ocker, drei goldene Kugeln, Gitter vor vollem Schaufenster."""
    b, h, x0, x1, u, y = bau(4, 58, 24, 30)
    ziegelwand(h, x0, y, x1 - x0, 58, ("e4", "e3", "e2", "e1"))
    sockel(h, x0, x1, u)
    schaufenster(h, x0 + 32, y + 21, 52, 28, HOLZ, True)
    h.r(x0 + 32, y + 40, 52, 9, "h2")
    h.r(x0 + 32, y + 40, 52, 1, "h3")
    h.karte(x0 + 34, y + 23, "...hh...\n...hh...\n...hh...\n...hh...\n...hh...\n.rrhhrr.\nrrrhhrrr\n.rrhhrr.\n.rruurr.\nrrruurrr\nrrrrrrrr\nrrrhhrrr\n.rrrrrr.", {"h": "h1", "r": "t7", "u": "u1"})       # Gitarre
    h.r(x0 + 45, y + 29, 14, 11, "a1")                                   # Fernseher
    h.r(x0 + 47, y + 31, 8, 7, "x5")
    h.r(x0 + 56, y + 31, 2, 2, "t0")
    h.karte(x0 + 62, y + 31, ".ggg.\ng.w.g\ngwwwg\ng.w.g\n.ggg.\n..g..\n..g..\n.ggg.\nggggg", {"g": "t13", "w": "t0"})       # Uhr
    h.karte(x0 + 71, y + 33, "s.......s\ns.......s\n.ss...ss.\n...sss...\n....o....\n...ooo...", {"s": "h3", "o": "x3"})
    for x in range(x0 + 34, x0 + 84, 5):
        h.r(x, y + 21, 1, 28, "a1")
    h.r(x0 + 32, y + 30, 52, 1, "a1")
    tuer(h, x0 + 10, y + 26, 13, 28, ("t10", "t9", "l0"), HOLZ, flieg=False, gitter=True)
    markise(h, x0 + 29, y + 12, 58, 7, ("t13", "t6"), 5)
    blende(h, x0, x1, y - 2, 11, DUNKEL)
    lichterkette(h, x0 + 4, x1 - 3, y + 3, 6)
    flachdach(h, x0 - 2, y - 26, x1 - x0 + 4, 21)
    dachgeraet(h, x1 - 24, y - 20)
    antenne(h, x0 + 60, y - 14, 14)
    h.r(x0 + 15, y - 40, 2, 26, "a1")                                      # Zeichen der Pfandleiher
    h.r(x0 + 4, y - 40, 25, 2, "a1")
    for dx, dy in ((5, 3), (23, 3), (14, 12)):
        h.e(x0 + dx + 2, y - 36 + dy, 5, 5, "x2")
        h.e(x0 + dx + 1, y - 37 + dy, 3.4, 3.4, "x1")
        h.r(x0 + dx, y - 39 + dy, 2, 2, "x0")
    h.umriss()
    b.drauf(h)
    fahrrad(b, x0 + 72, u + 4)
    muellsack(b, x0 + 2, u + 3)
    return b


@sprite(4, 3)
def waffenladen():
    """Waffen- und Jagdladen: Blockhausfront, vergittert, Zielscheibe auf dem Dach, Geweih."""
    b, h, x0, x1, u, y = bau(4, 58, 24, 32)
    for yy in range(y, u, 6):
        h.r(x0, yy, x1 - x0, 6, "h2")
        h.r(x0, yy, x1 - x0, 2, "h3")
        h.r(x0, yy + 5, x1 - x0, 1, "h0")
        for x in (x0, x1 - 5):
            h.r(x, yy, 5, 5, "h4")
            h.r(x + 1, yy + 1, 3, 3, "h3")
    sockel(h, x0, x1, u)
    for x in (x0 + 8, x1 - 36):
        schaufenster(h, x, y + 22, 28, 22, DUNKEL, True)
        h.r(x, y + 22, 28, 22, "e2")
        h.r(x, y + 22, 28, 3, "x1")
        for i in range(3):          # Gewehre an der Rückwand
            yy = y + 27 + i * 5
            h.r(x + 3, yy, 7, 3, "h1")
            h.r(x + 10, yy, 14, 1, "a0")
            h.r(x + 10, yy + 1, 5, 1, "a1")
        for xx in range(x + 2, x + 28, 5):
            h.r(xx, y + 22, 1, 22, "a1")
        h.r(x, y + 32, 28, 1, "a1")
    tuer(h, x0 + 39, y + 24, 14, 30, ("g2", "g1", "g0"), DUNKEL, flieg=False, gitter=True)
    h.karte(x0 + 38, y + 11, "h..h.......h..h\nhh.hh.....hh.hh\n.hhh.......hhh.\n..hhh.....hhh..\n....hhkkkhh....\n......kkk......\n......kkk......\n.......k.......", {"h": "w1", "k": "h4"})
    schindeln(h, x0 - 6, y - 26, x1 - x0 + 12, 30, ("g2", "g1", "g0", "u1"), flick=0)
    dachkante(h, x0 - 6, y + 4, x1 - x0 + 12, HOLZ, 3, 7)
    h.r(x0 - 6, y - 28, x1 - x0 + 12, 2, "g3")
    for r, f in ((17, "u1"), (15.6, "t0"), (12.4, "t7"), (9.2, "t0"), (6, "t7"), (2.6, "t0")):
        h.e(b.ax, y - 30, r, r, f)
    h.r(b.ax - 12, y - 14, 2, 14, "a1")
    h.r(b.ax + 11, y - 14, 2, 14, "a1")
    for dx, dy in ((5, -4), (-3, 6), (8, 3)):
        h.r(b.ax + dx, y - 30 + dy, 2, 2, "u1")
    h.umriss()
    b.drauf(h)
    fass2 = B(b.w, b.h)
    fass_(fass2, x0 + 2, u + 3, ("g2", "g1", "g0", "l0"), 13, 17)
    fass2.umriss("u1")
    b.drauf(fass2)
    halme(b, x1 - 10, u + 3, 2)
    return b


def kordel(b, x, y, n, abst=11):
    """Absperrkordeln mit goldenen Pfosten."""
    q = B(b.w, b.h)
    for i in range(n - 1):
        for k in range(abst):
            t = k / abst
            q.r(x + i * abst + k, y - 11 + round(4 * 4 * t * (1 - t)), 1, 2, "t7")
    for i in range(n):
        xx = x + i * abst
        q.r(xx, y - 13, 2, 13, "t13")
        q.r(xx - 1, y - 14, 4, 2, "h4")
        q.r(xx - 1, y - 1, 4, 1, "h3")
    q.umriss("u1")
    b.sch |= b.rm(x + 1, y, (n - 1) * abst + 4, 2)
    b.drauf(q)


@sprite(5, 4)
def klub():
    """Nachtklub: dunkelvioletter Kasten, Neonpalme, Spiegelkugel, roter Teppich, links Kordeln für die Schlange."""
    b, h, x0, x1, u, y = bau(5, 72, 30, 34)
    v = ("t12", "t11", "u2", "u1")
    putz(h, x0, y, x1 - x0, 72, ("t11", "u2", "u1", "u0"), 0)
    for x in range(x0 + 6, x1, 14):
        h.r(x, y, 2, 72, "u2")
    sockel(h, x0, x1, u, 4, ("t2", "u2", "u1", "u0"))
    m = b.ax
    for i, f in enumerate(("x4", "x3", "x2")):                   # Neonbögen um den Eingang
        r = 22 - i * 4
        k = (h.ellipse(m, y + 42, r, r) & ~h.ellipse(m, y + 42, r - 1.1, r - 1.1)) & h.rm(0, 0, h.w, y + 42)
        h.maske(k, f)
        h.r(m - r, y + 42, 1, 26, f)
        h.r(m + r, y + 42, 1, 26, f)
    glastuer(h, m - 11, y + 38, 23, 32, ("t13", "t13", "h3", "h2"))
    h.r(m - 11, y + 38, 23, 30, "x4")
    h.r(m - 11, y + 38, 23, 3, "x0")
    h.r(m - 11, y + 56, 23, 12, "t12")
    h.r(m - 1, y + 38, 2, 30, "t13")
    for x in (x0 + 8, x1 - 28):                                   # Plakatkästen mit Tänzern
        h.r(x, y + 30, 20, 28, "t13")
        h.r(x + 1, y + 31, 18, 26, "t3" if x < m else "t6")
        h.karte(x + 4, y + 34, "....oo.....\n....oo...o.\n..ooooooo..\n.o.ooo.....\no..ooo.....\n...oooo....\n..ooooo....\n..oo.oo....\n.oo...oo...\n.o.....oo..\noo......o..", {"o": "x5" if x < m else "x2"})
        h.r(x + 1, y + 31, 18, 1, "x1")
        h.r(x + 3, y + 53, 14, 2, "x4")
    blende(h, x0, x1, y - 2, 12, v)
    lichterkette(h, x0, x1 - 1, y + 3, 5, ("x4", "x0"))
    flachdach(h, x0 - 2, y - 32, x1 - x0 + 4, 27, v, "u2", ("t2", "u1"))
    dachgeraet(h, x0 + 8, y - 24)
    dachgeraet(h, x1 - 24, y - 22)
    leuchtkasten(h, m - 26, y - 62, 52, 48, None, stuetzen=10)     # Neonpalme vor untergehender Sonne
    s = h.ellipse(m, y - 36, 17, 17) & h.rm(0, 0, h.w, y - 28)
    h.maske(s, "x2")
    h.maske(s & h.rm(0, 0, h.w, y - 42), "x1")
    for yy in (y - 41, y - 37, y - 33, y - 30):
        h.r(m - 18, yy, 37, 1, "u1")
    h.karte(m - 9, y - 47, """
....xxx....xxx......
..xx...xxxx...xx....
.x...xxx..xxx...x...
.x..x..xxx...x..x...
...x..x.xx....x.....
...x.x..xx.....x....
....x...x..x........
.......xx...x.......
.......xx...........
.......x............
......xx............
......xx............
......x.............
.....xx.............
.....xx.............
.....xx.............
.....xx.............
""", {"x": "u1"})
    for i in range(6):
        h.r(m - 20 + i * 7, y - 25 + i % 2, 5, 1, "x4")
    h.umriss()
    b.drauf(h)
    q = B(b.w, b.h)
    q.poly([(m - 9, u - 3), (m + 11, u - 3), (m + 14, u + 8), (m - 12, u + 8)], "t7")
    q.r(m - 9, u - 3, 20, 1, "t8")
    q.umriss("t6")
    b.drauf(q)
    kordel(b, x0 + 2, u + 6, 5, 10)
    kordel(b, m + 17, u + 6, 2, 10)
    palmtopf(b, x1 - 7, u + 5)
    return b


def palmtopf(b, x, y):
    q = B(b.w, b.h)
    q.r(x - 5, y - 8, 11, 8, "t13")
    q.r(x - 6, y - 9, 13, 2, "h4")
    q.r(x + 3, y - 7, 3, 7, "h3")
    q.umriss("u1")
    k = B(b.w, b.h)
    for wx, wy, ha in ((-4, -13, 0), (5, -14, 0), (-10, -7, 3), (11, -8, 3), (-11, 1, 4), (12, 0, 4)):
        wedel(k, x, y - 11, wx, wy, ha, PALME, 3)
    k.umriss("l0")
    q.drauf(k)
    b.sch |= b.ellipse(x + 2, y, 8.5, 2.4)
    b.drauf(q)


@sprite(6, 4)
def kasino():
    """Spielkasino: Säulenportal, goldene Lichterleisten, großes Würfel-und-Ass-Zeichen mit Strahlenkranz."""
    b, h, x0, x1, u, y = bau(6, 70, 28, 44)
    putz(h, x0, y, x1 - x0, 70, ROT, 0)
    m = b.ax
    sockel(h, x0, x1, u, 5, ("t13", "h3", "h2", "h1"))
    for x in (x0 + 4, x0 + 24, x1 - 22, x1 - 42):
        w = 18
        maske = bogenoeffnung(h, x, y + 22, w, 36, "x1")
        h.maske(maske & h.rm(x, y + 22, w, 9), "x0")
        h.maske(maske & h.rm(x, y + 44, w, 20), "x2")
        h.r(x + w // 2 - 1, y + 22, 1, 36, "h3")
        h.r(x, y + 38, w, 1, "h3")
        k = h.ellipse(x + 8.5, y + 31, 11, 11) & ~h.ellipse(x + 8.5, y + 31, 9.4, 9.4) & h.rm(0, 0, h.w, y + 31)
        h.maske(k, "t13")
    h.r(m - 24, y + 14, 49, 52, "t6")                         # Portal
    for x in (m - 26, m - 13, m + 8, m + 21):
        rundsaeule(h, x, y + 16, u - 5, 6, ("w0", "t13", "h3", "h2"))
    glastuer(h, m - 6, y + 34, 13, 31, ("t13", "t13", "h3", "h2"))
    h.r(m - 30, y + 10, 61, 7, "t13")
    h.r(m - 30, y + 10, 61, 1, "x1")
    h.r(m - 30, y + 16, 61, 1, "h2")
    lichterkette(h, m - 28, m + 29, y + 12, 4, ("x0", "x0"))
    blende(h, x0, x1, y - 2, 10, ("x1", "t13", "h3", "h2"))
    lichterkette(h, x0, x1, y + 2, 5, ("x3", "x0"))
    flachdach(h, x0 - 2, y - 30, x1 - x0 + 4, 25, ("t13", "h3", "h2", "h1"), "t6", ("t7", "u1"))
    dachgeraet(h, x0 + 8, y - 22)
    dachgeraet(h, x1 - 24, y - 22)
    for i in range(1, 16):                                      # Strahlenkranz
        w = math.radians(180 + i * 180 / 16)
        r = 44 if i % 2 == 0 else 37
        h.l(m + math.cos(w) * 28, y - 24 + math.sin(w) * 26, m + math.cos(w) * r, y - 24 + math.sin(w) * r, ("x2", "x3")[i % 2], 2)
    h.maske(h.ellipse(m, y - 26, 30, 27) & h.rm(0, 0, h.w, y - 12), "u1")
    k = h.ellipse(m, y - 26, 28, 25) & ~h.ellipse(m, y - 26, 26.8, 23.8) & h.rm(0, 0, h.w, y - 13)
    h.maske(k, "x4")
    h.r(m - 30, y - 13, 61, 3, "t13")
    h.r(m - 20, y - 38, 17, 23, "t0")                          # Ass
    h.r(m - 4, y - 38, 1, 23, "t1")
    h.karte(m - 17, y - 33, "....#....\n...###...\n..#####..\n.#######.\n#########\n#########\n.##.#.##.\n....#....\n...###...", {"#": "u1"})
    h.r(m - 18, y - 36, 2, 3, "u1")
    h.r(m + 2, y - 32, 17, 17, "x3")                           # Würfel
    h.r(m + 2, y - 32, 17, 2, "t8")
    h.r(m + 17, y - 32, 2, 17, "t7")
    for dx, dy in ((3, 4), (11, 4), (7, 8), (3, 12), (11, 12)):
        h.r(m + 2 + dx, y - 32 + dy, 3, 3, "x0")
    h.umriss()
    b.drauf(h)
    q = B(b.w, b.h)
    q.poly([(m - 7, u - 4), (m + 8, u - 4), (m + 12, u + 8), (m - 11, u + 8)], "t7")
    q.umriss("t6")
    b.drauf(q)
    palmtopf(b, m - 24, u + 5)
    palmtopf(b, m + 25, u + 5)
    busch(b, x0 + 14, u + 4, 24, 8, LAUB)
    busch(b, x1 - 14, u + 4, 24, 8, LAUB)
    return b


@sprite(5, 3)
def diner():
    """Imbiss aus Chrom: gerundeter Wagenbau, Neonbänder, Fensterband mit Hockern, Riesenbecher auf dem Dach."""
    b, h, x0, x1, u, y = bau(5, 50, 22, 36)
    for i, f in enumerate(("t0", "t1", "s3", "t1", "t0", "t1", "s3", "a2")):       # geriffelter Chrom
        h.r(x0, u - 20 + i * 2, x1 - x0, 2, f)
    h.r(x0, y, x1 - x0, 30, "t7")
    sockel(h, x0, x1, u)
    m = b.ax
    for x, w in ((x0 + 4, 40), (m + 12, 40)):
        schaufenster(h, x, y + 9, w, 19, STAHL, True)
        h.r(x, y + 23, w, 5, "t7")
        h.r(x, y + 23, w, 1, "t0")
        for i, xx in enumerate(range(x + 4, x + w - 5, 12)):           # Gäste am Tresen
            f = ("t5", "t13", "t10")[i % 3]
            h.r(xx, y + 18, 6, 6, f)
            h.r(xx + 1, y + 13, 4, 5, ("k3", "k1", "k4")[i % 3])
            h.r(xx + 1, y + 12, 4, 2, ("h0", "u1", "h3")[i % 3])
        for xx in range(x + 13, x + w, 14):
            h.r(xx, y + 9, 1, 19, STAHL[1])
    glastuer(h, m - 7, y + 14, 15, 32)
    h.r(m - 10, u - 4, 21, 4, "b2")
    h.r(x0 - 2, y - 4, x1 - x0 + 4, 10, "t0")
    h.r(x0 - 2, y + 4, x1 - x0 + 4, 2, "t2")
    h.r(x0 - 2, y - 2, x1 - x0 + 4, 1, "x3")
    h.r(x0 - 2, y + 1, x1 - x0 + 4, 1, "x5")
    h.r(x0 - 2, u - 22, x1 - x0 + 4, 1, "x4")
    h.r(m - 8, u - 22, 17, 1, "x1")
    h.r(x0 + 2, y - 24, x1 - x0 - 4, 20, "s3")
    for yy in range(y - 24, y - 4, 4):
        h.r(x0 + 2, yy, x1 - x0 - 4, 1, "t1")
        h.r(x0 + 2, yy + 3, x1 - x0 - 4, 1, "s2")
    for yy, d in ((y - 24, 5), (y - 23, 3), (y - 22, 2), (y - 21, 1)):       # runde Dachecken
        h.da[yy, :x0 + 2 + d] = False
        h.da[yy, x1 - 2 - d:] = False
    dachgeraet(h, x1 - 26, y - 18)
    leuchtkasten(h, x0 + 8, y - 43, 34, 21, "x3", stuetzen=8)
    h.karte(x0 + 14, y - 38, """
...ooooooo.....r......
..ooooooooo....r......
.gggggggggg...rr......
.hhhhhhhhhh..ttttttt..
.yyyyyyyyyy..twwwwwt..
..ooooooooo..tppppptt.
..oooooooo...tpppppt.t
.............tpppppt.t
..x.x.x.x....tppppptt.
.x.x.x.x.x...tpppppt..
..............ttttt...
""", {"o": "x2", "g": "x5", "h": "t7", "y": "x1", "r": "x3", "t": "x0", "w": "x0", "p": "x4", "x": "x1"})
    h.umriss()
    b.drauf(h)
    blumenkuebel(b, x0 + 8, u + 4)
    zeitung(b, m + 18, u + 4, "t7")
    muelltonne_(b, x1 - 5, u + 4)
    return b


@sprite(5, 3)
def restaurant():
    """Italienisches Lokal: Ziegel, grün-weiß-rote Markise, Tische draußen, Lichterkette."""
    b, h, x0, x1, u, y = bau(5, 62, 24, 20)
    ziegelwand(h, x0, y, x1 - x0, 62, ZIEGEL)
    sockel(h, x0, x1, u)
    m = b.ax
    for x in (x0 + 7, m + 14):
        schaufenster(h, x, y + 28, 36, 24, HOLZ, True)
        for i, xx in enumerate((x + 4, x + 21)):
            h.r(xx, y + 45, 11, 7, "t0")                     # gedeckte Tische
            h.r(xx + 5, y + 41, 1, 4, "x0")
            h.r(xx + 1, y + 47, 9, 1, "t1")
        h.r(x + 17, y + 28, 2, 24, HOLZ[1])
        h.r(x, y + 28, 36, 4, "t7")
        for xx in range(x, x + 36, 4):
            h.r(xx, y + 32, 2, 1, "t7")
    glastuer(h, m - 7, y + 26, 15, 32, HOLZ)
    bogen_ = h.ellipse(m, y + 25, 9, 8) & h.rm(0, 0, h.w, y + 24)
    h.maske(bogen_, "x2")
    markise(h, x0 + 2, y + 13, x1 - x0 - 4, 10, ("t9", "t0"), 6)
    for i, xx in enumerate(range(x0 + 2, x1 - 2, 6)):
        if i % 4 == 2:
            h.r(xx, y + 14, min(6, x1 - 2 - xx), 9, "t7")
    blende(h, x0, x1, y - 2, 13, ("t10", "t9", "l1", "l0"))
    h.karte(m - 20, y + 1, "xx..xx..x\nxx..xx.xx\nxxxxxxxx.\n...xx....\n...xx....\n...xx....\n...xx....".replace("\n", "\n"), {"x": "x1"})      # Gabel
    h.karte(m - 4, y, "...xxx...\n.xxxxxxx.\nxxoxxxoxx\nxxxxoxxxx\n.xoxxxox.\n..xxxxx..\n...xxx...\n....x....", {"x": "x2", "o": "x3"})       # Pizza
    h.karte(m + 12, y + 1, "x...x\nxxxxx\nxxxxx\n.xxx.\n..x..\n..x..\n.xxx.", {"x": "x3"})        # Glas
    flachdach(h, x0 - 2, y - 26, x1 - x0 + 4, 21, ZIEGEL)
    dachgeraet(h, x0 + 12, y - 19)
    h.r(x1 - 22, y - 30, 8, 18, "a3")
    h.r(x1 - 24, y - 32, 12, 3, "t1")
    h.r(x1 - 16, y - 29, 2, 17, "a2")
    h.umriss()
    b.drauf(h)
    for x in (x0 + 18, x1 - 20):            # Tische mit karierter Decke
        ding(b, x, u + 6, """
.........y.........
.........k.........
...rwrwrwrwrwrwr...
...wrwrwrwrwrwrw...
.s.rwrwrwrwrwrwr.s.
.s.twtwtwtwtwtwt.s.
.s.ttttttttttttt.s.
.sss.....h.....sss.
.s.s.....h.....s.s.
.s.s...hhhhh...s.s.
""", {"r": "t7", "w": "t0", "t": "t1", "s": "h2", "h": "h1", "y": "x1", "k": "t0"}, "u1")
    blumenkuebel(b, m - 15, u + 4)
    blumenkuebel(b, m + 16, u + 4)
    return b


@sprite(4, 3)
def bar():
    """Eckkneipe: dunkles Holz, Bleiglas, Neon-Bierkrug, Treppe zur Schwingtür, Motorrad."""
    b, h, x0, x1, u, y = bau(4, 58, 24, 30)
    bretter(h, x0, y, x1 - x0, 58, ("t9", "l1"), 4)
    h.r(x0, u - 18, x1 - x0, 18, "h1")
    for x in range(x0 + 2, x1 - 4, 11):
        h.rahmen(x, u - 15, 9, 10, "h2")
    h.r(x0, u - 18, x1 - x0, 1, "h3")
    sockel(h, x0, x1, u, 3)
    for x in (x0 + 7, x1 - 31):
        schaufenster(h, x, y + 20, 24, 18, HOLZ, True)
        for xx in range(24):
            for yy in range(18):
                if (xx + yy) % 8 == 0 or (xx - yy) % 8 == 0:
                    h.p(x + xx, y + 20 + yy, "h1")
        for xx, yy, f in ((3, 3, "x3"), (11, 3, "x5"), (19, 3, "x3"), (7, 7, "x5"), (15, 7, "x3"), (3, 11, "x5"), (11, 11, "x3"), (19, 11, "x5")):
            h.r(x + xx, y + 20 + yy, 3, 3, f)
    m = b.ax
    h.r(m - 8, y + 18, 16, 37, "h3")
    h.r(m - 7, y + 19, 14, 36, "x2")
    h.r(m - 7, y + 19, 14, 4, "x1")
    for x in (m - 7, m + 1):                 # Schwingtüren
        h.r(x, y + 31, 6, 16, "h2")
        h.r(x, y + 31, 6, 1, "h4")
        for yy in range(y + 34, y + 46, 3):
            h.r(x + 1, yy, 4, 1, "h1")
    blende(h, x0, x1, y - 2, 12, ("h3", "h1", "h0", "u1"))
    h.r(x0 + 4, y + 7, x1 - x0 - 8, 1, "x2")
    h.karte(x0 + 14, y + 1, "x.....x\nxxxxxxx\n.xxxxx.\n..xxx..\nxxxxxxx".replace("x", "x"), {"x": "x5"})
    h.karte(x1 - 22, y + 1, "...x...\n..xxx..\nxxxxxxx\n.xxxxx.\n.xx.xx.", {"x": "x5"})
    flachdach(h, x0 - 2, y - 26, x1 - x0 + 4, 21, HOLZ[1:] + ("u1",))
    dachgeraet(h, x0 + 6, y - 19)
    antenne(h, x1 - 14, y - 14, 13)
    leuchtkasten(h, m - 15, y - 44, 31, 32, "x3", stuetzen=6)
    h.karte(m - 9, y - 37, """
..wwwwwwwwww.......
.wwwwwwwwwwwww.....
.wwwwwwwwwwwwwyy...
..yyyyyyyyyyy...y..
..yooyooyooyy....y.
..yooyooyooyy....y.
..yooyooyooyy....y.
..yooyooyooyy....y.
..yooyooyooyy....y.
..yooyooyooyy....y.
..yooyooyooyy...y..
..yooyooyooyyyyy...
..yooyooyooyy......
..yooyooyooyy......
..yooyooyooyy......
..yooyooyooyy......
..yyyyyyyyyyy......
..yyyyyyyyyyy......
""", {"w": "x0", "y": "x1", "o": "x2"})
    h.umriss()
    treppe(h, m - 9, u + 3, 18, 2)
    b.drauf(h)
    ding(b, x1 - 16, u + 5, """
...............aa......
..............ac.......
..kkkkkk..rrrrrc.......
.kkkkkkkkrrRrrrwx......
...krrkkkrrrrrcww......
....aabbabbaa..cc......
..kkkkabbabbakkcckk....
.kk.akkbbabbkk.cckkk...
.k.aaakaaaaak..accc.k..
.k.aaakssssk.k.aaa..k..
.kk.akksssssskk.a..kk..
..kkkk.......kkkkkkk...
""", {"a": "t1", "b": "a3", "c": "t0", "k": "a0", "r": "t7", "R": "t8", "s": "a2", "w": "t0", "x": "x0"}, "u1")
    fk = B(b.w, b.h)
    fass_(fk, x0 + 3, u + 4, HOLZ, 13, 17)
    fk.umriss("u1")
    b.drauf(fk)
    return b


@sprite(6, 4)
def kino():
    """Altes Lichtspielhaus: hoher Neonturm, Vordach mit Lichterreihen, Plakate, Kassenhäuschen."""
    b, h, x0, x1, u, y = bau(6, 78, 24, 44)
    putz(h, x0, y, x1 - x0, 78, ("w0", "w1", "b1", "b0"), 0)
    m = b.ax
    for x in range(x0 + 4, x1 - 2, 12):              # Lisenen
        if abs(x - m) > 22:
            h.r(x, y, 4, 40, "w1")
            h.r(x, y, 1, 40, "t0")
            h.r(x + 3, y, 1, 40, "b1")
    h.r(x0, y + 40, x1 - x0, 38, "t6")
    for i, x in enumerate((x0 + 5, x0 + 25, x1 - 41, x1 - 21)):       # Plakate
        h.r(x, y + 48, 16, 24, "t13")
        h.r(x + 1, y + 49, 14, 22, ("t3", "x2", "t9", "t11")[i])
        h.karte(x + 3, y + 51, ("...oo.....\n...oo.....\n..oooo.aa.\n..ooooo...\n..oooo....\n...oo.....\n..o..o....\n..o..o....\n.oo..oo...",
                                "....u.....\n...uuu....\n..uuuuu...\n.uuuuuuu..\nuuuuuuuuu.\n..u.u.u...\n..u.u.u...\n.uuuuuuu..",
                                "...ooo....\n..ouuoo...\n..ooooo...\n...ooo....\n..rrrrr...\n.rrrrrrr..\n.r.rrr.r..\n...r.r....\n...r.r....",
                                ".aaa.aaa..\naaaaaaaaa.\naaaaaaaaa.\n.aaaaaaa..\n..aaaaa...\n...aaa....\n....a.....")[i], {"o": "k4", "a": "x3" if i == 3 else "t1", "u": "u1", "r": "t7"})
        h.r(x + 3, y + 67, 10, 1, "t0")
        h.r(x + 1, y + 49, 14, 1, "x1")
    for x in (m - 27, m + 13):
        glastuer(h, x, y + 45, 15, 31, ("t13", "t13", "h3", "h2"))
    h.r(m - 8, y + 46, 17, 32, "t7")                  # Kasse
    h.r(m - 6, y + 48, 13, 13, "x1")
    h.r(m - 2, y + 52, 5, 4, "k3")
    h.r(m - 2, y + 50, 5, 3, "h0")
    h.r(m - 3, y + 56, 7, 5, "t4")
    h.r(m - 8, y + 61, 17, 2, "t13")
    h.r(m - 8, y + 74, 17, 4, "t6")
    # Vordach
    h.r(x0 + 8, y + 22, x1 - x0 - 16, 18, "t0")
    h.r(x0 + 8, y + 22, x1 - x0 - 16, 3, "t7")
    h.r(x0 + 8, y + 38, x1 - x0 - 16, 3, "t7")
    h.r(x0 + 8, y + 25, x1 - x0 - 16, 13, "x0")
    lichterkette(h, x0 + 9, x1 - 9, y + 22, 4, ("x1", "x0"))
    lichterkette(h, x0 + 9, x1 - 9, y + 38, 4, ("x1", "x0"))
    for i in range(11):                                # Filmstreifen statt Titel
        x = x0 + 13 + i * 10
        if abs(x + 4 - m) > 14:
            h.r(x, y + 27, 9, 9, "u1")
            h.r(x + 1, y + 29, 7, 5, ("t5", "t8", "m3", "t13")[i % 4])
            for k in (1, 4, 7):
                h.p(x + k, y + 27, "x0")
                h.p(x + k, y + 35, "x0")
    h.dunkler(h.rm(x0, y + 41, x1 - x0, 3))
    flachdach(h, x0 - 2, y - 26, x1 - x0 + 4, 24)
    dachgeraet(h, x0 + 10, y - 20)
    dachgeraet(h, x1 - 26, y - 20)
    # Neonturm mit Kamera und Stern
    h.r(m - 13, y - 58, 27, 96, "t3")
    h.r(m - 13, y - 58, 2, 96, "t4")
    h.r(m + 12, y - 58, 2, 96, "u1")
    h.r(m - 15, y - 60, 31, 4, "t13")
    for x, f in ((m - 11, "x5"), (m + 11, "x5"), (m - 9, "x4"), (m + 9, "x4")):
        h.r(x, y - 54, 1, 90, f)
    h.karte(m - 7, y - 68, ".......x.......\n.......x.......\n......xxx......\n......xxx......\nxxxxxxxxxxxxxxx\n..xxxxxxxxxxx..\n....xxxxxxx....\n...xxxxxxxxx...\n...xxx...xxx...\n..xx.......xx..", {"x": "x1"})
    h.karte(m - 6, y - 46, "..xxx..xxx..\n.x...xx...x.\n.x.x.xx.x.x.\n.x...xx...x.\n..xxx..xxx..\nxxxxxxxxx...\nx.......x.xx\nx.......xxxx\nx.......xxxx\nx.......x.xx\nxxxxxxxxx...", {"x": "x0"})
    for i, yy in enumerate(range(y - 30, y + 18, 8)):
        f = ("x3", "x2", "x1")[i % 3]
        h.karte(m - 5, yy, "x.........x\n.xx.....xx.\n...xx.xx...\n.....x.....", {"x": f})
    h.umriss()
    b.drauf(h)
    kordel(b, m - 30, u + 6, 3, 10)
    kordel(b, m + 12, u + 6, 3, 10)
    muell_ = SPRITES["muell"][0]()
    b.stell(muell_, x0 + 6, u + 5)
    return b


# ================================================================ Ämter, Geld, Schule, Funk


def fensterreihe(h, xs, y, w, hh, rahmen=WEISS, sims=True, jedes=3):
    for i, x in enumerate(xs):
        h.r(x - 1, y - 1, w + 2, hh + 2, rahmen[1])
        h.r(x - 1, y - 1, w + 2, 1, rahmen[0])
        h.r(x, y, w, hh, "m0")
        reflex(h, x, y, w, hh)
        h.r(x + w // 2, y, 1, hh, rahmen[1])
        h.r(x, y + hh // 2, w, 1, rahmen[1])
        if sims:
            h.r(x - 2, y + hh + 1, w + 4, 2, rahmen[0])
            h.r(x - 2, y + hh + 2, w + 4, 1, rahmen[2])
        if i % jedes != 1:
            h.leucht(x, y, w, hh)


def fahne(h, x, y, hoch, f=("t7", "t0")):
    """Fahnenmast mit zweifarbiger Phantasiefahne, y = Fuß."""
    h.r(x, y - hoch, 1, hoch, "t0")
    h.r(x + 1, y - hoch, 1, hoch, "t2")
    h.r(x, y - hoch - 2, 2, 2, "t13")
    for i in range(16):
        d = (0, 0, 1, 1, 1, 0, 0, 0)[i % 8]
        h.r(x + 2 + i, y - hoch + 1 + d, 1, 5, f[0])
        h.r(x + 2 + i, y - hoch + 6 + d, 1, 4, f[1])


def giebelfront(h, m, hw, y, hoch, ramp, feld):
    """Klassischer Dreiecksgiebel, y = Unterkante."""
    h.maske(h.vieleck([(m - hw, y), (m, y - hoch), (m + 1, y - hoch), (m + hw + 1, y)]), ramp[1])
    h.maske(h.vieleck([(m - hw + 9, y - 3), (m, y - hoch + 5), (m + 1, y - hoch + 5), (m + hw - 8, y - 3)]), feld)
    h.l(m - hw, y - 1, m, y - hoch, ramp[0], 1)
    h.l(m + 1, y - hoch, m + hw, y - 1, ramp[2], 1)
    h.r(m - hw - 2, y - 2, hw * 2 + 5, 5, ramp[1])
    h.r(m - hw - 2, y - 2, hw * 2 + 5, 1, ramp[0])
    h.r(m - hw - 2, y + 2, hw * 2 + 5, 1, ramp[3])


@sprite(6, 4)
def polizei():
    """Polizeiwache: Beton der 70er, blaue Bänder, Stern, Garagentor, blaue Laternen."""
    b, h, x0, x1, u, y = bau(6, 66, 30, 34)
    putz(h, x0, y, x1 - x0, 66, ("w0", "w2", "w3", "u1"), 0)
    m = b.ax
    h.r(x0, y + 16, x1 - x0, 5, "t4")
    h.r(x0, y + 16, x1 - x0, 1, "t5")
    sockel(h, x0, x1, u)
    fensterreihe(h, (x0 + 5, x0 + 21, x0 + 37), y + 26, 13, 14, STAHL)
    for x in (x0 + 5, x0 + 21, x0 + 37):
        for xx in range(x + 2, x + 13, 4):
            h.r(xx, y + 26, 1, 14, "a2")
    # Tor
    h.r(x1 - 46, y + 25, 38, 38, "a2")
    for yy in range(y + 27, u - 3, 5):
        h.r(x1 - 44, yy, 34, 4, "t1")
        h.r(x1 - 44, yy + 3, 34, 1, "a3")
    h.r(x1 - 44, y + 32, 34, 4, "m0")
    for xx in range(x1 - 37, x1 - 12, 9):
        h.r(xx, y + 32, 1, 4, "t1")
    for i in range(4):
        h.r(x1 - 46 + i * 11, u - 4, 5, 4, "t13")
    # Eingang
    h.r(m - 15, y + 8, 31, 58, "w1")
    h.r(m - 15, y + 8, 1, 58, "t0")
    h.r(m + 14, y + 8, 2, 58, "w2")
    glastuer(h, m - 8, y + 34, 17, 29, MARINE)
    h.r(m - 18, y + 27, 37, 5, "t4")
    h.r(m - 18, y + 27, 37, 1, "t5")
    h.r(m - 18, y + 31, 37, 1, "t3")
    stern = "......x......\n......x......\n.....xxx.....\nxxxxxxxxxxxxx\n.xxxxxxxxxxx.\n..xxxxxxxxx..\n...xxxxxxx...\n..xxxxxxxxx..\n..xxxx.xxxx..\n.xxx.....xxx.\n.x.........x."
    h.karte(m - 6, y + 13, stern, {"x": "t13"})
    h.r(m - 1, y + 17, 3, 3, "h4")
    for x in (m - 13, m + 11):
        h.r(x, y + 36, 3, 6, "x5")
        h.r(x, y + 35, 3, 1, "a1")
    flachdach(h, x0 - 2, y - 30, x1 - x0 + 4, 27, MARINE)
    h.r(x0 - 2, y - 3, x1 - x0 + 4, 3, "t4")
    dachgeraet(h, x0 + 8, y - 22)
    dachgeraet(h, x0 + 34, y - 20)
    h.r(x1 - 30, y - 50, 1, 34, "t1")               # Funkmast mit Schrägen
    h.r(x1 - 26, y - 50, 1, 34, "a2")
    for yy in range(y - 48, y - 18, 5):
        h.l(x1 - 30, yy, x1 - 26, yy + 4, "a3")
    h.r(x1 - 29, y - 56, 2, 6, "a3")
    h.r(x1 - 29, y - 58, 2, 2, "x3")
    schuessel(h, x1 - 14, y - 15)
    fahne(h, m, y - 6, 34, ("t4", "t0"))
    h.umriss()
    b.drauf(h)
    busch(b, x0 + 30, u + 4, 50, 9, LAUB)
    return b


@sprite(7, 4)
def rathaus():
    """Rathaus: heller Stein, Säulenportal, breite Treppe, Turm mit Uhr und Kuppel."""
    b, h, x0, x1, u, y = bau(7, 68, 26, 66)
    m = b.ax
    putz(h, x0, y, x1 - x0, 68, ("w0", "w1", "b2", "b1"), 0)
    for x in (x0, x1 - 5):                           # Eckquader
        for i, yy in enumerate(range(y, u - 4, 6)):
            h.r(x - (i % 2 if x > m else 0), yy, 5 + i % 2, 5, "t0")
    fensterreihe(h, (x0 + 8, x0 + 22, x0 + 36, x1 - 46, x1 - 32, x1 - 18), y + 9, 10, 15, WEISS)
    fensterreihe(h, (x0 + 8, x0 + 22, x0 + 36, x1 - 46, x1 - 32, x1 - 18), y + 37, 10, 18, WEISS, jedes=4)
    h.r(x0, y + 30, x1 - x0, 2, "t0")
    h.r(x0, y + 32, x1 - x0, 1, "b1")
    sockel(h, x0, x1, u, 6)
    flachdach(h, x0 - 2, y - 26, x1 - x0 + 4, 24, ("t0", "w1", "b1", "b0"), "z2", ("z3", "z1"))
    h.r(x0 - 2, y - 2, x1 - x0 + 4, 2, "w1")
    for x in range(x0, x1, 5):
        h.r(x, y, 3, 2, "b1")
    # Turm
    h.r(m - 15, y - 46, 31, 34, "w1")
    h.r(m - 15, y - 46, 2, 34, "t0")
    h.r(m + 13, y - 46, 3, 34, "b1")
    h.r(m - 18, y - 49, 37, 4, "t0")
    h.r(m - 18, y - 46, 37, 1, "b0")
    k = h.ellipse(m, y - 49, 14, 15) & h.rm(0, 0, h.w, y - 49)
    h.maske(k, "m3")
    h.maske(k & h.rm(m - 12, 0, 6, h.h), "m4")
    h.maske(k & h.rm(m + 7, 0, 9, h.h), "m2")
    h.maske(k & (h.rm(m - 5, 0, 1, h.h) | h.rm(m + 5, 0, 1, h.h)), "m2")
    h.r(m - 2, y - 66, 5, 4, "t13")
    h.r(m, 0 if y < 74 else y - 74, 1, 8, "t13")
    h.e(m, y - 33, 9, 9, "t13")
    h.e(m, y - 33, 7.4, 7.4, "x0")
    h.r(m, y - 38, 1, 6, "u1")
    h.r(m, y - 33, 5, 1, "u1")
    for dx, dy in ((0, -7), (0, 6), (-7, 0), (6, 0)):
        h.p(m + dx, y - 33 + dy, "u2")
    # Portal
    h.r(m - 30, y + 6, 61, 58, "b1")
    glastuer(h, m - 8, y + 32, 17, 30, HOLZ)
    for x in (m - 21, m + 14):
        bogenoeffnung(h, x, y + 32, 8, 20, "m0")
        h.leucht(x, y + 32, 8, 26)
    for x in (m - 30, m - 14, m + 9, m + 25):
        rundsaeule(h, x, y + 8, u - 4, 6, ("t0", "w1", "b2", "b1"))
    giebelfront(h, m, 34, y + 6, 22, ("t0", "w1", "b2", "b1"), "w4")
    h.karte(m - 6, y - 8, "......x......\n....xxxxx....\n..xxxxxxxxx..\n....xxxxx....\n......x......", {"x": "t13"})
    h.umriss()
    treppe(h, m - 34, u + 6, 69, 5)
    b.drauf(h)
    for x in (x0 + 26, x1 - 28):
        busch(b, x, u + 4, 48, 9, LAUB, ("t8", "t0"))
    return b


@sprite(6, 4)
def boerse():
    """Börse: Sandstein, sechs Säulen, Bulle im Giebel, Laufband mit Kursen, Kurstafel."""
    b, h, x0, x1, u, y = bau(6, 78, 26, 40)
    m = b.ax
    st = ("t0", "e4", "e3", "e2")
    putz(h, x0, y, x1 - x0, 78, st, 0)
    for yy in range(y + 6, u - 6, 8):
        h.r(x0, yy, x1 - x0, 1, "e3")
    for x in (x0 + 6, x1 - 18):
        bogenoeffnung(h, x, y + 14, 12, 26, "m0")
        h.leucht(x, y + 14, 12, 26)
        h.r(x + 6, y + 14, 1, 26, "e2")
        h.r(x - 1, y + 40, 14, 2, "t0")
    h.r(m - 46, y + 8, 93, 64, "e1")
    h.r(m - 46, y + 8, 93, 4, "e0")
    for x in (m - 34, m - 20, m + 11, m + 25):
        h.r(x, y + 36, 10, 26, "x2")
        h.r(x, y + 36, 10, 4, "x1")
        h.r(x + 4, y + 36, 1, 26, "h2")
        h.r(x, y + 48, 10, 1, "h2")
    glastuer(h, m - 7, y + 38, 15, 32, ("t13", "t13", "h3", "h2"))
    for i in range(6):
        rundsaeule(h, m - 46 + i * 17, y + 14, u - 6, 8, st)
    h.r(m - 50, y + 3, 101, 10, "u1")                  # Laufband
    h.r(m - 50, y + 2, 101, 1, "a3")
    h.r(m - 50, y + 13, 101, 1, "a1")
    for i, x in enumerate(range(m - 47, m + 40, 15)):
        f = ("x5", "x3")[i % 3 == 1]
        h.karte(x, y + 6, "..x..\n.xxx.\nxxxxx" if f == "x5" else "xxxxx\n.xxx.\n..x..", {"x": f})
        for k, hh in enumerate((2, 4, 3) if f == "x5" else (4, 2, 1)):
            h.r(x + 7 + k * 2, y + 10 - hh, 1, hh, f)
    sockel(h, x0, x1, u, 6, st)
    flachdach(h, x0 - 2, y - 24, x1 - x0 + 4, 22, st)
    dachgeraet(h, x0 + 4, y - 19)
    dachgeraet(h, x1 - 20, y - 19)
    giebelfront(h, m, 52, y + 1, 34, st, "e2")
    h.karte(m - 11, y - 19, """
.x...............x....
.xx.............xx....
..xxx..xxxxx..xxx.....
....xxxxxxxxxxx.......
.....xxoxxxoxx........
......xxxxxxx.........
.......xxxxx..........
.......xxxxx..........
.......xoxox..........
........xxx...........
""", {"x": "t13", "o": "u1"})
    h.umriss()
    treppe(h, m - 50, u + 7, 101, 5, st)
    b.drauf(h)
    for x in (x0 + 6, x1 - 6):
        busch(b, x, u + 4, 16, 14, KIEFER)
    return b


@sprite(5, 4)
def bankhaus():
    """Bankhaus: grüner Marmor, goldene Beschläge, Tresortür als Zeichen, Geldautomat."""
    b, h, x0, x1, u, y = bau(5, 74, 28, 24)
    m = b.ax
    putz(h, x0, y, x1 - x0, 74, ("w0", "w1", "b2", "b1"), 0)
    for x in (x0, x0 + 26, x1 - 34, x1 - 8):
        h.r(x, y, 8, 74, "t10")
        h.r(x, y, 1, 74, "g4")
        h.r(x + 6, y, 2, 74, "t9")
        h.r(x - 1, y, 10, 4, "t13")
        h.r(x - 1, u - 8, 10, 4, "t13")
    for x in (x0 + 11, x1 - 23):
        h.r(x - 1, y + 9, 14, 54, "t13")
        h.r(x, y + 10, 12, 52, "m0")
        for yy in (y + 26, y + 44):
            h.r(x, yy, 12, 1, "t13")
        reflex(h, x, y + 10, 12, 15)
        reflex(h, x, y + 45, 12, 16)
        h.leucht(x, y + 10, 12, 52)
    h.r(m - 20, y + 6, 41, 64, "t9")
    h.r(m - 20, y + 6, 41, 1, "t10")
    h.e(m, y + 20, 11, 11, "t13")                    # Tresorrad
    h.e(m, y + 20, 9.4, 9.4, "a3")
    h.e(m, y + 20, 7, 7, "t1")
    for w in range(0, 360, 45):
        a = math.radians(w)
        h.l(m, y + 20, m + math.cos(a) * 6, y + 20 + math.sin(a) * 6, "a1")
    h.e(m, y + 20, 2.4, 2.4, "t13")
    glastuer(h, m - 8, y + 38, 17, 32, ("t13", "t13", "h3", "h2"))
    h.r(m - 24, y + 33, 49, 3, "t13")
    h.r(m - 24, y + 35, 49, 1, "h2")
    h.r(m + 11, y + 46, 8, 14, "a2")                 # Geldautomat
    h.r(m + 12, y + 47, 6, 5, "x5")
    h.r(m + 12, y + 54, 6, 2, "u1")
    h.r(m + 13, y + 54, 4, 1, "g4")
    sockel(h, x0, x1, u)
    blende(h, x0, x1, y - 2, 6, ("t0", "w1", "b2", "b0"))
    flachdach(h, x0 - 2, y - 28, x1 - x0 + 4, 26, ("t0", "w1", "b1", "b0"), "t10", ("t9", "g3"))
    dachgeraet(h, x0 + 10, y - 21)
    dachgeraet(h, x1 - 28, y - 21)
    h.umriss()
    treppe(h, m - 14, u + 3, 29, 2)
    b.drauf(h)
    for x in (x0 + 17, x1 - 18):
        blumenkuebel(b, x, u + 5, ("t7", "t0"))
    return b


@sprite(5, 4)
def hotel():
    """Hotel im Strandstil: rosa Art déco, vier Etagen Balkone, türkise Rippen, Neonbett."""
    b, h, x0, x1, u, y = bau(5, 122, 24, 34)
    m = b.ax
    putz(h, x0, y, x1 - x0, 122, ("t8", "w6", "w7", "h2"), 0)
    for k in range(3):
        yy = y + 8 + k * 28
        for x in (x0 + 5, x0 + 25, x1 - 41, x1 - 21):
            h.r(x, yy, 16, 17, "m0")
            h.r(x + 1, yy, 5, 17, ("t0", "t13", "m4")[(x + k) % 3])
            h.r(x + 5, yy, 1, 17, "t2")
            h.r(x + 11, yy, 1, 17, "t0")
            if (x * 3 + k * 5) % 7 != 2:
                h.leucht(x, yy, 16, 17)
            h.r(x - 2, yy + 17, 20, 3, "t0")
            h.r(x - 2, yy + 19, 20, 1, "t2")
            for xx in range(x - 2, x + 18, 3):
                h.r(xx, yy + 10, 1, 7, "t0")
            h.r(x - 2, yy + 9, 20, 1, "t0")
        h.r(x0, yy + 21, x1 - x0, 2, "m3")
    h.r(m - 11, y - 18, 23, 112, "m3")                # Mittelrippe
    h.r(m - 11, y - 18, 2, 112, "m4")
    h.r(m + 9, y - 18, 3, 112, "m2")
    for dx in (-5, 0, 5):
        h.r(m + dx, y - 18, 1, 110, "x5" if dx == 0 else "t0")
    flachdach(h, x0 - 2, y - 24, x1 - x0 + 4, 22, ("t0", "m4", "m3", "m2"))
    dachgeraet(h, x0 + 6, y - 19)
    dachgeraet(h, x1 - 22, y - 19)
    h.r(m - 13, y - 22, 27, 26, "m3")
    h.r(m - 13, y - 22, 2, 26, "m4")
    h.r(m + 11, y - 22, 3, 26, "m2")
    leuchtkasten(h, m - 18, y - 46, 37, 24, "x4")
    h.karte(m - 13, y - 40, """
x......................
x......................
x..ooo.................
x.ooooo.xxxxxxxxxxxxx..
x.ooooo.xxxxxxxxxxxxxxx
x..ooo..xxxxxxxxxxxxxxx
xxxxxxxxxxxxxxxxxxxxxxx
xxxxxxxxxxxxxxxxxxxxxxx
x.....................x
x.....................x
""", {"x": "x5", "o": "x1"})
    # Erdgeschoss
    h.r(x0, y + 92, x1 - x0, 30, "w7")
    for x in (x0 + 6, x1 - 38):
        schaufenster(h, x, y + 97, 32, 18, WEISS, True)
        h.r(x + 5, y + 106, 5, 9, "t9")
        h.r(x + 3, y + 103, 9, 5, "t10")
        h.r(x + 18, y + 108, 10, 7, "t7")
    glastuer(h, m - 9, y + 96, 19, 24, ("t13", "t13", "h3", "h2"))
    h.r(m - 26, y + 85, 53, 8, "t0")
    h.r(m - 26, y + 92, 53, 2, "m2")
    h.r(m - 26, y + 88, 53, 1, "x4")
    for x in (m - 24, m + 22):
        h.r(x, y + 93, 3, 28, "t13")
        h.r(x + 2, y + 93, 1, 28, "h3")
    sockel(h, x0, x1, u, 3)
    h.umriss()
    b.drauf(h)
    q = B(b.w, b.h)
    q.poly([(m - 9, u - 3), (m + 10, u - 3), (m + 13, u + 7), (m - 12, u + 7)], "t7")
    q.umriss("t6")
    b.drauf(q)
    palmtopf(b, x0 + 8, u + 5)
    palmtopf(b, x1 - 8, u + 5)
    koffer = SPRITES["koffer"][0]()
    b.stell(koffer, m + 24, u + 6)
    return b


@sprite(5, 4)
def schule():
    """Schule: Backstein, Glockenturm, bunte Papierbilder in den Fenstern, gelbe Türen."""
    b, h, x0, x1, u, y = bau(5, 62, 28, 50)
    m = b.ax
    ziegelwand(h, x0, y, x1 - x0, 62, ("z3", "z2", "z1", "z0"))
    for k, yy in enumerate((y + 8, y + 34)):
        for i, x in enumerate((x0 + 5, x0 + 21, x1 - 35, x1 - 19)):
            fensterreihe(h, (x,), yy, 13, 15, WEISS)
            for j in range(3):
                h.r(x + 1 + j * 4, yy + 10 - (i + j + k) % 3, 3, 3, ("t13", "m3", "t8", "g4", "w6")[(i * 2 + j + k) % 5])
    sockel(h, x0, x1, u)
    h.r(x0, y + 28, x1 - x0, 2, "w1")
    schindeln(h, x0 - 5, y - 28, x1 - x0 + 10, 28, ("s4", "s2", "s1", "s0"), flick=2)
    dachkante(h, x0 - 5, y, x1 - x0 + 10, WEISS, 3, 6)
    ziegelwand(h, m - 17, y - 16, 35, 78, ("z4", "z3", "z2", "z1"))
    h.r(m - 17, y - 16, 1, 78, "z4")
    h.r(m + 16, y - 16, 2, 78, "z1")
    giebelfront(h, m, 21, y - 14, 16, WEISS, "z3")
    h.r(m - 7, y - 44, 15, 18, "t0")                  # Glockentürmchen
    h.r(m + 6, y - 44, 2, 18, "t1")
    h.r(m - 4, y - 41, 9, 12, "u1")
    h.karte(m - 3, y - 40, "...h...\n..ggg..\n..ggg..\n.ggggg.\n.ggggh.\nggggghh\n...k...", {"g": "t13", "h": "h3", "k": "a1"})
    h.poly([(m - 11, y - 44), (m, y - 56), (m + 1, y - 56), (m + 12, y - 44)], "s2")
    h.l(m - 11, y - 45, m, y - 56, "s4")
    h.e(m, y - 2, 7, 7, "t13")
    h.e(m, y - 2, 5.5, 5.5, "t0")
    h.r(m, y - 6, 1, 5, "u1")
    h.r(m, y - 2, 4, 1, "u1")
    h.karte(m - 11, y + 13, "bbbbbbbbbb.rrrrrrrrrr.\nbwwwwwwwwbrwwwwwwwwwr.\nbwkkkkkkwbrwkkkkkkkwr.\nbwwwwwwwwbrwwwwwwwwwr.\nbwkkkkkwwbrwkkkkkkwwr.\nbwwwwwwwwbrwwwwwwwwwr.\nbbbbbbbbbbrrrrrrrrrrr.", {"b": "t4", "r": "t4", "w": "t0", "k": "t2"})
    h.r(m - 10, y + 27, 21, 32, "w0")
    for x in (m - 9, m + 1):
        h.r(x, y + 28, 9, 31, "t13")
        h.r(x, y + 28, 1, 31, "h4")
        h.r(x + 2, y + 31, 5, 9, "m0")
        h.r(x + 2, y + 50, 5, 5, "h3")
    h.leucht(m - 7, y + 31, 5, 9)
    h.leucht(m + 3, y + 31, 5, 9)
    h.umriss()
    treppe(h, m - 13, u + 5, 27, 3)
    b.drauf(h)
    busch(b, x0 + 20, u + 4, 36, 9, LAUB, ("t13", "t0"))
    fahrrad(b, x1 - 18, u + 5)
    return b


@sprite(5, 3)
def spielplatz():
    """Spielplatz: Sandfläche, Schaukel, Rutsche, Wippe, Reifen."""
    b = B(152, 112, 74, 100)
    sand = b.vieleck([(18, 40), (128, 36), (136, 60), (130, 98), (20, 100), (12, 70)])
    b.maske(sand, "e4")
    b.maske(sand & ~np.roll(sand, 3, 0), "e2")
    b.maske(sand & ~np.roll(sand, -2, 0), "e3")
    for _ in range(26):
        x, yy = R.randrange(20, 126), R.randrange(46, 94)
        if sand[yy, x]:
            b.r(x, yy, R.randint(2, 5), 1, "e3")
    q = B(152, 112)                                    # Schaukel
    for x in (22, 66):
        q.l(x, 18, x - 6, 66, "t7", 2)
        q.l(x + 1, 18, x + 8, 66, "t6", 2)
    q.r(20, 16, 50, 3, "t8")
    q.r(20, 18, 50, 1, "t6")
    for x, d in ((32, 0), (48, 3)):
        q.l(x, 19, x + d, 52, "a2")
        q.l(x + 9, 19, x + 9 + d, 52, "a2")
        q.r(x + d - 1, 52, 12, 3, "t4")
        q.r(x + d - 1, 52, 12, 1, "t5")
    q.umriss("u1")
    b.sch |= b.vieleck([(20, 66), (76, 66), (84, 72), (28, 72)])
    b.drauf(q)
    q = B(152, 112)                                    # Rutsche
    q.r(92, 28, 2, 48, "t4")
    q.r(102, 28, 2, 48, "t4")
    for yy in range(36, 76, 6):
        q.r(93, yy, 10, 2, "t5")
    q.r(90, 24, 16, 5, "t4")
    q.r(90, 16, 1, 10, "t5")
    q.r(104, 16, 1, 10, "t5")
    q.r(90, 15, 15, 1, "t5")
    q.poly([(105, 26), (110, 26), (134, 74), (142, 77), (142, 82), (130, 81), (105, 32)], "t13")
    q.l(108, 26, 132, 75, "h4", 2)
    q.l(105, 32, 130, 81, "h3", 2)
    q.umriss("u1")
    b.sch |= b.vieleck([(94, 76), (134, 80), (146, 86), (102, 84)])
    b.drauf(q)
    q = B(152, 112)                                    # Wippe
    q.poly([(48, 92), (53, 80), (56, 80), (61, 92)], "t9")
    q.l(28, 88, 80, 72, "t13", 3)
    q.l(28, 91, 80, 75, "h3")
    for x, yy in ((33, 82), (75, 69)):
        q.r(x, yy - 4, 1, 6, "t7")
        q.r(x - 2, yy - 5, 5, 2, "t7")
    q.umriss("u1")
    b.sch |= b.vieleck([(34, 91), (82, 88), (88, 94), (44, 97)])
    b.drauf(q)
    reifen(b, 100, 94)
    reifen(b, 114, 96)
    q = B(152, 112)
    q.karte(78, 90, "..h....\n.h.h...\nrrrrrr.\nrrRRRr.\nrrRRRr.\n.rrrr..", {"h": "t0", "r": "t7", "R": "t8"})
    q.umriss("u1")
    b.drauf(q)
    halme(b, 14, 98, 3)
    halme(b, 136, 66, 3)
    return b


def gittermast(q, x, y, hoch, w=16, rot=True):
    """Sendemast als Fachwerk, y = Fuß."""
    for i in range(hoch):
        f = "t7" if (i // 12) % 2 == 0 and rot else "t0"
        d = (w / 2) * (1 - i / hoch) + 1
        q.r(round(x - d), y - i - 1, 2, 1, f)
        q.r(round(x + d), y - i - 1, 1, 1, "t6" if f == "t7" else "t2")
    for i in range(0, hoch - 10, 9):
        d0 = (w / 2) * (1 - i / hoch) + 1
        d1 = (w / 2) * (1 - (i + 9) / hoch) + 1
        f = "t7" if (i // 12) % 2 == 0 and rot else "t1"
        q.l(x - d0, y - i, x + d1, y - i - 9, f)
        q.l(x + d0, y - i, x - d1, y - i - 9, f)
    q.r(x, y - hoch - 8, 1, 9, "t1")
    q.r(x - 1, y - hoch - 10, 3, 3, "x3")


def wellen(q, x, y, f="x5"):
    q.karte(x - 9, y - 6, ".x...............x.\nx...x.........x...x\nx..x...........x..x\nx..x...x...x...x..x\nx..x..x.....x..x..x\nx..x..x.....x..x..x\nx..x...x...x...x..x\nx..x...........x..x\nx...x.........x...x\n.x...............x.", {"x": f})


@sprite(4, 3)
def radio():
    """Rundfunksender: Flachbau, runde Studioverglasung, Mast auf dem Dach, Leuchtkasten mit Wellen."""
    b, h, x0, x1, u, y = bau(4, 54, 26, 78)
    m = b.ax
    putz(h, x0, y, x1 - x0, 54, ("w0", "w1", "b2", "b1"), 0)
    h.r(x0, y + 34, x1 - x0, 20, "z3")
    h.r(x0, y + 34, x1 - x0, 1, "z4")
    for xx in range(x0 + 4, x1, 8):
        h.r(xx, y + 35, 1, 15, "z2")
    sockel(h, x0, x1, u)
    schaufenster(h, x0 + 6, y + 14, 48, 24, HOLZ, True)
    h.r(x0 + 6, y + 14, 48, 24, "m2")
    h.leucht(x0 + 6, y + 14, 48, 24)
    h.r(x0 + 6, y + 30, 48, 8, "h1")                  # Studio: Pult, Sprecher, Mikrofon
    h.r(x0 + 6, y + 30, 48, 1, "h3")
    h.r(x0 + 24, y + 23, 11, 8, "t7")
    h.r(x0 + 26, y + 16, 7, 7, "k3")
    h.r(x0 + 25, y + 15, 9, 2, "h0")
    h.r(x0 + 24, y + 17, 2, 4, "a0")
    h.r(x0 + 33, y + 17, 2, 4, "a0")
    h.l(x0 + 42, y + 30, x0 + 38, y + 22, "t1")
    h.r(x0 + 36, y + 20, 3, 4, "a1")
    for i in range(4):
        h.r(x0 + 9 + i * 3, y + 32, 2, 2, ("t7", "t13", "t10", "t0")[i])
    h.r(x0 + 48, y + 17, 4, 4, "x3")
    h.r(x0 + 29, y + 14, 1, 1, "h3")
    glastuer(h, x1 - 24, y + 20, 13, 30, HOLZ, doppelt=False)
    blende(h, x0, x1, y - 2, 10, ("z4", "z3", "z2", "z1"))
    h.r(x0 + 3, y + 2, x1 - x0 - 6, 1, "x2")
    flachdach(h, x0 - 2, y - 26, x1 - x0 + 4, 21)
    dachgeraet(h, x0 + 5, y - 20)
    schuessel(h, x0 + 34, y - 12)
    gittermast(h, x1 - 24, y - 10, 80, 20)
    leuchtkasten(h, x0 + 5, y - 46, 32, 22, "x2", stuetzen=6)
    wellen(h, x0 + 21, y - 34)
    h.r(x0 + 20, y - 36, 3, 5, "x3")
    h.r(x0 + 21, y - 31, 1, 4, "x0")
    h.umriss()
    b.drauf(h)
    blumenkuebel(b, x0 + 10, u + 4)
    return b


@sprite(3, 2)
def piratensender():
    """Piratensender: alter Wohnwagen mit zusammengeflicktem Mast, Schüsseln und Kabeln."""
    b = B(110, 116, 46, 106)
    b.sch |= b.rm(18, 98, 76, 14)
    h = B(110, 116)
    gittermast(h, 72, 62, 48, 10, False)
    h.r(66, 24, 13, 1, "a3")
    h.r(68, 30, 9, 1, "a3")
    k = h.vieleck([(12, 62), (18, 56), (74, 56), (80, 62), (82, 96), (10, 96)])
    h.maske(k, "m3")
    h.maske(k & h.rm(0, 56, 110, 7), "t0")
    h.maske(k & h.rm(0, 62, 110, 1), "t1")
    h.maske(k & h.rm(0, 82, 110, 4), "t13")
    h.maske(k & h.rm(0, 86, 110, 10), "m2")
    h.r(17, 67, 22, 11, "t1")
    h.r(18, 68, 20, 9, "x4")
    h.r(18, 68, 20, 3, "x3")
    h.karte(21, 69, "..oo.......\n.oooo......\n.oooo..o...\n..oo..o....\n.ooooo.....\noooooo.....\noooooo.....\noooooo.....", {"o": "u1"})
    h.r(47, 66, 12, 28, "t0")
    h.r(48, 67, 10, 26, "w4")
    h.r(50, 69, 6, 8, "m0")
    h.leucht(50, 69, 6, 8)
    h.r(56, 80, 1, 3, "t13")
    h.r(65, 68, 11, 9, "h3")
    h.l(65, 70, 75, 75, "h2", 2)
    h.r(8, 94, 6, 2, "a2")
    for x in (28, 68):
        h.e(x, 98, 6, 6, "a0")
        h.e(x, 98, 2.6, 2.6, "t1")
    for x in (14, 78):
        h.r(x, 96, 5, 8, "b1")
    schuessel(h, 26, 57)
    schuessel(h, 44, 55)
    h.l(72, 60, 78, 78, "a0")
    h.umriss()
    treppe(h, 46, 105, 14, 2, HOLZ)
    b.drauf(h)
    wellen(b, 73, 12, "x4")
    halme(b, 12, 104, 3)
    halme(b, 90, 104, 3)
    fk = SPRITES["kiste"][0]()
    b.stell(fk, 92, 107)
    return b


@sprite(6, 4)
def autohaus():
    """Autohaus: Glaspavillon mit zwei Ausstellungswagen, Wimpelketten, Drehschild mit Auto."""
    b, h, x0, x1, u, y = bau(6, 62, 26, 40)
    m = b.ax
    putz(h, x0, y, x1 - x0, 62, WEISS, 0)
    h.r(x0 + 3, y + 10, 104, 48, "t2")
    h.r(x0 + 4, y + 11, 102, 46, "x1")
    h.r(x0 + 4, y + 11, 102, 3, "x0")
    h.r(x0 + 4, y + 44, 102, 13, "x2")
    for i, (n, x) in enumerate((("sportwagen_s", x0 + 30), ("auto_b", x0 + 80))):
        s = SPRITES[n][0]()
        s.sch[:] = False
        h.stell(s, x, y + 57)
    for x in range(x0 + 4, x0 + 108, 25):
        h.r(x, y + 11, 2, 46, "t1")
        h.r(x + 1, y + 11, 1, 46, "a3")
    h.r(x0 + 3, y + 26, 104, 1, "t1")
    for x in (x0 + 10, x0 + 60, x0 + 84):
        h.l(x + 10, y + 12, x + 4, y + 25, "x0")
    glastuer(h, x1 - 25, y + 22, 17, 36)
    sockel(h, x0, x1, u)
    blende(h, x0, x1, y - 2, 12, ("t8", "t7", "t6", "u1"))
    h.r(x0, y + 4, x1 - x0, 1, "x1")
    flachdach(h, x0 - 2, y - 26, x1 - x0 + 4, 21)
    dachgeraet(h, x0 + 12, y - 20)
    dachgeraet(h, x0 + 40, y - 18)
    h.r(x1 - 32, y - 28, 4, 20, "a2")                   # Schild
    h.r(x1 - 32, y - 28, 1, 20, "a3")
    h.e(x1 - 30, y - 38 + 8, 25, 13, "t13")
    h.e(x1 - 30, y - 38 + 8, 23, 11, "t3")
    h.karte(x1 - 45, y - 36, """
..........xxxxxxxxx...........
.........xoooxooooox..........
........xooooxoooooox.........
...xxxxxxxxxxxxxxxxxxxxxxx....
..xxxxxxxxxxxxxxxxxxxxxxxxxx..
.yxxxxxxxxxxxxxxxxxxxxxxxxxx..
.xxx.....xxxxxxxxxx.....xxxx..
.....xxx............xxx.......
....xx.xx..........xx.xx......
.....xxx............xxx.......
""", {"x": "x5", "o": "u1", "y": "x3"})
    h.umriss()
    b.drauf(h)
    for i in range(18):                                   # Wimpel
        x = x0 + 4 + i * 6
        yy = y + 11 + round(5 * math.sin(math.pi * (i % 9) / 8))
        b.r(x, yy, 6, 1, "a1")
        b.karte(x + 1, yy + 1, "xxxx\n.xx.\n.xx.", {"x": ("t7", "t13", "t4", "t0")[i % 4]})
    blumenkuebel(b, x1 - 34, u + 4)
    return b


@sprite(6, 4)
def kaserne():
    """Kaserne: langer olivgrüner Bau mit Wellblechdach, Sandsäcke, Tarnnetz, Scheinwerfer."""
    b, h, x0, x1, u, y = bau(6, 50, 34, 32)
    m = b.ax
    bretter(h, x0, y, x1 - x0, 50, ("g2", "g1"), 5)
    fensterreihe(h, (x0 + 8, x0 + 28, x0 + 98, x0 + 118), y + 16, 12, 12, ("g4", "g3", "g1", "g0"))
    sockel(h, x0, x1, u)
    h.r(m - 13, y + 13, 27, 33, "g0")
    for x in (m - 11, m + 1):
        h.r(x, y + 16, 11, 30, "g2")
        h.r(x, y + 16, 1, 30, "g3")
        h.r(x + 2, y + 20, 7, 7, "m0")
        h.leucht(x + 2, y + 20, 7, 7)
        h.l(x + 1, y + 44, x + 9, y + 32, "g1")
    for x in range(x0 - 5, x1 + 5):                        # Wellblech
        h.r(x, y - 30, 1, 34, ("g3", "g3", "g2", "g1")[x % 4])
    h.r(x0 - 5, y - 30, x1 - x0 + 10, 2, "g4")
    h.r(x0 - 5, y - 14, x1 - x0 + 10, 1, "g1")
    for x, yy, w in ((x0 + 12, y - 25, 18), (x0 + 96, y - 10, 14)):
        h.r(x, yy, w, 9, "z1")
        for xx in range(x, x + w, 4):
            h.r(xx, yy, 1, 9, "z2")
    dachkante(h, x0 - 5, y + 2, x1 - x0 + 10, ("g3", "g1", "g0", "l0"), 3, 5)
    h.r(m - 16, y - 12, 33, 20, "g1")
    h.r(m - 16, y - 12, 33, 1, "g3")
    h.karte(m - 6, y - 8, "\n".join(["......x......", "....xxxxx....", "..xxx...xxx..", "xxx.......xxx", "............."] * 3), {"x": "t13"})
    antenne(h, x1 - 24, y - 26, 16)
    fahne(h, x0 + 6, y - 20, 28, ("g2", "t13"))
    h.umriss()
    b.drauf(h)
    for x, n in ((m - 40, 3), (m + 20, 3)):                # Sandsäcke
        q = B(b.w, b.h)
        for r_ in range(3):
            for i in range(n):
                xx = x + i * 9 + (r_ % 2) * 4 - (r_ == 2) * 2
                yy = u + 1 - r_ * 5
                q.r(xx, yy, 8, 5, "e3")
                q.r(xx, yy, 8, 1, "e4")
                q.r(xx, yy + 4, 8, 1, "e2")
                q.p(xx, yy, "e2")
                q.p(xx + 7, yy, "e2")
                q.r(xx + 8, yy, 1, 5, "e1")
        q.umriss("u1")
        b.sch |= b.rm(x + 3, u + 5, n * 9 + 6, 3)
        b.drauf(q)
    q = B(b.w, b.h)
    fass_(q, x1 - 12, u + 5, ("g3", "g2", "g1", "g0"), 13, 17)
    q.umriss("u1")
    b.drauf(q)
    return b


@sprite(4, 3)
def krankenstation():
    """Krankenstation: weiß mit roten Streifen, Leuchtkreuz, Vordach für den Rettungswagen."""
    b, h, x0, x1, u, y = bau(4, 60, 24, 32)
    m = b.ax
    putz(h, x0, y, x1 - x0, 60, WEISS, 0)
    h.r(x0, y + 33, x1 - x0, 4, "m3")
    h.r(x0, y + 33, x1 - x0, 1, "m4")
    fensterreihe(h, (x0 + 6, x1 - 19), y + 14, 13, 14, STAHL)
    fensterreihe(h, (x0 + 6, x1 - 19), y + 40, 13, 11, STAHL, jedes=2)
    sockel(h, x0, x1, u)
    glastuer(h, m - 10, y + 26, 21, 31)
    h.r(m - 22, y + 16, 45, 7, "t7")
    h.r(m - 22, y + 16, 45, 1, "t8")
    h.r(m - 22, y + 22, 45, 2, "t6")
    for x in (m - 20, m + 17):
        h.r(x, y + 24, 3, 32, "t1")
        h.r(x + 2, y + 24, 1, 32, "a3")
    flachdach(h, x0 - 2, y - 24, x1 - x0 + 4, 22, WEISS)
    h.r(x0 - 2, y - 2, x1 - x0 + 4, 3, "t1")
    dachgeraet(h, x0 + 5, y - 18)
    dachgeraet(h, x1 - 22, y - 18)
    leuchtkasten(h, m - 14, y - 40, 29, 29, "x0", "t0", 4)
    h.r(m - 4, y - 36, 9, 21, "x3")
    h.r(m - 10, y - 30, 21, 9, "x3")
    h.umriss()
    b.drauf(h)
    blumenkuebel(b, x0 + 12, u + 4)
    blumenkuebel(b, x1 - 12, u + 4)
    return b


@sprite(4, 4)
def kirche():
    """Weiße Holzkirche mit spitzem Turm, Buntglas und rotem Portal."""
    b = B(140, 190, 62, 176)
    m, u = 62, 176
    x0, x1, y = 20, 104, 118
    bodenschatten(b, x0, x1, u, 60)
    h = B(b.w, b.h)
    schindeln(h, x0 - 5, 78, x1 - x0 + 10, 46, ("s4", "s2", "s1", "s0"), flick=2)
    bretter(h, x0, y + 6, x1 - x0, u - y - 6, ("t0", "t1"), 4)
    dachkante(h, x0 - 5, y + 4, x1 - x0 + 10, WEISS, 3, 6)
    for x in (x0 + 7, x1 - 18):                               # Buntglasfenster
        h.r(x - 2, y + 21, 15, 30, "t2")
        bogenoeffnung(h, x, y + 24, 11, 20, "t11")
        for i, (dx, dy, w, hh) in enumerate(((1, 0, 4, 5), (6, 0, 4, 5), (1, 6, 4, 5), (6, 6, 4, 5), (1, 12, 4, 5), (6, 12, 4, 5), (3, -4, 5, 3), (1, 18, 9, 4))):
            h.r(x + dx, y + 25 + dy, w, hh, ("x3", "x1", "x5", "x2", "x4", "x5", "x1", "x3")[i])
        h.r(x - 3, y + 50, 17, 2, "t0")
    sockel(h, x0, x1, u)
    bretter(h, m - 18, 62, 37, u - 66, ("t0", "t1"), 4)       # Turm
    h.r(m - 18, 62, 2, u - 66, "t0")
    h.r(m + 16, 62, 3, u - 66, "t2")
    giebelfront(h, m, 22, y - 2, 15, WEISS, "t1")
    h.r(m - 20, 60, 41, 4, "t0")
    h.r(m - 20, 63, 41, 1, "t2")
    h.poly([(m - 21, 60), (m, 16), (m + 1, 16), (m + 22, 60)], "s2")
    h.poly([(m - 21, 60), (m, 16), (m - 6, 60)], "s4")
    h.poly([(m + 8, 60), (m + 1, 16), (m + 22, 60)], "s1")
    for yy in range(26, 60, 6):
        d = round((yy - 16) * .48)
        h.r(m - d + 1, yy, 2 * d - 1, 1, "s0")
    h.r(m, 2, 2, 15, "t13")
    h.r(m - 4, 6, 10, 2, "t13")
    bogenoeffnung(h, m - 7, 74, 15, 18, "u1")                  # Glocke
    h.karte(m - 5, 77, ".....h.....\n....ggg....\n...ggggh...\n...ggggh...\n..gggggGh..\n..gggggGh..\n.ggggggGhh.\n.....k.....", {"g": "t13", "G": "h3", "h": "h3", "k": "a2"})
    h.e(m, y + 13, 8, 8, "t2")
    h.e(m, y + 13, 6.5, 6.5, "x1")
    for w, f in ((0, "x3"), (72, "x5"), (144, "x4"), (216, "x5"), (288, "x3")):
        a = math.radians(w - 90)
        h.e(m + math.cos(a) * 4, y + 13 + math.sin(a) * 4, 1.6, 1.6, f)
    h.r(m - 11, y + 27, 23, u - y - 31, "t0")
    for x in (m - 9, m + 1):
        h.r(x, y + 29, 9, u - y - 33, "t7")
        h.r(x, y + 29, 1, u - y - 33, "t8")
        h.r(x + 2, y + 32, 5, 7, "t6")
        h.r(x + 2, y + 42, 5, 6, "t6")
    h.r(m - 2, y + 40, 1, 3, "t13")
    h.r(m + 2, y + 40, 1, 3, "t13")
    h.umriss()
    treppe(h, m - 14, u + 5, 29, 3)
    b.drauf(h)
    busch(b, x0 + 10, u + 4, 24, 10, LAUB, ("t8", "t0"))
    busch(b, x1 - 11, u + 4, 24, 10, LAUB, ("t8", "t0"))
    return b


# ================================================================ Industrie, Verkehr, Baustelle, Felder


def welldach(h, x, y, w, t, ramp):
    """Wellblechdach mit Lichtplatten und Rostflecken."""
    for xx in range(x, x + w):
        h.r(xx, y, 1, t, ramp[(0, 1, 1, 2)[xx % 4]])
    h.r(x, y, w, 2, ramp[0])
    for yy in range(y + 12, y + t, 12):
        h.r(x, yy, w, 1, ramp[2])
    h.r(x, y + t - 2, w, 2, ramp[2])


def rostfeld(h, x, y, w, t):
    h.r(x, y, w, t, "z1")
    for xx in range(x, x + w, 4):
        h.r(xx, y, 1, t, "z2")


def rolltor(h, x, y, w, t, f=STAHL):
    h.r(x - 2, y - 3, w + 4, t + 3, f[2])
    h.r(x - 2, y - 3, w + 4, 2, f[0])
    for yy in range(y, y + t, 4):
        h.r(x, yy, w, 3, f[1])
        h.r(x, yy, w, 1, f[0])
        h.r(x, yy + 3, w, 1, f[3])
    h.r(x + w // 2 - 3, y + t - 5, 6, 2, "u1")


def warnkante(h, x, y, w):
    for xx in range(x, x + w):
        h.r(xx, y, 1, 3, ("t13", "u1")[(xx // 3) % 2])


@sprite(6, 4)
def lagerhalle():
    """Lagerhalle: genietetes Blech, zwei Rolltore, Laderampe, Kisten – gepflegt, aber unauffällig."""
    b, h, x0, x1, u, y = bau(6, 66, 40, 14)
    m = b.ax
    for x in range(x0, x1):
        h.r(x, y, 1, 66, ("w4", "w5", "w5", "t3" if x % 24 == 3 else "w5")[x % 4])
    h.r(x0, y, x1 - x0, 5, "t4")
    ziegelwand(h, x0, u - 18, x1 - x0, 18, ZIEGEL)
    for x in (x0 + 8, x1 - 46):
        rolltor(h, x, y + 22, 38, 38)
        warnkante(h, x - 2, u - 6, 42)
        h.r(x + 15, y + 13, 8, 4, "a1")
        h.r(x + 16, y + 16, 6, 2, "x1")
    tuer(h, m - 6, y + 34, 13, 28, ("t5", "t4", "t3"), STAHL, flieg=False)
    h.r(m - 4, y + 24, 9, 4, "a1")
    h.r(m - 3, y + 27, 7, 2, "x1")
    sockel(h, x0, x1, u)
    welldach(h, x0 - 4, y - 40, x1 - x0 + 8, 42, STAHL)
    for x in (x0 + 16, m - 9, x1 - 34):
        h.r(x, y - 31, 18, 11, "m1")
        h.r(x, y - 31, 18, 1, "t0")
        h.r(x + 8, y - 31, 1, 11, "t1")
        h.l(x + 5, y - 30, x + 2, y - 21, "m3")
        h.leucht(x, y - 31, 18, 11)
    rostfeld(h, x0 + 44, y - 14, 14, 9)
    rostfeld(h, x1 - 16, y - 28, 12, 11)
    for x in (x0 + 5, x1 - 12):
        h.r(x, y - 13, 8, 6, "a2")
        h.e(x + 4, y - 15, 5, 4, "t1")
        h.r(x, y - 15, 9, 1, "a3")
    dachkante(h, x0 - 4, y + 1, x1 - x0 + 8, STAHL, 3, 5)
    h.umriss()
    b.drauf(h)
    b.stell(SPRITES["kiste"][0](), x0 + 54, u + 5)
    b.stell(SPRITES["fass"][0](), x1 - 53, u + 5)
    return b


@sprite(6, 4)
def fabrik():
    """Fabrik: Backstein, Sheddach mit Glasflächen, zwei Schornsteine, Rohre."""
    b, h, x0, x1, u, y = bau(6, 62, 34, 76)
    m = b.ax
    for x in (x0 + 98, x0 + 116):                       # Schornsteine
        ziegelwand(h, x, y - 88, 12, 66, ("z3", "z2", "z1", "z0"))
        h.r(x, y - 88, 2, 66, "z3")
        h.r(x + 9, y - 88, 3, 66, "z1")
        for yy in (y - 78, y - 70):
            h.r(x, yy, 12, 4, "t0")
            h.r(x + 9, yy, 3, 4, "t1")
        h.r(x - 1, y - 91, 14, 4, "a1")
        h.r(x - 1, y - 91, 14, 1, "a3")
    ziegelwand(h, x0, y, x1 - x0, 62, ZIEGEL)
    for x in (x0 + 6, x0 + 30, x1 - 26):
        for yy in (y + 9, y + 34):
            h.r(x - 1, yy - 2, 20, 2, "z4")
            h.r(x, yy, 18, 16, "m0")
            for k in range(18 * 16):
                xx, zz = k % 18, k // 18
                if (xx // 4 + zz // 4) % 5 == 1:
                    h.p(x + xx, yy + zz, "m1")
            for xx in range(x + 4, x + 18, 5):
                h.r(xx, yy, 1, 16, "a3")
            h.r(x, yy + 5, 18, 1, "a3")
            h.r(x, yy + 10, 18, 1, "a3")
            h.r(x - 1, yy + 16, 20, 2, "b2")
            if (x + yy) % 3:
                h.leucht(x, yy, 18, 16)
    rolltor(h, m - 13, y + 22, 40, 36, ("g4", "t10", "t9", "l0"))
    warnkante(h, m - 15, y + 15, 44)
    sockel(h, x0, x1, u)
    n, w = 5, (x1 - x0 + 4) // 5                         # Sheddach
    for i in range(n):
        x = x0 - 2 + i * w
        h.poly([(x, y), (x, y - 14), (x + w - 1, y - 32), (x + w - 1, y)], "s2")
        h.poly([(x + 3, y - 3), (x + 3, y - 13), (x + w - 4, y - 27), (x + w - 4, y - 3)], "m2")
        h.l(x + 7, y - 4, x + 15, y - 18, "m4", 2)
        h.r(x + w // 2, y - 21, 1, 19, "s3")
        h.r(x + 3, y - 9, w - 6, 1, "s3")
        h.l(x, y - 15, x + w - 1, y - 33, "s4", 2)
        h.r(x + w - 1, y - 32, 1, 32, "u1")
        h.leucht(x + 3, y - 27, w - 6, 25)
    h.r(x0 - 2, y - 2, x1 - x0 + 4, 4, "s3")
    h.r(x0 - 2, y + 1, x1 - x0 + 4, 1, "s0")
    h.umriss()
    b.drauf(h)
    q = B(b.w, b.h)                                        # Rauch
    for x, yy, r_, f in ((x0 + 106, y - 95, 4, "s3"), (x0 + 110, y - 100, 5, "s4"), (x0 + 124, y - 94, 3, "s3"), (x0 + 127, y - 98, 4, "s4")):
        q.e(x, yy, r_, r_ * .8, f)
    b.drauf(q)
    for i in range(2):
        q = B(b.w, b.h)
        fass_(q, x0 + 4 + i * 13, u + 4 + i, (ORANGE, ("t5", "t4", "t3", "u0"))[i], 13, 17)
        q.umriss("u1")
        b.drauf(q)
    b.stell(SPRITES["kiste"][0](), x1 - 14, u + 5)
    return b


@sprite(6, 4)
def hangar():
    """Flugzeughalle mit Tonnendach, halb offenem Tor, Flugzeugnase und Windsack."""
    b = B(190, 132, 86, 118)
    m, u = 84, 118
    x0, x1 = 14, 154
    bodenschatten(b, x0, x1, u, 60)
    h = B(b.w, b.h)
    dach = h.ellipse(m, 66, 71, 52) & h.rm(0, 0, h.w, 66) | h.rm(x0 - 1, 66, x1 - x0 + 3, 12)
    h.maske(dach, "s2")
    for x in range(x0, x1, 7):
        h.maske(dach & h.rm(x, 0, 2, h.h), "s3")
        h.maske(dach & h.rm(x + 5, 0, 2, h.h), "s1")
    stirn = h.ellipse(m, 92, 71, 62) & h.rm(0, 0, h.w, 92) | h.rm(x0, 91, x1 - x0, u - 91)
    h.maske(stirn, "w4")
    kante = stirn & ~h.ellipse(m, 93, 67, 58) & h.rm(0, 0, h.w, 92)
    h.maske(kante, "t7")
    for x in range(x0 + 2, x1, 5):
        h.maske(stirn & ~kante & h.rm(x, 0, 1, u - 4), "w5")
    h.r(x0 + 16, 54, 108, u - 54, "u1")                     # Toröffnung
    h.r(x0 + 16, 54, 108, 3, "a2")
    for x in (x0 + 44, x0 + 90):
        h.r(x, 57, 6, 2, "x1")
    q = B(b.w, b.h)                                          # Flugzeug von vorn
    q.poly([(m - 40, 90), (m + 40, 90), (m + 40, 93), (m - 40, 94)], "t0")
    q.r(m - 40, 93, 81, 1, "t2")
    q.r(m - 2, 66, 4, 16, "t7")
    q.r(m - 13, 74, 27, 3, "t0")
    q.e(m, 90, 12, 13, "t0")
    q.e(m + 2, 93, 10, 10, "t1")
    q.r(m - 8, 82, 17, 5, "m1")
    q.r(m, 82, 1, 5, "t0")
    q.r(m - 11, 91, 23, 2, "t7")
    for x in (m - 25, m + 25):
        q.e(x, 93, 5, 5, "t4")
        q.r(x - 1, 84, 2, 18, "a2")
        q.e(x, 93, 1.6, 1.6, "t7")
    for x in (m - 18, m + 17, m):
        q.r(x, 101, 2, 9, "a2")
        q.e(x + .5, 111, 3, 4, "a0")
    q.umriss("u0")
    h.drauf(q)
    for x, w in ((x0 + 6, 24), (x1 - 30, 24)):
        h.r(x, 54, w, u - 57, "t4")
        for xx in range(x + 4, x + w, 6):
            h.r(xx, 54, 1, u - 57, "t3")
        h.r(x, 54, w, 2, "t5")
        h.r(x, 84, w, 4, "t13")
        h.r(x + w - 1, 54, 1, u - 57, "u1")
    h.r(x0, u - 4, x1 - x0, 1, "a2")
    for x in (m - 1, m - 14, m + 12):
        h.r(x, 38, 4, 3, "x1")
    h.umriss()
    b.drauf(h)
    q = B(b.w, b.h)                                          # Windsack
    q.r(164, 44, 2, 74, "t1")
    for i in range(5):
        q.poly([(166 + i * 4, 45 + i // 2), (170 + i * 4, 45 + i // 2 + 1), (170 + i * 4, 54 - i // 2 + i), (166 + i * 4, 54 - i // 2 + i)], ("z3", "t0")[i % 2])
    q.umriss("u1")
    b.sch |= b.ellipse(167, 118, 7.5, 2)
    b.drauf(q)
    return b


@sprite(5, 3)
def labor():
    """Unscheinbarer Flachbau mit zugeklebten Fenstern, Abluftrohren und Gastank."""
    b, h, x0, x1, u, y = bau(5, 52, 26, 26)
    putz(h, x0, y, x1 - x0, 52, ("w4", "s4", "s3", "s1"), 0)
    for yy in range(y + 8, u - 4, 8):
        h.r(x0, yy, x1 - x0, 1, "s3")
        for x in range(x0 + (yy // 8 % 2) * 8, x1, 16):
            h.r(x, yy, 1, 8, "s3")
    for i, x in enumerate((x0 + 8, x0 + 32, x1 - 28)):
        h.r(x - 1, y + 13, 20, 16, "t1")
        h.r(x, y + 14, 18, 14, "e3")
        h.r(x, y + 14, 18, 3, "e2")
        h.l(x + 3, y + 26, x + 13, y + 17, "e2")
        h.r(x + 14, y + 22, 4, 6, "x5")
        h.r(x, y + 14, 2, 14, "x5")
    tuer(h, x0 + 58, y + 20, 14, 29, ("a3", "a2", "a1"), STAHL, flieg=False)
    h.r(x0 + 61, y + 24, 8, 3, "u1")
    h.r(x0 + 61, y + 13, 8, 3, "x1")
    sockel(h, x0, x1, u)
    blende(h, x0, x1, y - 2, 5, STAHL)
    flachdach(h, x0 - 2, y - 26, x1 - x0 + 4, 24, STAHL)
    dachgeraet(h, x0 + 8, y - 18)
    for x, hh in ((x0 + 40, 26), (x0 + 54, 33), (x0 + 68, 26)):
        h.r(x, y - 10 - hh, 8, hh, "t1")
        h.r(x, y - 10 - hh, 2, hh, "t0")
        h.r(x + 6, y - 10 - hh, 2, hh, "a3")
        h.r(x - 2, y - 13 - hh, 12, 3, "a3")
        h.r(x - 2, y - 13 - hh, 12, 1, "t0")
        h.r(x - 1, y - 12, 10, 3, "a2")
    h.r(x0 + 88, y - 20, 18, 11, "a2")
    h.e(x0 + 97, y - 15, 5, 4, "a0")
    h.l(x0 + 93, y - 15, x0 + 101, y - 15, "t1")
    h.r(x0 + 97, y - 18, 1, 7, "t1")
    h.umriss()
    b.drauf(h)
    q = B(b.w, b.h)                                          # liegender Gastank
    x, yy = x1 - 34, u + 4
    q.r(x + 3, yy - 5, 4, 5, "b1")
    q.r(x + 24, yy - 5, 4, 5, "b1")
    q.maske(q.ellipse(x + 5, yy - 11, 6, 8) | q.ellipse(x + 26, yy - 11, 6, 8) | q.rm(x + 5, yy - 19, 21, 16), "t0")
    q.maske(q.da & q.rm(0, yy - 9, b.w, 20) & ~q.rm(0, yy - 3, b.w, 9), "t1")
    q.r(x + 5, yy - 12, 21, 2, "t7")
    q.r(x + 13, yy - 22, 6, 3, "a2")
    q.umriss("u1")
    b.sch |= b.rm(x + 4, yy - 1, 34, 3)
    b.drauf(q)
    for i, f in enumerate((("t5", "t4", "t3", "u0"), ("t0", "t1", "t2", "a1"))):
        q = B(b.w, b.h)
        fass_(q, x0 + 4 + i * 13, u + 4, f, 13, 17)
        q.umriss("u1")
        b.drauf(q)
    return b


def _huette(wand, dach, tuerf, zug):
    def f():
        b, h, x0, x1, u, y = bau(3, 38, 24, 14)
        bretter(h, x0, y, x1 - x0, 38, wand, 4)
        for x in range(x0 + 3, x1, 13):
            h.r(x, y + 5, 1, 30, wand[1])
        h.r(x0 + 12, y + 16, 14, 12, "u1")
        h.r(x0 + 13, y + 17, 12, 10, "m0")
        h.r(x0 + 13, y + 17, 5, 10, zug)
        h.r(x0 + 18, y + 17, 1, 10, "h1")
        h.leucht(x0 + 13, y + 17, 12, 10)
        h.r(x0 + 10, y + 28, 18, 2, "h3")
        tuer(h, x0 + 40, y + 11, 13, 25, tuerf, HOLZ, flieg=False)
        welldach(h, x0 - 5, y - 24, x1 - x0 + 10, 28, dach)
        rostfeld(h, x0 + 8, y - 17, 13, 10)
        rostfeld(h, x1 - 24, y - 9, 16, 9)
        h.r(x0 + 30, y - 6, 9, 4, "s3")
        h.r(x0 + 45, y - 19, 7, 4, "b1")
        h.umriss()
        b.drauf(h)
        return b, x0, x1, u, y
    return f


@sprite(3, 2)
def huette_a():
    """Bretterhütte mit Blechdach, Regentonne."""
    b, x0, x1, u, y = _huette(("h3", "h1"), STAHL, ("m4", "m3", "m2"), "t7")()
    q = B(b.w, b.h)
    fass_(q, x0 - 2, u + 4, ("t5", "t4", "t3", "u0"), 13, 17)
    q.umriss("u1")
    b.drauf(q)
    blumentopf(b, x1 - 4, u + 3)
    halme(b, x0 + 30, u + 4, 3)
    return b


@sprite(3, 2)
def huette_b():
    """Hütte in abgeblättertem Türkis, Holzstapel und Banane."""
    b, x0, x1, u, y = _huette(("m3", "m2"), ("z3", "z2", "z1", "z0"), ("t13", "h4", "h3"), "t0")()
    q = B(b.w, b.h)
    for r_ in range(3):
        for i in range(4 - r_):
            q.e(x1 - 17 + i * 6 + r_ * 3, u + 1 - r_ * 5, 2.8, 2.8, "h4")
            q.p(x1 - 17 + i * 6 + r_ * 3, u + 1 - r_ * 5, "h2")
    q.umriss("h0")
    b.sch |= b.rm(x1 - 16, u + 3, 26, 2)
    b.drauf(q)
    halme(b, x0 + 4, u + 4, 3)
    return b


def erdflaeche(b, x0, y0, x1, y1, r=4):
    m = b.rm(x0 + r, y0, x1 - x0 - 2 * r, y1 - y0) | b.rm(x0, y0 + r, x1 - x0, y1 - y0 - 2 * r) | b.rm(x0 + 2, y0 + 2, x1 - x0 - 4, y1 - y0 - 4)
    b.maske(m, "e3")
    b.maske(m & ~np.roll(m, 2, 0), "e2")
    b.maske(m & ~np.roll(m, -2, 0), "e1")
    for _ in range((x1 - x0) * (y1 - y0) // 160):
        x, y = R.randrange(x0 + 5, x1 - 9), R.randrange(y0 + 5, y1 - 4)
        b.r(x, y, R.randint(2, 6), 1, R.choice(("e2", "e4")))
    return m


@sprite(5, 4)
def bauplatz():
    """Leeres Grundstück mit Pflöcken, Schnur und einem Schild mit Haus-Zeichen."""
    b = B(140, 116, 64, 104)
    erdflaeche(b, 6, 12, 122, 102)
    q = B(140, 116)
    for x, y in ((12, 24), (116, 24), (12, 98), (116, 98)):
        q.r(x, y - 9, 3, 10, "h3")
        q.r(x + 2, y - 9, 1, 10, "h1")
        q.r(x, y - 9, 3, 2, "t7")
    q.umriss("u1")
    for x0, y0, x1, y1 in ((15, 18, 116, 18), (15, 92, 116, 92), (13, 25, 13, 88), (117, 25, 117, 88)):
        b.l(x0, y0, x1, y1, "t0")
    b.drauf(q)
    q = B(140, 116)
    for x in (48, 78):
        q.r(x, 44, 3, 36, "h2")
        q.r(x, 44, 1, 36, "h3")
    q.r(42, 30, 45, 28, "t0")
    q.r(42, 30, 45, 2, "t4")
    q.r(42, 56, 45, 2, "t4")
    q.karte(54, 34, ".........bb..........\n.......bbbbbb........\n.....bbbbbbbbbb......\n...bbbbbbbbbbbbbb....\n.bbbbbbbbbbbbbbbbbb..\nbbbbbbbbbbbbbbbbbbbb.\n..rrrrrrrrrrrrrrrr...\n..rrwwwrrrrrwwwrrr...\n..rrwwwrrrrrwwwrrr...\n..rrwwwrrddrwwwrrr...\n..rrrrrrrddrrrrrrr...\n..rrrrrrrddrrrrrrr...\n..rrrrrrrddrrrrrrr...\n..rrrrrrrddrrrrrrr...\n..rrrrrrrddrrrrrrr...\n..rrrrrrrddrrrrrrr...\n..rrrrrrrddrrrrrrr...", {"b": "t4", "r": "t13", "w": "t0", "d": "h1"})
    q.umriss("u1")
    b.sch |= b.vieleck([(50, 78), (82, 78), (90, 84), (58, 84)])
    b.drauf(q)
    for x, y in ((28, 60), (98, 48), (34, 94), (104, 88)):
        halme(b, x, y, 3)
    return b


@sprite(5, 4)
def baustelle():
    """Rohbau: Balkenskelett auf Betonplatte, Gerüst, Mischer, Sandhaufen."""
    b = B(144, 126, 64, 112)
    erdflaeche(b, 6, 24, 124, 110)
    b.r(20, 40, 88, 54, "b1")
    b.r(20, 40, 88, 50, "b3")
    for x in range(20, 108, 22):
        b.r(x, 40, 1, 50, "b2")
    b.r(20, 64, 88, 1, "b2")
    q = B(144, 126)
    q.r(22, 40, 40, 48, "h1")                        # fertige Wand
    ziegelwand(q, 22, 58, 34, 32, ("z3", "z2", "z1", "z0"))
    ziegelwand(q, 22, 50, 20, 8, ("z3", "z2", "z1", "z0"))
    q.da[40:50, 22:62] = False
    q.da[50:90, 56:62] = False
    q.r(32, 66, 12, 13, "u1")
    for x in range(22, 106, 14):                      # Ständer
        q.r(x, 26, 3, 64, "h4")
        q.r(x + 2, 26, 1, 64, "h2")
    for y in (26, 56):
        q.r(20, y, 88, 4, "h4")
        q.r(20, y + 3, 88, 1, "h2")
    q.l(66, 88, 76, 60, "h3", 2)
    q.l(94, 88, 104, 60, "h3", 2)
    for i in range(6):                                # Sparren
        x = 22 + i * 16
        q.l(x, 26, x + 6, 6, "h3", 2)
    q.r(26, 4, 84, 3, "h4")
    q.r(26, 6, 84, 1, "h2")
    q.umriss("h0")
    b.sch |= b.vieleck([(24, 88), (108, 88), (116, 96), (32, 96)])
    b.drauf(q)
    q = B(144, 126)                                   # Mischer
    q.maske(q.vieleck([(96, 90), (102, 82), (113, 86), (116, 98), (106, 104), (97, 100)]), "z3")
    q.maske(q.vieleck([(96, 90), (102, 82), (104, 84), (99, 92)]), "u1")
    q.l(101, 96, 110, 84, "z1", 2)
    q.r(104, 100, 14, 6, "t13")
    q.l(104, 104, 100, 109, "a1", 2)
    q.l(116, 104, 119, 109, "a1", 2)
    q.e(111, 107, 4, 4, "a0")
    q.e(111, 107, 1.8, 1.8, "t1")
    q.umriss("u1")
    b.sch |= b.ellipse(114, 109, 13, 3)
    b.drauf(q)
    q = B(144, 126)                                   # Sand mit Schaufel
    q.poly([(12, 108), (24, 95), (30, 94), (44, 108)], "e4")
    q.poly([(28, 94), (31, 94), (44, 108), (32, 108)], "e2")
    q.l(30, 97, 37, 80, "h3", 2)
    q.r(35, 78, 5, 2, "a2")
    q.umriss("e0")
    b.drauf(q)
    q = B(144, 126)
    for i in range(4):                                # Bretterstapel
        q.r(56, 105 - i * 3, 30, 3, ("h3", "h4")[i % 2])
        q.r(56, 107 - i * 3, 30, 1, "h2")
    q.umriss("h0")
    b.sch |= b.rm(60, 107, 32, 3)
    b.drauf(q)
    return b


@sprite(14, 5)
def landebahn():
    """Landebahn, flach: Asphalt mit Streifen, Zahlenfeld als Balken, Randfeuer, Reifenspuren."""
    b = B(340, 124, 168, 121)
    b.r(0, 2, 336, 119, "e2")
    b.r(0, 2, 336, 2, "e1")
    for _ in range(90):
        x, y = R.randrange(0, 328), R.choice((R.randrange(4, 12), R.randrange(111, 119)))
        b.r(x, y, R.randint(2, 6), 1, R.choice(("e3", "e1")))
    b.r(4, 13, 328, 97, "a1")
    b.r(4, 13, 328, 1, "a0")
    b.r(4, 109, 328, 1, "a0")
    for x in range(44, 332, 48):
        b.r(x, 14, 1, 95, "a0")
    for _ in range(70):
        b.r(R.randrange(8, 322), R.randrange(17, 106), R.randint(2, 5), 1, R.choice(("a2", "a0")))
    b.r(6, 17, 324, 2, "t0")
    b.r(6, 104, 324, 2, "t0")
    for x in range(92, 250, 30):
        b.r(x, 60, 18, 3, "t0")
    for i in range(8):
        y = 24 + i * 10
        b.r(12, y, 26, 5, "t0")
        b.r(298, y, 26, 5, "t0")
    for y in (42, 76):
        b.r(56, y, 22, 6, "t0")
        b.r(258, y, 22, 6, "t0")
    for x, y, w in ((84, 52, 40), (96, 70, 52), (210, 51, 38), (190, 71, 46)):
        b.r(x, y, w, 2, "a0")
    for x in range(12, 330, 28):
        for y in (8, 113):
            b.r(x - 1, y - 1, 4, 4, "a0")
            b.r(x, y, 2, 2, "x1")
            b.p(x, y, "x0")
    return b


@sprite(6, 3)
def bahnhof():
    """Kleiner Bahnhof im Missionsstil: Ziegeldach, Uhrturm, Bogenhalle, Bank und Koffer."""
    b, h, x0, x1, u, y = bau(6, 56, 28, 46)
    m = b.ax
    putz(h, x0, y, x1 - x0, 56, ("w0", "w1", "w2", "e3"), 0)
    for x in (x0 + 4, x0 + 21, x0 + 38, x1 - 53, x1 - 36, x1 - 19):
        bogenoeffnung(h, x, y + 14, 15, 28, "u2")
        h.r(x + 2, y + 24, 11, 14, "m0")
        h.r(x + 7, y + 24, 1, 14, "h3")
        h.leucht(x + 2, y + 24, 11, 14)
    h.r(x0, u - 9, x1 - x0, 5, "m3")
    for x in range(x0, x1, 5):
        h.r(x, u - 9, 1, 5, "t0")
        h.r(x + 2, u - 7, 1, 1, "t13")
    sockel(h, x0, x1, u)
    spanisch(h, x0 - 4, y - 28, x1 - x0 + 8, 34)
    spanischkante(h, x0 - 4, y + 6, x1 - x0 + 8)
    h.r(m - 16, y - 36, 33, 92, "w0")
    h.r(m - 16, y - 36, 2, 92, "t0")
    h.r(m + 14, y - 36, 3, 92, "w2")
    h.e(m, y - 16, 11, 11, "h2")
    h.e(m, y - 16, 9.4, 9.4, "x0")
    for dx, dy in ((0, -8), (0, 7), (-8, 0), (7, 0)):
        h.r(m + dx, y - 16 + dy, 2, 2, "u2")
    h.l(m, y - 16, m, y - 22, "u1")
    h.l(m, y - 16, m + 5, y - 13, "u1")
    spanisch(h, m - 20, y - 54, 41, 17)
    spanischkante(h, m - 20, y - 37, 41)
    for i in range(6):
        h.da[y - 54 + i, m - 20:m - 14 + 6 - i] = False
        h.da[y - 54 + i, m + 15 - 6 + i + 0:m + 22] = False
    h.r(m, y - 62, 1, 9, "t13")
    h.r(m - 2, y - 60, 5, 1, "t13")
    bogenoeffnung(h, m - 10, y + 14, 21, 38, "x2")
    h.r(m - 10, y + 24, 21, 3, "x1")
    h.r(m, y + 14, 1, 38, "h2")
    h.r(m - 10, y + 30, 21, 1, "h2")
    h.umriss()
    treppe(h, m - 12, u + 3, 25, 2)
    b.drauf(h)
    b.stell(SPRITES["bank"][0](), x0 + 30, u + 4)
    b.stell(SPRITES["koffer"][0](), x0 + 52, u + 5)
    palmtopf(b, x1 - 12, u + 4)
    return b


@sprite(6, 4)
def gueterbahnhof():
    """Güterschuppen: offene Laderampe unter weitem Dach, Kisten, Portalkran, Prellbock."""
    b, h, x0, x1, u, y = bau(6, 56, 34, 34)
    m = b.ax
    bretter(h, x0, y, x1 - x0, 42, ("z2", "z1"), 5)
    for x in (x0 + 8, x0 + 54, x0 + 100):
        h.r(x, y + 12, 30, 30, "u1")
        h.r(x, y + 12, 30, 3, "h2")
        h.r(x + 10, y + 15, 9, 2, "x1")
        h.r(x + 21, y + 12, 15, 30, "h3")               # Schiebetor
        h.rahmen(x + 21, y + 12, 15, 30, "h1")
        h.l(x + 22, y + 40, x + 34, y + 13, "h1", 2)
    for x, f in ((x0 + 9, "e3"), (x0 + 56, "h4"), (x0 + 101, "e3")):
        h.r(x, y + 31, 12, 11, f)
        h.r(x, y + 31, 12, 2, "e4")
        h.l(x + 1, y + 40, x + 10, y + 33, "h2")
    h.r(x0 - 2, u - 14, x1 - x0 + 4, 14, "b1")           # Rampe
    h.r(x0 - 2, u - 14, x1 - x0 + 4, 3, "b3")
    warnkante(h, x0 - 2, u - 11, x1 - x0 + 4)
    for x in range(x0 + 6, x1, 18):
        h.r(x, u - 7, 6, 7, "a0")
    welldach(h, x0 - 5, y - 34, x1 - x0 + 10, 42, ("s4", "s3", "s1", "u2"))
    rostfeld(h, x0 + 18, y - 25, 18, 10)
    rostfeld(h, x1 - 40, y - 9, 14, 10)
    dachkante(h, x0 - 5, y + 7, x1 - x0 + 10, HOLZ, 3, 4)
    for x in (x0 + 1, x0 + 46, x0 + 92, x1 - 4):
        h.r(x, y + 10, 3, 33, "h2")
        h.r(x, y + 10, 1, 33, "h3")
    leuchtkasten(h, m - 19, y - 50, 39, 22, "x1", stuetzen=6)
    h.karte(m - 14, y - 45, """
...........xxxxxx............
...........x....x............
xxxxxxxxx..x.oo.x.xxxxxxxxxx.
xxxxxxxxx.xxxxxxx.xxxxxxxxxx.
xxxxxxxxx.xxxxxxx.xxxxxxxxxx.
xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
.oo...oo..oo..oo...oo....oo..
.oo...oo..oo..oo...oo....oo..
""", {"x": "x2", "o": "x0"})
    h.umriss()
    b.drauf(h)
    b.stell(SPRITES["kiste"][0](), x0 + 14, u + 6)
    b.stell(SPRITES["fass"][0](), x1 - 12, u + 6)
    return b


@sprite(4, 2)
def mautstelle():
    """Mautstelle: zwei Durchfahrten, Häuschen in der Mitte, Dach auf Stützen, Schrankenbalken."""
    b = B(116, 92, 52, 82)
    q = B(116, 92)
    for x in (4, 97):
        q.r(x, 26, 4, 56, "t1")
        q.r(x + 3, 26, 1, 56, "a3")
        q.r(x - 1, 72, 6, 10, "t13")
        q.r(x - 1, 76, 6, 3, "u1")
    q.r(40, 34, 25, 48, "t0")
    q.r(62, 34, 3, 48, "t1")
    q.r(43, 40, 19, 17, "m0")
    q.r(48, 46, 8, 11, "t4")
    q.r(49, 42, 6, 6, "k4")
    q.r(48, 41, 8, 2, "t3")
    q.leucht(43, 40, 19, 17)
    q.r(41, 57, 23, 2, "t2")
    q.r(40, 62, 25, 4, "t4")
    warnkante(q, 38, 78, 29)
    q.r(38, 81, 29, 2, "b2")
    for x0, x1 in ((9, 38), (67, 96)):
        for x in range(x0, x1):
            q.r(x, 60, 1, 4, ("t7", "t0")[(x // 5) % 2])
    q.r(0, 8, 105, 12, "t0")                         # Dach
    q.r(0, 8, 105, 1, "t0")
    q.r(0, 20, 105, 8, "t4")
    q.r(0, 20, 105, 1, "t5")
    q.r(0, 27, 105, 1, "t3")
    for x in range(8, 104, 16):
        q.r(x, 9, 1, 11, "t1")
    for x, f in ((22, "x5"), (80, "x3")):
        q.r(x - 6, 17, 13, 13, "u1")
        if f == "x5":
            q.karte(x - 3, 19, "...x...\n...x...\n...x...\nx..x..x\n.x.x.x.\n..xxx..\n...x...", {"x": f})
        else:
            q.karte(x - 3, 19, "x.....x\n.x...x.\n..x.x..\n...x...\n..x.x..\n.x...x.\nx.....x", {"x": f})
    q.umriss("u1")
    b.sch |= b.rm(42, 80, 32, 7) | b.vieleck([(8, 82), (104, 82), (112, 88), (16, 88)])
    b.drauf(q)
    return b


@sprite(1, 1)
def brunnen_dorf():
    """Ziehbrunnen mit kleinem Dach und Eimer."""
    q = B(40, 56, 17, 49)
    q.maske(q.ellipse(17, 42, 13, 7) | q.rm(4, 34, 27, 8), "b1")
    for y in range(35, 48, 4):
        for x in range(4 + (y // 4 % 2) * 4, 31, 8):
            q.maske(q.da & q.rm(x, y, 1, 4), "b0")
        q.maske(q.da & q.rm(0, y, 40, 1), "b2")
    q.maske(q.ellipse(17, 34, 13, 5.5), "b3")
    q.maske(q.ellipse(17, 34, 10, 3.6), "u1")
    for x in (5, 27):
        q.r(x, 14, 3, 21, "h3")
        q.r(x + 2, 14, 1, 21, "h1")
    q.r(5, 18, 25, 2, "h2")
    q.r(17, 20, 1, 8, "e4")
    q.r(14, 28, 7, 6, "a3")
    q.r(14, 28, 7, 1, "t1")
    q.poly([(0, 14), (8, 3), (27, 3), (35, 14)], "z2")
    q.poly([(0, 14), (8, 3), (27, 3), (28, 5), (8, 5), (3, 14)], "z3")
    for x in range(6, 32, 5):
        q.l(x + (17 - x) // 4, 5, x, 13, "z1")
    q.r(0, 13, 36, 2, "z1")
    q.umriss("u1")
    q.sch |= q.ellipse(21, 45, 14.5, 6)
    return q


@sprite(2, 2)
def wachturm():
    """Hölzerner Wachturm mit Blechdach, Leiter und Scheinwerfer."""
    q = B(76, 122, 32, 112)
    for x0, x1 in ((16, 9), (45, 52)):
        q.l(x0, 44, x1, 110, "h3", 4)
        q.l(x0 + 2, 44, x1 + 2, 110, "h1", 1)
    for y, d in ((66, 3), (90, 5)):
        q.r(16 - d, y, 34 + 2 * d, 3, "h2")
        q.r(16 - d, y, 34 + 2 * d, 1, "h4")
    q.l(13, 90, 48, 68, "h2", 2)
    q.l(51, 90, 16, 68, "h2", 2)
    for x in (28, 36):
        q.r(x, 46, 2, 64, "h4")
    for y in range(50, 110, 5):
        q.r(29, y, 8, 1, "h3")
    q.r(12, 18, 40, 14, "u1")
    for x in (12, 49):
        q.r(x, 14, 3, 30, "h3")
    q.r(28, 20, 7, 7, "k3")
    q.r(27, 18, 9, 3, "g1")
    q.r(26, 26, 11, 6, "g2")
    bretter(q, 9, 31, 46, 14, ("h4", "h2"), 4)
    q.r(9, 31, 46, 1, "e4")
    q.r(7, 44, 50, 3, "h2")
    welldach(q, 5, 4, 54, 11, ("s4", "s3", "s1", "u2"))
    rostfeld(q, 38, 6, 12, 7)
    q.r(6, 26, 8, 7, "a1")
    q.r(4, 27, 3, 5, "x0")
    q.umriss("u1")
    q.sch |= q.vieleck([(12, 108), (56, 108), (66, 116), (22, 116)])
    return q


def _pflanze(stufe):
    """Allgemeine grüne Strauchkultur in vier Wachstumsstufen."""
    def f():
        b = B(32, 40, 13, 34)
        q = B(32, 40)
        q.maske(q.ellipse(13, 34, (6, 7, 8, 8)[stufe], 2.6), "e1")
        q.maske(q.ellipse(12, 33, (4, 5, 6, 6)[stufe], 1.6), "e2")
        b.drauf(q)
        if stufe == 0:
            q = B(32, 40)
            q.karte(9, 25, ".aa...bb.\naaab.bbb.\n.aabab...\n...ab....\n....b....\n....b....\n....b....", {"a": "g4", "b": "g3"})
            q.umriss("g0")
            b.drauf(q)
            return b
        b.sch |= b.ellipse(16, 34, (0, 7, 9, 10)[stufe], 3)
        q = B(32, 40)
        q.r(12, 26, 2, 8, "h2")
        laub(q, {1: [(13, 24, 5, 5)], 2: [(9, 23, 5, 5), (17, 23, 5, 5), (13, 17, 6, 5)],
                 3: [(7, 24, 5, 5), (19, 24, 5, 5), (13, 21, 6, 6), (9, 14, 5, 5), (17, 13, 5, 5), (13, 9, 4, 4)]}[stufe], LAUB)
        if stufe == 3:
            for x, y in ((8, 21), (15, 25), (19, 18), (12, 13), (17, 9), (21, 24)):
                q.r(x, y, 2, 2, "t7")
                q.p(x, y, "t8")
        b.drauf(q)
        return b
    return f


for _i in range(4):
    SPRITES["pflanze_%d" % (_i + 1)] = (_pflanze(_i), (1, 1), {})


@sprite(1, 1)
def pflanze_verbrannt():
    b = B(32, 40, 13, 34)
    b.maske(b.ellipse(13, 34, 9, 3), "u2")
    b.maske(b.ellipse(12, 33, 6, 1.8), "a1")
    q = B(32, 40)
    q.l(13, 34, 12, 20, "a1", 2)
    q.l(12, 28, 6, 21, "a1")
    q.l(13, 26, 19, 18, "a1")
    q.l(12, 21, 9, 15, "a1")
    q.p(6, 21, "s4")
    q.p(19, 18, "s4")
    q.umriss("u0")
    b.drauf(q)
    b.r(8, 33, 2, 1, "z3")
    b.r(16, 34, 2, 1, "z2")
    return b


# ================================================================ Weitere Lokale


GOLDM = ("h4", "t13", "h3", "h2")


def tisch(b, x, y, tuch=("t0", "t1"), stuhlf="h2"):
    """Gedeckter Tisch mit Kerze und zwei Stühlen."""
    ding(b, x, y, """
.........y.........
.........k.........
...wwwwwwwwwwwww...
...wwwwwwwwwwwww...
.s.wwwwwwwwwwwww.s.
.s.twwtwwwtwwwtw.s.
.s.ttwttwttttwtt.s.
.sss.....h.....sss.
.s.s.....h.....s.s.
.s.s...hhhhh...s.s.
""", {"w": tuch[0], "t": tuch[1], "s": stuhlf, "h": "h1", "y": "x1", "k": "t0"}, "u1")


def hocker(b, x, y, f="t7"):
    ding(b, x, y, "aaaaaaa\nabbbbbc\n.ccccc.\n...t...\n...t...\n...t...\n..ttt..\n.ttttt.", {"a": "t0", "b": f, "c": "t6" if f == "t7" else "a2", "t": "t1"}, "u1")


@sprite(5, 4)
def klub_b():
    """Nobelklub: weißer Stufenturm im Art déco, goldene Rippen, Sternfächer, hohe Palmen."""
    b, h, x0, x1, u, y = bau(5, 62, 22, 74, 14)
    m = b.ax
    weiss = ("t0", "w0", "w1", "b2")
    putz(h, x0, y, x1 - x0, 62, weiss, 0)
    flachdach(h, x0 - 2, y - 22, x1 - x0 + 4, 20, weiss)
    dachgeraet(h, x0 + 6, y - 16)
    dachgeraet(h, x1 - 22, y - 16)
    blende(h, x0, x1, y - 2, 5, GOLDM)
    for x in (x0 + 5, x0 + 19, x1 - 28, x1 - 14):                 # hohe schmale Fenster
        h.r(x - 1, y + 9, 11, 43, "t13")
        h.r(x, y + 10, 9, 41, "x1")
        h.r(x, y + 10, 9, 5, "x0")
        h.r(x, y + 36, 9, 15, "x2")
        for yy in (y + 20, y + 30, y + 40):
            h.r(x, yy, 9, 1, "h3")
        h.r(x + 4, y + 10, 1, 41, "h3")
    sockel(h, x0, x1, u, 5, GOLDM)
    for hw, oben in ((27, 26), (21, 44), (14, 58)):                # Stufenturm
        h.r(m - hw, y - oben, 2 * hw + 1, u - 4 - y + oben, "w0")
        h.r(m - hw, y - oben, 2, u - 4 - y + oben, "t0")
        h.r(m + hw - 2, y - oben, 3, u - 4 - y + oben, "w1")
        h.r(m - hw - 1, y - oben - 2, 2 * hw + 3, 3, "t13")
        h.r(m - hw - 1, y - oben - 2, 2 * hw + 3, 1, "h4")
        h.r(m - hw - 1, y - oben, 2 * hw + 3, 1, "h3")
    for dx in (-10, -5, 0, 5, 10):                                 # goldene Leuchtrippen
        o = 52 - abs(dx)
        h.r(m + dx, y - o, 1, o + 18, "x1")
        h.r(m + dx + 1, y - o, 1, o + 18, "h3")
    for i in range(7):                                             # Fächerkrone
        w = math.radians(200 + i * 140 / 6)
        r = (12, 9, 13, 16, 13, 9, 12)[i]
        h.l(m, y - 58, m + math.cos(w) * r, y - 59 + math.sin(w) * r, "t13", 2)
        h.r(round(m + math.cos(w) * r), round(y - 60 + math.sin(w) * r), 2, 2, "x0")
    h.e(m, y - 30, 10, 10, "t13")                                  # Cocktailglas im Medaillon
    h.e(m, y - 30, 8.5, 8.5, "u1")
    h.karte(m - 5, y - 35, "xxxxxxxxxxx\n.xoooooooxx\n..xoooooxx.\n...xooox...\n....xox....\n.....x.....\n.....x.....\n.....x.....\n...xxxxx...", {"x": "x1", "o": "x0"})
    h.maske(h.ellipse(m, y + 32, 14, 14) & h.rm(0, 0, h.w, y + 32), "t13")
    h.maske(h.ellipse(m, y + 32, 12, 12) & h.rm(0, 0, h.w, y + 32), "x0")
    for dx in (-7, 0, 7):
        h.l(m, y + 31, m + dx, y + 21, "h3")
    glastuer(h, m - 11, y + 32, 23, 27, GOLDM)
    k = h.ellipse(m, y + 19, 27, 6) | h.rm(m - 27, y + 15, 55, 4)  # geschwungenes Vordach
    h.maske(k, "t0")
    h.maske(k & h.rm(0, y + 21, h.w, 9), "t13")
    lichterkette(h, m - 22, m + 23, y + 18, 5, ("x1", "x0"))
    h.umriss()
    treppe(h, m - 15, u + 4, 31, 3, ("t0", "w0", "b2", "b1"))
    b.drauf(h)
    kordel(b, x0 + 1, u + 7, 4, 10)
    for x, bg in ((x0 - 2, -3), (x1 + 3, 3)):
        palme(b, x, u + 4, 66, bg, .75, dick=3)
    blumenkuebel(b, m + 26, u + 6, ("t0", "t8"))
    return b


@sprite(5, 4)
def klub_c():
    """Kellerklub am Hafen: altes Backsteinlagerhaus mit Giebel, Kellertreppe, ein einziges Neonzeichen."""
    b, h, x0, x1, u, y = bau(5, 56, 22, 52)
    m = b.ax
    zi = ("z2", "z1", "z0", "u1")
    hw = (x1 - x0) // 2
    stirn = dreieck(h, m, hw, y, 34) | h.rm(x0, y, x1 - x0, 56)
    giebeldach(h, m, hw + 5, y + 4, 38, 20, ("s3", "s1", "s0", "u1"), ("s4", "a1", "a0"), 3)
    ziegelwand(h, x0, y - 34, x1 - x0, 90, zi)
    aus = h.rm(x0, y - 34, x1 - x0, 35) & ~stirn                     # über dem Giebel wieder Dach
    h.da &= ~aus
    giebeldach(h, m, hw + 5, y + 4, 38, 20, ("s3", "s1", "s0", "u1"), ("s4", "a1", "a0"), 3)
    h.r(m - 9, y - 22, 19, 20, "h1")                                 # Ladeluke mit Kranbalken
    h.rahmen(m - 9, y - 22, 19, 20, "h2")
    h.l(m - 8, y - 4, m + 8, y - 21, "h2", 2)
    h.r(m, y - 21, 1, 18, "u1")
    h.r(m - 2, y - 30, 5, 5, "h2")
    h.r(m - 1, y - 27, 1, 5, "a1")
    for x in (x0 + 6, x1 - 23):                                      # zugemauerte Fenster
        bogenoeffnung(h, x, y + 8, 17, 21, "z0")
        ziegelwand(h, x + 2, y + 14, 13, 14, ("z3", "z2", "z1", "z0"))
        h.r(x - 1, y + 29, 19, 2, "b1")
    for x in (x0 + 5, x1 - 25):                                      # Kellerfenster, Licht von unten
        h.r(x, u - 13, 20, 9, "u1")
        h.r(x + 1, u - 12, 18, 7, "x4")
        h.r(x + 1, u - 8, 18, 3, "t12")
        for xx in range(x + 4, x + 19, 4):
            h.r(xx, u - 12, 1, 7, "u1")
    for x, yy, n in ((x0 + 28, y + 4, 9), (x1 - 34, y + 36, 7), (x0 + 3, y + 34, 6)):
        h.r(x, yy, n, 1, "u1")
        h.r(x + 2, yy + 3, n - 3, 1, "u1")
    h.r(x1 - 4, y, 3, 56, "a2")
    h.r(x1 - 4, y, 1, 56, "a3")
    h.r(m - 14, y + 27, 29, 29, "u1")                                # Kellerabgang
    for i in range(5):
        h.r(m - 12 + i, y + 53 - i * 3, 25 - 2 * i, 3, ("b1", "b0", "a2", "a1", "a0")[i])
        h.r(m - 12 + i, y + 53 - i * 3, 25 - 2 * i, 1, ("b2", "b1", "a3", "a2", "a1")[i])
    h.r(m - 7, y + 29, 15, 12, "t6")
    h.r(m - 7, y + 29, 15, 1, "t7")
    h.r(m - 3, y + 32, 7, 2, "x2")
    h.r(m - 16, y + 24, 33, 4, "b1")
    h.r(m - 16, y + 24, 33, 1, "b3")
    leuchtkasten(h, m - 11, y - 1, 23, 24, None)                     # das eine Neonzeichen: Anker
    h.karte(m - 7, y + 2, """
......xxx......
.....x...x.....
......xxx......
.......x.......
....xxxxxxx....
.......x.......
.......x.......
.......x.......
.x.....x.....x.
xxx....x....xxx
.x.....x.....x.
.xx....x....xx.
..xx...x...xx..
...xxxxxxxxx...
.....xxxxx.....
.......x.......
""", {"x": "x5"})
    h.umriss()
    b.drauf(h)
    q = B(b.w, b.h)                                                  # Geländer am Abgang
    for x in (m - 17, m + 16):
        q.r(x, u - 10, 2, 16, "a2")
        q.r(x, u - 11, 2, 2, "t13")
    q.umriss("u1")
    b.drauf(q)
    kordel(b, x0 + 3, u + 7, 3, 11)
    q = B(b.w, b.h)
    fass_(q, x1 - 40, u + 5, ("t5", "t4", "t3", "u0"), 13, 17)
    q.umriss("u1")
    b.drauf(q)
    return b


@sprite(4, 3)
def bar_b():
    """Eckkneipe: zweistöckig, rotbraun, runder Eckturm mit Spitzhelm, Hängeschild, Wohnung darüber."""
    b, h, x0, x1, u, y = bau(4, 86, 18, 42)
    ziegelwand(h, x0, y, x1 - x0, 42, ("z3", "z2", "z1", "z0"))
    for i, x in enumerate((x0 + 7, x0 + 27, x0 + 47)):               # Wohnung oben
        fenster(h, x, y + 11, 12, 18, WEISS, (("t0", "t1", "t2"), ("t13", "h3", "h2"), ("m4", "m3", "m2"))[i])
        h.r(x - 2, y + 7, 16, 3, "w1")
        h.r(x - 1, y + 32, 14, 3, "h2")
        for xx in range(x - 1, x + 13, 3):
            h.r(xx, y + 30, 2, 2, ("t7", "g3")[xx % 2])
    h.r(x0, y + 42, x1 - x0, 44, "t6")                               # dunkelrote Kneipenfront
    for x in (x0, x0 + 24, x0 + 44, x0 + 62):
        h.r(x, y + 42, 4, 44, "t7")
        h.r(x, y + 42, 1, 44, "t8")
    for x in (x0 + 6, x0 + 47):
        w = 17 if x < x0 + 10 else 14
        schaufenster(h, x, y + 53, w, 17, GOLDM, True)
        h.r(x, y + 61, w, 9, "x2")
        h.r(x + w // 2, y + 53, 1, 17, "h2")
        h.r(x, y + 60, w, 1, "h2")
        for xx in range(x + 2, x + w - 2, 5):                         # Flaschen
            h.r(xx, y + 65, 2, 5, "t9")
            h.p(xx, y + 64, "t9")
        h.r(x - 1, y + 74, w + 2, 7, "u2")
    tuer(h, x0 + 29, y + 56, 13, 27, ("t10", "t9", "l1"), HOLZ, flieg=False)
    h.r(x0 + 29, y + 50, 13, 4, "x1")
    blende(h, x0, x1, y + 40, 8, ("t13", "h1", "h0", "u1"))
    for x in range(x0 + 8, x0 + 62, 17):
        h.r(x, y + 42, 3, 2, "x1")
    sockel(h, x0, x1, u, 4)
    schindeln(h, x0 - 4, y - 18, x1 - x0 + 4, 20, ("s4", "s2", "s1", "s0"), flick=2)
    dachkante(h, x0 - 4, y + 2, x1 - x0 + 4, WEISS, 3, 5)
    schornstein(h, x0 + 12, y - 28, 16)
    tx = x1 - 22                                                     # Eckturm
    ziegelwand(h, tx, y - 14, 24, u - y + 10, ("z4", "z3", "z2", "z1"))
    h.r(tx + 19, y - 14, 5, u - y + 10, "z1")
    h.r(tx, y - 14, 2, u - y + 10, "z4")
    for yy in (y - 9, y + 13):
        for x, w in ((tx + 3, 4), (tx + 9, 7), (tx + 18, 3)):
            h.r(x, yy, w, 15, "m0")
            h.r(x, yy, w, 1, "t0")
            h.r(x - 1, yy + 15, w + 2, 2, "w1")
            h.p(x + 1, yy + 3, "m2")
            h.leucht(x, yy, w, 15)
    h.r(tx - 1, y + 34, 26, 3, "w1")
    h.r(tx, y + 48, 24, 34, "t6")
    h.r(tx + 4, y + 52, 15, 24, "t13")
    for i in range(3):
        for j in range(4):
            h.r(tx + 5 + i * 5, y + 53 + j * 6, 4, 5, ("x1", "x2", "x3", "x5")[(i + j * 2) % 4])
    h.r(tx, u - 4, 24, 4, "b1")
    h.r(tx - 2, y - 17, 28, 4, "w1")
    h.r(tx - 2, y - 17, 28, 1, "t0")
    h.poly([(tx - 4, y - 17), (tx + 11, y - 50), (tx + 13, y - 50), (tx + 28, y - 17)], "m2")
    h.poly([(tx - 4, y - 17), (tx + 11, y - 50), (tx + 9, y - 17)], "m3")
    h.poly([(tx + 18, y - 17), (tx + 13, y - 50), (tx + 28, y - 17)], "m1")
    for i in range(1, 5):
        h.r(tx + 11 - round(i * 2.9), y - 50 + i * 6, round(i * 5.8) + 2, 1, "m1")
    h.r(tx + 11, y - 57, 2, 8, "t13")
    h.r(x0 - 8, y + 44, 10, 2, "a1")                                  # Hängeschild
    h.umriss()
    b.drauf(h)
    q = B(b.w, b.h)
    q.r(x0 - 12, y + 46, 15, 16, "t9")
    q.rahmen(x0 - 12, y + 46, 15, 16, "x1")
    q.karte(x0 - 9, y + 49, "wwwwww...\nwwwwwwyy.\nyyyyyy.y.\nyoyoyy.y.\nyoyoyy.y.\nyoyoyyyy.\nyoyoyy...\nyyyyyy...\nyyyyyy...", {"w": "x0", "y": "x1", "o": "x2"})
    q.umriss("u1")
    b.drauf(q)
    for i in range(2):
        q = B(b.w, b.h)
        fass_(q, x0 + 46 + i * 12, u + 4 + i, HOLZ, 13, 16)
        q.umriss("u1")
        b.drauf(q)
    return b


def maske_tiki(b, x, y):
    """Geschnitzter Pfahl, y = Fuß."""
    ding(b, x, y, """
.hhhhhhhhh.
hhghghghghd
hhghghghghd
.hhhhhhhdd.
hwwhhhhwwdd
hwuhhhdwudd
hwwhhhdwwdd
hhhhnnddddd
hhhhnnddddd
.rrrrrrrrr.
.rwrwrwrwr.
.rrrrrrrrr.
hhhhhhhhddd
.mmmmmmmmm.
.hhhhhhhdd.
.hhyyhyyhd.
.hhhhhhhdd.
.mmmmmmmmm.
hhhhhhhhddd
""", {"h": "h3", "d": "h1", "g": "t10", "w": "t0", "u": "u1", "n": "h4", "r": "t7", "m": "m3", "y": "t13"}, "h0", (7, 2.2))


def fackel(b, x, y):
    ding(b, x, y, "...x...\n..xx...\n..xyx..\n.xyyx..\n.xyyyx.\n..xyx..\n.hhhhh.\n..hhh..\n...h...\n...h...\n...h...\n...d...\n...h...\n...h...\n...h...\n...d...\n...h...\n...h...\n...h...\n...d...\n...h...\n...h...\n...h...", {"x": "x2", "y": "x1", "h": "h3", "d": "h1"}, "u1", (3.5, 1.4))


@sprite(4, 3)
def bar_c():
    """Tikibar: steiles Palmblattdach bis fast zum Boden, Bambus, Masken, Fackeln, offener Tresen."""
    b = B(140, 134, 62, 118)
    m, u = 62, 118
    bodenschatten(b, 20, 104, u, 50)
    h = B(b.w, b.h)
    h.r(20, 66, 84, 52, "h1")
    for x in range(20, 104, 4):                                        # Bambuswand
        h.r(x, 70, 3, 48, "e3" if x % 8 else "h4")
        h.r(x, 70, 1, 48, "e4")
        for yy in range(74 + x % 9, 116, 13):
            h.r(x, yy, 3, 1, "e1")
    h.r(28, 74, 44, 24, "h0")                                          # offener Tresen
    h.r(28, 74, 44, 3, "x2")
    h.r(30, 86, 40, 1, "h3")
    for i in range(8):
        h.r(31 + i * 5, 80, 3, 6, ("x5", "x3", "x1", "t10", "x4", "x2", "m3", "t7")[i])
        h.r(32 + i * 5, 78, 1, 2, "t0")
    h.r(47, 87, 5, 3, "k3")                                             # Barkeeper
    h.r(46, 81, 7, 7, "k3")
    h.r(45, 79, 9, 3, "h4")
    h.r(43, 89, 13, 9, "t7")
    for xx, yy in ((45, 91), (50, 90), (53, 94), (47, 95)):
        h.r(xx, yy, 2, 2, "t0")
    h.r(25, 97, 50, 4, "h4")
    h.r(25, 100, 50, 1, "h2")
    for x in range(27, 74, 6):
        h.l(x, 101, x + 5, 113, "h2")
        h.l(x + 5, 101, x, 113, "h2")
    h.r(80, 78, 17, 40, "h0")                                           # Eingang mit Perlenvorhang
    h.r(80, 78, 17, 3, "x2")
    for i in range(6):
        for yy in range(81, 108 - (i % 2) * 5, 3):
            h.r(81 + i * 3, yy, 1, 2, ("x4", "x5", "x1")[(i + yy // 6) % 3])
    h.r(20, 114, 84, 4, "b1")
    h.r(20, 114, 84, 1, "b3")
    form = h.vieleck([(8, 76), (30, 44), (48, 12), (57, 4), (68, 4), (77, 12), (95, 44), (117, 76)])     # Strohdach
    zack = [h.rm(x, 76, 3, 2 + (x * 7) % 4) for x in range(9, 116, 4)]
    for z in zack:
        form |= z
    h.maske(form, "e3")
    for k, yy in enumerate(range(8, 80, 9)):
        lage = form & h.rm(0, yy, h.w, 9)
        h.maske(lage & h.rm(0, yy, h.w, 3), "e4")
        for x in range(0, h.w, 3):
            h.maske(lage & h.rm(x + k % 3, yy + 2, 1, 5 + (x + k) % 3), "e2")
        for x in range(0, h.w, 4):
            h.maske(lage & h.rm(x + k % 2, yy + 7, 3, 2), "e1")
    h.maske(form & h.vieleck([(77, 12), (95, 44), (117, 76), (117, 82), (100, 82), (72, 10)]), "e1")
    h.maske(form & h.vieleck([(77, 12), (95, 44), (117, 76), (117, 82), (108, 82), (74, 10)]), "e0")
    h.r(52, 2, 21, 4, "h3")
    h.r(52, 2, 21, 1, "h4")
    for d in (-1, 1):                                                    # gekreuzte Firstbalken
        h.l(m - d * 9, 10, m + d * 12, 0, "h3", 2)
    leuchtkasten(h, m - 14, 30, 29, 28, "x2")
    h.karte(m - 9, 34, """
.............xx....
........rr..xx.....
....y..rrrrx.......
....y...rrx........
xxxxyxxxxxxxxxxxx..
xooooooooooooooox..
.xooooooooooooox...
.xpppppppppppppx...
..xpppppppppppx....
..xpppppppppppx....
...xpppppppppx.....
....xpppppppx......
.....xxxxxxx.......
.......xx..........
.......xx..........
.....xxxxxx........
""".strip("\n"), {"x": "x5", "r": "x3", "y": "x1", "o": "x2", "p": "x4"})
    h.umriss()
    b.drauf(h)
    for i in range(12):                                                   # Lichterkette unter der Traufe
        x = 16 + i * 8
        b.r(x, 81 + (0, 2, 3, 2)[i % 4], 2, 2, ("x1", "x3", "x5", "x4")[i % 4])
    maske_tiki(b, 20, u + 5)
    maske_tiki(b, 105, u + 5)
    for x in (36, 50, 64):
        hocker(b, x, u + 4, "t13")
    fackel(b, 76, u + 5)
    return b


@sprite(5, 3)
def restaurant_b():
    """Fischlokal: blau-weiße Bretter, Bullaugen, riesiger Schwertfisch auf dem Dach, Rettungsring, Pfähle."""
    b, h, x0, x1, u, y = bau(5, 50, 24, 40)
    m = b.ax
    for x in range(x0, x1):
        h.r(x, y, 1, 50, "t0" if (x - x0) % 12 < 6 else "t5")
        if (x - x0) % 6 == 5:
            h.r(x, y, 1, 50, "t1" if (x - x0) % 12 < 6 else "t4")
    h.r(x0, u - 16, x1 - x0, 12, "t4")
    h.r(x0, u - 16, x1 - x0, 1, "t0")
    for x in (x0 + 14, x0 + 36, x1 - 37, x1 - 15):                        # Bullaugen
        h.e(x, y + 23, 9, 9, "t13")
        h.e(x, y + 23, 7.4, 7.4, "x1")
        h.maske(h.ellipse(x, y + 23, 7.4, 7.4) & h.rm(0, y + 25, h.w, 9), "x2")
        h.r(x, y + 16, 1, 15, "h3")
        for dx, dy in ((-8, 0), (8, 0), (0, -8), (0, 8)):
            h.p(x + dx, y + 23 + dy, "h2")
    glastuer(h, m - 9, y + 17, 19, 30, MARINE)
    h.maske(h.ellipse(m, y + 15, 10, 7) & h.rm(0, 0, h.w, y + 15), "x0")
    h.l(m, y + 15, m - 5, y + 9, "t4")
    h.l(m, y + 15, m + 5, y + 9, "t4")
    sockel(h, x0, x1, u, 4, HOLZ)
    markise(h, x0 - 3, y - 1, x1 - x0 + 6, 9, ("t4", "t0"), 6)
    flachdach(h, x0 - 2, y - 24, x1 - x0 + 4, 21, ("t0", "t5", "t4", "t3"), "h2", ("h3", "h1"))
    for yy in range(y - 19, y - 3, 4):
        h.r(x0 + 4, yy, x1 - x0 - 8, 1, "h1")
    dachgeraet(h, x1 - 22, y - 18)
    for x in (m - 24, m + 22):
        h.r(x, y - 24, 3, 14, "a2")
    f = B(h.w, h.h)                                                        # Schwertfisch
    f.poly([(m - 38, y - 34), (m - 20, y - 42), (m + 4, y - 43), (m + 24, y - 36), (m + 28, y - 32), (m + 16, y - 26), (m - 8, y - 23), (m - 26, y - 28)], "t4")
    f.poly([(m - 32, y - 31), (m + 26, y - 31), (m + 16, y - 26), (m - 8, y - 23), (m - 24, y - 27)], "t0")
    f.poly([(m - 36, y - 34), (m - 48, y - 46), (m - 43, y - 34), (m - 48, y - 22)], "t4")
    f.poly([(m - 14, y - 41), (m - 6, y - 56), (m + 6, y - 54), (m + 8, y - 42)], "m3")
    for i in range(4):
        f.l(m - 9 + i * 4, y - 42, m - 5 + i * 3, y - 54, "m2")
    f.poly([(m + 2, y - 29), (m + 2, y - 18), (m - 8, y - 27)], "m3")
    f.l(m + 26, y - 33, m + 50, y - 37, "a3", 2)
    f.l(m - 30, y - 36, m + 14, y - 38, "t5")
    f.r(m + 17, y - 37, 3, 3, "t0")
    f.r(m + 18, y - 36, 2, 2, "u1")
    f.l(m + 10, y - 40, m + 9, y - 30, "t3")
    f.l(m - 36, y - 30, m + 22, y - 30, "x5")
    f.umriss("u1")
    h.drauf(f)
    h.umriss()
    b.drauf(h)
    q = B(b.w, b.h)                                                         # Rettungsring
    ring = q.ellipse(x0 + 25, y + 34, 6.5, 6.5) & ~q.ellipse(x0 + 25, y + 34, 2.8, 2.8)
    q.maske(ring, "t0")
    q.maske(ring & (q.rm(x0 + 24, 0, 3, q.h) | q.rm(0, y + 33, q.w, 3)), "t7")
    q.umriss("u1")
    b.drauf(q)
    for x in (x0 + 1, m - 17, m + 18, x1 - 2):                              # Hafenpfähle mit Tau
        q = B(b.w, b.h)
        q.r(x - 3, u - 9, 7, 14, "h2")
        q.r(x - 3, u - 9, 2, 14, "h3")
        q.r(x - 3, u - 10, 7, 3, "h4")
        q.r(x - 3, u - 3, 7, 2, "e4")
        q.umriss("u1")
        b.sch |= b.ellipse(x + 2, u + 5, 5.5, 1.8)
        b.drauf(q)
    for a, e_ in ((x0 + 5, m - 21), (m + 22, x1 - 6)):
        for x in range(a, e_ + 1):
            t = (x - a) / (e_ - a)
            b.r(x, u - 2 + round(16 * t * (1 - t)), 1, 2, "e4" if x % 3 else "e2")
    return b


@sprite(5, 3)
def restaurant_c():
    """Feiner Italiener: schmale Villa mit Ziegelwalmdach links, daneben Terrasse unter berankter Pergola."""
    b, h, x0, x1, u, y = bau(5, 74, 26, 14)
    xm = x0 + 56
    b.sch[:] = False
    bodenschatten(b, x0, xm, u, 74)
    q = B(b.w, b.h)                                                          # Terrasse
    q.r(xm - 2, u - 32, x1 - xm + 4, 36, "z3")
    for yy in range(u - 32, u + 4, 6):
        q.r(xm - 2, yy, x1 - xm + 4, 1, "z2")
        for x in range(xm - 2 + (yy // 6 % 2) * 5, x1 + 2, 10):
            q.r(x, yy, 1, 6, "z2")
    q.r(xm - 2, u + 3, x1 - xm + 4, 2, "z1")
    q.umriss("z0")
    b.drauf(q)
    putz(h, x0, y, xm - x0, 74, ("h4", "e4", "e3", "e2"), 0)
    for yy in range(y + 2, u - 4, 6):
        h.r(x0, yy, 4, 5, "w0")
        h.r(xm - 4, yy, 4, 5, "w0")
    h.r(x0, y + 33, xm - x0, 3, "w0")
    h.r(x0, y + 35, xm - x0, 1, "e2")
    for x in (x0 + 9, x0 + 34):                                              # oben Bögen mit grünen Läden
        bogenoeffnung(h, x - 1, y + 7, 14, 20, "w0")
        bogenoeffnung(h, x, y + 8, 12, 18, "x1")
        h.r(x + 6, y + 8, 1, 18, "h3")
        h.r(x, y + 16, 12, 1, "h3")
        for xx in (x - 5, x + 13):
            h.r(xx, y + 12, 4, 15, "t10")
            for yy in range(y + 13, y + 27, 2):
                h.r(xx, yy, 4, 1, "t9")
        h.r(x - 3, y + 27, 18, 2, "w0")
        h.r(x - 2, y + 25, 16, 2, "t9")
        for xx in range(x - 1, x + 14, 4):
            h.r(xx, y + 24, 2, 2, "t7")
    bogenoeffnung(h, x0 + 8, y + 42, 18, 26, "w0")                            # Eingang
    bogenoeffnung(h, x0 + 9, y + 43, 16, 27, "x2")
    h.maske(h.ellipse(x0 + 16.5, y + 51, 8, 8) & h.rm(0, 0, h.w, y + 51), "x1")
    h.r(x0 + 9, y + 51, 16, 19, "h1")
    for x in (x0 + 10, x0 + 18):
        h.r(x, y + 52, 6, 18, "h2")
        h.r(x + 1, y + 53, 4, 7, "x1")
    h.r(x0 + 16, y + 60, 1, 3, "t13")
    bogenoeffnung(h, x0 + 33, y + 44, 16, 22, "w0")
    bogenoeffnung(h, x0 + 34, y + 45, 14, 20, "x1")
    h.r(x0 + 40, y + 45, 1, 20, "h3")
    h.r(x0 + 36, y + 58, 10, 7, "t0")
    h.r(x0 + 41, y + 54, 1, 4, "x0")
    sockel(h, x0, xm, u, 4)
    walm = h.vieleck([(x0 - 6, y + 2), (x0 + 6, y - 24), (xm - 6, y - 24), (xm + 6, y + 2)])
    spanisch(h, x0 - 6, y - 24, xm - x0 + 12, 26, walm)
    spanischkante(h, x0 - 6, y + 2, xm - x0 + 12)
    h.r(x0 + 6, y - 26, xm - x0 - 12, 3, "z4")
    h.r(x0 + 6, y - 24, xm - x0 - 12, 1, "z1")
    h.umriss()
    b.drauf(h)
    q = B(b.w, b.h)                                                          # Leuchtzeichen: Weinglas und Traube
    q.r(x0 - 3, y + 32, 6, 2, "a1")
    leuchtkasten(q, x0 - 14, y + 34, 15, 17, "x3")
    q.karte(x0 - 11, y + 38, "x...x....\nxooox..g.\nxooox.p..\nxooox.ppp\n.xxx..ppp\n..x...pp.\n..x...pp.\n..x...p..\n.xxx.....", {"x": "x0", "o": "x3", "g": "x5", "p": "x4"})
    q.umriss("u1")
    b.drauf(q)
    py = u - 44                                                              # Pergola
    for i, x in enumerate((xm + 13, xm + 32)):
        tisch(b, x + 2, u - 14 + i * 2)
    q = B(b.w, b.h)
    for x in (xm + 6, x1 - 5):
        rundsaeule(q, x - 1, py + 4, u + 3, 5, WEISS)
    q.r(xm + 1, py, x1 - xm + 4, 4, "h3")
    q.r(xm + 1, py, x1 - xm + 4, 1, "h4")
    for x in range(xm + 3, x1 + 3, 7):
        q.r(x, py - 10, 3, 14, "h2")
        q.r(x, py - 10, 1, 14, "h3")
    q.umriss("h0")
    b.drauf(q)
    ranken(b, xm + 2, py - 7, x1 - xm, 10, LAUB, ("t12", "w6"))
    for i, x in enumerate(range(xm + 11, x1 - 5, 6)):                         # Lämpchen
        b.r(x, py + 6 + (i % 2) * 2, 2, 2, "x1")
        b.p(x, py + 5 + (i % 2) * 2, "u1")
    tisch(b, xm + 24, u + 6)
    for x in (x0 + 4, x0 + 30):                                               # Zypressen im Topf
        q = B(b.w, b.h)
        q.r(x - 4, u - 1, 9, 6, "z2")
        q.r(x - 5, u - 2, 11, 2, "z3")
        q.umriss("u1")
        k = B(b.w, b.h)
        k.poly([(x - 3, u - 2), (x - 4, u - 12), (x, u - 25), (x + 1, u - 25), (x + 5, u - 12), (x + 4, u - 2)], "l2")
        k.poly([(x - 3, u - 2), (x - 4, u - 12), (x, u - 25), (x, u - 2)], "l3")
        for i in range(5):
            k.r(x - 2 + (i * 2) % 5, u - 6 - i * 3, 2, 1, "l1")
        k.umriss("l0")
        q.drauf(k)
        b.sch |= b.ellipse(x + 2, u + 5, 7, 2)
        b.drauf(q)
    return b


@sprite(5, 3)
def diner_b():
    """Kleine Imbissbude mit Klappe, Riesenwurst auf dem Dach, Hockerreihe, Sonnenschirm mit Tisch."""
    b = B(156, 106, 74, 92)
    u = 92
    x0, x1, y = 16, 92, 44
    bodenschatten(b, x0, x1, u, 40)
    h = B(b.w, b.h)
    h.r(x0, y, x1 - x0, u - y, "t13")
    h.r(x0, y, 2, u - y, "h4")
    h.r(x1 - 3, y, 3, u - y, "h3")
    h.r(x0, u - 20, x1 - x0, 16, "t0")
    for i, x in enumerate(range(x0, x1, 6)):                                   # Schachbrett
        for j in range(2):
            if (i + j) % 2 == 0:
                h.r(x, u - 18 + j * 6, min(6, x1 - x), 6, "u1")
    h.r(x0, u - 4, x1 - x0, 4, "b1")
    h.r(x0 + 7, y + 8, 50, 18, "x1")                                           # Klappe
    h.r(x0 + 7, y + 8, 50, 2, "x0")
    h.r(x0 + 7, y + 19, 50, 7, "x2")
    h.r(x0 + 12, y + 11, 11, 10, "a2")                                         # Grillhaube, Gläser
    h.r(x0 + 12, y + 11, 11, 2, "t1")
    h.r(x0 + 47, y + 17, 3, 7, "t7")
    h.r(x0 + 52, y + 17, 3, 7, "t13")
    h.r(x0 + 52, y + 16, 3, 1, "h2")
    h.r(x0 + 31, y + 12, 8, 7, "k3")                                           # Koch mit Mütze
    h.r(x0 + 30, y + 9, 10, 4, "t0")
    h.r(x0 + 29, y + 19, 12, 7, "t0")
    h.r(x0 + 34, y + 20, 2, 6, "t7")
    h.r(x0 + 4, y + 26, 56, 4, "t1")
    h.r(x0 + 4, y + 26, 56, 1, "t0")
    h.r(x0 + 4, y + 29, 56, 1, "a3")
    markise(h, x0 + 3, y + 1, 58, 8, ("t7", "t0"), 5)
    h.r(x0 + 64, y + 14, 9, 30, "t6")                                          # schmale Tür
    h.r(x0 + 65, y + 15, 7, 29, "t7")
    h.r(x0 + 66, y + 17, 5, 7, "x1")
    h.p(x0 + 66, y + 30, "t0")
    flachdach(h, x0 - 3, y - 16, x1 - x0 + 6, 14, ("t8", "t7", "t6", "u1"), "t0", ("t1", "t1"))
    for x in (x0 + 18, x0 + 54):
        h.r(x, y - 18, 3, 10, "a2")
    k = B(h.w, h.h)                                                             # Wurst im Brötchen
    cx = x0 + 37
    k.maske(k.ellipse(cx - 24, y - 24, 9, 8) | k.ellipse(cx + 24, y - 24, 9, 8) | k.rm(cx - 24, y - 32, 49, 17), "h3")
    k.maske(k.da & k.rm(0, y - 32, k.w, 7), "h4")
    k.maske(k.da & k.rm(0, y - 19, k.w, 5), "h2")
    k.maske(k.ellipse(cx - 29, y - 27, 7, 5.5) | k.ellipse(cx + 29, y - 27, 7, 5.5) | k.rm(cx - 29, y - 32, 59, 11), "t7")
    k.maske(k.ellipse(cx - 29, y - 29, 6, 3) | k.rm(cx - 29, y - 31, 58, 3), "t8")
    k.maske((k.ellipse(cx - 24, y - 20, 9, 6) | k.ellipse(cx + 24, y - 20, 9, 6) | k.rm(cx - 24, y - 23, 49, 9)), "h3")
    k.r(cx - 26, y - 23, 53, 2, "h4")
    k.maske(k.da & k.rm(0, y - 17, k.w, 5), "h2")
    for i in range(-26, 27):
        yy = y - 27 + round(1.6 * math.sin(i * .75))
        k.r(cx + i, yy, 1, 2, "x1")
    k.umriss("u1")
    h.drauf(k)
    lichterkette(h, x0, x1 - 1, y - 1, 5, ("x3", "x0"))
    h.umriss()
    b.drauf(h)
    for i in range(4):
        hocker(b, x0 + 13 + i * 13, u + 5)
    q = B(b.w, b.h)                                                              # Tisch mit Schirm
    tx = 118
    q.r(tx, 48, 2, 46, "t1")
    q.r(tx - 13, 78, 28, 4, "t0")
    q.r(tx - 13, 81, 28, 1, "t2")
    q.r(tx - 5, 93, 12, 3, "a2")
    q.r(tx - 8, 73, 5, 5, "t7")
    q.r(tx - 6, 70, 1, 3, "t0")
    q.r(tx + 5, 75, 7, 3, "h3")
    schirm = q.ellipse(tx + .5, 58, 22, 17) & q.rm(0, 0, q.w, 58)
    for i in range(6):
        q.maske(schirm & q.vieleck([(tx + .5, 40), (tx - 22 + i * 7.5, 60), (tx - 14.5 + i * 7.5, 60)]), ("t7", "t13")[i % 2])
    q.maske(schirm & q.rm(0, 56, q.w, 2), "t6")
    q.maske(schirm & ~q.da, "t7")
    q.r(tx, 38, 2, 4, "t13")
    q.umriss("u1")
    b.sch |= b.ellipse(tx + 5, 95, 19, 4)
    b.drauf(q)
    hocker(b, tx - 13, u + 5, "t13")
    hocker(b, tx + 15, u + 5, "t13")
    return b


# ================================================================ Ausgabe


def zeichnen(name):
    global R
    R = random.Random(name)
    b = SPRITES[name][0]()
    i = b.bild()
    x0, y0, x1, y1 = i.getchannel("A").getbbox()
    return i.crop((x0, y0, x1, y1)), b.ax - x0, b.ay - y0, b.nachtbild().crop((x0, y0, x1, y1))


def packen(breite=1024):
    teile = []
    for n in SPRITES:
        i, ax, ay, licht = zeichnen(n)
        teile.append((n, i, ax, ay))
        if licht.getbbox():     # gleiche Größe, gleicher Anker, nur die leuchtenden Pixel
            teile.append((n + "_licht", licht, ax, ay))
    namen = [t[0] for t in teile]
    teile.sort(key=lambda t: (-t[1].height, -t[1].width))
    linie, orte, hoch = [(0, 0, breite)], {}, 0
    for n, i, ax, ay in teile:      # Skyline: tiefste, dann linkeste freie Stelle
        w, h = i.width + 1, i.height + 1
        y, x = min((max(sy for sx, sy, sb in linie if sx < x + w and sx + sb > x), x) for x, _, _ in linie if x + w <= breite)
        neu = [(x, y + h, w)]
        for sx, sy, sb in linie:
            if sx < x:
                neu.append((sx, sy, min(sb, x - sx)))
            if sx + sb > x + w:
                s = max(sx, x + w)
                neu.append((s, sy, sx + sb - s))
        linie, orte[n], hoch = sorted(neu), (x, y, i, ax, ay), max(hoch, y + h)
    atlas = Image.new("RGBA", (breite, hoch))
    zeilen = []
    for n in namen:
        felder = SPRITES[n.removesuffix("_licht")][1]
        x, y, i, ax, ay = orte[n]
        atlas.paste(i, (x, y))
        zeilen.append(f'    "{n}": ' + json.dumps({"x": x, "y": y, "w": i.width, "h": i.height, "ax": ax, "ay": ay, "felder": list(felder)}))
    (WURZEL / "bilder").mkdir(exist_ok=True)
    atlas.save(WURZEL / "bilder" / "bauten.webp", lossless=True, method=6, exact=False)
    (WURZEL / "bilder" / "bauten.json").write_text('{\n  "massstab": 0.5,\n  "bilder": {\n' + ",\n".join(zeilen) + "\n  }\n}\n")
    print(len(orte), "Bilder,", atlas.size, round((WURZEL / "bilder" / "bauten.webp").stat().st_size / 1000), "kB")


def bogen(datei, faktor, namen, breite=1500, nacht=False):
    x = y = zeile = 0
    ziel = Image.new("RGBA", (breite // faktor, 4000), (*F["g1" if nacht else "g3"], 255))
    for n in namen or SPRITES:
        i, _, _, licht = zeichnen(n)
        if x + i.width > ziel.width:
            x, y, zeile = 0, y + zeile + 4, 0
        if nacht:
            dunkel = np.asarray(i).astype(float)
            dunkel[..., :3] *= (.32, .36, .55)
            i = Image.alpha_composite(Image.fromarray(dunkel.astype(np.uint8), "RGBA"), licht)
        ziel.alpha_composite(i, (x, y))
        x, zeile = x + i.width + 4, max(zeile, i.height)
    ziel = ziel.crop((0, 0, ziel.width, y + zeile + 2))
    ziel.resize((ziel.width * faktor, ziel.height * faktor), Image.NEAREST).convert("RGB").save(datei)


if __name__ == "__main__":
    if sys.argv[1:2] == ["--bogen"]:
        bogen(sys.argv[2], int(sys.argv[3]), [n for n in sys.argv[4:] if n != "--nacht"], nacht="--nacht" in sys.argv)
    else:
        packen()
