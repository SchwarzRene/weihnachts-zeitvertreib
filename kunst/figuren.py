"""Figuren als Pixelkunst: Laufbilder (24x40) und Portraits (64x64) für jedes `aussehen` aus dem Bauplan.

Aufruf: python kunst/figuren.py [aussehen...]     (braucht nur pillow und numpy)

Anziehpuppe: Körper, Kleidung, Haare und Hüte sind kleine Pixel-Lagen, geschrieben als Zeilenabschnitte
"y:x0-x1,x|y0-y1:x0-x1". Eine Lage kennt nur ihr Material. Licht von links, Schatten und der dunkle
farbige Umriss werden am Ende gesetzt, dadurch stimmen sie auch im gespiegelten Bild.
Ansichten: v = von vorn, s = von der Seite (Blick nach rechts), r = Rücken.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

WURZEL = Path(__file__).resolve().parent.parent
ORDNER = WURZEL / "bilder"
PAL = json.loads((WURZEL / "kunst" / "palette.json").read_text(encoding="utf-8"))
B, H, AX, AY = 24, 40, 12, 37
ZEILEN = ["unten", "links", "rechts", "oben"]


# ---------------------------------------------------------------- Materialien: (Umriss, dunkel, mittel, hell)

def rampe(*namen):
    aus = []
    for n in namen:
        k, i = n.rsplit(".", 1)
        h = PAL[k][int(i)]
        aus.append(tuple(int(h[j:j + 2], 16) for j in (1, 3, 5)))
    return tuple(aus)


M = {
    "haut1": rampe("haut.1", "haut.4", "haut.5", "wand.0"), "haut2": rampe("haut.1", "haut.3", "haut.4", "haut.5"),
    "haut3": rampe("haut.0", "haut.2", "haut.3", "haut.4"), "haut4": rampe("umriss.1", "haut.1", "haut.2", "haut.3"),
    "haut5": rampe("umriss.0", "haut.0", "haut.1", "haut.2"),
    "schwarz": rampe("umriss.0", "umriss.0", "umriss.1", "schindel.1"), "dunkel": rampe("umriss.0", "umriss.1", "schindel.1", "schindel.2"),
    "grau": rampe("umriss.1", "schindel.1", "stoff.2", "schindel.3"), "silber": rampe("umriss.2", "schindel.3", "stoff.1", "stoff.0"),
    "weiss": rampe("umriss.2", "stoff.1", "stoff.0", "stoff.0"), "creme": rampe("umriss.2", "beton.1", "wand.1", "wand.0"),
    "sand": rampe("holz.0", "erde.2", "erde.3", "erde.4"), "braun": rampe("holz.0", "holz.0", "holz.1", "holz.2"),
    "leder": rampe("holz.0", "holz.1", "holz.2", "holz.3"), "rotbraun": rampe("ziegel.0", "ziegel.0", "ziegel.1", "ziegel.2"),
    "rot": rampe("ziegel.0", "stoff.6", "stoff.7", "stoff.8"), "wein": rampe("umriss.0", "ziegel.0", "stoff.6", "stoff.7"),
    "orange": rampe("ziegel.0", "ziegel.2", "ziegel.3", "ziegel.4"), "gelb": rampe("holz.0", "erde.2", "stoff.13", "licht.1"),
    "gold": rampe("holz.0", "holz.2", "stoff.13", "licht.1"), "blond": rampe("holz.1", "erde.2", "stoff.13", "erde.4"),
    "jeans": rampe("umriss.0", "stoff.3", "wand.5", "wand.4"), "blau": rampe("umriss.0", "stoff.3", "stoff.4", "stoff.5"),
    "nacht": rampe("umriss.0", "umriss.1", "stoff.3", "stoff.4"), "hellblau": rampe("stoff.3", "stoff.4", "stoff.5", "stoff.1"),
    "tuerkis": rampe("wasser.0", "wasser.1", "wasser.2", "wasser.3"), "gruen": rampe("laub.0", "laub.1", "laub.2", "laub.3"),
    "neon": rampe("laub.0", "laub.2", "laub.3", "laub.4"), "oliv": rampe("umriss.0", "gras.0", "gras.1", "gras.2"),
    "khaki": rampe("gras.0", "gras.1", "gras.2", "gras.3"), "salbei": rampe("gras.0", "wand.3", "wand.2", "wand.1"),
    "lila": rampe("umriss.0", "umriss.1", "stoff.11", "stoff.12"), "flieder": rampe("umriss.1", "stoff.11", "stoff.12", "wand.6"),
    "rosa": rampe("ziegel.0", "stoff.7", "licht.3", "licht.4"), "altrosa": rampe("ziegel.0", "wand.7", "wand.6", "haut.5"),
    "glas": rampe("umriss.0", "umriss.0", "umriss.1", "stoff.4"), "mint": rampe("wasser.1", "wasser.3", "wasser.4", "wand.0"),
}
SCHATTEN = (*rampe("umriss.0")[0], 89)
SCHWARZ, WEISS = ("schwarz", 0), ("weiss", 2)


# ---------------------------------------------------------------- Leinwand

def abschnitte(text, dx=0, dy=0):
    """Text in Pixelliste."""
    for teil in filter(None, text.replace(" ", "").split("|")):
        ys, xs = teil.split(":")
        y0, y1 = (int(a) for a in (ys.split("-") if "-" in ys else (ys, ys)))
        for x in xs.split(","):
            x0, x1 = (int(a) for a in (x.split("-") if "-" in x else (x, x)))
            for y in range(y0, y1 + 1):
                for xx in range(x0, x1 + 1):
                    yield xx + dx, y + dy


class Leinwand:
    def __init__(self, b, h):
        self.b, self.h, self.n = b, h, 0
        self.teil = np.zeros((h, b), int)              # höhere Nummer liegt weiter vorn
        self.mat = np.full((h, b), "", dtype=object)
        self.stufe = np.full((h, b), -1)               # -1: wird beim Fertigstellen bestimmt
        self.fest = {}                                 # Einzelpixel in fester Farbe: (Material, Stufe)
        self.gruppe, self.mitschrift = "", None        # für den Baukasten: welches Bauteil gerade gemalt wird

    def bei(self, gruppe, ebene):
        """Ab hier gehört alles zu diesem Bauteil; die Ebene hält die Reihenfolge über alle Aussehen gleich."""
        self.gruppe, self.n = gruppe, max(self.n, ebene * 32)

    def lage(self, form, mat, stufe=-1, dx=0, dy=0, mit=False, nur=None):
        """mit: gehört zur vorigen Lage; nur: überdeckt nur diese Materialien."""
        if not mit:
            self.n += 1
        px = abschnitte(form, dx, dy) if isinstance(form, str) else ((x + dx, y + dy) for x, y in form)
        if self.mitschrift is not None:
            px = list(px)
            if self.gruppe == "hut" and nur:             # Hutschatten: gilt später nur, wo Haut zu sehen ist
                self.mitschrift += [(self.gruppe, x, y, self.n, mat, stufe, 2) for x, y in px]
                return self
        for x, y in px:
            if 0 <= x < self.b and 0 <= y < self.h and (nur is None or self.mat[y, x] in nur):
                self.teil[y, x], self.mat[y, x], self.stufe[y, x] = self.n, mat, stufe
                self.fest.pop((x, y), None)
                if self.mitschrift is not None:
                    self.mitschrift.append((self.gruppe, x, y, self.n, mat, stufe, 0))
        return self

    def punkt(self, x, y, farbe):
        if 0 <= x < self.b and 0 <= y < self.h:
            self.fest[(x, y)] = farbe
            if self.mitschrift is not None:
                self.mitschrift.append((self.gruppe, x, y, self.n, *farbe, 1))

    def umbau(self, f):
        """Spiegeln oder Drehen, bevor Licht und Umriss entstehen."""
        g = np.full((self.h, self.b), -1)
        for i, (x, y) in enumerate(self.fest):
            g[y, x] = i
        werte = list(self.fest.values())
        self.teil, self.mat, self.stufe, g = f(self.teil), f(self.mat), f(self.stufe), f(g)
        self.h, self.b = self.teil.shape
        self.fest = {(x, y): werte[g[y, x]] for y, x in zip(*np.nonzero(g >= 0))}

    def fertig(self, umriss=True, schatten=None):
        a = np.zeros((self.h, self.b, 4), np.uint8)
        if schatten:
            for x, y in abschnitte(schatten):
                if 0 <= x < self.b and 0 <= y < self.h:
                    a[y, x] = SCHATTEN
        T = np.pad(self.teil, 1)
        for y in range(self.h):
            for x in range(self.b):
                t, l, r, o, u = T[y + 1, x + 1], T[y + 1, x], T[y + 1, x + 2], T[y, x + 1], T[y + 2, x + 1]
                if not t:
                    if umriss and (l or r or o or u):
                        q = next((yy, xx) for n, yy, xx in ((o, y - 1, x), (l, y, x - 1), (r, y, x + 1), (u, y + 1, x)) if n)
                        a[y, x] = (*M[self.mat[q]][0], 255)
                    continue
                s = self.stufe[y, x]
                if s < 0:
                    breit = l == t and r == t
                    if l > t or o > t:
                        s = 1
                    elif r != t and l == t:
                        s = 1
                    elif l != t and r == t and T[y + 1, min(x + 3, self.b + 1)] == t:
                        s = 3
                    else:
                        s = 2 if breit or l != t else 1
                a[y, x] = (*M[self.mat[y, x]][s], 255)
        for (x, y), f in self.fest.items():
            a[y, x] = (*M[f[0]][f[1]], 255)
        return Image.fromarray(a)


# ---------------------------------------------------------------- Haare und Hüte im Laufbild (Kopf: x 8-15, y 8-15)

HAARE = {
    "kurz": ("7:9-14|8:8-15|9:8-15|10:8,15", "7:9-14|8:8-15|9:8-14|10:8-11|11-13:8-9", "7:9-14|8-13:8-15|14:9-14"),
    "locken": ("5:9-14|6:8-15|7-9:7-16|10:7-8,15-16|11:7,16", "5:8-13|6:7-14|7-8:6-15|9:6-14|10:6-11|11:6-10|12:6-9|13:7-9", "5:9-14|6:8-15|7-12:7-16|13:8-15|14:9-14"),
    "afro": ("2:9-14|3:7-16|4:6-17|5-6:5-18|7-9:4-19|10:4-8,15-19|11-12:4-7,16-19|13:5-7,16-18|14:6-7,16-17",
             "2:8-13|3:6-15|4:5-16|5-6:4-17|7-8:3-17|9:3-15|10:3-12|11:3-11|12:3-10|13:4-9|14:5-8", "2:9-14|3:7-16|4:6-17|5-6:5-18|7-12:4-19|13:5-18|14:6-17|15:8-15"),
    "seite": ("6:9-15|7:8-16|8-9:7-16|10:7-10,16|11-12:7,16", "6:9-15|7-8:7-16|9:7-15|10:7-11|11:7-10|12-13:7-9|14:7-8", "6:9-15|7:8-16|8-13:7-16|14:8-15|15:9-14"),
    "lang": ("6:9-14|7:7-16|8-9:6-17|10:6-9,14-17|11:6-8,15-17|12-15:6-7,16-17|16-18:5-7,16-18|19:6-7,16-17|20:6,17",
             "6:9-14|7:7-15|8:6-16|9:6-15|10:6-12|11:6-11|12:6-10|13-15:5-10|16-18:5-9|19:5-8|20:6-8", "6:9-14|7:7-16|8-15:6-17|16-18:5-18|19:6-17|20:7-16|21:9-14"),
    "glatt": ("6:9-14|7:8-15|8-9:7-16|10-20:7,16|10:8-9,14-15|21:7,16", "6:9-14|7:8-15|8-9:7-15|10:7-12|11:7-11|12-20:7-9|21:7-8", "6:9-14|7:8-15|8-20:7-16|21:8-15"),
    "bob": ("6:9-14|7:7-16|8-9:6-17|10:6-15,17|11:6-8,15-17|12-14:6-7,16-17|15:6-7,16-17", "6:9-14|7:7-15|8:6-16|9:6-16|10:6-11,14-15|11-14:6-10|15:6-10", "6:9-14|7:7-16|8-15:6-17|16:7-16"),
    "seitenzopf": ("6:9-14|7-8:8-15|9:8-15|10:8-9,15|8:17-18|9-13:17-20|14-15:18-20|16:19", "7:9-14|8:8-15|9:8-14|10:8-11|11-13:8-9|6-7:6-9|8-13:4-7|14-15:4-6|16:5", "6:9-14|7-13:8-15|14:9-14|8:5-6|9-13:3-6|14-15:3-5|16:4"),
    "zopf": ("7:9-14|8-9:8-15|10:8,15", "7:9-14|8:8-15|9:8-14|10:8-11|11-13:8-9|9:5-7|10-15:4-6|16-17:5-6", "7:9-14|8-13:8-15|14:9-14|9-16:11-13|17:12"),
    "vokuhila": ("6:9-14|7:8-15|8-9:7-16|10:7-8,15-16|11-16:7,16|17:7,16", "6:9-14|7:7-15|8-9:7-15|10:7-11|11:7-10|12-15:6-9|16-17:5-8|18:6-7", "6:9-14|7:8-15|8-15:7-16|16-17:7-16|18:8-15|19:10-13"),
    "tolle": ("4:10-14|5:9-16|6-7:8-16|8:8-15|9-11:8,15", "4:12-16|5:10-17|6:8-17|7:7-16|8:7-14|9:7-12|10-11:7-10|12-13:8-9", "4:10-14|5:9-15|6-13:8-15|14:9-14"),
    "dutt": ("3:10-13|4-5:9-14|6:10-13|7:9-14|8-9:8-15|10:8-9,14-15|11:8,15", "4:6-9|5-6:5-9|7:6-14|8:7-15|9:8-14|10:8-11|11-13:8-9", "3:10-13|4-5:9-14|6:10-13|7:9-14|8-13:8-15|14:9-14"),
    "dauerwelle": ("4:8-15|5:6-17|6:5-18|7-9:4-19|10:4-8,15-19|11-15:4-7,16-19|16:4-6,17-19|17:5-6,17-18", "4:8-14|5:6-15|6:5-16|7-8:4-17|9:4-15|10:4-12|11:4-11|12-15:4-10|16:4-9|17:5-8", "4:8-15|5:6-17|6:5-18|7-16:4-19|17:5-18|18:7-16"),
    "zoepfe": ("7:9-14|8-9:8-15|10:8,15|12-20:7,16|21:7,16", "7:9-14|8:8-15|9:8-14|10:8-11|11-13:8-9|14-20:8|21:8", "7:9-14|8-14:8-15|15-21:8,15"),
    "glatze": ("", "", ""),
    "flattop": ("5:9-14|6-9:8-15|10-11:8,15", "5-6:8-15|7-8:8-14|9:8-13|10:8-11|11-13:8-9", "5-13:8-15|14:9-14"),
    "irokese": ("2-3:11-12|4-7:10-13|8:10-13|9:11-12", "3:9-14|4:7-16|5:6-16|6:6-15|7:7-14|8:7-10|9-11:6-8|12-13:7-8", "2-3:11-12|4-14:10-13"),
    "wellen": ("6:9-14|7:7-16|8:6-17|9:5-18|10:5-8,15-18|11:5-7,16-18|12-13:6-7,16-17|14:5-7,16-18|15:4-7,16-19|16:4-6,17-19", "6:9-14|7:7-15|8:6-16|9:5-16|10:5-11,15|11:5-11|12-13:6-10|14:5-10|15:3-10|16:3-8", "6:9-14|7:7-16|8:6-17|9-11:5-18|12-13:6-17|14:5-18|15:4-19|16:4-18"),
    "kranz": ("10-12:8,15|11-12:7,16", "10:8-9|11-13:7-10", "10-13:8-15|14:9-14"),
}
LOCKIG = {"locken", "afro", "dauerwelle"}
# Je Hut Lagen aus (Farbe 0 Hut / 1 Band, Form); Vorderansicht, Seite, Rücken
HUETE = {
    "fischerhut": (((0, "4:9-14|5-6:8-15"), (1, "7:8-15"), (0, "8:7-16|9:6-17")),) * 3,
    "kappe": (((0, "5:9-14|6-8:8-15"), (1, "9:8-15|10:9-14")), ((0, "5:9-13|6-8:8-15|9:8-13"), (1, "9:14-18|8:15-16")), ((0, "5:9-14|6-9:8-15"), (1, "10:10-13"))),
    "bauhelm": (((0, "3:10-13|4:9-14|5-7:8-15"), (1, "4-6:11-12"), (0, "8:7-16|9:7-16")), ((0, "3:10-13|4:9-14|5-7:8-15"), (1, "4-5:9-13"), (0, "8:7-17|9:15-18")), ((0, "3:10-13|4:9-14|5-7:8-15"), (1, "4-6:11-12"), (0, "8-9:7-16"))),
    "fedora": (((0, "3:9-10,13-14|4-5:8-15"), (1, "6-7:8-15"), (0, "8:5-18|9:4-6,17-19")), ((0, "3:9-12|4:8-14|5:8-15"), (1, "6-7:8-15"), (0, "8:5-18|9:4-5,17-19")), ((0, "3:9-10,13-14|4-5:8-15"), (1, "6-7:8-15"), (0, "8-9:5-18"))),
    "strohhut": (((0, "4:9-14|5:8-15"), (1, "6-7:8-15"), (0, "8:5-18|9:3-20")), ((0, "4:9-14|5:8-15"), (1, "6-7:8-15"), (0, "8:5-18|9:3-20")), ((0, "4:9-14|5:8-15"), (1, "6-7:8-15"), (0, "8:5-18|9:3-20"))),
    "schieber": (((0, "5:9-14|6-8:7-16"), (1, "9:8-15")), ((0, "5:8-13|6:7-16|7-8:7-17"), (1, "9:14-18")), ((0, "5:9-14|6-9:7-16"),)),
    "schirmmuetze": (((0, "3:9-14|4:7-16|5:6-17|6:7-16"), (1, "7-8:8-15"), (2, "9:8-15")), ((0, "3:10-15|4:7-16|5:6-17|6:7-16"), (1, "7-8:8-15"), (2, "9:13-18")), ((0, "3:9-14|4:7-16|5:6-17|6:7-16"), (1, "7-9:8-15"))),
    "stahlhelm": (((0, "4:9-14|5:8-15|6-8:7-16|9:6-17"),), ((0, "4:9-14|5:8-15|6-8:7-16|9:6-17|10:6-10"),), ((0, "4:9-14|5:8-15|6-9:7-16|10:6-17"),)),
    "bandana": (((0, "6:9-14|7-9:8-15"), (1, "9:9,11,13|7:10,13")), ((0, "6:9-14|7-9:8-15|10:5-7|11:4-6|12:5"), (1, "9:9,12,14|7:10,13")), ((0, "6:9-14|7-10:8-15|11:10-13|12-13:10,13"), (1, "9:9,14|7:10,13"))),
    "turban": (((0, "1:10-13|2-4:8-15|5:9-15|6-9:7-16"), (1, "2:12-13|3:11-12|4:9-10|6:13-15|7:11-13|8:8-10")), ((0, "1:8-12|2-4:7-13|5:7-13|6-9:7-15"), (1, "2:10-11|3:9|6:12-13|7:10-11|8:8-9")), ((0, "1:10-13|2-4:8-15|5:9-15|6-11:7-16"), (1, "2:12-13|3:11|6:13-14|7:11-12|8:9-10"))),
    "stirnband": (((0, "9:8-15"),), ((0, "9:8-15"),), ((0, "9:8-15"),)),
    "sturmhaube": (((0, "7:9-14|8-11:8-15|13-15:8-15|12:8,15"),), ((0, "7:9-14|8-11:8-15|12:8-12|13:8-16|14:8-15|15:9-14"),), ((0, "7:9-14|8-15:8-15"),)),
    "kopfhoerer": (((0, "5:9-14|6:7-8,15-16|7-10:6,17"), (1, "11-13:6-7,16-17")), ((0, "5:11-12|6-10:11"), (1, "11-13:10-12")), ((0, "5:9-14|6:7-8,15-16|7-10:6,17"), (1, "11-13:6-7,16-17"))),
    "muetze": (((0, "4:10-13|5:9-14|6-7:8-15"), (1, "8-9:8-15")), ((0, "4:9-12|5:8-13|6-7:7-14"), (1, "8-9:7-15")), ((0, "4:10-13|5:9-14|6-7:8-15"), (1, "8-9:8-15"))),
    "beret": (((0, "5:9-15|6:7-17|7:7-17|8:8-16"), (1, "8:9-10")), ((0, "5:7-13|6:6-15|7:6-15|8:7-15"), (1, "8:13")), ((0, "5:8-14|6-8:6-16"),)),
}


# ---------------------------------------------------------------- Laufbild

# je Schritt der Fuß eines Beins: Seite (Versatz x, Hub), vorn (Fußhöhe unten, Hub)
SEITE = [(5, 0), (2, 0), (-1, 0), (-5, 1), (-3, 3), (2, 2)]
VORN = [36, 36, 35, 34, 33, 34]
ARM = [-4, -2, 1, 4, 2, -1]


def bein_seite(l, dx, hub, hose, schuh, kurz, haut, dy, stufe, hoch):
    hx = 9
    fx, fy = hx + dx, 34 - hub
    knie = 1.6 if dx > -4 else 0.6
    px, unten = [], []
    for y in range(24 + dy, fy + 1):
        t = (y - 24) / (34 - hub - 24)
        x = round(hx + dx * t + (knie + hub * .7) * np.sin(np.pi * t) * (1 if t < 1 else 0))
        ziel = px if not kurz or y < kurz else unten
        ziel += [(x + i, y) for i in range(4 if t < .45 else 3)]
    l.lage(px, hose, stufe)
    if unten:
        l.lage(unten, haut, stufe)
    st = [(fx + i, fy + 1) for i in range(-0, 4)] + [(fx + i, fy + 2) for i in range(0, 5)]
    if dx <= -5:
        st = [(fx + i, fy + 1) for i in range(0, 4)] + [(fx + 1 + i, fy + 2) for i in range(0, 4)]
    if hoch:
        st += [(fx + i, fy) for i in range(3)] + [(fx + i, fy - 1) for i in range(3)]
    l.lage(st, schuh, stufe)


def arm(l, x0, y0, x1, y1, breit, aermel, haut, lang, stufe=-1, handschuh=None):
    n = y1 - y0
    a, h = [], []
    for y in range(y0, y1 + 1):
        t = (y - y0) / max(n, 1)
        x = round(x0 + (x1 - x0) * t ** 1.3)
        (h if t > lang else a).extend((x + i, y) for i in range(breit))
    l.lage(a, aermel, stufe)
    if h:
        l.lage(h, handschuh or haut, stufe)


def sprite(k, sicht, pose, i=0, mitschrift=None):
    """Eine Figur in einer Pose als Leinwand, Blick nach rechts bei sicht == 's'."""
    l = Leinwand(B, H)
    l.mitschrift = mitschrift
    ha, frau, breit = f"haut{k['haut']}", k.get("frau"), k.get("breit", 0)
    typ, ober, inne = k["ober"][0], k["ober"][1], (k["ober"] + (None,))[2] if len(k["ober"]) > 2 else k["ober"][1]
    hose, schuh = k["hose"], k.get("schuh", "schwarz")
    geht, zielt, liegt = pose == "gehen", pose == "zielen", pose == "liegen"
    dy = 1 if geht and i % 3 == 0 else 0
    kurz = k.get("kurz")                     # Hosenbein endet in dieser Zeile
    rock = k.get("rock")                     # Saumzeile von Rock, Kleid oder Mantel
    if rock and typ != "trench":
        kurz, beinmat = 25, ha
    stiefel = k.get("stiefel")
    lang = {"lang": .80, "kurz": .32, "ohne": -1, "halb": .55}[k.get("aermel", "lang")]
    aermel = k.get("aermelfarbe", ober)
    hsch = k.get("handschuh")

    def L(form, mat, stufe=-1, **a):
        l.lage(form, mat, stufe, dy=dy, **a)

    if sicht == "s":
        # -- Beine und hinterer Arm
        if geht:
            nah, fern = SEITE[i], SEITE[(i + 3) % 6]
        elif zielt:
            nah, fern = (-3, 0), (4, 0)
        else:
            nah, fern = (0, 0), (2, 0)
        l.bei("oben", 1)
        if not zielt:
            w = ARM[(i + 3) % 6] if geht else 1
            arm(l, 11, 17 + dy, 11 + w, 25 - (abs(w) > 3) + dy, 2, aermel, ha, lang, 1, hsch)
        l.bei("unten", 2)
        bein_seite(l, *fern, hose, schuh, kurz, ha, dy, 1, stiefel)
        bein_seite(l, *nah, hose, schuh, kurz, ha, dy, -1, stiefel)
        # -- Rumpf
        x1 = 14 + (breit > 0)
        rumpf = f"16:9-13|17-19:9-{x1}|20-22:9-{13 if frau else x1}|23-24:9-{x1 - 0}" + ("|18-19:9-15" if frau else "") + (f"|20-23:9-{x1 + k.get('bauch', 0)}" if k.get("bauch") else "")
        kleid(k, l, L, "s", rumpf, typ, ober, inne, hose, ha, dy, rock, (max(nah[0], fern[0]), min(nah[0], fern[0])) if geht or zielt else (1, 0))
        l.bei("rucksack", 7)
        if k.get("rucksack"):
            L("17:6-8|18-24:5-8", k["rucksack"])
            L("21-23:5-6", k["rucksack"], 1, mit=True)
            L("16:9-10|17-20:12", k["rucksack"], 1)
        # -- Kopf
        l.bei("kopf", 8)
        L("15:10-13|16:10-13", ha, 1)
        L("8:9-14|9-13:8-15|14:9-15|15:10-14|13:16", ha)
        L("11-12:10", ha, 1, mit=True)
        gesicht(k, l, "s", dy, ha)
        kopf(k, L, "s", l)
        l.bei("oben", 15)
        if zielt:
            L("18-19:11-16", aermel if lang > .5 else ha)
            L("18-19:17-18", hsch or ha)
            L("17:18-22|18:19-22|19:19", "dunkel")
        else:
            w = ARM[i] if geht else 0
            arm(l, 10, 17 + dy, 10 + w, 25 - (abs(w) > 3) + dy, 3 if breit else 2, aermel, ha, lang, -1, hsch)
            l.bei("tasche", 16)
            ding(k, L, 10 + w, 26 - (abs(w) > 3))
    else:
        r = sicht == "r"
        # -- Beine
        l.bei("unten", 2)
        for s in (0, 1):
            j = (i + 3 * s + (3 if r else 0)) % 6
            u = VORN[j] if geht else 36
            x = 8 if s == 0 else 12
            nb, xb = 3, x if s == 0 else x + 1
            if liegt:
                break
            obn, unt = [], []
            for y in range(24 + dy, u - 1):
                br, xx = (4, x) if y < 28 else (nb, xb)
                if frau and y >= 28:
                    xx = xx + (1 if s == 0 else -1)
                (unt if kurz and y >= kurz else obn).extend((xx + q, y) for q in range(br))
            st = 1 if geht and j in (3, 4) else -1
            l.lage(obn, hose, st)
            l.lage(unt, ha, st)
            xx = xb + ((1 if s == 0 else -1) if frau else 0)
            l.lage([(xx + q, y) for q in range(3) for y in range(u - 1 - (2 if stiefel else 0), u + 1)], schuh, st)
        if liegt:                                              # angezogene Beine, das Bild wird danach gedreht
            m = hose if not kurz else ha
            l.lage("24-28:12-15|26-28:16-18", m), l.lage("27-30:19-20", schuh)
            l.lage("24-29:8-11", m), l.lage("30-31:8-10", schuh)
        # -- Rumpf
        a, b = 8 - breit, 15 + breit
        rumpf = f"16:{a}-{b}|17-24:{a}-{b}" if not frau else f"16:{a}-{b}|17-19:{a}-{b}|20-21:{a + 1}-{b - 1}|22-24:{a}-{b}"
        kleid(k, l, L, sicht, rumpf, typ, ober, inne, hose, ha, dy, rock, (0, 0))
        # -- Arme
        l.bei("oben", 6)
        for s in (0, 1):
            x = (a - 2) if s == 0 else b + 1
            innen = 1 if s == 0 else -1
            if zielt:
                am = ha if lang < 0 else aermel
                L(f"17-19:{x}-{x + 1}", am)
                if not r:
                    L(f"19-20:{x + 2 if s == 0 else x - 2}-{x + 3 if s == 0 else x - 1}", am if lang > .5 else ha)
                continue
            if liegt:
                arm(l, x, 17, x - innen * 2, 23, 2, aermel, ha, lang, -1, hsch)
                continue
            w = ARM[(i + 3 * s + (3 if r else 0)) % 6] if geht else 0
            vor = w > 1
            arm(l, x, 17 + dy, x + (innen if vor else 0), 25 - (2 if vor else 0) + dy, 2, aermel, ha, lang, -1, hsch)
            if s == (1 if not r else 0):
                l.gruppe = "tasche"
                ding(k, L, x + (innen if vor else 0), 26 - (2 if vor else 0))
                l.gruppe = "oben"
        if zielt and not r:
            L("19-21:11-12", hsch or ha)
            L("20-22:11-12", "grau", 2), L("23:11-12", "dunkel", 0)
        l.bei("rucksack", 7)
        if k.get("rucksack"):
            if r:
                L("17:9-14|18-24:8-15", k["rucksack"])
                L("21-23:9-14", k["rucksack"], 1, mit=True)
                L("18:11-12|21:9-14", k["rucksack"], 3, mit=True)
            else:
                L("16-21:9,14", k["rucksack"], 1)
        # -- Kopf
        l.bei("kopf", 8)
        if not r:
            L("15-16:10-13", ha, 1)
        L("8:9-14|9-14:8-15|15:9-14" + ("" if (k.get("hut") or ("",))[0] == "sturmhaube" else "|11-12:7,16"), ha)
        if not r:
            gesicht(k, l, "v", dy, ha)
        kopf(k, L, sicht, l)
    return l


def ding(k, L, x, y):
    """Was in der Hand hängt."""
    if k.get("tasche"):
        L(f"{y}:{x}-{x + 1}|{y + 1}-{y + 4}:{x - 1}-{x + 2}", k["tasche"])
    if k.get("koffer"):
        L(f"{y}:{x}-{x + 1}|{y + 1}-{y + 5}:{x - 2}-{x + 3}", k["koffer"])


def gesicht(k, l, sicht, dy, ha):
    braue, auge, mund = (k.get("bartfarbe", k["haare"][1]), 1), SCHWARZ, (k["lippen"], 2) if k.get("lippen") else (ha, 1)
    P = lambda x, y, f: l.punkt(x, y + dy, f)
    bart = k.get("bart")
    l.bei("bart", 9)
    L = lambda f: l.lage(f, k.get("bartfarbe", k["haare"][1]), dy=dy)
    if sicht == "v":
        if bart == "voll":
            L("12:8,15|13:8-9,14-15|14:8-15|15:9-14|16:10-13")
        if bart in ("voll", "schnurr", "ziege", "hufeisen"):
            L("13:10-13" + ("|14:10,13|15:10,13" if bart == "hufeisen" else ""))
        if bart == "ziege":
            L("15:11-12|16:11-12")
        if bart == "stoppel":
            for x in range(9, 15):
                P(x, 15, (ha, 1))
            P(8, 14, (ha, 1)), P(15, 14, (ha, 1))
        l.bei("gesicht", 10)
        for x in (9, 10, 13, 14):
            P(x, 11, braue)
        for x in (10, 13):
            P(x, 12, auge)
        for x in (9, 14):
            P(x, 12, WEISS)
        if frau_lid := k.get("frau"):
            P(9, 11, (ha, 2)), P(14, 11, (ha, 2)), P(8, 12, auge), P(15, 12, auge)
            P(9, 12, WEISS), P(14, 12, WEISS)
        if bart != "voll" or True:
            P(11, 14, mund), P(12, 14, mund)
        l.bei("brille", 11)
        if k.get("brille"):
            dunkel = k["brille"] == "sonne"
            for x in (9, 10, 13, 14):
                if dunkel:
                    P(x, 12, SCHWARZ), P(x, 11, ("dunkel", 3 if x in (9, 13) else 1))
            if not dunkel:
                for x in (8, 11, 12, 15):
                    P(x, 12, ("leder", 1))
            P(11, 11, ("gold", 2) if dunkel else ("leder", 1)), P(12, 11, ("gold", 2) if dunkel else ("leder", 1))
    else:
        if bart == "voll":
            L("12:11|13:11-12|14:11-15|15:11-15|16:12-14")
        if bart in ("voll", "schnurr", "ziege", "hufeisen"):
            L("13:14-15" + ("|14-15:13" if bart == "hufeisen" else ""))
        if bart == "ziege":
            L("15:13-14|16:13-14")
        if bart == "stoppel":
            for x in range(11, 15):
                P(x, 15, (ha, 1))
        l.bei("gesicht", 10)
        P(13, 11, braue), P(14, 11, braue), P(14, 12, auge)
        P(14, 14, mund), P(15, 14, mund)
        if k.get("frau"):
            P(13, 12, auge)
        l.bei("brille", 11)
        if k.get("brille"):
            f = SCHWARZ if k["brille"] == "sonne" else ("leder", 1)
            for x in (11, 12, 13) if k["brille"] == "sonne" else (11, 12):
                P(x, 12 if k["brille"] != "sonne" else 11, f)
            if k["brille"] == "sonne":
                P(13, 12, f), P(14, 12, f), P(15, 12, f), P(14, 11, ("dunkel", 3))


def kopf(k, L, sicht, l):
    v = "vsr".index(sicht)
    stil, col = k["haare"]
    hut = k.get("hut")
    l.bei("haar", 12)
    if HAARE[stil][v]:
        form = list(abschnitte(HAARE[stil][v]))
        if hut and hut[0] not in ("stirnband", "kopfhoerer"):     # unter dem Hut schaut nur der Rand heraus
            form = [(x, y) for x, y in form if y >= 9]
        L(form, col)
        s = set(form)
        if stil in LOCKIG:
            L([(x, y) for x, y in form if (x, y % 6) in ((7, 1), (9, 5), (10, 2), (12, 0), (13, 4), (6, 4), (15, 2))], col, 3, mit=True)
        else:
            oben = min(y for _, y in form)
            L([(x, y) for x, y in form if y == oben + 2 and 9 <= x <= 13 and x != 11 and (x, y - 1) in s], col, 3, mit=True)
        if k.get("straehne") and sicht != "r":
            L([(x, y) for x, y in form if x in ((15, 16) if sicht == "v" else (9, 10)) and y > 7], k["straehne"])
    l.bei("hut", 13)
    if hut:
        for f, form in HUETE[hut[0]][v]:
            L(form, hut[1 + min(f, len(hut) - 2)])
        if hut[0] == "schirmmuetze" and sicht != "r":
            L("6-7:11-12" if sicht == "v" else "6-7:14-15", "gold", 3)
    l.bei("ohr", 14)
    if k.get("ohrring") and sicht != "r":
        L("13:7,16" if sicht == "v" else "13:10", "gold", 3)


def kleid(k, l, L, sicht, rumpf, typ, ober, inne, hose, ha, dy, rock, schritt):
    """Oberteil je Typ. ober: Hauptfarbe, inne: Hemd darunter oder Zweitfarbe."""
    v, s, r = sicht == "v", sicht == "s", sicht == "r"
    dritt = k["ober"][3] if len(k["ober"]) > 3 else None
    l.bei("oben", 3)
    if typ in ("tank", "kleid", "top"):
        L(rumpf, ober)
        if v:
            L("16:8,11-12,15|17:11-12" if typ != "top" else "16:8-15", ha, 2)
        elif s:
            L("16:12-13", ha, 2)
    else:
        L(rumpf, ober)
    if typ == "raglan":
        if v or r:
            L("16:8-9,14-15|17:8,15", k["aermelfarbe"])
            L("16:10-13", k["aermelfarbe"], 2)
        else:
            L("16:9-13|17:9-10", k["aermelfarbe"])
    elif typ in ("jacke", "sakko", "trench"):
        if v:
            L("16-24:11-12|16-18:10-13" if typ != "trench" else "16-20:11-12|16-17:10-13", inne, 2)
            L("17-19:9|18-20:10|19-21:10" if typ != "jacke" else "16-17:9", ober, 3, nur=(ober, inne))
            L("17-19:14|18-20:13|19-21:13" if typ != "jacke" else "16-17:14", ober, 1, nur=(ober, inne))
            if dritt:
                L("17-22:11-12" if typ == "sakko" else "24:8-15", dritt, 2)
        elif s:
            L("16-24:14" if typ != "trench" else "16-20:14", inne, 2, nur=(ober,))
            L("16:12-13", inne, 2)
        elif typ == "jacke" and dritt:
            L("24:8-15", dritt)
    elif typ == "streifen":                                     # Trainingsjacke mit Bruststreifen
        L("19:8-15|18:8-15" if not s else "18-19:9-14", inne, 2, nur=(ober,))
        if v:
            L("16:10-13", inne, 2), L("20-24:12|17:12", ober, 1, nur=(ober,))
    elif typ == "ringel":
        L("17:7-16|19:7-16|21:7-16|23:7-16", inne, nur=(ober,))
    elif typ == "karo":
        L("17-24:9,12,15|18:7-16|21:7-16|24:7-16", inne, 1, nur=(ober,))
    elif typ == "hemd":
        if v:
            L("16:9-10,13-14|17:10,13", inne if inne != ober else ober, 3), L("16:11-12|17:11-12", ha if not dritt else inne, 1 if not dritt else 2)
            L("18-24:12", ober, 1, nur=(ober,))
            if dritt:
                L("17-22:11-12", dritt, 2)
        elif s:
            L("16:11-13", inne if inne != ober else ober, 3)
    elif typ == "muster":                                       # Freizeithemd
        px = [(x, y) for x in range(7, 17) for y in range(17, 25) if (x * 2 + y * 3) % 7 in (0,)]
        L(px, inne, 2, nur=(ober,)), L([(x + 1, y) for x, y in px], dritt or inne, 2, nur=(ober,))
        if v:
            L("16:9-10,13-14|17:10,13", ober, 3), L("16-17:11-12", ha, 1)
    elif typ == "latz":
        if v:
            L("19-24:8-15|18:9-14|16-17:9,14", inne), L("20:10-13", inne, 3, mit=True)
        elif s:
            L("20-24:9-14|18-19:13-14|16-19:11", inne)
        else:
            L("21-24:8-15|19-20:10-13|16-18:9,14", inne)
    elif typ == "hoodie":
        if v:
            L("16:8-15|17:9-14", ober, 1), L("18-19:10,13", "weiss", 2), L("22:9-14|23:8-15", ober, 1, nur=(ober,))
        else:
            L("16:8-15|17:9-14" if r else "16:8-12|17:8-10", ober, 1)
    elif typ == "weste":
        L("17-23:8-15" if not s else "17-23:9-14", inne)
        if v:
            L("16:10-13", ober, 1), L("20-22:9-10,13-14", inne, 1, mit=True), L("17-23:12", inne, 1, mit=True)
    elif typ == "schaerpe" and not s:
        L("16-24:11-12|16-18:10-13", inne, 2) if v else None
        f = [(x, 16 + j) for j in range(9) for x in ((14 - j, 15 - j) if v else (8 + j, 9 + j))]
        L(f, dritt, 2, nur=(ober, inne))
    elif typ == "schaerpe":
        L("17-18:13-14|19-20:11-12|21-22:9-10", dritt, 2, nur=(ober,))
    # Bund und Gürtel
    if rock:
        l.bei("unten" if k.get("rockfarbe") else "oben", 4)
        vor, zur = schritt
        if s:
            n = rock - 24
            px = [(x, 24 + j) for j in range(n + 1) for x in range(round(9 + min(0, zur) * .55 * j / n - (typ != "trench") * j / n), round(14 + max(0, vor - 1) * .5 * j / n + j / n) + 1)]
        else:
            w = k.get("schwung", 1)
            px = [(x, 24 + j) for j in range(rock - 23) for x in range(8 - round(w * j / (rock - 24)), 16 + round(w * j / (rock - 24)))]
        L(px, k.get("rockfarbe", ober))
        if not s:
            L(f"26-{rock}:10,13" if typ != "trench" else f"25-{rock}:12", k.get("rockfarbe", ober), 1, mit=True)
        if k.get("punkte"):
            L([(x, y) for x, y in list(px) + [(x, y) for x in range(8, 16) for y in range(17, 24)] if x % 3 == 0 and y % 3 == (x // 3 % 2)], "weiss", 2, nur=(k.get("rockfarbe", ober), ober))
    elif typ not in ("hoodie", "latz", "muster") and not k.get("ohneguertel"):
        L("24:7-16" if not s else "24:9-14", hose, 1)
    l.bei("extra", 5)
    if k.get("guertel"):
        L("23:8-15" if not s else "23:9-14", k["guertel"], 2)
        if v:
            L("23:11-12", "gold", 3)
    if k.get("kette") and v:
        L("17:10,13|18:11-12", k["kette"], 3)
    if k.get("abzeichen") and v:
        L("18:14", "gold", 3), L("16:8,15", k["abzeichen"], 2)
    if k.get("schulterstueck") and not s:
        L("16:8-9,14-15", "gold", 2)
    if k.get("kamera") and v:
        L("16-19:10,13", "braun", 1), L("20-21:10-13", "dunkel"), L("20:12", "silber", 3)


LIEG_SCHATTEN = "35:3-23|36:4-23|37:6-22"


def bogen(k):
    aus = Image.new("RGBA", (B * 9, H * 4))
    for z, richtung in enumerate(ZEILEN):
        sicht = {"unten": "v", "oben": "r"}.get(richtung, "s")
        for sp in range(9):
            pose = "gehen" if sp < 6 else ("stehen", "zielen", "liegen")[sp - 6]
            if pose == "liegen":
                aus.paste(liegend(k, richtung in ("links", "oben")), (sp * B, z * H))
                continue
            l = sprite(k, sicht, pose, sp if sp < 6 else 0)
            if richtung == "links":
                l.umbau(lambda a: a[:, ::-1])
            aus.paste(l.fertig(), (sp * B, z * H))
    return aus


# Stehende und Laufende bekommen ihren Schatten von der Bühne, Liegende bringen ihn mit
def liegend(k, links):
    """Auf dem Rücken, Beine angezogen: Vorderansicht um 90 Grad gedreht, zwei Rumpfzeilen kürzer."""
    if k.get("hut", ("",))[0] not in ("", "sturmhaube", "stahlhelm", "bandana", "stirnband", "kopfhoerer"):
        k = {**k, "hut": None}                                 # der Hut ist beim Sturz weg, sonst passen die Beine nicht ins Bild
    l = sprite(k, "v", "liegen")
    l.umbau(lambda a: np.delete(a, (19, 21, 22), axis=0))
    l.umbau(lambda a: np.rot90(a, 1))                          # Kopf nach links
    if not links:
        l.umbau(lambda a: a[:, ::-1])
    ys, xs = np.nonzero(l.teil)
    neu = Leinwand(B, H)
    x0 = min(xs) - (B - (max(xs) - min(xs) + 1)) // 2 if max(xs) - min(xs) < 22 else (min(xs) - 1 if links else max(xs) - 22)
    y0 = max(ys) - 35
    for y, x in zip(ys, xs):
        if 1 <= x - x0 < B - 1 and 0 <= y - y0 < H:
            neu.teil[y - y0, x - x0], neu.mat[y - y0, x - x0], neu.stufe[y - y0, x - x0] = l.teil[y, x], l.mat[y, x], l.stufe[y, x]
    for (x, y), f in l.fest.items():
        neu.punkt(x - x0, y - y0, f)
    return neu.fertig(schatten=LIEG_SCHATTEN)


# ---------------------------------------------------------------- Portraits (64x64), Kopf leicht nach links gedreht

class Portrait(Leinwand):
    def __init__(self):
        super().__init__(64, 64)

    def _maske(self, zeichne):
        m = Image.new("1", (64, 64))
        zeichne(ImageDraw.Draw(m))
        ys, xs = np.nonzero(np.array(m))
        return list(zip(xs.tolist(), ys.tolist()))

    def viel(self, ecken, mat, stufe=2, innen=None, **a):
        px = self._maske(lambda d: d.polygon(ecken, fill=1))
        self.lage([q for q in px if q in innen] if innen else px, mat, stufe, **a)

    def oval(self, x0, y0, x1, y1, mat, stufe=2, **a):
        self.lage(self._maske(lambda d: d.ellipse((x0, y0, x1, y1), fill=1)), mat, stufe, **a)

    def zug(self, punkte, mat, stufe=1, w=1, **a):
        self.lage(self._maske(lambda d: d.line(punkte, fill=1, width=w)), mat, stufe, **a)

    def stempel(self, x, y, zeilen, farben):
        for j, z in enumerate(zeilen):
            for i, c in enumerate(z):
                if c in farben:
                    self.punkt(x + i, y + j, farben[c])


def hintergrund(art):
    """Flächige Kulissen in Abendfarben."""
    c = lambda n: rampe(n)[0]
    b = Image.new("RGB", (64, 64), c("ziegel.4"))
    d = ImageDraw.Draw(b)
    if art == "palmen":
        for y, n in ((0, "ziegel.3"), (18, "ziegel.4"), (34, "erde.4"), (46, "erde.3")):
            d.rectangle((0, y, 63, 63), fill=c(n))
        d.ellipse((3, 24, 21, 42), fill=c("licht.0"))
        d.rectangle((0, 50, 63, 63), fill=c("stoff.6"))
        for x, y in ((6, 14), (57, 9)):
            d.line((x, y, x + 1, 52), fill=c("ziegel.0"), width=2)
            for dx, dy in ((-7, 3), (-6, -2), (-2, -5), (4, -4), (7, 0), (6, 5), (-4, 6)):
                d.line((x, y, x + dx, y + dy), fill=c("ziegel.0"), width=2)
    elif art == "jalousie":
        d.rectangle((0, 0, 63, 63), fill=c("schindel.4"))
        for y in range(2, 64, 6):
            d.rectangle((0, y, 63, y + 2), fill=c("erde.2"))
            d.rectangle((0, y, 26, y + 1), fill=c("erde.3"))
        d.line((12, 0, 12, 63), fill=c("holz.0"))
        d.line((52, 0, 52, 63), fill=c("holz.0"))
    elif art == "ziegel":
        d.rectangle((0, 0, 63, 63), fill=c("ziegel.1"))
        for y in range(0, 64, 5):
            d.line((0, y, 63, y), fill=c("ziegel.0"))
            for x in range((y // 5 % 2) * 5, 64, 10):
                d.line((x, y, x, y + 5), fill=c("ziegel.0"))
                if (x * 7 + y * 3) % 11 < 4:
                    d.rectangle((x + 1, y + 1, x + 9, y + 4), fill=c("ziegel.2"))
    elif art == "hafen":
        for y, n in ((0, "wand.4"), (22, "wasser.4"), (38, "wasser.3"), (44, "wasser.2")):
            d.rectangle((0, y, 63, 63), fill=c(n))
        for y in range(40, 64, 4):
            d.line(((y * 5) % 20, y, (y * 5) % 20 + 8, y), fill=c("wasser.4"))
        d.line((55, 6, 55, 40), fill=c("stoff.3"), width=2)
        d.line((38, 8, 62, 8), fill=c("stoff.3"), width=2)
        d.line((55, 2, 40, 8), fill=c("stoff.3"))
        d.line((55, 2, 62, 8), fill=c("stoff.3"))
        d.line((42, 8, 42, 18), fill=c("stoff.3"))
    elif art == "neon":
        d.rectangle((0, 0, 63, 63), fill=c("umriss.1"))
        for x in range(0, 64, 9):
            d.line((x, 0, x, 63), fill=c("umriss.0"))
        d.rectangle((3, 5, 22, 17), outline=c("licht.4"))
        d.line((7, 11, 18, 11), fill=c("licht.5"))
        d.rectangle((48, 20, 60, 40), outline=c("licht.5"))
        d.line((54, 24, 54, 36), fill=c("licht.3"), width=2)
    elif art == "stadt":
        for y, n in ((0, "stoff.4"), (16, "stoff.12"), (30, "stoff.8"), (42, "ziegel.4")):
            d.rectangle((0, y, 63, 63), fill=c(n))
        for x, y, w in ((0, 26, 9), (9, 34, 8), (17, 22, 7), (42, 30, 8), (50, 18, 8), (58, 28, 6)):
            d.rectangle((x, y, x + w - 1, 63), fill=c("stoff.3"))
            for yy in range(y + 3, 60, 5):
                for xx in range(x + 2, x + w - 1, 3):
                    if (xx * 5 + yy * 3) % 7 < 3:
                        d.point((xx, yy), fill=c("licht.1"))
    elif art == "gruen":
        d.rectangle((0, 0, 63, 63), fill=c("gras.3"))
        for i in range(60):
            x, y = (i * 23) % 64, (i * 37) % 64
            d.ellipse((x - 4, y - 3, x + 3, y + 3), fill=c("laub.2" if i % 3 else "laub.1"))
            d.line((x - 2, y - 2, x, y - 2), fill=c("laub.3"))
    return b.convert("RGBA")


# Gesichtsformen als Verschiebung der Ecken von GESICHT: -, rund, lang und schmal, kantig, spitz
FORMEN = [None,
          [(0, 0), (0, 0), (0, 0), (-1, 1), (-1, 2), (-2, 2), (-2, 0), (-1, -1), (1, -1), (2, 0), (2, 1), (0, 0), (0, 0), (0, 0), (0, 0)],
          [(0, 0), (0, 0), (1, 0), (1, 0), (1, 1), (1, 2), (0, 3), (0, 3), (0, 3), (-2, 3), (-2, 1), (-1, 0), (0, 0), (0, 0), (0, 0)],
          [(0, 0), (0, 0), (0, 0), (0, 0), (0, 1), (-1, 2), (-2, 2), (-1, 2), (2, 2), (3, 1), (1, 3), (0, 1), (0, 0), (0, 0), (0, 0)],
          [(0, 0), (0, 0), (0, 0), (0, 0), (1, 0), (2, 0), (2, 1), (0, 2), (-2, 2), (-4, 0), (-2, 0), (0, 0), (0, 0), (0, 0), (0, 0)]]
GESICHT = [(23, 15), (20, 21), (20, 28), (19, 32), (20, 38), (22, 43), (25, 47), (29, 49), (33, 49), (38, 45), (42, 39), (43, 32), (44, 22), (40, 15), (32, 12)]


def portrait_malen(k, mitschrift=None):
    p = Portrait()
    p.mitschrift = mitschrift
    ha, frau = f"haut{k['haut']}", k.get("frau")
    haar = k["haare"][1]
    hut = k.get("hut")
    alt, zorn, mundw = k.get("alt", 0), k.get("zorn", 0), k.get("mund", 0)
    p.bei("haar", 1)
    p_haar(p, k, "hinten")
    p.bei("kopf", 2)
    # Hals und Schultern
    hw = 0 if frau else 2
    p.viel([(27 - hw, 42), (40 + hw, 38), (41 + hw, 56), (25 - hw, 56)], ha, 2)
    p.viel([(27 - hw, 46), (33, 51), (41 + hw, 41), (41 + hw, 56), (33, 55)], ha, 1, mit=True)
    p.bei("oben", 3)
    p_kleid(p, k, ha)
    p.bei("haar", 6)
    if haar and k["haare"][0] in ("lang", "glatt", "dauerwelle", "zoepfe", "seitenzopf"):
        p_haar(p, k, "schulter")
    # Kopf
    kante = k.get("kiefer", 0 if frau else 1)
    p.bei("kopf", 7)
    g = [(x + (kante if x > 36 and y > 36 else 0) - (kante if x < 26 and 40 < y < 48 else 0), y + (1 if y > 46 and not frau else 0)) for x, y in GESICHT]
    form = k.get("form", 0)
    if form:
        g = [(x + dx, y + dy) for (x, y), (dx, dy) in zip(g, FORMEN[form])]
    p.viel(g, ha, 2)
    innen = set(p._maske(lambda d: d.polygon(g, fill=1))) if form else None
    p.viel([(37, 13), (44, 21), (43 + kante, 33), (42 + kante, 40), (38, 46), (33, 50), (30, 49), (35, 44), (37, 38), (37, 30), (39, 24)], ha, 1, mit=True, innen=innen)
    p.viel([(22, 34), (26, 34), (26, 37), (23, 38)], ha, 3, mit=True, innen=innen)
    p.lage("20-23:24-31|24:25-28", ha, 3, mit=True)
    p.oval(43, 28, 48, 37, ha, 2)
    p.lage("30-34:45-46|31:44", ha, 1, mit=True)
    # Nase: normal, breit, klein, lang
    p.bei("nase", 8)
    na = k.get("nase", 0)
    if na < 2:
        p.lage("27-34:29|28-33:30|35:29-30|36:24-30", ha, 1)
        p.lage("26-34:27-28|34-35:25-28", ha, 3, mit=True)
        p.lage("37:26,29", ha, 0, mit=True)
        if na:
            p.lage("33-36:23-24", ha, 2, mit=True), p.lage("36:31", ha, 1, mit=True)
    elif na == 2:
        p.lage("28-32:29|33-34:29|35:26-29", ha, 1), p.lage("29-33:28|33-34:26-28", ha, 3, mit=True), p.lage("36:27,29", ha, 0, mit=True)
    else:
        p.lage("26-36:29|29-35:30|37:25-30", ha, 1), p.lage("26-29:27-28|30-35:26-28|33-36:24-26", ha, 3, mit=True), p.lage("38:26,29", ha, 0, mit=True)
    # Augenhöhlen, Falten
    p.bei("falten", 9)
    p.lage("27:22-25,33-39|28:21,32", ha, 1)
    if alt:
        p.lage("33:23-24,34-36|39:22|40:22|38:33|39:34|40:35|41:35|19:26-34", ha, 1, mit=True)
    if alt > 1:
        p.lage("22:25-35|45:26|46:27|34:34-35", ha, 1, mit=True)
    p.bei("bart", 10)
    p_bart(p, k, ha)
    p.bei("augen", 11)
    ab = k.get("augen", 0)
    # Augen
    iris = (k.get("iris", "braun"), 2)
    f = {"d": SCHWARZ, "w": WEISS, "i": iris, "l": (ha, 1), "s": (k["lidschatten"], 2) if k.get("lidschatten") else (ha, 1)}
    if frau:
        p.stempel(31, 28, [" sssss  ", "ddddddd ", "dwwddiwd", "  wdiw  ", "  llll  "], f)
        p.stempel(21, 28, [" sss ", "ddddd", "dwddi", " wdi ", "  ll "], f)
    else:
        p.stempel(31, 28, ["        ", " dddddd ", " wwddiw ", "  llll  "], f)
        p.stempel(21, 28, ["     ", " dddd", " wddi", "  lll"], f)
    if ab == 1:                                                # schmal: Oberlid hängt tiefer
        p.stempel(31, 29, ["lllllll "], f), p.stempel(21, 29, ["lllll"], f), p.stempel(31, 30, [" dddidd "], f), p.stempel(21, 30, [" ddid"], f)
    elif ab == 2:                                              # müde: Tränensäcke
        p.stempel(31, 32, ["  llll  ", " l    l "], f), p.stempel(21, 32, ["  ll ", " l  l"], f)
    # Brauen
    p.bei("brauen", 12)
    br = k.get("brauenfarbe", k.get("bartfarbe", haar if k["haare"][0] != "glatze" else "schwarz"))
    w = 1 if frau else 2
    for j in range(w):
        p.zug([(31, 26 - j + zorn), (34, 25 - j), (39, 26 - j - (zorn > 1))], br, 1)
        p.zug([(26, 26 - j + zorn), (24, 25 - j), (21, 26 - j - (zorn > 1))], br, 1)
    # Mund: normal, voll und breit, schmal
    p.bei("mund", 13)
    mf = k.get("mundform", 0)
    lip = k.get("lippen")
    lm, ls = (lip, 2) if lip else (ha, 1)
    if mf:
        mitte = {1: "43:24-34", 2: "43:26-31"}[mf]
        if lip or mf == 1:
            o, u = {1: ("41:26-28,30-32|42:24-34", "44:25-33|45:27-31"), 2: ("42:27-30", "44:27-30")}[mf]
            farbe = (lip, 1, 2, 3) if lip else (ha, 1, 1, 3)
            if k.get("bart") != "voll":
                p.lage(o, farbe[0], farbe[1]), p.lage(u, farbe[0], farbe[2])
                p.lage("44:27-29", farbe[0], farbe[3], mit=True)
        elif k.get("bart") != "voll":
            p.lage("44:27-30", ha, 3), p.lage("46:27-30", ha, 1)
        p.lage(mitte, ha, 0)
    elif lip:
        p.lage("41:26-28,30-32|42:25-33|44:26-32|45:28-30", lip, 2), p.lage("44:27-29", lip, 3, mit=True), p.lage("41:26-28", lip, 1, mit=True)
    elif k.get("bart") not in ("voll", "sturm"):
        p.lage("44:26-31", ha, 3 if k["haut"] != 1 else 1), p.lage("46:27-31", ha, 1)
    if k.get("bart") != "sturm" and not mf:
        p.lage("43:25-33", ha, 0)
        if mundw > 0:
            p.lage("43:33|42:34", ha, 0), p.lage("41:35|42:35", ha, 1)
        elif mundw < 0:
            p.lage("44:24,34", ha, 0)
    p.bei("haar", 14)
    p_haar(p, k, "vorn")
    p.bei("ohr", 15)
    if k.get("ohrring") == "ring":
        p.oval(43, 37, 49, 44, "gold", 2), p.oval(44, 38, 48, 43, ha, 1)
        p.lage("38-41:43", "gold", 3)
    elif k.get("ohrring"):
        p.lage("37-38:45-46", "gold", 3)
    p.bei("brille", 16)
    if k.get("brille"):
        sonne = k["brille"] == "sonne"
        rand = "gold" if sonne or k["brille"] == "gold" else "schwarz"
        for x0, x1 in ((20, 27), (30, 40)):
            p.lage(f"27:{x0}-{x1}|28-32:{x0}-{x1}|33:{x0 + 1}-{x1 - 1}|34:{x0 + 2}-{x1 - 2}" if sonne else f"27:{x0}-{x1}|33:{x0}-{x1}|28-32:{x0},{x1}", rand, 2)
            if sonne:
                p.lage(f"28-32:{x0 + 1}-{x1 - 1}|33:{x0 + 2}-{x1 - 2}", "glas", 2)
                p.lage(f"28:{x0 + 1}-{x0 + 4}|29:{x0 + 1}-{x0 + 3}|30:{x0 + 1}-{x0 + 2}", "glas", 3)
                p.fest = {q: c for q, c in p.fest.items() if not (x0 <= q[0] <= x1 and 27 <= q[1] <= 34)}
        p.lage("28:28-29|28:41-44", rand, 2)
    if k.get("narbe"):
        p.lage("34:23|35:23|36:24|37:24|38:25", ha, 3)
    p.bei("hut", 17)
    if hut:
        p_hut(p, k, ha)
    return p


def portrait(k):
    p = portrait_malen(k)
    bild = hintergrund(k.get("ort", "palmen"))
    bild.alpha_composite(p.fertig())
    return bild


def p_bart(p, k, ha):
    b, c = k.get("bart"), k.get("bartfarbe", k["haare"][1])
    if b == "stoppel":
        p.lage([(x, y) for x, y in p._maske(lambda d: d.polygon([(21, 39), (25, 40), (33, 39), (42, 34), (42, 40), (38, 46), (33, 50), (28, 49), (23, 45)], fill=1)) if (x + y) % 2 == 0], ha, 1)
    if b == "voll":
        p.viel([(20, 35), (23, 39), (34, 38), (40, 34), (43, 26), (45, 34), (44, 42), (40, 49), (34, 54), (27, 54), (22, 48), (20, 41)], c, 2)
        p.viel([(40, 34), (43, 27), (45, 34), (44, 42), (40, 49), (34, 54), (36, 46), (39, 41)], c, 1, mit=True)
        for x in (24, 28, 32, 37):
            p.zug([(x, 46), (x + 1, 51)], c, 3 if x < 30 else 0, mit=True)
        p.lage("42-44:26-32", ha, 1)
    if b in ("schnurr", "voll", "ziege", "hufeisen"):
        p.lage("39:25-33|40:23-35|41:22-25,33-36", c, 2), p.lage("39:25-28|40:24-25", c, 3, mit=True)
    if b == "hufeisen":
        p.lage("41-47:22-23,35-36", c, 2)
    if b == "ziege":
        p.lage("46:27-32|47-49:26-33|50:27-32|51:28-31", c, 2), p.lage("47-49:27-28", c, 3, mit=True)


def straehnen(p, zuege, c):
    for i, z in enumerate(zuege):
        p.zug(z, c, 3 if i % 2 == 0 else 1, mit=True)


def p_locken(p, form, c, dichte=5):
    """Krause Fläche aus kleinen Bögen."""
    p.lage(form, c, 2)
    s = set(form)
    for x, y in form:
        q = (x + (y // dichte) * 3) % dichte, y % dichte
        if q in ((1, 0), (2, 0), (0, 1)):
            p.lage([(x, y)], c, 3 if x < 36 else 1, mit=True)
        elif q in ((3, 3), (2, 4), (3, 4)):
            p.lage([(x, y)], c, 1 if x < 36 else 0, mit=True)


def p_haar(p, k, ebene):
    stil, c = k["haare"]
    hut = k.get("hut") and k["hut"][0] not in ("stirnband", "kopfhoerer")
    ob = 17 if hut else 0                                      # unter dem Hut nur der Rand

    def V(ecken, st=2, **a):
        form = [(x, y) for x, y in p._maske(lambda d: d.polygon(ecken, fill=1)) if y >= ob]
        p.lage(form, c, st, **a)
    if ebene == "hinten":
        if stil == "afro":
            p_locken(p, p._maske(lambda d: (d.ellipse((9, 1, 57, 44), fill=1))), c)
        elif stil == "dauerwelle":
            p_locken(p, p._maske(lambda d: (d.ellipse((12, 5, 54, 42), fill=1), d.ellipse((9, 26, 28, 55), fill=1), d.ellipse((38, 26, 58, 56), fill=1))), c, 6)
        elif stil in ("lang", "glatt"):
            V([(20, 14), (15, 30), (12, 46), (13, 60), (22, 63), (46, 63), (54, 58), (53, 42), (49, 24), (44, 12)], 1)
        elif stil == "bob":
            V([(18, 14), (15, 28), (15, 42), (20, 46), (46, 46), (51, 42), (50, 24), (45, 12)], 1)
        elif stil == "wellen":
            V([(18, 16), (13, 32), (10, 48), (18, 53), (48, 53), (58, 48), (54, 32), (48, 14)], 1)
        elif stil == "vokuhila":
            V([(40, 20), (49, 28), (51, 44), (54, 55), (46, 58), (40, 52)], 1), V([(24, 40), (20, 52), (24, 56), (30, 50)], 1)
        elif stil == "zopf":
            V([(44, 18), (53, 22), (57, 34), (55, 48), (50, 56), (50, 42), (46, 30)], 2), p.zug([(52, 26), (54, 38), (52, 50)], c, 3)
        elif stil == "seitenzopf":
            V([(43, 10), (53, 9), (60, 18), (61, 32), (57, 45), (52, 40), (50, 26)], 2), straehnen(p, [[(50, 13), (56, 22), (57, 38)], [(54, 14), (59, 26), (58, 36)]], c)
        elif stil == "dutt":
            p.oval(33, 0, 50, 14, c, 2), straehnen(p, [[(36, 5), (41, 2), (46, 5)], [(37, 9), (43, 7), (48, 9)]], c)
        return
    if ebene == "schulter":
        if stil in ("lang", "glatt"):
            V([(46, 32), (52, 40), (55, 54), (50, 61), (44, 58), (45, 46)], 2), V([(19, 34), (14, 44), (12, 56), (17, 61), (23, 54), (22, 44)], 2)
            straehnen(p, [[(17, 42), (15, 56)], [(19, 44), (19, 57)], [(48, 40), (51, 56)], [(46, 44), (47, 57)]], c)
        elif stil == "dauerwelle":
            p_locken(p, p._maske(lambda d: (d.ellipse((10, 34, 24, 57), fill=1), d.ellipse((44, 34, 58, 57), fill=1))), c, 6)
        elif stil == "zoepfe":
            for x0, d in ((20, -1), (46, 1)):
                for j in range(5):
                    p.oval(x0 - 3 + (j * d) // 2, 38 + j * 5, x0 + 2 + (j * d) // 2, 43 + j * 5, c, 2), p.lage(f"{39 + j * 5}:{x0 - 1 + (j * d) // 2}", c, 3)
        return
    # vorn
    if stil == "glatze":
        p.lage("14-16:27-30|15:25-31", f"haut{k['haut']}", 3)
        return
    if stil == "kranz":
        V([(41, 20), (46, 22), (48, 30), (44, 31), (42, 28)]), V([(20, 22), (22, 21), (21, 30), (19, 29)])
        return
    if stil in ("kurz", "zoepfe"):
        V([(21, 24), (20, 16), (25, 9), (34, 7), (42, 10), (46, 18), (46, 28), (43, 29), (42, 20), (37, 16), (28, 17), (23, 18)])
        straehnen(p, [[(24, 14), (30, 10), (36, 10)], [(40, 12), (44, 20), (44, 27)], [(23, 17), (28, 14)]], c)
    elif stil == "locken":
        p_locken(p, [q for q in p._maske(lambda d: d.polygon([(20, 25), (17, 18), (20, 9), (28, 4), (38, 4), (46, 9), (50, 18), (49, 28), (44, 30), (42, 20), (36, 16), (28, 17), (23, 18)], fill=1)) if q[1] >= ob], c)
    elif stil == "flattop":
        V([(20, 26), (18, 10), (21, 7), (45, 6), (48, 9), (46, 28), (43, 29), (42, 19), (36, 15), (28, 16), (23, 18)])
        V([(41, 7), (47, 9), (46, 28), (43, 29), (42, 18)], 1, mit=True), straehnen(p, [[(21, 9), (30, 8), (40, 8)], [(24, 11), (24, 15)], [(30, 11), (30, 14)]], c)
    elif stil == "irokese":
        V([(26, 15), (22, 6), (26, 0), (36, 0), (46, 4), (52, 14), (54, 28), (49, 26), (44, 16), (36, 13)])
        straehnen(p, [[(25, 5), (29, 12)], [(30, 2), (33, 11)], [(36, 2), (37, 12)], [(41, 4), (41, 12)], [(47, 9), (45, 15)], [(51, 15), (47, 18)]], c)
        p.lage([(x, y) for x, y in p._maske(lambda d: d.polygon([(41, 18), (45, 19), (47, 28), (44, 28)], fill=1)) if (x + y) % 2], c, 1)
    elif stil == "wellen":
        V([(16, 46), (20, 36), (14, 32), (13, 22), (18, 11), (28, 5), (39, 5), (49, 11), (55, 24), (53, 34), (50, 36), (55, 47), (47, 48), (45, 32), (45, 26), (40, 20), (34, 13), (28, 20), (22, 27), (21, 36), (22, 45)])
        straehnen(p, [[(31, 9), (24, 14), (18, 24), (16, 30)], [(33, 12), (27, 18), (21, 25)], [(36, 8), (44, 14), (50, 24), (51, 31)], [(37, 12), (43, 19), (48, 28)], [(19, 37), (17, 44)], [(48, 37), (52, 45)]], c)
    elif stil == "afro":
        p_locken(p, p._maske(lambda d: d.polygon([(19, 28), (13, 24), (13, 12), (22, 4), (36, 2), (50, 8), (54, 22), (50, 32), (45, 30), (42, 20), (35, 15), (27, 16), (22, 19)], fill=1)), c)
    elif stil == "seite":
        V([(20, 27), (17, 18), (21, 9), (32, 5), (43, 7), (49, 16), (49, 30), (45, 35), (44, 28), (42, 20), (34, 18), (27, 21), (23, 19)])
        straehnen(p, [[(20, 16), (27, 10), (38, 9)], [(23, 17), (32, 14), (42, 16), (46, 26)], [(25, 13), (34, 11), (44, 14)], [(46, 18), (47, 30)]], c)
    elif stil == "tolle":
        V([(20, 24), (18, 13), (20, 5), (28, 1), (38, 2), (45, 8), (48, 18), (47, 33), (44, 33), (42, 20), (36, 16), (28, 16), (23, 17)])
        straehnen(p, [[(20, 11), (24, 5), (32, 4)], [(21, 14), (27, 9), (37, 9), (43, 14)], [(23, 12), (29, 6), (38, 6)], [(45, 16), (46, 30)]], c)
    elif stil == "vokuhila":
        V([(20, 26), (18, 16), (23, 8), (34, 5), (44, 9), (49, 18), (50, 34), (46, 38), (44, 28), (42, 20), (37, 19), (33, 21), (29, 18), (26, 21), (23, 19)])
        straehnen(p, [[(22, 14), (28, 9), (36, 8)], [(40, 11), (45, 20), (47, 34)], [(26, 15), (32, 12), (39, 14)]], c)
    elif stil == "dutt":
        V([(20, 25), (20, 15), (26, 9), (36, 7), (44, 11), (47, 20), (46, 29), (43, 29), (42, 20), (34, 17), (27, 18), (23, 21)])
        straehnen(p, [[(23, 17), (30, 12), (38, 9)], [(26, 16), (34, 13), (41, 12)], [(42, 18), (45, 24)]], c)
    elif stil in ("lang", "bob", "glatt", "zopf", "seitenzopf"):
        if stil == "bob":
            V([(18, 40), (15, 28), (18, 13), (26, 6), (38, 5), (47, 12), (51, 26), (51, 41), (45, 44), (45, 30), (42, 20), (36, 22), (28, 21), (23, 23), (22, 34), (22, 43)])
        elif stil == "lang":
            V([(17, 46), (14, 32), (17, 14), (26, 5), (38, 4), (48, 11), (53, 28), (52, 46), (46, 46), (45, 30), (42, 21), (35, 14), (27, 18), (22, 25), (21, 36), (21, 44)])
        elif stil == "glatt":
            V([(18, 46), (17, 30), (19, 14), (27, 6), (38, 6), (47, 13), (50, 28), (50, 48), (46, 48), (45, 30), (42, 20), (34, 12), (26, 18), (22, 26), (21, 46)])
        else:
            V([(20, 27), (19, 16), (25, 8), (36, 6), (45, 12), (47, 22), (45, 30), (43, 28), (42, 20), (35, 15), (27, 18), (22, 21)])
        lang = stil in ("lang", "bob", "glatt")
        straehnen(p, [[(20, 18), (26, 10), (34, 7)], [(36, 9), (43, 16), (46, 26)] + ([(48, 42)] if lang else []), [(24, 14), (32, 9)], [(40, 8), (47, 18)] + ([(50, 40)] if lang else []), *([[(17, 26), (17, 40)], [(19, 28), (19, 42)]] if lang else [])], c)
    elif stil == "dauerwelle":
        p_locken(p, p._maske(lambda d: d.polygon([(19, 34), (12, 32), (13, 16), (22, 6), (36, 3), (49, 9), (55, 24), (54, 38), (46, 38), (44, 24), (38, 19), (32, 21), (27, 18), (22, 24)], fill=1)), c, 6)
    if k.get("straehne"):
        p.viel([(35, 9), (41, 12), (47, 26), (49, 50), (45, 50), (44, 30), (40, 18)], k["straehne"], 2), p.zug([(38, 11), (44, 22), (46, 46)], k["straehne"], 3)


def p_hut(p, k, ha):
    art, *f = k["hut"]
    a, b = f[0], f[1] if len(f) > 1 else f[0]
    c = f[2] if len(f) > 2 else "schwarz"
    if art in ("fedora", "strohhut", "fischerhut"):
        if art == "fedora":
            p.viel([(20, 17), (21, 5), (26, 2), (32, 5), (39, 1), (45, 5), (47, 17)], a, 2), p.viel([(39, 2), (45, 5), (47, 17), (39, 17)], a, 1, mit=True), p.zug([(23, 6), (22, 13)], a, 3, mit=True)
        elif art == "strohhut":
            p.viel([(20, 17), (21, 6), (26, 3), (40, 3), (45, 6), (47, 17)], a, 2)
            for y in range(4, 13, 2):
                p.zug([(23, y), (44, y)], a, 1 if y % 4 else 3, mit=True)
        else:
            p.viel([(20, 15), (22, 4), (28, 2), (39, 2), (45, 5), (47, 15)], a, 2), p.viel([(40, 3), (45, 5), (47, 15), (40, 15)], a, 1, mit=True), p.zug([(24, 5), (23, 12)], a, 3, mit=True)
        p.lage("13-16:20-47", b, 2), p.lage("13-16:40-47", b, 1, mit=True)
        if art == "fischerhut":
            p.viel([(20, 16), (47, 16), (54, 24), (13, 24)], a, 2), p.viel([(40, 17), (47, 17), (54, 24), (42, 24)], a, 1, mit=True), p.lage("24:14-54", a, 1, mit=True)
        else:
            p.viel([(12, 20), (20, 16), (47, 16), (57, 19), (55, 23), (40, 21), (25, 22), (14, 24)], a, 2), p.zug([(14, 23), (26, 21), (40, 20), (54, 22)], a, 1, mit=True), p.zug([(15, 19), (22, 17), (34, 17)], a, 3, mit=True)
        p.lage("23-25:23-42" if art != "fischerhut" else "25-26:20-43", ha, 1, nur=(ha,), mit=False)
    elif art == "kappe":
        p.viel([(20, 20), (20, 11), (26, 5), (37, 4), (45, 9), (48, 20)], a, 2), p.viel([(39, 5), (45, 9), (48, 20), (41, 20)], a, 1, mit=True)
        p.zug([(32, 5), (30, 19)], a, 1, mit=True), p.zug([(24, 9), (23, 16)], a, 3, mit=True)
        p.viel([(20, 18), (40, 18), (39, 22), (26, 22), (12, 25), (11, 23)], b, 2), p.zug([(13, 23), (22, 19), (36, 19)], b, 3, mit=True), p.lage("23-24:21-38", ha, 1, nur=(ha,))
        p.lage("10-14:25-28", "weiss", 2)
    elif art == "bauhelm":
        p.viel([(18, 19), (20, 9), (27, 3), (38, 3), (46, 9), (49, 19)], a, 2), p.viel([(40, 4), (46, 9), (49, 19), (42, 19)], a, 1, mit=True)
        p.viel([(28, 2), (34, 2), (36, 18), (29, 18)], a, 3, mit=True), p.zug([(36, 3), (37, 18)], a, 1, mit=True)
        p.viel([(14, 21), (18, 18), (49, 18), (52, 21), (36, 22), (22, 23)], a, 2), p.zug([(15, 21), (24, 21), (50, 20)], a, 1, mit=True), p.lage("23-24:23-42", ha, 1, nur=(ha,))
    elif art == "schieber":
        p.viel([(15, 19), (17, 10), (27, 5), (40, 5), (49, 11), (50, 20), (40, 17), (25, 18)], a, 2), p.viel([(41, 6), (49, 11), (50, 20), (43, 17)], a, 1, mit=True)
        for x in range(20, 48, 5):
            p.zug([(x, 6), (x - 1, 17)], a, 1, mit=True)
        p.zug([(19, 11), (30, 8), (44, 9)], a, 3, mit=True), p.viel([(14, 21), (18, 17), (36, 17), (36, 20), (24, 21)], b, 1), p.lage("21-23:21-38", ha, 1, nur=(ha,))
    elif art == "schirmmuetze":
        p.viel([(13, 11), (20, 4), (38, 1), (54, 6), (53, 12), (47, 15), (20, 15)], a, 2), p.viel([(40, 2), (54, 6), (53, 12), (47, 15), (42, 15)], a, 1, mit=True), p.zug([(17, 9), (28, 4), (38, 3)], a, 3, mit=True)
        p.lage("14-18:20-47", b, 2), p.lage("14-18:40-47", b, 1, mit=True), p.lage("17:21-40", "gold", 2)
        p.viel([(18, 19), (42, 19), (38, 23), (22, 24), (15, 24)], c, 2), p.zug([(18, 21), (30, 20)], c, 3, mit=True), p.lage("24-25:22-40", ha, 1, nur=(ha,))
        p.lage("8:28-30|9-12:27-31|13:28-30", "gold", 2), p.lage("9-10:28-29", "gold", 3)
    elif art == "stahlhelm":
        p.viel([(16, 21), (18, 10), (26, 3), (39, 3), (48, 10), (51, 24), (46, 25), (42, 21), (24, 21)], a, 2), p.viel([(40, 4), (48, 10), (51, 24), (46, 25), (43, 20)], a, 1, mit=True)
        p.zug([(21, 10), (27, 6), (33, 5)], a, 3, mit=True), p.zug([(17, 20), (42, 20)], a, 1, mit=True), p.lage("22-24:21-42", ha, 1, nur=(ha,))
        p.zug([(44, 25), (42, 40), (35, 50), (28, 50)], "leder", 1)
    elif art == "bandana":
        p.viel([(20, 23), (20, 12), (27, 6), (38, 6), (45, 12), (47, 23), (40, 19), (27, 19)], a, 2), p.viel([(40, 7), (45, 12), (47, 23), (42, 19)], a, 1, mit=True)
        p.viel([(46, 19), (54, 22), (56, 30), (50, 27)], a, 1), p.viel([(46, 21), (50, 28), (49, 36), (46, 29)], a, 2)
        p.lage("10:26,34,41|13:23,30,38|16:26,34,42|11:26,34|14:30", b, 2)
    elif art == "turban":
        p.oval(26, 0, 48, 13, a, 2), p.viel([(18, 21), (17, 13), (24, 7), (38, 6), (47, 12), (49, 24), (42, 20), (32, 18), (24, 19)], a, 2)
        p.viel([(40, 7), (47, 12), (49, 24), (43, 20)], a, 1, mit=True)
        for z in ([(20, 17), (30, 11), (44, 11)], [(24, 18), (36, 14), (47, 18)], [(28, 7), (36, 3), (45, 6)]):
            p.zug(z, b, 2, 2)
    elif art == "stirnband":
        p.viel([(20, 21), (28, 17), (38, 17), (47, 22), (47, 26), (38, 21), (28, 21), (20, 25)], a, 2), p.zug([(22, 21), (28, 18), (36, 18)], a, 3, mit=True)
    elif art == "sturmhaube":
        alles = p._maske(lambda d: d.polygon([(20, 25), (19, 15), (25, 8), (35, 6), (44, 11), (48, 22), (48, 38), (43, 47), (42, 58), (25, 58), (24, 50), (20, 42), (19, 32)], fill=1))
        frei = set(p._maske(lambda d: d.polygon([(20, 25), (41, 24), (42, 33), (20, 34)], fill=1)))
        p.lage([q for q in alles if q not in frei], a, 2)
        p.lage([q for q in alles if q not in frei and q[0] > 38], a, 1, mit=True)
        p.fest = {q: v for q, v in p.fest.items() if 24 <= q[1] <= 34}
        p.zug([(20, 24), (42, 23), (43, 34), (20, 35)], a, 3), p.lage("37-39:24-28|43:25-32", a, 1), p.zug([(24, 12), (29, 9)], a, 3)
    elif art == "kopfhoerer":
        p.zug([(20, 16), (24, 6), (34, 2), (45, 7), (48, 26)], a, 2, 2), p.oval(42, 25, 51, 39, b, 2), p.oval(45, 28, 51, 37, "dunkel", 2), p.lage("27-30:44", b, 3)
    elif art == "muetze":
        p.viel([(20, 18), (20, 10), (26, 3), (37, 2), (45, 8), (48, 18)], a, 2), p.viel([(39, 3), (45, 8), (48, 18), (42, 18)], a, 1, mit=True)
        for x in (24, 29, 34, 39):
            p.zug([(x + 2, 5), (x, 15)], a, 1, mit=True)
        p.viel([(18, 22), (19, 15), (47, 14), (50, 23), (41, 20), (27, 20)], b, 2), p.viel([(43, 15), (47, 14), (50, 23), (44, 21)], b, 1, mit=True), p.lage("|".join(f"15-21:{x}" for x in range(21, 48, 4)), b, 1, nur=(b,), mit=True)
        p.lage("22-23:22-40", ha, 1, nur=(ha,))
    elif art == "beret":
        p.viel([(17, 18), (15, 14), (17, 9), (24, 4), (36, 2), (48, 5), (56, 12), (57, 18), (52, 21), (44, 19), (30, 16)], a, 2), p.viel([(44, 4), (56, 12), (57, 18), (52, 21), (45, 18)], a, 1, mit=True), p.zug([(20, 9), (30, 6), (40, 6)], a, 3, mit=True)


def p_kleid(p, k, ha):
    typ, ober, *rest = k["ober"]
    inne, dritt = (rest + [None, None])[:2]
    inne = inne or ober
    aermel = k.get("aermelfarbe", ober)
    br = (1 if not k.get("frau") else -2) + 2 * k.get("breit", 0)
    x0, x1 = 9 - br, 58 + br
    schulter = [(26, 51), (20, 53), (x0 + 3, 56), (x0, 60), (x0 - 1, 63), (x1 + 1, 63), (x1, 60), (x1 - 4, 55), (46, 52), (41, 49)]
    if typ in ("tank", "top", "kleid"):
        p.viel(schulter, ha, 2), p.viel([(47, 53), (x1 - 4, 55), (x1, 60), (x1 + 1, 63), (50, 63)], ha, 1, mit=True)
        p.viel([(20, 53), (24, 52), (27, 59), (38, 59), (43, 51), (48, 53), (50, 63), (17, 63)], ober, 2), p.viel([(43, 51), (48, 53), (50, 63), (42, 63)], ober, 1, mit=True)
        if k.get("punkte"):
            p.lage([(x, y) for x in range(17, 51) for y in range(52, 64) if x % 5 in (1, 2) and y % 5 in (0, 1)], "weiss", 2, nur=(ober,))
        if typ == "kleid":
            p.viel([(20, 53), (x0 + 3, 56), (x0, 63), (18, 63)], ober, 2), p.viel([(48, 53), (x1 - 4, 55), (x1, 63), (50, 63)], ober, 1)
    else:
        p.viel(schulter, aermel if typ == "raglan" else ober, 2)
        p.viel([(46, 52), (x1 - 4, 55), (x1, 60), (x1 + 1, 63), (47, 63)], aermel if typ == "raglan" else ober, 1, mit=True)
        p.zug([(17, 57), (18, 63)], aermel if typ == "raglan" else ober, 1, mit=True), p.zug([(x0 + 4, 57), (20, 54)], aermel if typ == "raglan" else ober, 3, mit=True)
        ausschnitt = [(25, 50), (32, 58), (42, 48), (41, 45), (28, 46)]
        if typ == "raglan":
            p.viel([(23, 53), (43, 52), (48, 63), (17, 63)], ober, 2), p.viel([(40, 53), (43, 52), (48, 63), (43, 63)], ober, 1, mit=True)
            p.zug([(24, 51), (29, 55), (36, 55), (42, 50)], aermel, 2, 2)
        elif typ in ("jacke", "sakko", "trench", "schaerpe"):
            p.viel([(25, 50), (42, 48), (45, 53), (34, 63), (28, 63), (22, 54)], inne, 2), p.viel([(38, 50), (42, 48), (45, 53), (35, 63), (36, 56)], inne, 1, mit=True)
            if k.get("innemuster") == "ringel":
                p.lage("54:24-43|58:26-38|62:28-34", k["innefarbe"], 2, nur=(inne,))
            if typ in ("sakko", "schaerpe") or (typ == "trench" and dritt):
                p.viel([(26, 50), (32, 55), (28, 58), (23, 53)], inne, 3), p.viel([(41, 48), (33, 55), (39, 57), (44, 52)], inne, 2)
            else:
                p.viel([(28, 49), (32, 54), (40, 47)], ha, 1)
            if dritt and typ == "sakko":
                p.viel([(30, 54), (35, 54), (34, 57), (36, 63), (29, 63), (31, 57)], dritt, 2), p.lage("55-56:31-33|59-63:31", dritt, 3, mit=True)
            if typ == "trench":
                p.viel([(24, 48), (43, 45), (45, 51), (33, 56), (24, 54)], dritt or inne, 2), p.zug([(25, 51), (33, 53), (43, 48)], dritt or inne, 1, mit=True), p.lage("56-63:30-34", dritt or inne, 2)
            rv = ober if typ != "sakko" or not k.get("revers") else k["revers"]
            p.viel([(24, 50), (19, 54), (18, 58), (22, 58), (29, 63), (25, 55)], rv, 3), p.viel([(43, 48), (48, 53), (49, 57), (45, 57), (35, 63), (42, 54)], rv, 1)
            p.zug([(24, 51), (27, 58), (29, 63)], ober, 0), p.zug([(43, 49), (41, 56), (35, 63)], ober, 0)
            if typ == "schaerpe":
                p.viel([(44, 51), (50, 54), (30, 63), (20, 63)], dritt, 2), p.zug([(46, 53), (26, 63)], "weiss", 2, 2)
        elif typ in ("hemd", "muster", "karo", "streifen"):
            if typ == "muster":
                for x, y in ((14, 57), (21, 59), (29, 61), (38, 60), (46, 56), (52, 60), (12, 62), (25, 56), (57, 62)):
                    p.lage(f"{y - 1}:{x}|{y}:{x - 1}-{x + 1}|{y + 1}:{x}", inne, 2, nur=(ober,)), p.lage(f"{y}:{x}", dritt or inne, 3, nur=(inne,)), p.lage(f"{y + 1}:{x + 2}-{x + 3}", "gruen", 1, nur=(ober,))
            if typ == "karo":
                p.lage("|".join([f"52-63:{x}-{x + 1}" for x in range(5, 62, 7)] + [f"{y}:4-62" for y in (55, 56, 61, 62)]), inne, 1, nur=(ober,))
            if typ == "streifen":
                p.lage("59-61:5-62", inne, 2, nur=(ober,)), p.lage("52-63:33", ober, 0, nur=(ober, inne))
            if not dritt or typ != "hemd":
                p.viel([(27, 49), (32, 58), (41, 47)], ha, 1)
            else:
                p.viel([(26, 49), (32, 54), (41, 48), (38, 54), (28, 54)], ober, 1), p.viel([(30, 53), (35, 53), (34, 56), (36, 63), (29, 63), (31, 56)], dritt, 2), p.lage("54-55:31-32|58-63:31", dritt, 3, mit=True)
            kr = inne if typ == "streifen" else ober
            p.viel([(26, 48), (32, 57), (25, 60), (20, 53)], kr, 3), p.viel([(42, 46), (33, 57), (42, 59), (47, 52)], kr, 2)
            p.zug([(20, 53), (25, 60), (32, 57)], ober, 0), p.zug([(47, 52), (42, 59), (33, 57)], ober, 0)
        elif typ == "ringel":
            p.lage("54-55:4-62|59-60:4-62", inne, 2, nur=(ober,)), p.zug([(25, 50), (30, 54), (37, 54), (42, 48)], inne, 2, 2)
        elif typ == "latz":
            p.lage("|".join([f"52-63:{x}-{x + 1}" for x in range(5, 62, 7)] + [f"{y}:4-62" for y in (55, 56, 61, 62)]), dritt or ober, 1, nur=(ober,))
            p.viel([(27, 49), (32, 56), (41, 47)], ha, 1), p.viel([(26, 48), (32, 56), (24, 59), (20, 53)], ober, 3), p.viel([(42, 46), (33, 56), (42, 58), (47, 52)], ober, 2)
            p.lage("60-63:20-47", inne, 2), p.lage("60:20-47", inne, 3, mit=True), p.viel([(15, 55), (20, 54), (23, 62), (19, 62)], inne, 2), p.viel([(46, 53), (51, 54), (48, 62), (44, 62)], inne, 1), p.lage("60-61:20-21,45-46", "gold", 3)
        elif typ == "hoodie":
            p.viel([(22, 46), (18, 53), (28, 60), (39, 59), (50, 51), (45, 43), (43, 49), (33, 54), (25, 51)], ober, 1), p.zug([(20, 53), (28, 58), (38, 57), (48, 51)], ober, 3), p.lage("59-63:29,37", "weiss", 2)
        elif typ == "weste":
            p.viel([(27, 49), (32, 56), (41, 47)], ha, 1), p.viel([(26, 48), (32, 57), (25, 58), (20, 53)], ober, 3), p.viel([(42, 46), (33, 57), (42, 58), (47, 52)], ober, 1)
            p.viel([(17, 55), (25, 59), (32, 58), (42, 59), (50, 55), (51, 63), (16, 63)], inne, 2), p.lage("60-63:20-26,40-46", inne, 1), p.lage("60:20-26,40-46", inne, 3)
        elif typ == "tshirt":
            p.zug([(24, 50), (29, 55), (37, 54), (43, 48)], ober, 1, 2)
    p.bei("rucksack", 4)
    if k.get("rucksack"):
        p.viel([(14, 54), (19, 53), (20, 63), (15, 63)], k["rucksack"], 2), p.viel([(47, 52), (52, 54), (51, 63), (46, 63)], k["rucksack"], 1)
    p.bei("extra", 5)
    if k.get("kette"):
        w = 2 if k.get("breit") or k.get("dickekette") else 1
        p.zug([(24, 50), (27, 56), (32, 60), (37, 57), (43, 48)], k["kette"], 2, w), p.lage("56:27|57:28|59:31-32|56:38", k["kette"], 3), p.lage("61-62:31-33", k["kette"], 2) if w > 1 else None
    if k.get("abzeichen"):
        p.lage("58:47-51|59-60:47-51|61:48-50|62:49", "gold", 2), p.lage("58-59:48-49", "gold", 3), p.lage("54-55:12-19,50-55", k["abzeichen"], 2), p.lage("54:14,53", "gold", 3)
    if k.get("schulterstueck"):
        p.lage("54:11-20|55-56:9-20|54:48-54|55-56:48-57", "gold", 2), p.lage("56:9-20,48-57", "gold", 1, mit=True)
    if k.get("kamera"):
        p.zug([(24, 51), (29, 63)], "braun", 1, 2), p.zug([(44, 50), (38, 63)], "braun", 1, 2), p.lage("60-63:27-41", "dunkel", 2), p.oval(31, 59, 38, 66, "silber", 1), p.oval(33, 61, 36, 65, "glas", 3)


# ---------------------------------------------------------------- Wer trägt was

FIGUREN = {
    "spieler_a": dict(haut=4, haare=("locken", "schwarz"), bart="schnurr", ober=("raglan", "weiss"), aermelfarbe="nacht", hose="jeans", schuh="weiss", rucksack="gelb", ort="palmen", nase=1),
    "spieler_b": dict(haut=5, frau=1, haare=("afro", "schwarz"), lippen="wein", ohrring="ring", ober=("hemd", "creme"), hose="rotbraun", guertel="leder", schuh="braun", ort="stadt", lidschatten="lila"),
    "spieler_c": dict(haut=2, haare=("seite", "blond"), bart="stoppel", ober=("jacke", "jeans", "weiss"), hose="sand", schuh="leder", iris="blau", ort="palmen", mund=1),
    "spieler_d": dict(haut=1, frau=1, haare=("lang", "rotbraun"), lippen="rot", ober=("jacke", "schwarz", "rot"), hose="jeans", schuh="schwarz", stiefel=1, iris="gruen", ort="neon", zorn=1),
    "dealer_a": dict(haut=5, haare=("kurz", "schwarz"), hut=("fischerhut", "rot", "weiss"), bart="ziege", ober=("streifen", "schwarz", "rot"), hose="schwarz", schuh="weiss", kette="gold", dickekette=1, ort="ziegel", mund=1, nase=1),
    "dealer_b": dict(haut=3, frau=1, haare=("seitenzopf", "braun"), hut=("stirnband", "gelb"), ober=("jacke", "flieder", "weiss"), hose="jeans", schuh="weiss", lippen="rosa", ohrring="ring", ort="neon", mund=1),
    "dealer_c": dict(haut=2, haare=("vokuhila", "leder"), brille="sonne", bart="hufeisen", ober=("muster", "orange", "creme", "gelb"), aermel="kurz", hose="jeans", schuh="leder", ort="palmen", mund=-1),
    "kaempfer_a": dict(haut=3, breit=1, haare=("glatze", "schwarz"), bart="voll", ober=("tank", "dunkel"), aermel="ohne", hose="grau", schuh="schwarz", stiefel=1, kette="silber", zorn=2, ort="ziegel", nase=1),
    "kaempfer_b": dict(haut=5, frau=1, breit=0, haare=("zoepfe", "schwarz"), hut=("bandana", "rot", "weiss"), ober=("tank", "khaki"), aermel="ohne", hose="schwarz", schuh="leder", stiefel=1, handschuh="schwarz", zorn=2, mund=-1, ort="ziegel", ohrring="stecker"),
    "kaempfer_c": dict(haut=2, haare=("tolle", "schwarz"), bart="stoppel", ober=("jacke", "leder", "weiss"), hose="jeans", schuh="schwarz", stiefel=1, zorn=1, ort="neon", narbe=1, iris="blau"),
    "laeufer_a": dict(haut=4, frau=1, haare=("zopf", "schwarz"), hut=("kappe", "blau", "orange"), ober=("streifen", "hellblau", "weiss"), hose="nacht", kurz=28, schuh="weiss", rucksack="orange", ort="stadt"),
    "arbeiter_a": dict(haut=2, breit=1, haare=("kurz", "rotbraun"), hut=("bauhelm", "gelb"), bart="voll", ober=("latz", "rot", "blau", "schwarz"), aermel="halb", hose="blau", schuh="leder", stiefel=1, handschuh="sand", ort="hafen", iris="blau", nase=1),
    "passant_a": dict(haut=1, frau=1, haare=("bob", "leder"), ober=("kleid", "gelb"), aermel="kurz", rock=30, schwung=2, punkte=1, guertel="rot", hose="gelb", schuh="rot", lippen="rot", tasche="rot", ort="gruen", iris="gruen"),
    "passant_b": dict(haut=5, haare=("kranz", "grau"), brille="schwarz", bart="schnurr", bartfarbe="grau", ober=("hemd", "hellblau", "hellblau", "wein"), aermel="kurz", hose="braun", schuh="schwarz", koffer="leder", alt=1, ort="jalousie"),
    "passant_c": dict(haut=2, frau=1, haare=("dutt", "silber"), brille="gold", ober=("jacke", "flieder", "creme"), rock=32, rockfarbe="lila", hose="lila", schuh="braun", alt=2, ort="gruen", iris="blau", tasche="braun"),
    "passant_d": dict(haut=1, haare=("kurz", "blond"), hut=("strohhut", "creme", "rosa"), ober=("hemd", "altrosa", "weiss"), aermel="kurz", bauch=1, breit=1, hose="sand", kurz=29, schuh="leder", kamera=1, ort="palmen", iris="blau", mund=1),
    "passant_e": dict(haut=5, frau=1, haare=("kurz", "schwarz"), hut=("turban", "orange", "creme"), ober=("tank", "tuerkis"), aermel="ohne", hose="tuerkis", guertel="orange", schuh="leder", lippen="rot", ohrring="ring", ort="gruen", lidschatten="gold"),
    "passant_f": dict(haut=2, haare=("seite", "schwarz"), hut=("kopfhoerer", "silber", "orange"), ober=("jacke", "gruen", "weiss"), innemuster="ringel", innefarbe="rot", hose="nacht", schuh="rot", ort="stadt"),
    "passant_g": dict(haut=3, frau=1, haare=("dauerwelle", "blond"), hut=("stirnband", "rosa"), ober=("tank", "rosa"), aermel="ohne", hose="lila", schuh="weiss", guertel="tuerkis", lippen="rosa", lidschatten="tuerkis", ort="palmen", iris="tuerkis", mund=1),
    "passant_h": dict(haut=4, haare=("kranz", "silber"), hut=("schieber", "leder", "braun"), bart="schnurr", bartfarbe="silber", ober=("hemd", "creme", "weiss"), aermel="kurz", hose="salbei", schuh="braun", alt=2, ort="jalousie", nase=1),
    "passant_i": dict(haut=5, haare=("tolle", "schwarz"), ober=("muster", "blau", "weiss", "gelb"), aermel="kurz", hose="weiss", schuh="braun", ort="palmen", mund=1),
    "passant_j": dict(haut=4, frau=1, haare=("glatt", "schwarz"), ober=("tshirt", "rot"), aermel="kurz", rock=29, rockfarbe="jeans", hose="jeans", schuh="weiss", lippen="wein", tasche="sand", ort="ziegel"),
    "passant_k": dict(haut=1, breit=1, bauch=1, haare=("glatze", "leder"), bart="hufeisen", ober=("weste", "weiss", "schwarz"), aermel="kurz", hose="jeans", schuh="schwarz", stiefel=1, ort="neon", zorn=1, nase=1),
    "passant_l": dict(haut=3, frau=1, haare=("dutt", "schwarz"), ober=("hemd", "mint"), aermel="kurz", rock=30, rockfarbe="mint", hose="mint", schuh="weiss", ort="jalousie"),
    "passant_m": dict(haut=3, haare=("glatt", "schwarz"), bart="voll", ober=("karo", "gelb", "leder"), hose="braun", schuh="leder", ort="gruen", hut=("stirnband", "wein")),
    "passant_n": dict(haut=2, frau=1, haare=("kurz", "rotbraun"), brille="sonne", ober=("sakko", "altrosa", "weiss"), hose="weiss", schuh="rotbraun", lippen="rot", ohrring="stecker", ort="stadt"),
    "passant_o": dict(haut=4, haare=("locken", "braun"), brille="schwarz", ober=("ringel", "weiss", "blau"), aermel="kurz", hose="leder", schuh="weiss", ort="gruen"),
    "passant_p": dict(haut=5, frau=1, haare=("bob", "wein"), hut=("beret", "wein"), ober=("jacke", "salbei", "schwarz"), hose="schwarz", schuh="wein", lippen="wein", ort="stadt", tasche="schwarz"),
    "polizist": dict(haut=4, frau=1, haare=("kurz", "schwarz"), hut=("schirmmuetze", "nacht", "blau", "schwarz"), ober=("hemd", "blau", "blau", "nacht"), abzeichen="nacht", guertel="schwarz", hose="nacht", schuh="schwarz", ort="stadt", zorn=1, mund=-1),
    "soldat": dict(haut=2, breit=1, haare=("kurz", "leder"), hut=("stahlhelm", "khaki"), ober=("weste", "khaki", "oliv"), hose="khaki", schuh="schwarz", stiefel=1, ort="gruen", zorn=1, mund=-1, iris="gruen"),
    "raeuber": dict(haut=3, haare=("glatze", "schwarz"), hut=("sturmhaube", "schwarz"), bart="sturm", brauenfarbe="schwarz", ober=("hoodie", "grau"), hose="schwarz", schuh="rot", handschuh="schwarz", ort="neon", zorn=2, iris="gruen"),
    "vipern": dict(haut=2, frau=1, haare=("glatt", "schwarz"), straehne="neon", ober=("jacke", "gruen", "schwarz", "neon"), hose="schwarz", schuh="gruen", stiefel=1, lippen="wein", lidschatten="gruen", iris="neon", ort="neon", zorn=2, kette="gold"),
    "krone": dict(haut=3, haare=("kurz", "schwarz"), hut=("fedora", "lila", "gold"), bart="ziege", ober=("sakko", "lila", "gold"), revers="flieder", hose="lila", schuh="weiss", kette="gold", dickekette=1, ort="neon", mund=1, zorn=1),
    "haendler": dict(haut=1, frau=1, haare=("bob", "silber"), hut=("fedora", "braun", "wein"), ober=("trench", "sand", "schwarz", "wein"), rock=32, schwung=1, guertel="braun", hose="schwarz", schuh="schwarz", stiefel=1, lippen="wein", ort="jalousie", alt=1, iris="blau"),
    "kontakt": dict(haut=5, breit=1, haare=("kranz", "weiss"), hut=("schirmmuetze", "weiss", "nacht", "schwarz"), bart="voll", bartfarbe="weiss", ober=("jacke", "nacht", "weiss"), innemuster="ringel", innefarbe="blau", schulterstueck=1, hose="creme", schuh="schwarz", alt=1, ort="hafen"),
    "politiker": dict(haut=3, haare=("seite", "silber"), brauenfarbe="grau", ober=("schaerpe", "dunkel", "weiss", "rot"), hose="dunkel", schuh="schwarz", alt=1, ort="stadt", mund=1),
}


# ---------------------------------------------------------------- Baukasten für den Browser

# Platzhalter-Materialien: baukasten.js setzt hier die Farben der Person ein
FARBPLAETZE = ["haut$", "$haar", "$lippen", "$lid", "$iris", "$hut", "$band", "$ober", "$inne", "$dritt", "$aermel", "$hose", "$schuh", "$tasche"]
KOERPER = {"m": {}, "w": {"frau": 1}, "b": {"breit": 1}}
O, I, D = "$ober", "$inne", "$dritt"
OBERTEILE = {
    "tshirt": dict(ober=("tshirt", O), aermel="kurz"), "poloshirt": dict(ober=("hemd", O, O), aermel="kurz"), "hemd": dict(ober=("hemd", O, O)),
    "krawatte": dict(ober=("hemd", O, O, D)), "kurzkrawatte": dict(ober=("hemd", O, O, D), aermel="kurz"), "raglan": dict(ober=("raglan", O), aermelfarbe="$aermel"),
    "jacke": dict(ober=("jacke", O, I)), "ringeljacke": dict(ober=("jacke", O, I), innemuster="ringel", innefarbe=D), "sakko": dict(ober=("sakko", O, I)),
    "anzug": dict(ober=("sakko", O, I, D)), "training": dict(ober=("streifen", O, I)), "ringel": dict(ober=("ringel", O, I), aermel="kurz"),
    "ringellang": dict(ober=("ringel", O, I)), "karo": dict(ober=("karo", O, I)), "muster": dict(ober=("muster", O, I, D), aermel="kurz"),
    "tank": dict(ober=("tank", O), aermel="ohne"), "latz": dict(ober=("latz", O, I), aermel="halb"), "hoodie": dict(ober=("hoodie", O)),
    "weste": dict(ober=("weste", O, I), aermel="kurz"), "westelang": dict(ober=("weste", O, I)), "mantel": dict(ober=("trench", O, I), rock=32),
    "kleid": dict(ober=("kleid", O), aermel="kurz", rock=30, schwung=2), "punktekleid": dict(ober=("kleid", O), aermel="kurz", rock=30, schwung=2, punkte=1),
    "hemdkleid": dict(ober=("hemd", O, O), aermel="kurz", rock=30), "abendkleid": dict(ober=("kleid", O), aermel="ohne", rock=33),
}
NUR_FRAU = {"kleid", "punktekleid", "hemdkleid", "abendkleid"}
UNTERTEILE = {
    "beine": dict(rock=30),                                      # unter Kleid und Mantel; der Rock gehört dort zum Oberteil
    "hose": {}, "stiefel": dict(stiefel=1), "kurz": dict(kurz=30), "knapp": dict(kurz=28),
    "minirock": dict(rock=28, rockfarbe="$hose"), "rock": dict(rock=30, rockfarbe="$hose"), "langrock": dict(rock=33, rockfarbe="$hose", schwung=1),
}
BAERTE = ["stoppel", "schnurr", "ziege", "hufeisen", "voll"]
BRILLEN = {"sonne": "sonne", "klar": "schwarz", "gold": "gold"}
KASTENHUETE = ["fischerhut", "kappe", "bauhelm", "fedora", "strohhut", "schieber", "bandana", "turban", "stirnband", "kopfhoerer", "beret", "muetze"]


def grundfigur(koerper="m", **mehr):
    return dict(haut="$", haare=("glatze", "$haar"), lippen="$lippen" if koerper == "w" else None, lidschatten="$lid" if koerper == "w" else None, iris="$iris",
                ober=("tshirt", O), hose="$hose", schuh="$schuh", **KOERPER[koerper]) | mehr


def liegeplatz(x, y):
    """Wie `liegend`, aber mit festem Platz, damit alle Bauteile zusammenpassen."""
    weg = (19, 21, 22, 25, 26)
    if y in weg:
        return None
    nx, ny = y - sum(w < y for w in weg) - 4, 40 - x
    return (nx, ny) if 1 <= nx < B - 1 and 0 <= ny < H else None


def bogenteil(k, gruppe):
    """Alle 36 Einzelbilder eines Bauteils als {(x, y): (z, Material, Stufe, Art)}, getrennt nach Fläche und Einzelpixel."""
    bilder = []
    for richtung in ZEILEN:
        sicht = {"unten": "v", "oben": "r"}.get(richtung, "s")
        for sp in range(9):
            pose = "gehen" if sp < 6 else ("stehen", "zielen", "liegen")[sp - 6]
            notiz = []
            if pose == "liegen":
                sprite(k | {"hut": None} if gruppe == "haar" else k, "v", pose, 0, notiz)
            else:
                sprite(k, sicht, pose, sp if sp < 6 else 0, notiz)
            bild = {}
            for g, x, y, n, mat, stufe, art in notiz:
                if g != gruppe:
                    continue
                if pose == "liegen":
                    ort = liegeplatz(x, y)
                    if ort is None:
                        continue
                    x, y = ort
                    x = x if richtung in ("links", "oben") else B - 1 - x
                elif richtung == "links":
                    x = B - 1 - x
                if art == 0:
                    bild.pop((x, y, 1), None)
                bild[(x, y, art)] = (n, mat, stufe, art)
            bilder.append(bild)
    return bilder


def portraitteil(k, gruppe):
    notiz, ebene = [], {}
    p = portrait_malen(k, notiz)
    bild = {}
    for g, x, y, n, mat, stufe, art in notiz:
        if g == gruppe:
            if art == 0:
                bild.pop((x, y, 1), None)
            bild[(x, y, art)] = (n, mat, stufe, art)
    return [bild]


def baukasten():
    """Schreibt bilder/baukasten/baukasten.json: Formen als Zeilenabschnitte, Bauteile als Verweise darauf, Farbrampen."""
    for f in FARBPLAETZE:
        M[f] = M["grau"]
    teile = {}

    def bogen_(name, gruppe, k):
        teile["s/" + name] = bogenteil(k, gruppe)

    def bild_(name, gruppe, k):
        teile["p/" + name] = portraitteil(k, gruppe)

    bogen_("kopf", "kopf", grundfigur())
    bogen_("rucksack", "rucksack", grundfigur(rucksack="$tasche")), bild_("rucksack", "rucksack", grundfigur(rucksack="$tasche"))
    for n, k in (("kette", dict(kette="gold")), ("kamera", dict(kamera=1))):
        bogen_(f"extra/{n}", "extra", grundfigur(**k)), bild_(f"extra/{n}", "extra", grundfigur(**k))
    for n in ("ring", "stecker"):
        bogen_(f"ohr/{n}", "ohr", grundfigur(ohrring=n)), bild_(f"ohr/{n}", "ohr", grundfigur(ohrring=n))
    for n in BAERTE:
        bogen_(f"bart/{n}", "bart", grundfigur(bart=n)), bild_(f"bart/{n}", "bart", grundfigur(bart=n))
    for n, a in BRILLEN.items():
        bogen_(f"brille/{n}", "brille", grundfigur(brille=a)), bild_(f"brille/{n}", "brille", grundfigur(brille=a))
    for n in HAARE:
        for gedeckt in (0, 1):
            k = grundfigur(haare=(n, "$haar"), **({"hut": ("bandana", "$hut", "$band")} if gedeckt else {}))
            bogen_(f"haar/{n}/{gedeckt}", "haar", k), bild_(f"haar/{n}/{gedeckt}", "haar", k)
    for n in KASTENHUETE:
        k = grundfigur(hut=(n, "$hut", "$band"))
        bogen_(f"hut/{n}", "hut", k), bild_(f"hut/{n}", "hut", k)
    for g in "mw":
        bogen_(f"gesicht/{g}", "gesicht", grundfigur(g))
        for i in range(5):
            bild_(f"kopf/{g}/{i}", "kopf", grundfigur(g, form=i))
        for i in range(3):
            bild_(f"augen/{g}/{i}", "augen", grundfigur(g, augen=i)), bild_(f"brauen/{g}/{i}", "brauen", grundfigur(g, zorn=i))
            for w in (-1, 0, 1):
                for v in (0, 1):
                    bild_(f"mund/{g}/{i}/{w}/{v}", "mund", grundfigur(g, mundform=i, mund=w, bart="voll" if v else None))
    for i in range(4):
        bild_(f"nase/{i}", "nase", grundfigur(nase=i))
    for i in range(3):
        bild_(f"falten/{i}", "falten", grundfigur(alt=i))
    for g in KOERPER:
        for n, o in OBERTEILE.items():
            if g == "w" or n not in NUR_FRAU:
                bogen_(f"oben/{g}/{n}", "oben", grundfigur(g, **o)), bild_(f"oben/{g}/{n}", "oben", grundfigur(g, **o))
        for n, u in UNTERTEILE.items():
            if g == "w" or "rock" not in u:
                bogen_(f"unten/{g}/{n}", "unten", grundfigur(g, **u))
        for n in ("tasche", "koffer"):
            bogen_(f"{n}/{g}", "tasche", grundfigur(g, **{n: "$tasche"}))

    # Zeichenvorrat ohne Anführungszeichen und Rückstrich
    zeichen = "".join(chr(c) for c in range(35, 127) if c != 92)
    basis = len(zeichen)
    materialien, werte, formen, verweise = list(FARBPLAETZE), {}, {}, {}

    def wert(w):
        n, mat, stufe, art = w
        if mat not in materialien:
            materialien.append(mat)
        return werte.setdefault((int(n), materialien.index(mat), stufe + 1, art), len(werte))

    for name, bilder in teile.items():
        liste = []
        for bild in bilder:
            if not bild:
                liste += [-1, 0, 0]
                continue
            x0, y0 = min(q[0] for q in bild), min(q[1] for q in bild)
            lauf, text = None, []
            for (art, y, x), w in sorted(((a, y - y0, x - x0), wert(w)) for (x, y, a), w in bild.items()):
                if lauf and lauf[0] == y and lauf[1] + lauf[2] == x and lauf[3] == w:
                    lauf[2] += 1
                else:
                    lauf = [y, x, 1, w]
                    text.append(lauf)
            s = "".join(zeichen[y] + zeichen[x] + zeichen[n] + zeichen[w // basis] + zeichen[w % basis] for y, x, n, w in text)
            liste += [formen.setdefault(s, len(formen)), x0, y0]
        verweise[name] = liste
    ziel = ORDNER / "baukasten"
    ziel.mkdir(parents=True, exist_ok=True)
    kulissen = {}
    farben = [f"#{r:02x}{g:02x}{b:02x}" for r, g, b in sorted({q for s in PAL for i in range(len(PAL[s])) for q in rampe(f"{s}.{i}")})]
    for art in ("palmen", "jalousie", "ziegel", "hafen", "neon", "stadt", "gruen"):
        px = ["#%02x%02x%02x" % q[:3] for q in hintergrund(art).get_flattened_data()]
        text, i = [], 0
        while i < len(px):
            n = 1
            while i + n < len(px) and px[i + n] == px[i] and n < basis - 1:
                n += 1
            text.append(zeichen[n] + zeichen[farben.index(px[i])])
            i += n
        kulissen[art] = "".join(text)
    daten = {
        "breite": B, "hoehe": H, "spalten": 9, "zeichen": zeichen, "plaetze": len(FARBPLAETZE), "materialien": materialien,
        "rampen": {n: ["#%02x%02x%02x" % f for f in r] for n, r in M.items() if "$" not in n},
        "werte": [list(w) for w in werte], "formen": list(formen), "teile": verweise, "farben": farben, "kulissen": kulissen,
        "schatten": [[x, y] for x, y in abschnitte(LIEG_SCHATTEN) if x < B],
    }
    (ziel / "baukasten.json").write_text(json.dumps(daten, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(teile), "Bauteile,", len(formen), "Formen,", len(werte), "Werte")


def main():
    namen = sys.argv[1:] or list(FIGUREN)
    for o in ("figuren", "portraits"):
        (ORDNER / o).mkdir(parents=True, exist_ok=True)
    for n in namen:
        bogen(FIGUREN[n]).save(ORDNER / "figuren" / f"{n}.webp", lossless=True, exact=True, method=6)
        portrait(FIGUREN[n]).convert("RGB").save(ORDNER / "portraits" / f"{n}.webp", lossless=True, method=6)
    (ORDNER / "figuren.json").write_text(json.dumps({
        "breite": B, "hoehe": H, "ankerX": AX, "ankerY": AY, "massstab": 0.5, "spalten": 9,
        "animationen": {"gehen": [0, 6], "stehen": [6, 1], "zielen": [7, 1], "liegen": [8, 1]},
        "zeilen": ZEILEN, "aussehen": list(FIGUREN)}, ensure_ascii=False) + "\n", encoding="utf-8")
    print(len(namen), "Figuren")
    if not sys.argv[1:]:
        baukasten()


if __name__ == "__main__":
    main()
