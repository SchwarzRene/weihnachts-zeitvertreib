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
        self.ax, self.ay = w // 2 if ax is None else ax, h if ay is None else ay

    # -- Grundformen
    def p(self, x, y, f):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.c[y, x], self.da[y, x] = F[f], True

    def r(self, x, y, w, h, f):
        x0, y0, x1, y1 = max(0, x), max(0, y), min(self.w, x + w), min(self.h, y + h)
        if x1 > x0 and y1 > y0:
            self.c[y0:y1, x0:x1], self.da[y0:y1, x0:x1] = F[f], True

    def l(self, x0, y0, x1, y1, f, d=1):
        for x, y in bresenham(x0, y0, x1, y1):
            self.r(x, y, d, d, f)

    def maske(self, m, f):
        self.c[m], self.da[m] = F[f], True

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
        self.da[z] |= b.da[q]
        self.sch[z] |= b.sch[q]
        return self

    def stell(self, b, x, y):
        """Setzt b mit seinem Anker auf x, y."""
        return self.drauf(b, x - b.ax, y - b.ay)

    def gespiegelt(self):
        b = B(self.w, self.h, self.w - 1 - self.ax, self.ay)
        b.c, b.da, b.sch = self.c[:, ::-1].copy(), self.da[:, ::-1].copy(), self.sch[:, ::-1].copy()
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
    b.c[m] = q.c[m]
    b.da |= m


def bretter(b, x, y, w, h, ramp=CREME, reihe=4, maske=None):
    """Stülpschalung: helle Bretter, dunkle Unterkante, einzelne Stöße."""
    q = B(b.w, b.h)
    q.r(x, y, w, h, ramp[0])
    for j, yy in enumerate(range(y + reihe - 1, y + h, reihe)):
        q.r(x, yy, w, 1, ramp[1])
        if w > 20 and j % 2 == 0:
            q.r(x + R.randrange(4, w - 4), yy - reihe + 1, 1, reihe, ramp[1])
    m = q.da if maske is None else q.da & maske
    b.c[m] = q.c[m]
    b.da |= m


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


def fenster(b, x, y, w, h, rahmen=WEISS, vorhang=CREME, licht=False, gitter=False, sims=True, teil=True, innen=None):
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
    b.p(x + w - 2, y + 15, "x1")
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
    b.c[m] = q.c[m]
    b.da |= m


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
""", {"a": "t5" if f == "t4" else "t10" if f == "t9" else "t8", "b": f, "w": "t0", "g": "t1", "x": "x1", "k": "a1"}, "u1")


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
    busch(q, 68, 103, 15, 7, LAUB, ("t8", "x1", "t0"))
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
    busch(b, 17, 27, 23, 19, OLIV, ("t12", "x4", "t12", "t8"))
    return b


def blume(b, x, y, f, mitte="x1", g="g2"):
    b.r(x, y - 5, 1, 5, g)
    b.p(x + 1, y - 2, g)
    b.karte(x - 1, y - 8, ".#.\n#o#\n.#.", {"#": f, "o": mitte})


@sprite(1, 1)
def blumen():
    b = B(26, 18, 13, 15)
    for x, y, f in ((4, 10, "t8"), (11, 9, "x0"), (18, 10, "t12"), (22, 13, "x0"), (7, 14, "x1"), (14, 14, "t7"), (19, 15, "t8")):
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
    q.karte(12, 2, "#o#\n.#.", {"#": "t8", "o": "x1"})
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
    k.karte(x - 2, y - 19, ".##.\n#o#o\no#o#\n.o#.\n..r.", {"#": "x1", "o": "t13", "r": "t6"})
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


@sprite(4, 3)
def versteck():
    """Heruntergekommener Bungalow: Plane auf dem Dach, vernagelte Fenster, Sofa und Hantelbank, Licht unter der Tür."""
    b = B(126, 118, 60, 104)
    x0, x1, u = 16, 104, 104
    bodenschatten(b, x0, x1 + 2, u, 58)
    h = B(b.w, b.h)
    alt = ("t1", "t2", "a1", "u1")
    bretter(h, x0, 54, x1 - x0, 50, ("b2", "b1"), 4)
    for x, y, w in ((20, 61, 9), (70, 66, 12), (88, 86, 11), (45, 58, 6), (73, 93, 9)):     # abgeplatzte Farbe
        h.r(x, y, w, 3, "h3")
        h.r(x + 2, y + 2, w - 3, 1, "h2")
    fenster(h, 24, 64, 18, 17, alt, None)
    brett_vor(h, 21, 66, 24, .12)
    brett_vor(h, 22, 75, 23, -.1)
    tuer(h, 54, 63, 12, 29, ("e2", "e1", "e0"), alt, flieg=False, gitter=True)
    fenster(h, 79, 65, 16, 17, alt, None, licht=True)
    h.r(80, 65, 13, 17, "h1")           # Decke statt Vorhang, nur ein Spalt Licht
    h.r(83, 65, 2, 17, "h2")
    h.r(88, 65, 1, 17, "h0")
    h.dunkler(h.rm(x0, 54, 52, 40))
    h.dunkler(h.rm(x0, 54, x1 - x0, 6))
    h.r(55, 91, 10, 1, "x2")
    dielen(h, x0, 93, 52, 6, ("h3", "h2", "h1"), 5)
    h.r(41, 93, 5, 6, "u0")             # fehlendes Dielenbrett
    h.r(x0, 99, x1 - x0, 5, "b0")
    h.r(x0, 99, x1 - x0, 1, "b1")
    sofa_klein(h, 21, 83, ("t11", "t12", "u2", "u2", "u1"))
    for x, s in ((17, 0), (46, 0), (66, 1)):
        for y in range(56, 99):
            xx = x + (s if y > 78 else 0)
            h.r(xx, y, 4, 1, "b2")
            h.p(xx, y, "b3")
            h.p(xx + 3, y, "b0")
    # Dach mit Plane
    schindeln(h, 9, 16, 102, 37, BRAUN, flick=3)
    for i, x in enumerate(range(9, 111)):       # leicht durchhängender First
        d = round(2 * math.sin(i / 101 * math.pi))
        h.da[:15 + d, x] = False
        h.r(x, 15 + d, 1, 2, "s5")
    dachkante(h, 9, 53, 102, ("b2", "b1", "b0", "u1"), 3, 9)
    m = h.vieleck([(60, 22), (93, 19), (96, 42), (64, 45)])
    h.maske(m, "t4")
    h.maske(m & h.vieleck([(60, 22), (76, 20), (70, 46), (62, 46)]), "t5")
    h.l(78, 21, 80, 43, "t3")
    h.l(60, 23, 64, 45, "t3")
    h.l(64, 45, 96, 42, "t3")
    for x, y in ((62, 23), (90, 21), (92, 39), (66, 41), (78, 32)):
        h.r(x, y, 4, 2, "z2")
        h.r(x, y + 1, 4, 1, "z0")
    h.r(22, 6, 1, 10, "a1")             # verbogene Antenne
    h.l(17, 10, 28, 6, "a2")
    h.umriss()
    treppe(h, 53, 107, 14, 2, ("b2", "b1", "b0", "u1"), 4)
    b.drauf(h)
    # Gerümpel und trockenes Gras
    for x in (12, 47, 72, 106):
        halme(b, x, 106, 1, ("e1", "g4", "g5"))
    hantelbank_(b, 88, 111)
    muellsack(b, 14, 108)
    reifen(b, 27, 109)
    reifen(b, 28, 106)
    ding(b, 43, 109, "aaaaaaaaaa\nbbbbbbbbbb\nbccccccbdb\nbcwccccbdb\nbccwcccbbb\nbccccccbdb\nbbbbbbbbbb", {"a": "h3", "b": "h2", "c": "m0", "w": "m2", "d": "t1"}, "u1")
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
    h.karte(45, 9, "..##..\n..##..\n..##..\n..##..\n.#..#.\n.#..#.\n#....#\n#....#\n#++++#\n#++++#\n#++++#\n#++++#\n#++++#\n#++++#\n#....#\n#....#\n#....#\n######".replace(" ", ""), {"#": "x5", "+": "x2"})
    h.karte(56, 18, "#######\n#+++++#\n.#+++#.\n..#+#..\n...#...\n...#...\n...#...\n...#...\n..###..", {"#": "x4", "+": "x1"})
    h.karte(66, 9, "...#...\n...#...\n.#####.\n..###..\n..#.#..\n.#...#.", {"#": "x1"})
    h.karte(57, 10, "..#\n.#.\n###\n.#.\n#..", {"#": "x1"})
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


# ================================================================ Ausgabe


def zeichnen(name):
    global R
    R = random.Random(name)
    b = SPRITES[name][0]()
    i = b.bild()
    x0, y0, x1, y1 = i.getchannel("A").getbbox()
    return i.crop((x0, y0, x1, y1)), b.ax - x0, b.ay - y0


def packen(breite=1024):
    teile = sorted(((n, *zeichnen(n)) for n in SPRITES), key=lambda t: (-t[1].height, -t[1].width))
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
    for n, (_, felder, _e) in SPRITES.items():
        x, y, i, ax, ay = orte[n]
        atlas.paste(i, (x, y))
        zeilen.append(f'    "{n}": ' + json.dumps({"x": x, "y": y, "w": i.width, "h": i.height, "ax": ax, "ay": ay, "felder": list(felder)}))
    (WURZEL / "bilder").mkdir(exist_ok=True)
    atlas.save(WURZEL / "bilder" / "bauten.webp", lossless=True, method=6, exact=False)
    (WURZEL / "bilder" / "bauten.json").write_text('{\n  "massstab": 0.5,\n  "bilder": {\n' + ",\n".join(zeilen) + "\n  }\n}\n")
    print(len(orte), "Bilder,", atlas.size, round((WURZEL / "bilder" / "bauten.webp").stat().st_size / 1000), "kB")


def bogen(datei, faktor, namen, breite=1500):
    x = y = zeile = 0
    ziel = Image.new("RGBA", (breite // faktor, 4000), (*F["g3"], 255))
    for n in namen or SPRITES:
        i, _, _ = zeichnen(n)
        if x + i.width > ziel.width:
            x, y, zeile = 0, y + zeile + 4, 0
        ziel.alpha_composite(i, (x, y))
        x, zeile = x + i.width + 4, max(zeile, i.height)
    ziel = ziel.crop((0, 0, ziel.width, y + zeile + 2))
    ziel.resize((ziel.width * faktor, ziel.height * faktor), Image.NEAREST).convert("RGB").save(datei)


if __name__ == "__main__":
    if sys.argv[1:2] == ["--bogen"]:
        bogen(sys.argv[2], int(sys.argv[3]), sys.argv[4:])
    else:
        packen()
