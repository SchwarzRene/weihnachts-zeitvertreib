"""Figuren: Laufbilder und Portraits für jedes `aussehen` aus dem Bauplan (Blender als Python-Modul).

Aufruf:  python kunst/figuren.py [aussehen...] [--nur-portrait|--nur-bogen] [--neu]
Ohne Namen werden alle Figuren gebaut. Zwischenbilder liegen in $FIGUREN_ZWISCHEN (Standard: Temp-Ordner),
unveränderte Figuren werden von dort genommen, `--neu` rechnet trotzdem.

Eigene Kamera statt gemeinsam.rendern(): Die Streckung in y, die dort Bodenfelder quadratisch macht,
würde Menschen verzerren. Das Licht kommt aus derselben Richtung.

Aufbau: Figur steht im Ursprung, schaut nach -y, z ist oben, `seite` +1 ist +x (ihre linke Hand).
Körper, Kleidung und Haare sind Flächen über Formeln, Farben stecken als Attribut in den Ecken.
"""
import hashlib
import json
import math
import os
import re
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFilter

ORDNER = Path(__file__).resolve().parent.parent / "bilder"
ZWISCHEN = Path(os.environ.get("FIGUREN_ZWISCHEN", Path(tempfile.gettempdir()) / "figuren"))
FB, FH, AX, AY = 96, 144, 48, 128
SPALTEN = 11
ZEILEN = ["unten", "links", "rechts", "oben"]
# links/rechts leicht zum Betrachter gedreht, damit das Gesicht lesbar bleibt
DREHUNG = [0, -74, 74, 180]
LIEGEN = [16, -33, 33, 162]
PX = 70                      # Bogenpixel je Einheit, eine Figur ist rund 1,85 Einheiten hoch
NEIGUNG = math.radians(32)
UEBER = 2                    # Überabtastung
PI = math.pi


# ---------------------------------------------------------------- Rechenhilfen

def farbe(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def F(c):
    return farbe(c) if isinstance(c, str) else np.asarray(c, float)


def misch(a, b, t):
    t = np.clip(np.asarray(t, float), 0, 1)[..., None]
    return F(a) * (1 - t) + F(b) * t


def stufe(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def glocke(x, s):
    return np.exp(-(np.asarray(x, float) / s) ** 2)


def dreh(achse, grad):
    return np.array(Matrix.Rotation(math.radians(grad), 4, achse))


def schieb(x, y, z):
    m = np.eye(4)
    m[:3, 3] = (x, y, z)
    return m


def skal(x, y=None, z=None):
    return np.diag([x, x if y is None else y, x if z is None else z, 1.0])


def anw(m, p):
    return p @ m[:3, :3].T + m[:3, 3]


def einheit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Kurve:
    """Weiche Kurve durch Stützwerte."""

    def __init__(self, xs, ys, weich=0.02):
        self.x = np.linspace(xs[0], xs[-1], 500)
        y = np.interp(self.x, xs, ys)
        s = weich / (self.x[1] - self.x[0])
        n = int(3 * s) + 1
        k = np.exp(-0.5 * (np.arange(-n, n + 1) / s) ** 2)
        self.y = np.convolve(np.pad(y, n, mode="edge"), k / k.sum(), "valid")

    def __call__(self, x):
        return np.interp(x, self.x, self.y)


# ---------------------------------------------------------------- Netze

MATERIAL = {  # Rauheit, Metall, Streuung unter der Haut, Webstruktur
    "haut": (0.52, 0, 0.12, 0), "stoff": (0.85, 0, 0, 0.25), "glatt": (0.5, 0, 0, 0.1), "leder": (0.36, 0, 0, 0.12),
    "haar": (0.45, 0, 0, 0.0), "gold": (0.24, 1, 0, 0), "stahl": (0.32, 0.9, 0, 0), "glas": (0.08, 0, 0, 0),
    "auge": (0.12, 0, 0, 0), "licht": (0.3, 0, 0, 0),
}


def werkstoff(art):
    if art in bpy.data.materials:
        return bpy.data.materials[art]
    rau, met, sss, web = MATERIAL[art]
    m = bpy.data.materials.new(art)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    a = n.new("ShaderNodeAttribute")
    a.attribute_name = "Farbe"
    l.new(a.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rau
    b.inputs["Metallic"].default_value = met
    if sss:
        b.inputs["Subsurface Weight"].default_value = sss
        b.inputs["Subsurface Radius"].default_value = (1.0, 0.35, 0.2)
        b.inputs["Subsurface Scale"].default_value = 0.05
    if art == "stoff":
        b.inputs["Sheen Weight"].default_value = 0.15
    if art == "licht":
        l.new(a.outputs["Color"], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = 1.0
    if web:
        r = n.new("ShaderNodeTexNoise")
        r.inputs["Scale"].default_value = 60 if art != "leder" else 35
        u = n.new("ShaderNodeBump")
        u.inputs["Strength"].default_value = web
        u.inputs["Distance"].default_value = 0.004
        l.new(r.outputs[0], u.inputs["Height"])
        l.new(u.outputs[0], b.inputs["Normal"])
    return m


def netz(ecken, vierecke, art, col, kante=None, extra=()):
    """vierecke: (n,4), extra: Listen von Vielecken (Kappen)."""
    ecken = np.asarray(ecken, np.float32).reshape(-1, 3)
    d = bpy.data.meshes.new(art)
    if extra:
        d.from_pydata(ecken.tolist(), [], np.asarray(vierecke).tolist() + [list(map(int, e)) for e in extra])
    else:
        v = np.asarray(vierecke, np.int32)
        d.vertices.add(len(ecken))
        d.vertices.foreach_set("co", ecken.ravel())
        d.loops.add(v.size)
        d.loops.foreach_set("vertex_index", v.ravel())
        d.polygons.add(len(v))
        d.polygons.foreach_set("loop_start", np.arange(len(v), dtype=np.int32) * 4)
        d.update(calc_edges=True)
    d.validate()
    c = np.asarray(F(col) if isinstance(col, str) else col, float)
    c = np.broadcast_to(c.reshape(-1, 3) if c.ndim > 1 else c, (len(ecken), 3))
    a = d.color_attributes.new("Farbe", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.hstack([c, np.ones((len(ecken), 1))]).astype(np.float32).ravel())
    d.shade_smooth()
    if kante:
        d.set_sharp_from_angle(angle=math.radians(kante))
    d.materials.append(werkstoff(art))
    return d


def gitterflaechen(nv, nu, zu_u=False, zu_v=False):
    i, j = np.meshgrid(np.arange(nv if zu_v else nv - 1), np.arange(nu if zu_u else nu - 1), indexing="ij")
    i, j = i.ravel(), j.ravel()
    i2, j2 = (i + 1) % nv, (j + 1) % nu
    return np.stack([i * nu + j, i * nu + j2, i2 * nu + j2, i2 * nu + j], 1)


class Bau:
    """Sammelt Teile (Netz + Lage). `fein` vervielfacht die Auflösung."""

    def __init__(self, fein=1.0, portrait=False):
        self.teile, self.fein, self.portrait = [], fein, portrait

    def n(self, x, mind=4):
        return max(mind, int(round(x * self.fein)))

    def dazu(self, d, m=None):
        self.teile.append((d, np.eye(4) if m is None else m))

    def flaeche(self, P, art, col, m=None, zu_u=False, zu_v=False, kante=None, kappen=False):
        nv, nu = P.shape[:2]
        q = gitterflaechen(nv, nu, zu_u, zu_v)
        extra = [range(nu)[::-1], range((nv - 1) * nu, nv * nu)] if kappen else ()
        if callable(col):
            raise TypeError("Farbe vorher ausrechnen")
        self.dazu(netz(P, q, art, col, kante, extra), m)

    def kugel(self, mitte, r, art, col, m=None, dreh_=None, seg=20):
        nu, nv = self.n(seg, 10), self.n(seg * 0.6, 7)
        a, e = np.meshgrid(np.linspace(0, 2 * PI, nu, endpoint=False), np.linspace(-PI / 2, PI / 2, nv))
        d = np.stack([np.cos(e) * np.cos(a), np.cos(e) * np.sin(a), np.sin(e)], -1)
        p = d * np.asarray(r)
        if dreh_ is not None:
            p = p @ np.asarray(dreh_)[:3, :3].T
        c = col(d.reshape(-1, 3)) if callable(col) else col
        self.flaeche(p + np.asarray(mitte), art, c, m, zu_u=True)

    def rohr(self, pfad, radien, art, col, m=None, seg=14, bezug=(1, 0, 0), flach=1.0, rund=True, zu=False, kante=None, beule=None):
        """Schlauch entlang eines Pfades. col kann f(t, winkel) sein; Winkel 0 zeigt zum Bezug."""
        p = np.asarray(pfad, float)
        r = np.broadcast_to(np.asarray(radien, float), len(p)).copy()
        t = np.linspace(0, 1, len(p))
        if rund and not zu:  # Halbkugeln an den Enden
            w = np.linspace(0, PI / 2, 5)[:-1]
            a0, a1 = einheit(p[0] - p[1]), einheit(p[-1] - p[-2])
            vor = [p[0] + a0 * r[0] * math.cos(x) for x in w]
            nach = [p[-1] + a1 * r[-1] * math.cos(x) for x in w[::-1]]
            p = np.vstack([vor, p, nach])
            r = np.concatenate([[max(1e-4, r[0] * math.sin(x)) for x in w], r, [max(1e-4, r[-1] * math.sin(x)) for x in w[::-1]]])
            t = np.concatenate([[-.09, -.08, -.05, -.02], t, [1.02, 1.05, 1.08, 1.09]])
        tan = einheit(np.roll(p, -1, 0) - np.roll(p, 1, 0)) if zu else einheit(np.gradient(p, axis=0))
        b = np.asarray(bezug, float)
        e1 = einheit(b - (tan @ b)[:, None] * tan)
        e2 = np.cross(tan, e1)
        nu = self.n(seg, 6)
        w = np.linspace(0, 2 * PI, nu, endpoint=False)
        P = p[:, None] + r[:, None, None] * (np.cos(w)[None, :, None] * e1[:, None] + flach * np.sin(w)[None, :, None] * e2[:, None])
        T, W = np.meshgrid(t, w, indexing="ij")
        if beule:
            P = P + (P - p[:, None]) / np.maximum(r[:, None, None], 1e-4) * beule(T, W)[..., None]
        c = col(T.ravel(), W.ravel()) if callable(col) else col
        self.flaeche(P, art, c, m, zu_u=True, zu_v=zu, kante=kante, kappen=not zu)

    def ring(self, mitte, radius, dicke, art, col, m=None, achse="z", seg=28, skala=(1, 1)):
        w = np.linspace(0, 2 * PI, self.n(seg, 14), endpoint=False)
        a, b = np.cos(w) * radius * skala[0], np.sin(w) * radius * skala[1]
        o = np.zeros_like(a)
        p = {"z": np.stack([a, b, o], 1), "y": np.stack([a, o, b], 1), "x": np.stack([o, a, b], 1)}[achse]
        self.rohr(p + np.asarray(mitte), dicke, art, col, m, seg=8, bezug={"z": (0, 0, 1), "y": (0, 1, 0), "x": (1, 0, 0)}[achse], zu=True)

    def dreher(self, profil, art, col, m=None, sx=1, sy=1, seg=40, kante=40, verform=None):
        """Drehkörper aus (Radius, Höhe); verform(P, winkel) für Beulen und Krempen."""
        pr = np.asarray(profil, float)
        fa = list(col) if isinstance(col, list) else None
        for _ in range(2 if self.portrait else 1):   # Ecken abschneiden (Chaikin)
            q = np.stack([pr[:-1] * .78 + pr[1:] * .22, pr[:-1] * .22 + pr[1:] * .78], 1).reshape(-1, 2)
            pr = np.vstack([pr[:1], q, pr[-1:]])
            if fa:
                fa = [fa[0], *[x for a, b in zip(fa[:-1], fa[1:]) for x in (a, b)], fa[-1]]
        if fa:                                       # Farbwechsel ohne Verlauf
            neu, nf = [], []
            for i in range(len(pr)):
                if i and fa[i] != fa[i - 1]:
                    neu.append(pr[i] * .999 + pr[i - 1] * .001)
                    nf.append(fa[i - 1])
                neu.append(pr[i])
                nf.append(fa[i])
            pr, col = np.array(neu), nf
        w = np.linspace(0, 2 * PI, self.n(seg, 20), endpoint=False)
        P = np.stack([pr[:, :1] * np.sin(w) * sx, -pr[:, :1] * np.cos(w) * sy, np.repeat(pr[:, 1:], len(w), 1)], -1)
        if verform:
            P = verform(P, np.broadcast_to(w, P.shape[:2]))
        c = col
        if isinstance(col, list):  # Farbe je Profilpunkt
            c = np.repeat(np.array([F(x) for x in col])[:, None], len(w), 1).reshape(-1, 3)
        self.flaeche(P, art, c, m, zu_u=True, kante=kante)

    def kasten(self, mitte, gr, art, col, m=None, rund=0.25):
        """Quader mit runden Kanten (Superkugel)."""
        nu, nv = self.n(24, 16), self.n(14, 10)
        a, e = np.meshgrid(np.linspace(0, 2 * PI, nu, endpoint=False), np.linspace(-PI / 2, PI / 2, nv))
        pot = lambda x: np.sign(x) * np.abs(x) ** rund
        p = np.stack([pot(np.cos(e)) * pot(np.cos(a)), pot(np.cos(e)) * pot(np.sin(a)), pot(np.sin(e))], -1)
        self.flaeche(p * np.asarray(gr) / 2 + np.asarray(mitte), art, col, m, zu_u=True, kante=50)


# ---------------------------------------------------------------- Haltung

HUEFTE, KNIE_L, KNOECHEL = 0.66, 0.286, 0.09
SCHULTER, OBERARM, UNTERARM = 1.142, 0.228, 0.212


def zweigelenk(a, ziel, l1, l2, pol):
    d = ziel - a
    L = np.linalg.norm(d)
    if L > (l1 + l2) * 0.998:
        d = d / L * (l1 + l2) * 0.998
        ziel, L = a + d, (l1 + l2) * 0.998
    n = d / L
    x = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
    h = math.sqrt(max(0, l1 * l1 - x * x))
    p = pol - (pol @ n) * n
    return a + n * x + einheit(p) * h, ziel


class Haltung:
    """Gelenke einer Pose. art: gehen (mit phase), stehen, zielen, liegen, portrait."""

    def __init__(self, art, phase=0.0, frau=False, breit=1.0, schwung=1.0):
        self.art = art
        self.becken, self.brust, self.kopf = np.eye(4), np.eye(4), np.eye(4)
        self.ganz = np.eye(4)
        self.fuss, self.knie, self.huefte, self.fussdreh = {}, {}, {}, {}
        self.schulter, self.ell, self.hand = {}, {}, {}
        spur = 0.075 if frau else 0.1
        fuss = {}
        arme = {}
        hoch = kipp = gier = bgier = rolle = 0.0
        if art == "gehen":
            w = 2 * PI * phase
            hoch = -0.022 - 0.019 * math.cos(2 * w - 0.35)
            gier, bgier = -9 * math.cos(w), 8 * math.cos(w)   # Schultern gegen Becken
            rolle = 3.0 * math.sin(w)
            kipp = 4
            for s in (1, -1):
                p = (phase + (0 if s > 0 else 0.5)) % 1
                S, stand = 0.2, 0.54
                if p < stand:
                    y = -S + 2 * S * p / stand
                    ferse = 38 * stufe(0.34, stand, p)
                    spitze = 20 * (1 - stufe(0.0, 0.1, p))
                    z = 0
                else:
                    q = (p - stand) / (1 - stand)
                    y = S - 2 * S * (0.5 - 0.5 * math.cos(PI * q)) * 1.0
                    ferse = 38 * (1 - stufe(0, 0.55, q)) + 0
                    spitze = 20 * stufe(0.5, 1, q)
                    z = 0.075 * math.sin(PI * q) ** 1.2
                fuss[s] = (s * spur, y, z, ferse - spitze)
                sw = math.cos(2 * PI * p)                     # +1: Bein dieser Seite vorn, Arm hinten
                arme[s] = (-29 * sw * schwung - 5, 12, 16 + 22 * (0.5 - 0.5 * sw))
        elif art in ("stehen", "portrait"):
            fuss = {1: (0.115, -0.03, 0, 0), -1: (-0.115, 0.03, 0, 0)}
            arme = {1: (4, 13, 16), -1: (0, 13, 20)}
        elif art == "zielen":
            fuss = {1: (0.125, -0.14, 0, 0), -1: (-0.135, 0.13, 0, 0)}
            hoch, gier, kipp = -0.035, 10, 5
        elif art == "liegen":
            fuss = {1: (0.15, 0.02, 0.01, 42), -1: (-0.13, -0.06, 0.07, 30)}
            arme = {1: (10, 62, 40), -1: (-5, 38, 65)}
            rolle, gier = 4, 6
        self.becken = schieb(0, 0, hoch) @ schieb(0, 0, HUEFTE) @ dreh("Z", bgier) @ dreh("Y", rolle) @ schieb(0, 0, -HUEFTE)
        self.brust = schieb(0, 0, hoch) @ schieb(0, 0, 0.8) @ dreh("Z", gier) @ dreh("Y", -rolle * 0.6) @ dreh("X", kipp) @ schieb(0, 0, -0.8)
        hals = anw(self.brust, np.array([0, 0.01, 1.27]))
        kd = {"liegen": dreh("Z", 28) @ dreh("X", -6), "zielen": dreh("X", -6)}.get(art, dreh("Z", gier * 0.15) @ dreh("X", 1 if art == "portrait" else -7))
        self.kopf = schieb(*hals) @ kd @ schieb(0, -0.005, 0.285)
        for s in (1, -1):
            x, y, z, neig = fuss[s]
            # Drehpunkt ist der Ballen, wenn die Ferse hochkommt, sonst die Ferse
            dp = np.array([0, -0.10, -KNOECHEL]) if neig > 0 else np.array([0, 0.06, -KNOECHEL])
            aus = {"gehen": 6, "liegen": 28}.get(art, 14) * s
            R = dreh("Z", aus) @ dreh("X", neig)
            M = schieb(x, y, KNOECHEL + z) @ dreh("Z", aus) @ schieb(*dp) @ dreh("X", neig) @ schieb(*(-dp))
            h = anw(self.becken, np.array([s * 0.092 * breit, 0, HUEFTE]))
            pol = np.array([s * 0.12, -1, 0.0]) if art != "liegen" else np.array([s * 0.8, -1, 0])
            k, f = zweigelenk(h, M[:3, 3].copy(), KNIE_L, KNIE_L, pol)
            M = M.copy()
            M[:3, 3] = f
            self.huefte[s], self.knie[s], self.fuss[s] = h, k, M
            sch = anw(self.brust, np.array([s * 0.212 * breit, 0.005, SCHULTER]))
            self.schulter[s] = sch
            if art == "zielen":
                ziel = np.array([-0.05, -0.385, 1.13]) if s < 0 else np.array([0.012, -0.365, 1.095])
                e, h_ = zweigelenk(sch, ziel, OBERARM, UNTERARM, np.array([s * 0.7, 0.1, -1]))
            else:
                sw, ab, beuge = arme[s]
                Rs = self.brust[:3, :3] @ (dreh("Y", -s * ab) @ dreh("X", -sw))[:3, :3]
                e = sch + Rs @ np.array([0, 0, -OBERARM])
                h_ = e + Rs @ dreh("Z", -s * 14)[:3, :3] @ dreh("X", -beuge)[:3, :3] @ np.array([0, 0, -UNTERARM])
            self.ell[s] = e
            ri = einheit(h_ - e)
            q = einheit(np.array([s, 0, 0.0]) - ri[0] * s * ri)  # Handrücken nach außen
            M = np.eye(4)
            M[:3, 2], M[:3, 0] = -ri, q
            M[:3, 1] = np.cross(M[:3, 2], M[:3, 0])
            M[:3, 3] = h_
            self.hand[s] = M
        if art == "liegen":
            self.ganz = schieb(0, -0.86, 0.17) @ dreh("X", -90)


# ---------------------------------------------------------------- Körper

class Koerper:
    def __init__(self, bau, h, frau=False, breite=1.0, bauch=0.0, dick=1.0, haut="#c98d62", huefte=1.0):
        self.b, self.h, self.frau, self.haut, self.breite, self.dick = bau, h, frau, haut, breite, dick
        z = [0.28, 0.56, 0.60, 0.70, 0.83, 0.95, 1.07, 1.155, 1.205, 1.235, 1.262]
        if frau:
            w = [.19, .185, .19, .192 * huefte, .148, .165, .186, .192, .150, .100, .070]
            f = [.15, .14, .14, .138, .118, .122, .132, .118, .094, .078, .066]
            r = [.16, .15, .155, .158, .118, .122, .130, .124, .100, .080, .068]
        else:
            w = [.19, .18, .185, .186, .178, .196, .222, .222, .172, .115, .080]
            f = [.15, .13, .135, .138, .138, .142, .152, .132, .104, .086, .076]
            r = [.16, .14, .145, .148, .136, .144, .150, .140, .112, .090, .078]
        w, f, r = np.array(w), np.array(f), np.array(r)
        oben = np.array(z) > 0.9
        w = w * np.where(oben, breite, (1 + breite) / 2) * dick
        f, r = f * dick, r * dick
        f = f + bauch * glocke(np.array(z) - 0.84, 0.13)
        w = w + bauch * 0.35 * glocke(np.array(z) - 0.82, 0.14)
        self.w, self.f, self.r = (Kurve(z, v, 0.016) for v in (w, f, r))
        self.brustmass = 0.034 if frau else 0.010 * breite

    def S(self, u, z, ab=0.0):
        """Punkt auf dem Rumpf. u: Winkel (0 vorn, + zu +x), z: Höhe, ab: Abstand nach außen."""
        u, z = np.broadcast_arrays(np.asarray(u, float), np.asarray(z, float))
        w, f, r = self.w(z), self.f(z), self.r(z)
        su, cu = np.sin(u), np.cos(u)
        n = 2.25
        k = (np.abs(su) ** n + np.abs(cu) ** n) ** (-1 / n)
        t = np.where(cu > 0, f, r)
        x, y = w * su * k, -t * cu * k
        vorn = stufe(0.0, 0.5, cu)
        y = y - vorn * self.brustmass * (glocke(x - 0.082, 0.07) + glocke(x + 0.082, 0.07)) * glocke(z - 1.045, 0.07 if self.frau else 0.09)
        nx, ny = x / w ** 2, y / t ** 2
        l = np.sqrt(nx ** 2 + ny ** 2) + 1e-9
        x, y = x + nx / l * ab, y + ny / l * ab
        p = np.stack([x, y, z], -1)
        # unter der Hüfte folgt der Stoff den Beinen
        if (z < HUEFTE).any():
            def bein(s):
                a, b, c = self.h.fuss[s][:3, 3], self.h.knie[s], self.h.huefte[s]
                return np.interp(z, [a[2] - 0.001, max(b[2], a[2]), c[2] + 0.002], [a[1], b[1], c[1]])
            if self.h.art == "liegen":     # Stoff fällt flach auf die Beine
                p[..., 1] = 0.03 + p[..., 1] * (1 - 0.42 * stufe(HUEFTE, HUEFTE - 0.14, z))
            else:
                m = 0.5 + 0.5 * np.clip(su * 1.4, -1, 1)
                p[..., 1] += (bein(-1) * (1 - m) + bein(1) * m) * stufe(HUEFTE, HUEFTE - 0.12, z)
        t = stufe(0.72, 0.98, z)[..., None]
        return anw(self.h.becken, p) * (1 - t) + anw(self.h.brust, p) * t

    def rumpf(self, col, art="stoff"):
        b = self.b
        g = 2.2 if b.portrait else 1.3
        nv, nu = b.n(46 * g), b.n(56 * g)
        u, z = np.meshgrid(np.linspace(-PI, PI, nu, endpoint=False), np.linspace(0.57, 1.262, nv))
        c = col(u.ravel(), z.ravel()) if callable(col) else col
        b.flaeche(self.S(u, z), art, c, zu_u=True, kappen=True)

    def schicht(self, z0, z1, ab, col, art="stoff", ul=None, ur=None, dicke=0.014, falten=0.0, nu=60, nv=36, rand=True, saat=0):
        """Stofflage über dem Rumpf. ul/ur: Winkelgrenzen als f(z); ohne sie geschlossen. ab: Zahl oder f(z)."""
        b = self.b
        zu = ul is None
        nu, nv = b.n(nu, 5), b.n(nv, 5)
        s = np.linspace(0, 1, nu, endpoint=not zu)
        z = np.linspace(z0, z1, nv)
        U0 = np.full(nv, -PI) if zu else np.array([ul(x) for x in z], float)
        U1 = np.full(nv, PI) if zu else np.array([ur(x) for x in z], float)
        u = U0[:, None] + (U1 - U0)[:, None] * s[None]
        Z = np.repeat(z[:, None], nu, 1)
        A = np.broadcast_to(np.asarray(ab(z) if callable(ab) else np.full(nv, ab), float)[:, None], u.shape).copy()
        if falten:
            A += falten * (np.sin(u * 5 + Z * 9 + saat) + 0.7 * np.sin(u * 9 - Z * 26 + 1 + saat) + 0.6 * np.sin(Z * 47 + u * 3)) \
                * stufe(z1, z1 - 0.12, Z)
        aussen, innen = self.S(u, Z, A), self.S(u, Z, A - dicke)
        P = np.concatenate([aussen, innen[::-1]], 0)
        c = col((u.ravel() + PI) % (2 * PI) - PI, Z.ravel()) if callable(col) else np.broadcast_to(F(col), (u.size, 3))
        c = np.concatenate([c, c.reshape(nv, nu, 3)[::-1].reshape(-1, 3) * 0.75])
        q = gitterflaechen(2 * nv, nu, zu, True)
        if not zu:
            i = np.arange(nv - 1)
            o = lambda k: 2 * nv - 1 - k
            q = np.concatenate([q, np.stack([i * nu, (i + 1) * nu, o(i + 1) * nu, o(i) * nu], 1),
                                np.stack([(i + 1) * nu, i * nu, o(i) * nu, o(i + 1) * nu], 1) + nu - 1])
        b.dazu(netz(P, q, art, c, 45))
        if self.h.art == "liegen" and z0 < 0.5:        # dunkler Boden, man soll nicht in den Stoff schauen
            r = innen[1:2]
            mitte = r.mean((0, 1), keepdims=True)
            b.flaeche(np.concatenate([mitte + (r - mitte) * x for x in (1, .6, .02)]), art, c.reshape(-1, 3)[:nu].mean(0) * 0.3, zu_u=zu)

    def punkt(self, u, z, ab):
        return self.S(np.array([u]), np.array([z]), ab)[0]

    # -- Glieder

    def _bogen(self, a, k, e, n=6, weich=0.32):
        """Pfad durch ein Gelenk mit rundem Knick; dazu der Fortschritt 0..1."""
        t = np.linspace(0, 1, self.b.n(n, 4))
        p1, p2 = k + (a - k) * weich, k + (e - k) * weich
        bez = (1 - t)[:, None] ** 2 * p1 + 2 * (t * (1 - t))[:, None] * k + t[:, None] ** 2 * p2
        g = np.linspace(0, 1, self.b.n(n, 4), endpoint=False)[:, None]
        return np.vstack([a + (p1 - a) * g, bez, (p2 + (e - p2) * np.linspace(0, 1, self.b.n(n, 4) + 1)[1:, None])])

    def glied(self, pfad, von, bis, radius, art, col, falten=0.0, rund=True, saat=0):
        l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pfad, axis=0), axis=1))])
        l /= l[-1]
        t = np.linspace(von, bis, self.b.n(22))
        p = np.stack([np.interp(t, l, pfad[:, i]) for i in range(3)], 1)
        r = radius(t)
        def beule(s, w):
            q = von + s * (bis - von)
            stark = 0.35 + 1.1 * glocke(q - 0.52, 0.13) + 0.8 * glocke(q - bis + 0.05, 0.09)
            wo = np.sin(q * 34 + 2.2 * np.sin(w + saat) + saat) * (0.5 + 0.5 * np.sin(w * 1 + q * 9 + saat)) + 0.5 * np.sin(q * 57 - 2.6 * np.cos(w * 2 + saat))
            return falten * 1.5 * stark * wo * stufe(1.0, .96, s) * stufe(0, .05, s)
        c = (lambda s, w: col(von + s * (bis - von), w)) if callable(col) else col
        self.b.rohr(p, r, art, c, rund=rund, seg=18, kante=50, beule=beule if falten else None)

    def arme(self, aermel=None, col=None, art="stoff", weit=0.014, muskel=1.0, handschuh=None, falten=0.0022, buendchen=None, seiten=(1, -1)):
        """aermel: Länge 0..1 (0 = nackt)."""
        h = self.h
        d = (0.86 if self.frau else 1.0) * muskel
        haut = Kurve([0, .12, .3, .52, .68, 1], np.array([.066, .071, .066, .054, .055, .040]) * d, 0.04)
        for s in seiten:
            pf = self._bogen(h.schulter[s], h.ell[s], h.hand[s][:3, 3])
            self.glied(pf, 0, 1, haut, "haut", self.haut)
            if aermel:
                rad = lambda t: haut(t) + weit + 0.006 * stufe(0, 1, t / aermel) - 0.02 * stufe(aermel - 0.012, aermel + 0.001, t)
                self.glied(pf, 0, aermel, rad, art, col, falten, rund=True, saat=s)
                if buendchen is not None:
                    self.glied(pf, aermel - 0.07, aermel + 0.012, lambda t: haut(t) + weit + 0.011, art, buendchen)
            self.hand(s, handschuh)

    def hand(self, s, handschuh=None):
        b, M = self.b, self.h.hand[s]
        g = 1.0 if self.frau else 1.14
        c = handschuh or self.haut
        art = "leder" if handschuh else "haut"
        M = M @ skal(g)
        b.kugel((0, 0, -0.05), (0.030, 0.046, 0.055), art, c, M, seg=12)
        faust = self.h.art == "zielen"
        for i in range(4):
            y = -0.034 + i * 0.0225
            l = 0.052 - abs(i - 1.3) * 0.006
            k = 0.75 if not faust else 1.5
            p0 = np.array([0.004, y, -0.082])
            p1 = p0 + np.array([-s * 0.012 * k, 0, -l * 0.62])
            p2 = p1 + np.array([-s * 0.03 * k, 0, -l * 0.35 * (1.6 - k)])
            b.rohr([p0, p1, p2], [0.0135, 0.013, 0.011], "haut" if handschuh == "halb" else art, c, M, seg=8)
        b.rohr([(-s * .008, -0.036, -0.03), (-s * .02, -0.062, -0.06), (-s * .026, -0.06, -0.088)], [0.015, 0.0145, 0.012], art, c, M, seg=8)

    def beine(self, col, art="stoff", weite=1.0, saum=1.0, laenge=1.0, falten=0.0022, struempfe=None):
        """Hosenbeine; laenge < 1 kurze Hose, darunter Haut oder Strumpffarbe."""
        h = self.h
        d = (0.95 if self.frau else 1.0) * self.dick
        haut = Kurve([0, .2, .5, .68, 1], np.array([.098, .092, .064, .064, .042]) * d, 0.05)
        hose = Kurve([0, .2, .5, .75, 1], np.array([.106, .102, .082 * weite, .074 * weite, .074 * weite * saum]) * d, 0.05)
        for s in (1, -1):
            f = h.fuss[s]
            pf = self._bogen(h.huefte[s], h.knie[s], anw(f, np.array([0, 0.0, -0.01])))
            if laenge < 1 or col is None:
                self.glied(pf, 0, 1, haut, "haut" if struempfe is None else "glatt", struempfe or self.haut)
            if col is not None:
                rad = lambda t: hose(t) - 0.02 * stufe(laenge - 0.01, laenge + 0.001, t)
                self.glied(pf, 0, laenge, rad, art, col, falten, saat=s * 2)

    def schuhe(self, col="#2a2320", sohle="#1a1614", typ="schuh", art="leder", streifen=None):
        b = self.b
        for s in (1, -1):
            M = self.h.fuss[s] @ schieb(0, 0, -KNOECHEL)
            ny, nu = b.n(20), b.n(20)
            g = 0.9 if self.frau else 1.0
            y = np.linspace(0, 1, ny)
            e = np.sqrt(np.clip(1 - np.abs(2 * y - 1) ** 3.2, 0.0004, 1))
            br = np.interp(y, [0, .3, .7, 1], [.042, .046, .056, .046]) * e * g
            ho = np.interp(y, [0, .25, .45, .7, 1], [.10, .108, .085, .066, .052]) * (0.55 + 0.45 * e)
            if typ == "pumps":
                br, ho = br * 0.82, np.interp(y, [0, .3, .55, 1], [.085, .06, .045, .038]) * (0.6 + .4 * e)
            w = np.linspace(0, 2 * PI, nu, endpoint=False)
            P = np.zeros((ny, nu, 3))
            P[..., 0] = br[:, None] * np.sign(np.sin(w)) * np.abs(np.sin(w)) ** 0.8
            P[..., 1] = (0.085 - 0.265 * y)[:, None] * g
            P[..., 2] = np.where(np.cos(w) > 0, np.cos(w) * (ho[:, None] - 0.03), np.maximum(-np.abs(np.cos(w)) * 0.09, -0.03)) + 0.03
            z = P[..., 2].ravel()
            c = np.where((z < 0.022)[:, None], F(sohle), F(col))
            if streifen:
                yy = np.repeat(y, nu)
                m = (np.abs((yy * 1.0 + z * 2.0) % 0.16 - 0.08) < 0.028) & (yy > .3) & (yy < .62) & (z > .025)
                c = np.where(m[:, None], F(streifen), c)
            b.flaeche(P, art, c, M, zu_u=True, kappen=True)
            if typ == "stiefel":
                b.rohr([(0, 0.02, 0.06), (0, 0.012, 0.12), (0, 0.01, 0.2)], [.056 * g, .058 * g, .064 * g], art, col, M, seg=16)

    def hals(self):
        a = anw(self.h.brust, np.array([0, 0.012, 1.18]))
        k = anw(self.h.kopf, np.array([0, 0.03, -0.14]))
        r = (0.062 if self.frau else 0.08) * (0.5 + 0.5 * self.breite)
        self.b.rohr([a, a * .5 + k * .5, k], [r * 1.12, r, r], "haut", self.haut, seg=20)

    def kragen(self, col, offen=0.5, hoehe=0.05, spitze=0.05, art="stoff", weit=0.0, ab=0.0):
        """Umgelegter Kragen, vorne `offen` (Winkel), mit Spitzen."""
        b = self.b
        nu, nv = b.n(44), b.n(12)
        u = np.linspace(offen, 2 * PI - offen, nu)
        s = np.linspace(0, 1, nv)[:, None]
        um = np.clip((s - .45) / .55, 0, 1)
        r0 = (0.07 if self.frau else 0.086) * (0.5 + 0.5 * self.breite) + weit
        n = np.minimum(u, 2 * PI - u)[None]
        sp = spitze * glocke(n - offen, 0.38)
        rad = r0 + 0.012 * np.minimum(s / .45, 1)
        ho = 1.222 + hoehe * np.minimum(s / .45, 1) - 0.012 * np.cos(u)[None]
        P = anw(self.h.brust, np.stack([rad * np.sin(u)[None], -rad * np.cos(u)[None] * 0.95 + 0.012 - ab, np.broadcast_to(ho, (nv, nu))], -1))
        # der umgeschlagene Teil legt sich auf den Rumpf
        z = 1.205 - 0.9 * sp[0]
        un = self.S(offen * 0.75 + (u - offen) * (PI - offen * 0.75) / (PI - offen), z, 0.032 + weit * 0.8)
        woelb = einheit((un - anw(self.h.brust, np.array([0, 0, 1.2]))) * [1, 1, 0.3]) * 0.022
        P = P * (1 - um[..., None]) + un * um[..., None] + woelb * np.sin(PI * um)[..., None]
        no = einheit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)))
        Q = np.concatenate([P, (P - no * 0.010)[::-1]], 0)
        c = np.broadcast_to(F(col), (Q.shape[0] * nu, 3))
        q = gitterflaechen(2 * nv, nu, False, True)
        i = np.arange(nv - 1)
        o = lambda k: 2 * nv - 1 - k
        q = np.concatenate([q, np.stack([i * nu, (i + 1) * nu, o(i + 1) * nu, o(i) * nu], 1),
                            np.stack([(i + 1) * nu, i * nu, o(i) * nu, o(i + 1) * nu], 1) + nu - 1])
        b.dazu(netz(Q, q, art, c, 50))

    def kette(self, tief=0.11, dicke=0.0075, art="gold", col="#f5bd3a", anhaenger=None, ab=0.012, perlen=False):
        """Kette, die auf der Brust liegt."""
        n = self.b.n(40) if not perlen else 34
        w = np.linspace(-PI, PI, n, endpoint=False)
        w = PI * np.sign(w) * np.abs(w / PI) ** 1.5
        z = 1.243 - tief * glocke(w, 0.62)
        p = self.S(w, z, ab)
        if perlen:
            for q in p:
                self.b.kugel(q, (dicke,) * 3, art, col, seg=10)
        else:
            self.b.rohr(p, dicke, art, col, seg=8, bezug=(0, 0.3, 1), zu=True)
        if anhaenger:
            q = self.punkt(0, 1.235 - tief - 0.018, ab + 0.004)
            self.b.kugel(q, (0.02, 0.008, 0.024), art, anhaenger, seg=14)

    def knoepfe(self, zs, u=0.0, ab=0.02, col="#f4ead2", r=0.0085, art="glatt"):
        for z in zs:
            self.b.kugel(self.punkt(u, z, ab), (r, r * 0.6, r), art, col, seg=8)

    def guertel(self, col="#3a2417", z=0.775, schnalle="#f0b93a", ab=0.012, breite=0.034):
        self.schicht(z - breite / 2, z + breite / 2, ab, col, "leder", nv=5)
        if schnalle:
            self.b.kasten(self.punkt(0, z, ab + 0.004), (0.05, 0.014, breite * 1.1), "gold", schnalle)


# ---------------------------------------------------------------- Kopf

class Kopf:
    """Kopf im eigenen Raum, Ursprung in der Mitte. Wird einmal gebaut und für alle Posen geteilt."""

    def __init__(self, bau, frau=False, haut="#c98d62", kiefer=1.0, nase=1.0, wange=1.0, lippen=None, lippenfuelle=1.0, alter=0.0,
                 iris="#5a3a1e", braue="#2a1a10", brauen=1.0, zorn=0.0, laecheln=0.6, schief=0.0, lid=1.0, blick=(0, -1, 0),
                 lidschatten=None, bartschatten=0.0, rouge=0.35, augen=1.0, haube=False, hut=False):
        self.b, self.frau, self.haut = bau, frau, haut
        self.ax, self.af, self.ab, self.az = 0.205, 0.205, 0.225, 0.265
        self.hut_auf = hut
        self.kiefer = kiefer * (0.94 if frau else 1.06)
        self.nase, self.wange, self.fuelle = nase, wange, lippenfuelle
        self.laecheln, self.schief, self.alter = laecheln, schief, alter
        p = bau.portrait
        self.az_auge = -0.012
        self.ax_auge = 0.081
        # im Laufbild größere Augen und kräftigere Brauen, sonst verschwinden sie bei 58 px
        self.r_auge = (0.046 if frau else 0.0435) * augen * (1.0 if p else 1.32)
        self.haut_bauen(lippen, bartschatten, rouge, lidschatten, haube)
        if not haube:
            self.ohren(haut)
        self.augen(iris, blick, lid, lidschatten, zorn)
        self.brauen(braue, brauen, zorn)

    def K(self, d, h=0.0):
        d = np.asarray(d, float)
        dx, dy, dz = d[..., 0], d[..., 1], d[..., 2]
        ta = self.breite(dz)
        z = self.az * dz * np.where(dz < 0, 1.07, 1.0)
        x = self.ax * dx * ta
        y = np.where(dy < 0, self.af, self.ab) * dy * (1 + 0.10 * glocke(dz + 0.7, 0.35) * np.where(dy < 0, 1, -1.4))
        vorn = stufe(0.0, 0.45, -dy)
        y = y - vorn * self.relief(x, z)
        n = einheit(np.stack([dx / self.ax, dy / 0.215, dz / self.az], -1))
        return np.stack([x, y, z], -1) + n * np.asarray(h)[..., None]

    def druck(self, P):
        """Unter einem Hut wird alles oberhalb der Krempe flachgedrückt."""
        if not self.hut_auf:
            return P
        P = P.copy()
        o = np.clip(P[..., 2] - 0.09, 0, None)
        P[..., 2] = np.minimum(P[..., 2], 0.09) + 0.62 * o
        P[..., :2] *= (1 - 0.10 * stufe(0.09, 0.15, P[..., 2]))[..., None]
        return P

    def breite(self, dz):
        """Gesichtsbreite je Höhe: Schläfen, Wangen, Kiefer, spitz zulaufendes Kinn."""
        schmal = 0.21 if self.frau else 0.10
        return 1 + 0.03 * glocke(dz - 0.35, 0.35) + 0.03 * self.wange * glocke(dz + 0.28, 0.22) \
            + (0.20 * self.kiefer - 0.08) * glocke(dz + 0.66, 0.24) - schmal * stufe(-0.30, -0.85, dz)

    def mundlinie(self, x):
        q = x / 0.066
        return -0.142 + self.laecheln * 0.018 * q ** 2 + self.schief * 0.010 * q

    def relief(self, x, z):
        nk = self.nase * (0.88 if self.frau else 1.05)
        ax = np.abs(x)
        r = -0.016 * glocke(ax - self.ax_auge, 0.048) * glocke(z - self.az_auge, 0.042)
        r = r + (0.004 if self.frau else 0.011) * glocke(ax - 0.07, 0.06) * glocke(z - 0.052, 0.022)
        r = r + nk * 0.020 * glocke(x, 0.021) * glocke(z - 0.005, 0.05)
        r = r + nk * 0.050 * glocke(x, 0.027 * (0.6 + 0.4 * nk)) * glocke(z + 0.062, 0.031)
        r = r + nk * 0.017 * glocke(ax - 0.025, 0.016) * glocke(z + 0.073, 0.017)
        r = r + self.wange * 0.013 * glocke(ax - 0.105, 0.05) * glocke(z + 0.075, 0.045)
        r = r + 0.012 * glocke(x, 0.05) * glocke(z + 0.137, 0.035)
        m = self.mundlinie(x)
        br = stufe(0.078, 0.038, ax)
        r = r + 0.0085 * self.fuelle * br * (glocke(z - m - 0.010, 0.009) + 1.25 * glocke(z - m + 0.013, 0.011))
        r = r - 0.006 * br * glocke(z - m, 0.004)
        r = r - 0.008 * glocke(x, 0.05) * glocke(z + 0.185, 0.014)
        r = r + (0.020 if self.frau else 0.026) * glocke(x, 0.044 if self.frau else 0.055) * glocke(z + 0.232, 0.034)
        r = r - self.alter * 0.006 * glocke(ax - 0.062 - (-0.07 - z) * 0.35, 0.007) * glocke(z + 0.095, 0.035)
        return r

    def vorn(self, x, z, h=0.0):
        """Punkt auf dem Gesicht zu Ansicht-Koordinaten (x, z)."""
        x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float))
        dz = np.clip(z / self.az / np.where(z < 0, 1.07, 1.0), -0.99, 0.99)
        ta = self.breite(dz)
        dx = x / (self.ax * ta)
        dy = -np.sqrt(np.clip(1 - dx ** 2 - dz ** 2, 0.0004, 1))
        return self.K(np.stack([dx, dy, dz], -1), h)

    def richtungen(self, fein=1.0):
        nu, nv = self.b.n(64 * fein), self.b.n(52 * fein)
        t = np.linspace(-PI, PI, nu, endpoint=False)
        a = t - 0.55 * np.sin(t)          # dichter im Gesicht
        s = np.linspace(-1, 1, nv)
        e = (s + 0.12 * np.sin(PI * s)) * PI / 2 * 0.998
        A, E = np.meshgrid(a, e)
        return A, np.stack([np.sin(A) * np.cos(E), -np.cos(A) * np.cos(E), np.sin(E)], -1)

    def haut_bauen(self, lippen, bartschatten, rouge, lidschatten, haube):
        A, d = self.richtungen()
        P = self.K(d)
        x, y, z = P[..., 0].ravel(), P[..., 1].ravel(), P[..., 2].ravel()
        ax = np.abs(x)
        vorn = (y < 0).astype(float)
        h = F(self.haut)
        c = np.broadcast_to(h, (x.size, 3)).copy()
        rot = np.clip(h * np.array([1.0, 0.50, 0.46]), 0, 1)
        c = misch(c, rot, rouge * vorn * (glocke(ax - 0.11, 0.045) * glocke(z + 0.075, 0.035) + 0.6 * glocke(x, 0.03) * glocke(z + 0.062, 0.025)))
        c = misch(c, h * 0.62, 0.35 * vorn * glocke(ax - self.ax_auge, 0.05) * glocke(z - self.az_auge, 0.036))
        if bartschatten:
            m = vorn * stufe(-0.075, -0.12, z) * (1 - 0.8 * glocke(x, 0.05) * glocke(z + 0.137, 0.02))
            c = misch(c, h * np.array([0.42, 0.45, 0.52]), bartschatten * m)
        m = self.mundlinie(x)
        lo = np.where(z > m, 0.0165 * (1 - 0.25 * glocke(x, 0.009)), 0.021) * self.fuelle ** 0.5
        im = vorn * stufe(1.12, 0.8, ((z - m) / lo) ** 2 + (x / 0.070) ** 2)
        lipp = F(lippen) if lippen else np.clip(h * np.array([0.86, 0.50, 0.47]) + np.array([0.075, 0.012, 0.016]), 0, 1)
        c = misch(c, lipp, im * (0.95 if lippen else 0.75))
        if haube:  # Sturmhaube: Stoff überall außer im Augenschlitz
            stoff = F(haube)
            schlitz = vorn * stufe(1.1, 0.92, (x / 0.165) ** 4 + ((z - 0.012) / 0.062) ** 4)
            c = misch(stoff, c, schlitz)
        self.b.flaeche(self.druck(P), "haut" if not haube else "stoff", c, zu_u=True, kappen=False)
        if not haube:
            t = np.linspace(-0.069, 0.069, self.b.n(14, 9))
            r = (0.0034 if self.b.portrait else 0.0055) * (1 - (np.abs(t) / 0.073) ** 4 * 0.6)
            self.b.rohr(self.vorn(t, self.mundlinie(t), 0.0005), r, "haut", h * 0.16 + np.array([0.02, 0, 0]), seg=8, bezug=(0, 0, 1))

    def ohren(self, haut):
        for s in (1, -1):
            nu, nv = self.b.n(20, 12), self.b.n(14, 8)
            a, e = np.meshgrid(np.linspace(0, 2 * PI, nu, endpoint=False), np.linspace(-PI / 2, PI / 2, nv))
            d = np.stack([np.sin(e), np.cos(e) * np.cos(a), np.cos(e) * np.sin(a)], -1)
            p = d * np.array([0.022, 0.036, 0.056])
            r = np.sqrt((d[..., 1]) ** 2 + (d[..., 2]) ** 2)
            p[..., 0] -= 0.026 * glocke(r, 0.55) * (d[..., 0] > 0)
            p[..., 1] *= 1 + 0.25 * d[..., 2]
            p = p @ dreh("Z", -24)[:3, :3].T
            p[..., 0] *= s
            f = misch(F(haut), F(haut) * np.array([.75, .42, .38]), 0.6 * glocke(r, 0.5) * (d[..., 0] > 0)).reshape(-1, 3)
            self.b.flaeche(p + np.array([s * 0.207, 0.028, -0.028]), "haut", f, zu_u=True)

    def augen(self, iris, blick, lid, lidschatten, zorn):
        b, R = self.b, self.r_auge
        g = einheit(np.asarray(blick, float))
        for s in (1, -1):
            x = s * self.ax_auge
            ober = self.vorn(x, self.az_auge)
            m = ober + np.array([0, R * 0.66, 0])
            gs = einheit(g + np.array([-s * 0.03, 0, 0]))
            i_r = 0.62 if b.portrait else 0.74

            def bemalt(d, gs=gs):
                w = np.arccos(np.clip(d @ gs, -1, 1))
                c = np.broadcast_to(F("#f6f1ea"), (len(d), 3))
                q = np.clip(w / i_r, 0, 1)
                hell = misch(np.clip(F(iris) * 0.55, 0, 1), np.clip(F(iris) * 1.7 + 0.02, 0, 1), stufe(.3, .9, q) * (0.6 - 0.4 * d[:, 2]))
                hell = misch(hell, F(iris) * 0.18, stufe(.82, 1, q))
                c = misch(c, hell, stufe(i_r + 0.03, i_r - 0.03, w))
                return misch(c, "#0a0706", stufe(i_r * .52 + .03, i_r * .52 - .03, w))
            nu, nv = b.n(28), b.n(24)
            # Pol zeigt in Blickrichtung, damit Iris und Pupille rund bleiben
            a, e = np.meshgrid(np.linspace(0, 2 * PI, nu, endpoint=False), np.linspace(0.001, PI * 0.75, nv))
            q = einheit(np.cross(gs, [0, 0, 1.0]))
            o = np.cross(q, gs)
            d = (np.cos(e)[..., None] * gs + np.sin(e)[..., None] * (np.cos(a)[..., None] * q + np.sin(a)[..., None] * o))
            b.flaeche(m + d * R, "auge", bemalt(d.reshape(-1, 3)), zu_u=True)
            for wo, gr in (((-0.24, 0.26), 0.15), ((0.2, -0.22), 0.07)):
                p = einheit(gs + q * wo[0] * -1 * (1 if q[0] < 0 else -1) + o * wo[1])
                b.kugel(m + p * R * 1.0, (R * gr, R * 0.05, R * gr), "licht", "#ffffff", seg=10)
            # Lider: Schalen, die eine Mandelform frei lassen
            na, ne = b.n(26), b.n(12)
            av = np.linspace(-1.45, 1.45, na)
            form = np.clip(np.cos(av * 1.18), 0, 1) ** 0.62
            innen = -s * av                                    # >0 zur Nase
            oben = (0.60 * lid + (0.03 if self.frau else -0.03)) * form - 0.16 * zorn * np.clip(innen, 0, 1) * form + (0.06 if self.frau else 0) * np.clip(-innen, 0, 1)
            unten = -(0.50 - 0.10 * self.laecheln) * form + (0.05 if self.frau else 0) * np.clip(-innen, 0, 1)
            unten = np.minimum(unten, oben - 0.001)
            schal = lambda E, A, r: m + (r[..., None] if np.ndim(r) else r) * np.stack([np.sin(A) * np.cos(E), -np.cos(A) * np.cos(E), np.sin(E)], -1)
            l = np.linspace(0, 1, ne)[:, None]
            hautf = F(self.haut) * 0.92
            deckel = F(lidschatten) if lidschatten else F(self.haut) * np.array([.72, .6, .58])
            Eo = oben[None] + (1.5 - oben[None]) * l
            c = misch(deckel, hautf, stufe(0.25, 0.75, np.repeat(l, na, 1))).reshape(-1, 3)
            b.flaeche(schal(Eo, av[None], R * (1.09 - 0.05 * l)), "haut", c)
            Eu = unten[None] + (-1.5 - unten[None]) * l
            b.flaeche(schal(Eu, av[None], R * (1.06 - 0.04 * l)), "haut", hautf)
            # Wimpernrand
            w = np.linspace(-1.25, 1.25, b.n(20, 10))
            eo = np.interp(w, av, oben)
            aussen = np.clip(-np.interp(w, av, innen) / 1.2, 0, 1)
            if self.frau:
                eo = eo + 0.16 * aussen ** 3
            dick = R * ((0.055 if not self.frau else 0.095) * (1.0 if b.portrait else 1.35)) * (0.35 + 0.65 * np.cos(w * 1.1)) * (1 + 0.6 * aussen * self.frau)
            b.rohr(schal(eo, w, R * 1.10), dick, "haar", "#150d0b", seg=7, bezug=(0, 0, 1))

    def brauen(self, col, st, zorn):
        if not st:
            return
        t = np.linspace(0, 1, self.b.n(14, 8))
        for s in (1, -1):
            x = s * (0.034 + 0.098 * t)
            z = self.az_auge + (0.068 if self.b.portrait else 0.078) + 0.016 * np.sin(PI * t * 0.85) - 0.012 * t + zorn * 0.024 * (t - 0.45) + (0.008 if s * self.schief > 0 else 0)
            dick = (0.0075 if self.frau else 0.0112) * st * (1.0 if self.b.portrait else 1.3) * (0.55 + 0.75 * np.sin(PI * np.clip(t * 0.8 + 0.18, 0, 1)))
            p = self.vorn(x, z, 0.002)
            self.b.rohr(p, dick, "haar", col, seg=9, bezug=(0, 0, 1), flach=0.62)

    # -- Haare

    def linie(self, A, stirn=0.152, schlaefe=0.112, kotelette=-0.02, nacken=-0.15, ecken=0.0):
        """Haaransatz als Höhe über dem Winkel A (0 vorn)."""
        g = np.abs(A) * 180 / PI
        return Kurve([0, 28, 50, 66, 78, 88, 102, 122, 180],
                     [stirn, stirn + ecken, schlaefe + .01, schlaefe - .05, kotelette, kotelette + .01, 0.035, nacken + .03, nacken], 5)(g)

    def straehne(self, P, A, d, k, wild=0.0):
        """Strähnenmuster -1..1, läuft vom Gesicht nach hinten."""
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        q = x * k * (1 + 0.8 * np.clip(-z / 0.26, 0, 1)) + 1.6 * np.sin(y * 13 + x * 5) + wild * np.sin(z * 24 + x * 9)
        seit = stufe(0.55, 0.85, np.abs(d[..., 0]))
        q2 = z * k * 1.0 + 2.2 * np.sin(y * 9)
        g = np.sin(q) * (1 - seit) + np.sin(q2) * seit
        if self.b.portrait:
            g = 0.72 * g + 0.32 * np.sin(q * 2.7 + 1) * (1 - seit) + 0.32 * np.sin(q2 * 2.7 + 1) * seit
        return g

    def haar(self, col, dicke=0.03, form=None, k=70, rille=0.0035, hell=1.5, art="haar", lumpen=0.0, lk=60, wild=0.0, **linie):
        """Haarschale. form(A, d, P) multipliziert die Dicke."""
        A, d = self.richtungen(1.25)
        P = self.K(d)
        m = stufe(-0.012, 0.022, P[..., 2] - self.linie(A, **linie))
        g = self.straehne(P, A, d, k, wild)
        h = dicke * (form(A, d, P) if form else 1.0)
        if lumpen:
            q = np.sin(P[..., 0] * lk + 1.3 * np.sin(P[..., 2] * lk * .7)) * np.sin(P[..., 1] * lk + np.sin(P[..., 0] * lk * .6)) * np.sin(P[..., 2] * lk + 1)
            h = h + lumpen * (np.abs(q) ** 0.6 - 0.35)
            g = np.clip(np.abs(q) ** .5 * 2 - 1, -1, 1)
        h = np.where(m > 0, 0.004 + (h + rille * g) * m ** 0.6, -0.02)
        c = misch(F(col) * 0.55, np.clip(F(col) * hell + 0.004, 0, 1), 0.45 + 0.4 * g).reshape(-1, 3)
        self.b.flaeche(self.druck(self.K(d, h)), art, c, zu_u=True)

    def mantel(self, col, unten=-0.30, weit=0.05, auf=1.05, unten_weit=0.03, k=17, welle=0.012, hell=1.5, vorne_z=0.10, rille=0.008, hinten=0.0, scheitel=0.0, m=None):
        """Volles offenes Haar: Schale um Hinterkopf und Seiten bis `unten`."""
        b = self.b
        nu, nv = b.n(84), b.n(52)
        s = np.linspace(-1, 1, nu)
        v = np.linspace(0, 1, nv)[:, None]
        # von der Stirnmitte über die Seite nach unten
        ob = PI / 2 * 0.98
        z_oben = self.az + weit * 0.9
        Z = z_oben + (unten - z_oben) * v ** 1.0
        t = np.clip(Z / (self.az + weit), -1, 1)
        rund_ = np.sqrt(np.clip(1 - np.clip(t, 0, 1) ** 2.3, 0, 1))
        offen = auf * stufe(vorne_z + 0.10, vorne_z - 0.12, Z)
        u = np.sign(s) * (offen + (PI - offen) * (1 - np.abs(s)))
        u = np.where(s == 0, PI, u)
        gr = np.sin(np.abs(u) * k + 3.0 * np.sin(Z * 13) + 1.2 * np.sin(Z * 31 + u * 2))
        nach = stufe(0.05, unten, Z)
        w = self.ax + weit * (1 + 0.15 * np.sin(Z * 21)) + unten_weit * nach
        tief = np.where(np.cos(u) > 0, self.af, self.ab) + weit * 0.8 + hinten * nach
        r = rund_ + 0.0
        ende = 1 - 0.22 * stufe(0.88, 1.0, v)
        x = np.sin(u) * (w * r * ende + rille * gr + welle * np.sin(Z * 26 + 1.5 * u))
        y = -np.cos(u) * (tief * r * ende + rille * gr + welle * np.sin(Z * 26 + 1.5 * u))
        z = Z + 0.012 * gr * nach + 0.03 * nach * np.cos(u) * 0 + scheitel * np.sin(u) * r
        P = np.stack([x, y, np.broadcast_to(z, x.shape)], -1)
        P = self.druck(P)
        innen = P * np.array([0.90, 0.90, 0.965])
        Q = np.concatenate([P, innen[::-1]], 0)
        c = misch(F(col) * 0.5, np.clip(F(col) * hell + 0.004, 0, 1), 0.45 + 0.42 * gr)
        c = np.concatenate([c, c[::-1] * 0.45]).reshape(-1, 3)
        q = gitterflaechen(2 * nv, nu, False, True)
        i = np.arange(nv - 1)
        o = lambda j: 2 * nv - 1 - j
        q = np.concatenate([q, np.stack([i * nu, (i + 1) * nu, o(i + 1) * nu, o(i) * nu], 1),
                            np.stack([(i + 1) * nu, i * nu, o(i) * nu, o(i + 1) * nu], 1) + nu - 1])
        b.dazu(netz(Q, q, "haar", c), m)

    def locke(self, punkte, radien, col, hell=1.5, k=5, seg=16, dreh_=5.0):
        """Einzelne dicke Strähne oder Zopf."""
        p = np.asarray(punkte, float)
        t = np.linspace(0, 1, self.b.n(18))
        i = np.linspace(0, 1, len(p))
        q = np.stack([Kurve(i, p[:, j], 0.09)(t) for j in range(3)], 1)
        r = Kurve(i, radien, 0.05)(t)
        f = lambda T, W: misch(F(col) * 0.5, np.clip(F(col) * hell + 0.004, 0, 1), 0.45 + 0.42 * np.sin(W * k + T * dreh_))
        self.b.rohr(q, r, "haar", f, seg=seg)

    def bart(self, col, voll=True, dicke=0.022, hell=1.5, schnurr=True, kinn=False):
        A, d = self.richtungen(1.25)
        P = self.K(d)
        x, z = P[..., 0], P[..., 2]
        ax = np.abs(x)
        vorn = (d[..., 1] < 0.12)
        if kinn:
            m = stufe(1.15, 0.8, (x / (0.030 + 0.030 * stufe(-.27, -.19, z))) ** 2 + ((z + 0.222) / 0.044) ** 2)
        else:
            ob = -0.10 + 0.115 * stufe(0.09, 0.185, ax)
            m = stufe(0.012, -0.015, z - ob)
            m = m * (1 - stufe(1.3, 0.75, (x / 0.066) ** 2 + ((z + 0.137) / 0.030) ** 2))
        g = np.sin(x * 95 + 1.5 * np.sin(z * 40)) * 0.6 + np.sin(z * 60 + x * 30) * 0.4
        h = np.where((m > 0) & vorn, 0.002 + (dicke * (1 + 0.8 * stufe(-0.15, -0.26, z)) + 0.003 * g) * m ** 0.6, -0.02)
        c = misch(F(col) * 0.6, np.clip(F(col) * hell + 0.004, 0, 1), 0.45 + 0.4 * g).reshape(-1, 3)
        self.b.flaeche(self.K(d, h), "haar", c, zu_u=True)
        if schnurr:
            self.schnurrbart(col, hell=hell)

    def schnurrbart(self, col, breit=0.072, dick=0.0135, haengend=0.012, hell=1.5):
        t = np.linspace(0, 1, self.b.n(14, 8))
        g = 1.0 if self.b.portrait else 1.15
        for s in (1, -1):
            x = s * (0.001 + breit * t)
            z = -0.105 - haengend * t ** 2 - 0.006 * t
            r = g * dick * (0.8 + 0.5 * np.sin(PI * np.clip(t + .1, 0, 1))) * (1 - 0.75 * t ** 3)
            f = lambda T, W: misch(F(col) * 0.6, np.clip(F(col) * hell + 0.004, 0, 1), 0.5 + 0.4 * np.sin(T * 40 + W * 2))
            self.b.rohr(self.vorn(x, z, 0.004), r, "haar", f, seg=10, bezug=(0, 0, 1), flach=0.7)

    # -- Zubehör

    def brille(self, glas="#17171c", rand="#d8a531", typ="pilot", randart="gold", hoch=0.0, sicht=False):
        b = self.b
        for s in (1, -1):
            nw = b.n(30, 18)
            w = np.linspace(0, 2 * PI, nw, endpoint=False)
            if typ == "pilot":
                rx, rz = 0.069 + 0.006 * np.cos(w) * s, 0.056 * np.where(np.sin(w) < 0, 1.12, 0.78)
            elif typ == "rund":
                rx, rz = 0.056, 0.054
            else:                                              # eckig
                rx = 0.066 / np.maximum(np.abs(np.cos(w)) ** 4 + np.abs(np.sin(w)) ** 4, 1e-6) ** .25
                rz = 0.044 / np.maximum(np.abs(np.cos(w)) ** 4 + np.abs(np.sin(w)) ** 4, 1e-6) ** .25
            cx, cz = s * 0.083, self.az_auge + hoch - (0.006 if typ == "pilot" else 0)
            fl = lambda f: np.stack([cx + rx * f * np.cos(w), -0.262 + 0.55 * (np.abs(cx + rx * f * np.cos(w)) - 0.02) ** 2 * 3 + 0 * w, cz + rz * f * np.sin(w)], 1)
            b.rohr(fl(1.0), 0.006 if randart == "gold" else 0.010, randart, rand, seg=7, bezug=(0, 1, 0), zu=True)
            if not sicht:
                fs = np.linspace(0.02, 1, b.n(8, 5))
                P = np.stack([fl(f) for f in fs])
                c = misch(F(glas), np.clip(F(glas) * 3.2 + 0.05, 0, 1), stufe(cz + .01, cz - .06, P[..., 2])).reshape(-1, 3)
                b.flaeche(P, "glas", c, zu_u=True)
            b.rohr([(s * 0.150, -0.225, cz + .012), (s * 0.205, -0.10, cz + .01), (s * 0.222, 0.04, cz)], 0.006, randart, rand, seg=6, bezug=(0, 0, 1))
        b.rohr([(-0.022, -0.262, cz + .012), (0, -0.268, cz + .018), (0.022, -0.262, cz + .012)], 0.006, randart, rand, seg=6, bezug=(0, 0, 1))

    def ohrringe(self, r=0.034, col="#f5bd3a", perle=False):
        for s in (1, -1):
            if perle:
                self.b.kugel((s * 0.226, 0.01, -0.092), (r,) * 3, "glatt" if perle is True else "gold", col, seg=12)
            else:
                self.b.ring((s * 0.228, 0.012, -0.085 - r), r, 0.0065, "gold", col, achse="y")

    def tuch(self, col, unten=0.085, neig=0.05, dicke=0.014, muster=None, knoten=True, art="stoff"):
        """Kopftuch oder Stirnkappe eng am Kopf."""
        A, d = self.richtungen(1.1)
        P = self.K(d)
        gr = unten - neig * (P[..., 1] / 0.2)
        m = P[..., 2] - gr
        f = 0.0025 * np.sin(P[..., 2] * 90 + 3 * np.sin(A * 3))
        h = np.where(m > -0.012, dicke + f + 0.022 * stufe(.05, .2, P[..., 2]), -0.03)
        c = np.broadcast_to(F(col), (A.size, 3))
        if muster is not None:
            c = muster(A.ravel(), P[..., 2].ravel())
        self.b.flaeche(self.K(d, h), art, c, zu_u=True)
        if knoten:
            y, z = 0.24, unten - neig - 0.01
            self.b.kugel((0, y + .02, z), (0.036, 0.028, 0.028), art, col, seg=12)
            for s in (1, -1):
                self.b.rohr([(s * .01, y + .02, z), (s * .05, y + .045, z - .06), (s * .07, y + .03, z - .13)], [.016, .026, .012], art, col, seg=10, flach=0.35, bezug=(1, 0, 0))

    def band(self, col, z=0.105, neig=0.03, breite=0.022, ab=0.018, art="stoff"):
        A = np.linspace(-PI, PI, self.b.n(48), endpoint=False)
        zz = z - neig * (-np.cos(A))
        dz = zz / self.az
        d = np.stack([np.sin(A) * np.sqrt(1 - dz ** 2), -np.cos(A) * np.sqrt(1 - dz ** 2), dz], 1)
        p = self.K(d, ab * 0.5)
        P = np.stack([p + np.array([0, 0, o * breite]) + einheit(p * [1, 1, 0]) * (ab * 0.6 * math.sqrt(max(0, 1 - o * o))) for o in np.linspace(-1, 1, 7)])
        self.b.flaeche(P, art, col, zu_u=True)

    def schirm(self, col, z=0.095, laenge=0.13, breit=1.02, hinten=False, neig=0.32, art="stoff", unter=None):
        """Mützenschirm."""
        b = self.b
        a = np.linspace(-1, 1, b.n(26))
        r = np.linspace(0, 1, b.n(8, 5))[:, None]
        w = a * breit
        l = laenge * np.sqrt(np.clip(1 - np.abs(a) ** 2.6, 0, 1))
        x = np.sin(w) * 0.222 * (1 + 0.0 * r) + np.sin(w) * l * r * 0.35
        y = -np.cos(w) * 0.226 - l * r
        zz = z - neig * l * r - 0.10 * (x ** 2) / 0.05 * 0.5 + 0.02
        P = np.stack([x, y, zz], -1)
        Q = np.concatenate([P, P[::-1] - np.array([0, 0, 0.012])], 0)
        c = np.concatenate([np.broadcast_to(F(col), (P.shape[0] * P.shape[1], 3)), np.broadcast_to(F(unter or col) * .6, (P.shape[0] * P.shape[1], 3))])
        b.flaeche(Q, art, c, dreh("Z", 180) if hinten else None, zu_v=True, kante=50)

    def kappe(self, col, schirm=None, hinten=False, vorne=None, art="stoff"):
        """Baseballkappe."""
        A, d = self.richtungen(1.1)
        P = self.K(d)
        naht = glocke(((A / (PI / 3) + 0.5) % 1) - 0.5, 0.05)
        m = P[..., 2] - 0.085
        h = np.where(m > -0.015, 0.024 + 0.022 * stufe(0.05, 0.16, P[..., 2]) - 0.003 * naht, -0.03)
        c = np.broadcast_to(F(col), P.shape)
        if vorne:
            c = misch(c, vorne, (np.abs(A) < 0.55) * 1.0)
        c = c * (1 - 0.25 * naht[..., None])
        self.b.flaeche(self.K(d, h), art, c.reshape(-1, 3), zu_u=True)
        self.b.kugel((0, 0, self.az + 0.047), (.016, .016, .008), art, schirm or col, seg=10)
        self.schirm(schirm or col, hinten=hinten, art=art)

    def hut(self, col, band="#1c1a1e", krempe=0.115, hoehe=0.19, art="stoff", kniff=0.05, roll=0.03, neig=-6, sitz=0.10, weit=1.0):
        """Fedora/Panama."""
        r = 0.232 * weit
        pr = [(r * .97, -.03), (r + krempe * .55, -.012), (r + krempe - .004, 0), (r + krempe, .006), (r + krempe - .005, .012), (r + krempe * .5, .006),
              (r + .006, .012), (r + .004, .03), (r + .002, .062), (r - .001, .064), (r - .010, hoehe * .72), (r - .032, hoehe * .95), (r - .07, hoehe * 1.02), (r * .35, hoehe * .99), (.001, hoehe * .97)]
        fa = [col] * 6 + [band] * 3 + [col] * 6

        def form(P, w):
            rr = np.hypot(P[..., 0], P[..., 1])
            kr = stufe(r + .01, r + krempe, rr)
            P = P.copy()
            P[..., 2] += roll * kr * np.abs(np.sin(w)) ** 2 * 1.3 - roll * 0.9 * kr * np.clip(np.cos(w), 0, 1)
            oben = stufe(hoehe * .6, hoehe * .95, P[..., 2])
            P[..., 2] -= kniff * oben * glocke(P[..., 0], 0.05) * (0.7 + 0.5 * -P[..., 1] / .2)
            P[..., 0] *= 1 - 0.22 * oben * np.clip(-P[..., 1] / .2, 0, 1)
            return P
        self.b.dreher(pr, art, fa, schieb(0, 0.012, sitz) @ dreh("X", -neig * -1), sx=0.98, sy=1.06, seg=56, verform=form, kante=35)

    def tellermuetze(self, col, rand, schirm="#15151a", abzeichen="#f5c23a", weit=0.30, kordel="#f5c23a", hoch=0.12):
        """Uniform- und Kapitänsmütze."""
        r = 0.232
        pr = [(r - .01, -.03), (r, -.028), (r + .003, .035), (r + .001, .042), (r + .02, .05), (weit - .012, hoch - .025), (weit, hoch - .008), (weit - .012, hoch + .010), (weit * .6, hoch + .022), (.001, hoch + .026)]
        fa = [rand] * 4 + [col] * 6

        def form(P, w):
            P = P.copy()
            P[..., 2] += 0.05 * stufe(.05, hoch, P[..., 2]) * np.clip(np.cos(w), -0.6, 1)
            return P
        M = schieb(0, 0.012, 0.115) @ dreh("X", 4)
        self.b.dreher(pr, "stoff", fa, M, sx=0.98, sy=1.05, seg=56, verform=form, kante=45)
        self.schirm(schirm, z=0.092, laenge=0.10, neig=0.62, art="leder")
        w = np.linspace(-1.0, 1.0, self.b.n(20))
        self.b.rohr(anw(M, np.stack([np.sin(w) * (r + .012) * .98, -np.cos(w) * (r + .014) * 1.05, np.full_like(w, -.012)], 1)), 0.007, "gold", kordel, seg=7, bezug=(0, 0, 1))
        self.b.kugel(anw(M, np.array([0, -(r + .03) * 1.05, .055])), (.026, .012, .030), "gold", abzeichen, seg=14)

    def helm(self, col, rand=0.03, tief=0.02, riemen="#3b3222", art="stoff", glanz=False, rippe=None):
        r = 0.252
        pr = [(r * .96, tief - .005), (r + rand, tief - .012), (r + rand + .003, tief), (r + rand * .4, tief + .012), (r + .008, tief + .05), (r - .004, tief + .11), (r - .045, tief + .185), (r - .11, tief + .232), (.10, tief + .253), (.001, tief + .262)]

        def form(P, w):
            P = P.copy()
            if rippe:
                P[..., 2] += 0.022 * glocke(P[..., 0], .028) * stufe(tief + .08, tief + .16, P[..., 2])
            else:
                P[..., 2] -= 0.03 * stufe(tief + .06, tief, P[..., 2]) * (np.abs(np.sin(w)) ** 2 - 0.2)
            return P
        self.b.dreher(pr, art, col, schieb(0, 0.012, 0.045), sx=0.98, sy=1.06, seg=56, kante=50, verform=form)
        if riemen:
            for s in (1, -1):
                self.b.rohr([(s * .222, -.02, .07), (s * .213, -.055, -.09), (s * .14, -.10, -.225), (0, -.135, -.272)], .009, "leder", riemen, seg=7, bezug=(1, 0, 0), flach=0.6)


# ---------------------------------------------------------------- Muster

def streuung(saat, n, s=(-0.75, 0.75), z=(0.45, 1.32), mind=0.1):
    r = np.random.default_rng(saat)
    pk = []
    for _ in range(4000):
        p = (r.uniform(*s), r.uniform(*z))
        if all((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 > mind ** 2 for q in pk):
            pk.append(p)
        if len(pk) == n:
            break
    return np.array(pk), r


def hawaii(grund, blueten, blatt, saat=1, gross=0.056, mitte="#ffd84a"):
    """Blumenmuster als Farbfunktion über (u, z)."""
    pk, r = streuung(saat, 90, mind=0.125)
    dreh_ = r.uniform(0, 6, len(pk))
    wahl = r.integers(0, len(blueten), len(pk))
    bl, r2 = streuung(saat + 50, 130, mind=0.085)
    bd = r2.uniform(0, PI, len(bl))

    def f(u, z):
        s = np.asarray(u) * 0.2
        c = np.broadcast_to(F(grund), (len(s), 3)).copy()
        for (px, pz), w in zip(bl, bd):
            a, b = (s - px) * math.cos(w) + (z - pz) * math.sin(w), -(s - px) * math.sin(w) + (z - pz) * math.cos(w)
            t = a / 0.055
            c = misch(c, blatt, stufe(1.15, 0.85, np.abs(b) / (0.018 * np.clip(1 - t * t, 1e-3, 1))) * (np.abs(t) < 1))
        for (px, pz), w, k in zip(pk, dreh_, wahl):
            q, a = np.hypot(s - px, z - pz), np.arctan2(z - pz, s - px) + w
            c = misch(c, blueten[k], stufe(1.08, 0.92, q / (gross * (0.62 + 0.38 * np.abs(np.cos(2.5 * a))))))
            c = misch(c, mitte, stufe(1.15, 0.85, q / (gross * 0.24)))
        return c
    return f


def punkte(grund, punkt, abst=0.075, r=0.02):
    def f(u, z):
        s = np.asarray(u) * 0.2
        j = np.round(z / abst)
        x = s + (j % 2) * abst / 2
        q = np.hypot(x - np.round(x / abst) * abst, z - j * abst)
        return misch(grund, punkt, stufe(r * 1.12, r * .88, q))
    return f


def ringel(a, b, breite=0.05, anteil=0.5):
    return lambda u, z: misch(a, b, stufe(anteil + .06, anteil - .06, (np.asarray(z) % breite) / breite))


def karo(a, b, c, w=0.075):
    def f(u, z):
        s = np.asarray(u) * 0.2
        p = stufe(.44, .5, np.abs((s % w) / w - .5) + .22) + stufe(.44, .5, np.abs((z % w) / w - .5) + .22)
        return np.where((p > 1.5)[:, None], F(c), misch(a, b, p / 2 * 1.2))
    return f


def tarn(farben, saat=3):
    r = np.random.default_rng(saat)
    ph = r.uniform(0, 6, (len(farben), 4))

    def f(u, z):
        s = np.asarray(u) * 0.2
        c = np.broadcast_to(F(farben[0]), (len(s), 3)).copy()
        for i, fa in enumerate(farben[1:]):
            p = ph[i]
            q = np.sin(s * 23 + p[0] + 2 * np.sin(z * 17 + p[1])) + np.sin(z * 31 + p[2] + 2 * np.sin(s * 19 + p[3]))
            c = misch(c, fa, stufe(.45, .55, q))
        return c
    return f


def am_glied(muster, umfang=0.4, versatz=0.0):
    """Rumpfmuster (u, z) auf Ärmel und Hosenbeine übertragen: t 0..1 entlang, Winkel w."""
    return lambda t, w: muster(np.where(w > PI, w - 2 * PI, w) * umfang + versatz, 1.2 - t * 0.5)


# ---------------------------------------------------------------- Kleidungsstücke

def grundkleid(k, unten, oben, bund=0.78, ausschnitt=None, art="stoff"):
    """Rumpf bemalen: Hose bis `bund`, darüber Hemd bis zum Ausschnitt (f(u) = Höhe), darüber Haut."""
    def col(u, z):
        o = oben(u, z) if callable(oben) else np.broadcast_to(F(oben if oben else k.haut), (len(u), 3))
        n = unten(u, z) if callable(unten) else np.broadcast_to(F(unten), (len(u), 3))
        c = np.where((z < bund)[:, None], n, o)
        if ausschnitt:
            c = misch(c, k.haut, stufe(-0.004, 0.004, z - ausschnitt(u)))
        return c
    k.rumpf(col, art)


RUNDHALS = lambda u: 1.225 + 0.02 * (1 - np.cos(u))
VAUS = lambda tief: (lambda u: 1.235 - tief * np.clip(1 - np.abs(u) / 0.62, 0, 1) + 0.03 * np.clip(np.abs(u) / PI, 0, 1))
TRAEGER = lambda u: 1.11 + 0.14 * np.exp(-((np.abs(u) - 0.86) / 0.3) ** 2) + 0.06 * (np.abs(u) > 2.2) - 0.0


def sakko(k, col, revers=None, z0=0.55, knopf=0.86, weit=0.026, breit=0.42, offen=0.12, art="stoff", knoepfe=None, zweireihig=False, glanz=None, aermel=0.96, revers_art=None, spitz=True, hoch=1.235):
    """Jackett oder Mantel mit Revers. Der Ausschnitt läuft vom Schlüsselbein zum Knopf."""
    def a(z):
        return 0.02 + 0.62 * stufe(knopf, 1.24, z) ** 1.0 + offen * stufe(knopf - 0.02, z0, z)
    ab = lambda z: weit + 0.02 * stufe(0.72, z0, z) + 0.035 * stufe(0.6, 0.3, z)
    k.schicht(z0, 1.245, ab, col, art, a, lambda z: 2 * PI - a(z), falten=0.0022, dicke=0.016)
    rc = revers or (np.clip(F(col) * 1.25, 0, 1) if not callable(col) else "#222222")
    zu = 0.30 if zweireihig else 0.0

    def br(z):
        t = (z - knopf) / (1.225 - knopf)
        t = min(max(t, 0), 1)
        return breit * (0.10 + 0.90 * min(1, t / 0.70)) * (1 if t < 0.72 or not spitz else max(0.35, 1 - (t - 0.72) * 2.4))
    for s in (1, -1):
        l = (lambda z: a(z) - 0.01) if s > 0 else (lambda z: -a(z) - br(z))
        r = (lambda z: a(z) + br(z)) if s > 0 else (lambda z: -a(z) + 0.01)
        k.schicht(knopf, 1.228, lambda z: ab(z) + 0.011, rc, revers_art or art, l, r, dicke=0.012, nu=12, nv=26)
    k.kragen(rc(np.zeros(1), np.array([1.2]))[0] if callable(rc) else rc, offen=0.62, hoehe=0.055, spitze=0.02, art=revers_art or art, weit=0.014)
    if knoepfe:
        if zweireihig:
            for s in (1, -1):
                k.knoepfe([knopf - 0.02, knopf - 0.10], s * 0.36, weit + 0.012, knoepfe, 0.0125, "gold")
        else:
            k.knoepfe([knopf - 0.025, knopf - 0.11], 0.09, weit + 0.008, knoepfe, 0.011)
    k.arme(aermel, col if not callable(col) else am_glied(col), art, weit=0.02, falten=0.003)


def bluse(k, col, z0=0.63, offen=0.0, kragen=True, aermel=0.5, weit=0.014, knoepfe="#f8efd8", art="stoff", spitze=0.055, tief=0.99, kcol=None, falten=0.003, buendchen=None):
    """Hemd: offen > 0 lässt vorne den Winkel frei (offen getragen), sonst nur Kragenausschnitt."""
    def a(z):
        return offen * (0.75 + 0.25 * stufe(1.0, z0, z)) + 0.42 * stufe(tief, 1.24, z) + 0.004
    ab = lambda z: weit + 0.012 * stufe(0.72, z0, z)
    k.schicht(z0, 1.248, ab, col, art, a, lambda z: 2 * PI - a(z), falten=falten)
    if kragen:
        kc = kcol or (np.clip(F(col) * 1.0, 0, 1) if not callable(col) else col(np.zeros(1), np.array([1.31]))[0])
        k.kragen(kc, offen=0.42 + offen * .3, hoehe=0.055, spitze=spitze, art=art)
    if knoepfe and not offen:
        k.schicht(z0, tief, lambda z: ab(z) + 0.004, (lambda u, z: col(u, z) * 0.93) if callable(col) else F(col) * 0.93, art, lambda z: -0.08, lambda z: 0.08, dicke=0.008, nu=6, nv=20)
        k.knoepfe(np.arange(z0 + 0.05, tief, 0.085), 0, weit + 0.012, knoepfe, 0.008)
    if aermel is not None:
        k.arme(aermel, am_glied(col) if callable(col) else col, art, weit=weit + 0.006, falten=falten, buendchen=buendchen)


def krawatte(k, col, ab=0.012, unten=0.80):
    br = lambda z: 0.10 + 0.17 * stufe(1.2, unten + .06, z) - 0.2 * stufe(unten + 0.05, unten - .005, z)
    k.schicht(unten, 1.20, ab, col, "glatt", lambda z: -br(z), lambda z: br(z), dicke=0.012, nu=10, nv=24)
    k.b.kasten(k.punkt(0, 1.205, ab + 0.004), (0.05, 0.034, 0.04), "glatt", col(np.zeros(1), np.array([1.2]))[0] if callable(col) else col, rund=0.5)


def rock(k, col, z0=0.42, weit=0.03, z1=0.80, falten=0.010, art="stoff", schwung=0.06):
    k.schicht(z0, z1, lambda z: 0.012 + (weit + schwung * 0) * stufe(z1 - 0.1, z0, z), col, art, falten=0, nu=64, saat=2) if not falten else \
        k.schicht(z0, z1, lambda z: 0.012 + (weit + schwung) * stufe(z1 - 0.06, z0, z) ** 0.9, col, art, falten=falten * 0.5, nu=72, saat=2)


def streifenbein(grund, streif, breite=0.80):
    """Seitliche Streifen außen (für Trainingsanzüge)."""
    def f(s):
        aussen = 0.0 if s > 0 else PI
        return lambda t, w: misch(grund, streif, stufe(breite, breite * .8, np.abs(np.abs((w - aussen + PI) % (2 * PI) - PI) - 0.0)) * (1 - glocke(((w - aussen + PI) % (2 * PI)) - PI, .16)))
    return f


# ---------------------------------------------------------------- Die Figuren
# Jede Funktion bekommt den Körper k (je Pose neu) und liefert über `kopf` den Kopf (einmal gebaut).

HAUT = {1: "#f2c4a0", 2: "#e4ab82", 3: "#cf9164", 4: "#b0754a", 5: "#8a5534", 6: "#643b25"}
FIGUREN = {}


def figur(name, haut, frau=False, gr=1.0, grund=("#6fb7d6", "#2c5b86"), **koerper):
    def deko(cls):
        FIGUREN[name] = dict(klasse=cls, haut=HAUT[haut], frau=frau, gr=gr, grund=grund, koerper=koerper)
        return cls
    return deko


def nackenhaar(kf, col, p):
    for x, l in p:
        kf.locke([(x, .17, -.06), (x * 1.15, .235, -.16), (x * 1.25, .215, -l)], [.045, .05, .018], col)


@figur("spieler_a", 3, breite=1.03, grund=("#ffb35c", "#d9455f"))
class SpielerA:
    muster = staticmethod(hawaii("#0f9aa0", ["#ff6b5a", "#fff0d8", "#ffb52e"], "#0a5f6b", 4))

    def kopf(b, **a):
        kf = Kopf(b, haut=a["haut"], blick=a["blick"], iris="#5c3515", braue="#1d120d", brauen=1.1, laecheln=0.8, schief=0.5, bartschatten=0.35)
        kf.haar("#21140f", 0.036, lambda A, d, P: 1 + 0.9 * stufe(.1, .26, P[..., 2]) * stufe(.6, -.6, d[..., 1]), lumpen=0.014, lk=52, kotelette=-.05, hell=2.0)
        kf.schnurrbart("#21140f", hell=1.9)

    def kleid(k):
        grundkleid(k, "#efe3c8", "#fbf7ee", ausschnitt=TRAEGER)
        k.guertel("#5a341c")
        k.beine("#efe3c8", saum=1.12)
        k.schuhe("#8a4b25", "#2c1a10")
        bluse(k, SpielerA.muster, offen=0.40, aermel=0.5, z0=0.62, spitze=0.07, kcol="#0f9aa0", weit=0.02)
        k.kette(0.125, anhaenger="#ffd050", ab=0.010)


@figur("spieler_b", 5, frau=True, gr=0.98, grund=("#7be0d0", "#3a59b8"))
class SpielerB:
    def kopf(b, **a):
        kf = Kopf(b, frau=True, haut=a["haut"], blick=a["blick"], iris="#3c2212", braue="#140c0a", laecheln=0.8, schief=-0.4, lippen="#b3264a", lippenfuelle=1.25, lidschatten="#8a3f8f", nase=1.05)
        kf.haar("#1d120f", 0.125, lambda A, d, P: 0.55 + 0.45 * stufe(-.15, .1, P[..., 2]) - 0.35 * stufe(.5, -.9, d[..., 1]) * stufe(.22, .1, P[..., 2]), lumpen=0.030, lk=42, stirn=.125, schlaefe=.085, kotelette=-.09, nacken=-.2, hell=2.4)
        kf.ohrringe(0.042)

    def kleid(k):
        grundkleid(k, "#3c63a8", "#ffffff", ausschnitt=VAUS(.09))
        k.guertel("#f4f0e8", schnalle="#f0b93a")
        k.beine("#3c63a8", saum=0.95, weite=0.95)
        k.schuhe("#e8318a", "#7a1448", "pumps")
        sakko(k, "#e8318a", "#ff5aa8", z0=0.60, knopf=0.84, breit=0.40, knoepfe="#f5c23a", aermel=0.78)
        k.kette(0.07, 0.006)


@figur("spieler_c", 1, gr=1.03, grund=("#ff9ec4", "#3fa7c9"))
class SpielerC:
    def kopf(b, **a):
        kf = Kopf(b, haut=a["haut"], blick=a["blick"], iris="#2f7fb0", braue="#8a5a26", brauen=1.0, laecheln=0.5, schief=0.8, bartschatten=0.5, lid=0.88)
        kf.haar("#d79a45", 0.045, lambda A, d, P: 0.75 + 1.1 * stufe(.06, .22, P[..., 2]) * stufe(.5, -.7, d[..., 1]) * (1 + .3 * np.sin(P[..., 0] * 9 + .6)), k=52, rille=0.007, kotelette=-.06, hell=1.45, wild=1.2)
        nackenhaar(kf, "#d79a45", [(-.09, .21), (0, .22), (.09, .21)])

    def kleid(k):
        grundkleid(k, "#f7f2e6", "#1fb5b5", ausschnitt=RUNDHALS)
        k.guertel("#f0e6d0", schnalle="#d8a531")
        k.beine("#f7f2e6", saum=1.1)
        k.schuhe("#f2e8d6", "#a08560")
        sakko(k, "#f7f2e6", "#ffffff", offen=0.32, knopf=0.88, aermel=0.80, breit=0.46)


@figur("spieler_d", 2, frau=True, grund=("#ffc14d", "#b3304c"))
class SpielerD:
    def kopf(b, **a):
        kf = Kopf(b, frau=True, haut=a["haut"], blick=a["blick"], iris="#3f7d43", braue="#5a2414", laecheln=0.7, schief=0.7, lippen="#c22a2f", lidschatten="#9a5a3a", zorn=0.25)
        kf.haar("#9c3015", 0.055, lambda A, d, P: 1 + .5 * stufe(.05, .25, P[..., 2]), k=44, rille=0.008, hell=1.9, wild=1.0, stirn=.135)
        kf.mantel("#9c3015", unten=-0.36, weit=0.075, unten_weit=0.055, auf=0.98, hell=1.9)
        for s in (1, -1):
            kf.locke([(s * .10, -.20, .19), (s * .19, -.20, .10), (s * .235, -.15, -.03), (s * .225, -.15, -.15)], [.03, .042, .042, .014], "#9c3015", hell=1.9)
        kf.ohrringe(0.03)

    def kleid(k):
        grundkleid(k, "#2f4f86", "#d8262f", ausschnitt=VAUS(.07))
        k.guertel("#1b1718", schnalle="#d9d9e0")
        k.beine("#2f4f86", weite=0.9, saum=0.85)
        k.schuhe("#1e191b", "#0e0b0c", "stiefel")
        sakko(k, "#26222a", "#38323d", z0=0.74, knopf=0.80, offen=0.30, breit=0.46, art="leder")
        k.kette(0.06, 0.005)


@figur("dealer_a", 6, breite=1.05, grund=("#ffcf5c", "#c8382e"))
class DealerA:
    def kopf(b, **a):
        kf = Kopf(b, hut=True, haut=a["haut"], blick=a["blick"], iris="#3a2010", braue="#0e0807", laecheln=1.0, schief=0.3, nase=1.15, lippenfuelle=1.25)
        kf.haar("#120b0a", 0.012, lumpen=0.004, lk=90, kotelette=-.05)
        kf.bart("#1c1110", kinn=True, dicke=0.012)
        r = .243
        kf.b.dreher([(r * .96, -.01), (r + .062, -.06), (r + .066, -.052), (r + .008, .03), (r + .004, .05), (r - .004, .12), (r - .035, .165), (r - .12, .185), (.001, .188)], "stoff",
                    ["#e8392e"] * 4 + ["#fff4e0"] * 1 + ["#e8392e"] * 4, schieb(0, .012, .125) @ dreh("X", -5), sx=.98, sy=1.05, seg=52)

    def kleid(k):
        rot = "#26262f"
        grundkleid(k, rot, "#ffffff", ausschnitt=RUNDHALS)
        sb = streifenbein(rot, "#f0402f")
        k.beine(lambda t, w: np.where((np.cos(w) > 0)[:, None], sb(1)(t, w), sb(-1)(t, w)), weite=1.05, saum=0.95)
        k.schuhe("#fafafa", "#e8392e", streifen="#e8392e")
        a = lambda z: 0.012 + 0.5 * stufe(1.02, 1.24, z)
        k.schicht(0.66, 1.248, 0.026, rot, "glatt", a, lambda z: 2 * PI - a(z), falten=0.003)
        k.schicht(0.65, 0.70, 0.03, "#17171d", nv=6)
        k.kragen("#e8392e", offen=0.5, hoehe=0.05, spitze=0.01)
        k.arme(0.95, lambda t, w: np.where((np.cos(w) > 0)[:, None], sb(1)(t, w), sb(-1)(t, w)), "glatt", weit=0.02, buendchen="#17171d")
        k.kette(0.13, 0.013, ab=0.034, anhaenger="#ffcf45")


@figur("dealer_b", 3, frau=True, gr=0.97, grund=("#b48bff", "#e0478e"))
class DealerB:
    def kopf(b, **a):
        kf = Kopf(b, frau=True, haut=a["haut"], blick=a["blick"], iris="#6a4420", braue="#3a2010", laecheln=1.0, schief=-0.5, lippen="#e0478e", lidschatten="#3fa7d6")
        kf.haar("#4a2614", 0.036, k=60, rille=0.005, hell=1.8, stirn=.13)
        kf.band("#ffe14d", z=.125, neig=.0, breite=.024)
        kf.kugel = None
        b.ring((.17, .10, .20), .045, .022, "stoff", "#e0478e", dreh("Y", 0), achse="x")
        for dx, dy, l in ((0, 0, -.20), (.05, -.03, -.12), (.03, .06, -.16), (-.02, .04, -.10)):
            kf.locke([(.16, .09, .20), (.25 + dx, .10 + dy, .25), (.32 + dx, .10 + dy, .10), (.29 + dx, .08 + dy, l)], [.03, .062, .064, .018], "#4a2614", hell=1.8)
        kf.ohrringe(0.036, "#ffe14d")

    def kleid(k):
        blau = "#5f8fcb"
        grundkleid(k, "#7a3fb0", "#ff6fb0", bund=0.74, ausschnitt=RUNDHALS)
        k.beine("#7a3fb0", "glatt", weite=0.80, saum=0.7, falten=0.001)
        k.schuhe("#ffffff", "#ffd23a", streifen="#e0478e")
        for s in (1, -1):
            f = k.h.fuss[s]
            k.b.rohr([anw(f, np.array([0, .005, z])) for z in (-.015, .02, .06, .1)], [.058, .062, .060, .054], "stoff", "#ffe14d", seg=14)
        a = lambda z: 0.36 + 0.3 * stufe(.95, 1.24, z)
        k.schicht(0.80, 1.245, 0.024, blau, "stoff", a, lambda z: 2 * PI - a(z), falten=0.0025)
        k.schicht(0.785, 0.83, 0.028, F(blau) * .75, "stoff", a, lambda z: 2 * PI - a(z), nv=6)
        k.kragen(blau, offen=0.62, hoehe=0.05, spitze=0.05)
        k.arme(0.62, blau, weit=0.018, buendchen=F(blau) * 1.35)


@figur("dealer_c", 1, gr=1.02, grund=("#8ed06c", "#1f6f7c"))
class DealerC:
    muster = staticmethod(hawaii("#f08a24", ["#7a2a12", "#ffe08a"], "#c85a12", 9, 0.05, "#ffffff"))

    def kopf(b, **a):
        kf = Kopf(b, haut=a["haut"], blick=a["blick"], iris="#6a4a28", braue="#5a3a1e", laecheln=0.4, schief=0.9, bartschatten=0.6, kiefer=0.95, nase=1.15)
        kf.haar("#7a4a24", 0.034, lambda A, d, P: 1 + .5 * stufe(.1, .25, P[..., 2]), k=56, rille=0.006, kotelette=-.075, wild=.8, hell=1.7)
        nackenhaar(kf, "#7a4a24", [(-.13, .29), (-.05, .33), (.05, .33), (.13, .29), (0, .30)])
        kf.schnurrbart("#6a3f1e", breit=.062, dick=.010, haengend=.035)
        kf.brille(glas="#3a1f12")

    def kleid(k):
        grundkleid(k, "#4a78b8", None)
        k.guertel("#3a2417", schnalle="#e8c050")
        k.beine("#4a78b8", saum=1.35, weite=0.95)
        k.schuhe("#6a3d1e", "#2c1a10")
        bluse(k, DealerC.muster, z0=0.66, aermel=0.52, tief=0.98, spitze=0.08, kcol="#f08a24")
        k.kette(0.10, 0.006, ab=0.006)


@figur("kaempfer_a", 4, gr=1.06, breite=1.22, dick=1.08, grund=("#c9ced6", "#4a5568"))
class KaempferA:
    def kopf(b, **a):
        kf = Kopf(b, haut=a["haut"], blick=a["blick"], iris="#4a3018", braue="#1a100c", brauen=1.25, laecheln=-0.3, zorn=0.9, kiefer=1.25, nase=1.2, lid=0.8)
        kf.bart("#1a100c", dicke=0.016)
        kf.ohrringe(0.012, perle="gold")

    def kleid(k):
        grundkleid(k, tarn(["#7d8288", "#4e545c", "#a9aeb2", "#33383f"]), "#26272c", ausschnitt=TRAEGER)
        k.guertel("#1a1718", schnalle="#c9c9d0")
        k.beine(am_glied(tarn(["#7d8288", "#4e545c", "#a9aeb2", "#33383f"])), weite=1.12, saum=0.9)
        k.schuhe("#211d1e", "#100e0e", "stiefel")
        k.arme(0, muskel=1.32)
        for s in (1, -1):  # Lederbänder am Handgelenk
            k.b.rohr([anw(k.h.hand[s], np.array([0, 0, z])) for z in (.0, .03, .055)], [.056, .06, .062], "leder", "#2a1c16", seg=14)
        k.kette(0.09, 0.008, "stahl", "#c9ccd4", ab=0.008)


@figur("kaempfer_b", 6, frau=True, gr=1.02, breite=1.08, grund=("#ff9d5c", "#7d2f46"))
class KaempferB:
    def kopf(b, **a):
        kf = Kopf(b, frau=True, haut=a["haut"], blick=a["blick"], iris="#3a2010", braue="#0e0807", brauen=1.2, laecheln=0.1, schief=0.4, zorn=0.7, lippenfuelle=1.2, lid=0.88, nase=1.1)
        kf.haar("#150d0c", 0.018, k=95, rille=0.007, hell=2.2)
        kf.tuch("#d8242c", unten=0.10, neig=0.045, muster=punkte("#d8242c", "#ffffff", .06, .010))
        for s in (-1, 1):
            for i in range(6):
                b.kugel((s * (.10 + .012 * i), .19 - .012 * i, -.10 - .055 * i), (.034 - .0025 * i, .034 - .0025 * i, .036), "haar", "#231614", seg=12)
            b.kugel((s * .163, .125, -.42), (.022, .022, .018), "gold", "#f5bd3a", seg=10)
        kf.ohrringe(0.016)

    def kleid(k):
        grundkleid(k, "#2b2a30", "#66753a", ausschnitt=TRAEGER)
        k.guertel("#6b4a2a", schnalle="#c9c9d0", breite=.045)
        k.beine("#2b2a30", weite=1.08, saum=0.85)
        k.schuhe("#5a3a22", "#1c120b", "stiefel")
        k.arme(0, muskel=1.18, handschuh="#26201f")
        k.schicht(0.98, 1.035, 0.012, "#3f4a22", nv=6)
        for s in (1,):
            p = k._bogen(k.h.schulter[s], k.h.ell[s], k.h.hand[s][:3, 3])
            k.glied(p, .16, .26, lambda t: np.full_like(t, .076), "stoff", "#d8242c")


@figur("kaempfer_c", 2, breite=1.08, gr=1.03, grund=("#ffd27a", "#8a4a2a"))
class KaempferC:
    def kopf(b, **a):
        kf = Kopf(b, haut=a["haut"], blick=a["blick"], iris="#4a6a80", braue="#120c0c", brauen=1.15, laecheln=0.3, schief=0.9, zorn=0.4, bartschatten=0.55, kiefer=1.15)
        kf.haar("#17110f", 0.030, lambda A, d, P: 1 + 2.7 * stufe(.10, .24, P[..., 2]) * stufe(.1, -.55, d[..., 1]) * glocke(P[..., 0], .15), k=46, rille=0.006, kotelette=-.085, hell=2.6)
        for i, x in enumerate((-.05, 0.02, .08)):
            kf.locke([(x, -.10, .28), (x * 1.1, -.21, .31), (x * 1.2, -.27, .25), (x * 1.1, -.245, .19)], [.045, .055, .046, .012], "#17110f", hell=2.6)

    def kleid(k):
        grundkleid(k, "#35588f", "#f6f4ee", ausschnitt=RUNDHALS)
        k.guertel("#1a1514", schnalle="#d8d8de")
        k.beine("#35588f", saum=0.95)
        k.schuhe("#201a18", "#0e0b0a", "stiefel")
        sakko(k, "#7a4122", "#8f5230", z0=0.70, knopf=0.78, offen=0.26, breit=0.44, art="leder")
        k.schicht(0.69, 0.74, 0.034, "#4e2814", "stoff", lambda z: .34, lambda z: 2 * PI - .34, nv=6)


@figur("laeufer_a", 4, frau=True, gr=0.96, grund=("#9be8ff", "#f0803a"))
class LaeuferA:
    def kopf(b, **a):
        kf = Kopf(b, frau=True, haut=a["haut"], blick=a["blick"], iris="#4a2c14", braue="#22140e", laecheln=1.1, schief=0.2, rouge=.5, lippen="#a8483e")
        kf.haar("#2a1710", 0.026, k=70, rille=0.004, hell=2.0)
        kf.kappe("#f0672a", "#1f6fc0", vorne="#ffffff")
        kf.locke([(0, .22, .06), (0, .33, .05), (0, .37, -.08), (0, .31, -.24)], [.035, .058, .058, .014], "#2a1710", hell=2.0)
        b.ring((0, .245, .06), .036, .014, "stoff", "#1f6fc0", achse="y")

    def kleid(k):
        grundkleid(k, "#1f4f9a", "#ffffff", ausschnitt=RUNDHALS)
        k.beine("#1f4f9a", "glatt", laenge=0.42, weite=1.25)
        k.schuhe("#ffffff", "#f0672a", streifen="#1f6fc0")
        for s in (1, -1):
            f = k.h.fuss[s]
            k.b.rohr([anw(f, np.array([0, .005, z])) for z in (-.02, .03, .075)], [.050, .050, .052], "stoff",
                     lambda t, w: misch("#ffffff", "#f0672a", (np.abs(t - .7) < .12) * 1.0), seg=14)
        a = lambda z: 0.012 + 0.35 * stufe(1.08, 1.24, z)
        zwei = lambda u, z: misch("#35b6e6", "#ffffff", stufe(1.035, 1.045, z) * stufe(1.095, 1.085, z)) if True else 0
        k.schicht(0.70, 1.248, 0.024, zwei, "glatt", a, lambda z: 2 * PI - a(z), falten=0.003)
        k.kragen("#1f6fc0", offen=0.4, hoehe=0.055, spitze=0.0)
        k.arme(0.95, "#35b6e6", "glatt", weit=0.02, buendchen="#1f6fc0")
        # Rucksack mit Trägern
        M = k.h.brust
        k.b.kasten((0, .235, 1.0), (.30, .17, .36), "stoff", "#f0672a", M, rund=.45)
        k.b.kasten((0, .325, .93), (.22, .06, .17), "stoff", "#d2521a", M, rund=.45)
        for s in (1, -1):
            k.schicht(0.93, 1.215, 0.036, "#d2521a", "stoff", lambda z, s=s: s * .72 - .10, lambda z, s=s: s * .72 + .10, nu=6, nv=16)


@figur("arbeiter_a", 2, breite=1.12, bauch=0.02, grund=("#ffd94a", "#3a6a9a"))
class ArbeiterA:
    def kopf(b, **a):
        kf = Kopf(b, hut=True, haut=a["haut"], blick=a["blick"], iris="#3f6a86", braue="#7a3f1c", brauen=1.25, laecheln=0.8, nase=1.25, rouge=.6)
        kf.haar("#8a451c", 0.022, k=80, kotelette=-.09)
        kf.bart("#8a451c", dicke=0.030, hell=1.8)
        kf.helm("#ffc81f", rand=.045, tief=.045, riemen=None, art="glatt", rippe=True)

    def kleid(k):
        blau = "#2f6fc0"
        hemd = karo("#e24a3a", "#8a1f1c", "#3a0f10")
        grundkleid(k, blau, hemd, bund=.84, ausschnitt=RUNDHALS)
        k.kragen("#d23c30", offen=0.45, hoehe=0.05, spitze=0.04)
        k.arme(0.62, am_glied(hemd), weit=0.018, buendchen="#d23c30", muskel=1.12, handschuh="#d8a860")
        k.schicht(0.60, 0.86, 0.018, blau, falten=0.003)
        lz = lambda z: 0.62 - .10 * stufe(.85, 1.12, z)
        k.schicht(0.84, 1.10, 0.020, blau, "stoff", lambda z: -lz(z), lambda z: lz(z), nu=24, nv=16)
        k.schicht(0.95, 1.05, 0.028, F(blau) * .8, "stoff", lambda z: -.3, lambda z: .3, nu=12, nv=8)
        for s in (1, -1):
            k.schicht(1.05, 1.232, 0.024, F(blau) * .85, "stoff", lambda z, s=s: s * .62 - .11, lambda z, s=s: s * .62 + .11, nu=6, nv=14)
            k.schicht(0.84, 1.232, 0.024, F(blau) * .85, "stoff", lambda z, s=s: PI - s * (.25 + .4 * stufe(.9, 1.2, z)) - .1, lambda z, s=s: PI - s * (.25 + .4 * stufe(.9, 1.2, z)) + .1, nu=6, nv=18)
            k.b.kugel(k.punkt(s * .55, 1.075, .032), (.018, .008, .018), "gold", "#f5c23a", seg=12)
        k.beine(blau, weite=1.1, saum=1.0)
        k.schuhe("#8a5a2c", "#2a1a0e", "stiefel")


@figur("passant_a", 1, frau=True, gr=0.97, grund=("#9ad8ff", "#e88a3a"))
class PassantA:
    def kopf(b, **a):
        kf = Kopf(b, frau=True, haut=a["haut"], blick=a["blick"], iris="#4a7a3a", braue="#5a3018", laecheln=1.0, lippen="#d8343c", rouge=.55)
        kf.haar("#7a3d1c", 0.040, k=60, rille=0.005, hell=1.7, stirn=.12, form=lambda A, d, P: 1 + .3 * stufe(.1, .25, P[..., 2]))
        kf.mantel("#7a3d1c", unten=-.215, weit=.058, unten_weit=.035, auf=1.0, welle=.004, hell=1.7)
        kf.locke([(-.02, -.12, .25), (.08, -.215, .175), (.17, -.19, .10), (.225, -.09, .02)], [.03, .036, .034, .012], "#7a3d1c", hell=1.7)
        kf.locke([(-.02, -.12, .25), (-.08, -.215, .165), (-.16, -.19, .10), (-.22, -.09, .02)], [.03, .034, .034, .012], "#7a3d1c", hell=1.7)
        kf.ohrringe(.016, "#ffffff", perle=True)

    def kleid(k):
        m = punkte("#ffc52e", "#ffffff", .085, .022)
        grundkleid(k, "#ffc52e", m, ausschnitt=VAUS(.08))
        k.beine(None)
        rock(k, m, z0=.36, weit=.06)
        k.guertel("#e23b3b", schnalle="#ffffff", z=.815, breite=.045)
        k.arme(0.26, am_glied(m), weit=.024, falten=.004)
        k.schuhe("#e23b3b", "#8a1c1c", "pumps")
        k.kette(.045, .0095, "glatt", "#ffffff", perlen=True, ab=.008)
        h = anw(k.h.hand[1], np.array([0, 0, -.08]))
        if not k.b.portrait and k.h.art != "zielen":
            k.b.ring(h + [0, 0, -.05], .05, .008, "leder", "#b02a2a", achse="x", skala=(1, 1.1))
            k.b.kasten(h + [0, 0, -.145], (.075, .19, .12), "leder", "#e23b3b", rund=.5)


@figur("passant_b", 5, grund=("#a8d0e8", "#6a5aa8"))
class PassantB:
    def kopf(b, **a):
        kf = Kopf(b, haut=a["haut"], blick=a["blick"], iris="#3a2212", braue="#3a3230", laecheln=0.8, alter=.6, nase=1.1, lippenfuelle=1.1)
        kf.haar("#6a6462", 0.014, lumpen=.005, lk=85, stirn=.165, ecken=.02, kotelette=-.05, hell=1.7)
        kf.schnurrbart("#5a5452", breit=.055, dick=.010)
        kf.brille(rand="#2a1a14", typ="eckig", randart="glatt", sicht=True)

    def kleid(k):
        grundkleid(k, "#7a5a3c", "#9cc8ee")
        k.beine("#7a5a3c", saum=1.02)
        k.schuhe("#4a2a18", "#1c110a")
        bluse(k, "#9cc8ee", z0=.76, aermel=.50, tief=1.16, knoepfe=None, spitze=.05, kcol="#b4d8f6")
        k.guertel("#3a2417", ab=.024)
        krawatte(k, lambda u, z: misch("#c2442e", "#f0c04a", stufe(.35, .25, np.abs(((z + u * .25) % .09) / .09 - .5) * 2 - .0)), ab=.032)
        k.b.kasten(k.punkt(.55, 1.06, .022), (.075, .02, .012), "glatt", "#ffffff", k.h.becken * 0 + np.eye(4))
        h = anw(k.h.hand[-1], np.array([0, 0, -.09]))
        if not k.b.portrait and k.h.art != "zielen":
            k.b.ring(h + [0, 0, -.02], .032, .009, "leder", "#4a2a18", achse="x")
            k.b.kasten(h + [0, 0, -.15], (.08, .30, .20), "leder", "#7a4426", rund=.35)


@figur("passant_c", 2, frau=True, gr=0.93, bauch=.012, dick=1.06, grund=("#d8c8f0", "#8a6a9a"))
class PassantC:
    def kopf(b, **a):
        kf = Kopf(b, frau=True, haut=a["haut"], blick=a["blick"], iris="#5a7a9a", braue="#9a9490", laecheln=1.1, alter=1.0, lippen="#b85a60", rouge=.6, lid=.85)
        kf.haar("#b8b4b8", 0.040, k=60, rille=.006, hell=1.35, stirn=.13, form=lambda A, d, P: 1 + .4 * stufe(.05, .25, P[..., 2]))
        kf.locke([(0, .10, .27), (0, .16, .31)], [.085, .078], "#b8b4b8", hell=1.35, k=7, dreh_=9)
        kf.brille(rand="#c89a3a", typ="rund", sicht=True)
        kf.ohrringe(.015, "#ffffff", perle=True)

    def kleid(k):
        grundkleid(k, "#5a4a78", "#f6ecd8", ausschnitt=RUNDHALS)
        k.beine(None, struempfe="#c8a088")
        rock(k, "#5a4a78", z0=.30, weit=.02, falten=.006, schwung=.03)
        k.schuhe("#4a3028", "#1c120e")
        a = lambda z: .20 + .32 * stufe(.95, 1.24, z)
        k.schicht(.66, 1.245, .026, "#b878b8", "stoff", a, lambda z: 2 * PI - a(z), falten=.003)
        for s in (1, -1):
            k.schicht(.66, 1.235, .032, "#d09ad0", "stoff", (lambda z: a(z) - .01) if s > 0 else (lambda z: -a(z) - .10), (lambda z: a(z) + .10) if s > 0 else (lambda z: -a(z) + .01), nu=6, nv=26)
        k.arme(.95, "#b878b8", weit=.02, buendchen="#d09ad0")
        k.kette(.06, .009, "glatt", "#fbf3ea", perlen=True, ab=.010)


@figur("passant_d", 1, bauch=.055, breite=1.05, dick=1.05, gr=.98, grund=("#8ee0c0", "#e8688a"))
class PassantD:
    def kopf(b, **a):
        kf = Kopf(b, hut=True, haut="#f0b090", blick=a["blick"], iris="#4a80a8", braue="#b07a3c", laecheln=1.3, wange=1.7, nase=1.2, rouge=.8, kiefer=1.15)
        kf.haar("#c08a48", 0.018, k=80, kotelette=-.05)
        kf.hut("#f4e4b8", "#e8507a", krempe=.10, hoehe=.175, kniff=.02)

    def kleid(k):
        k.haut = "#f0b090"
        grundkleid(k, "#e0cda0", "#ff8fb0")
        k.beine("#e0cda0", laenge=.56, weite=1.35)
        for s in (1, -1):
            f = k.h.fuss[s]
            k.b.rohr([anw(f, np.array([0, .005, z])) for z in (-.02, .05, .12)], [.050, .050, .054], "stoff", "#ffffff", seg=14)
        k.schuhe("#a86a38", "#3a2412")
        bluse(k, "#ff8fb0", z0=.62, aermel=.48, tief=1.10, kcol="#ffffff", spitze=.045, buendchen="#ffffff")
        k.kette(.24, .008, "leder", "#4a2c18", ab=.028)
        M = schieb(*k.punkt(0, .985, .045))
        k.b.kasten((0, 0, 0), (.14, .06, .09), "leder", "#2a2628", M, rund=.35)
        k.b.rohr([(0, -.02, 0), (0, -.075, 0)], [.036, .034], "stahl", "#7a7a84", M, seg=16)
        k.b.kugel((0, -.085, 0), (.024, .008, .024), "glas", "#1a2a4a", M)


@figur("passant_e", 6, frau=True, gr=1.03, grund=("#ffd98a", "#1f9a94"))
class PassantE:
    muster = staticmethod(hawaii("#fff4e0", ["#ff7a3a", "#1fb0a8"], "#ffc24a", 21, .05, "#e8325a"))

    def kopf(b, **a):
        kf = Kopf(b, frau=True, haut=a["haut"], blick=a["blick"], iris="#3a2010", braue="#120a08", laecheln=0.9, lippen="#c8323a", lippenfuelle=1.3, lidschatten="#c88a2a", nase=1.1)
        m = PassantE.muster
        kf.haar("#120b0a", .008, stirn=.12)
        kf.tuch("#fff4e0", unten=.10, neig=.10, dicke=.020, muster=lambda A, z: m(A, z * 1.2 + .8), knoten=False)
        kf.locke([(-.09, -.02, .28), (-.02, -.10, .325), (.08, -.04, .325), (.09, .05, .28)], [.05, .066, .066, .045], "#ff7a3a", hell=1.15, k=3)
        kf.locke([(.09, .04, .27), (.02, .06, .335), (-.08, .03, .32), (-.09, -.02, .27)], [.045, .062, .060, .045], "#fff4e0", hell=1.0, k=3)
        kf.ohrringe(.046)

    def kleid(k):
        tk = "#12a8a0"
        grundkleid(k, tk, tk, ausschnitt=VAUS(.12))
        k.beine(tk, saum=1.75, weite=1.08)
        k.schicht(.76, .84, .014, "#ff9a3a", nv=8)
        k.arme(0)
        for s in (1, -1):
            k.b.rohr([anw(k.h.hand[s], np.array([0, 0, z])) for z in (.012, .035)], .046, "gold", "#f5bd3a", seg=16)
        k.schuhe("#e88a2a", "#8a4a12", "pumps")
        k.kette(.085, .011, "glatt", "#ff7a3a", perlen=True, ab=.010)


@figur("passant_f", 2, grund=("#c8f08a", "#2a7a5a"), gr=.99)
class PassantF:
    def kopf(b, **a):
        kf = Kopf(b, haut=a["haut"], blick=a["blick"], iris="#2a1a10", braue="#120d0c", laecheln=.9, lid=.82, nase=.85, kiefer=.95)
        kf.haar("#16110f", .044, lambda A, d, P: 1 + .55 * stufe(.1, .25, P[..., 2]), k=50, rille=.008, hell=2.6, stirn=.10, wild=1.2, kotelette=-.03)
        w = np.linspace(-1.5, 1.5, b.n(24))
        b.rohr(np.stack([np.sin(w) * .262, 0 * w + .02, np.cos(w) * .345 + .0], 1), .013, "stahl", "#c8ccd4", seg=8, bezug=(0, 1, 0))
        for s in (1, -1):
            b.kugel((s * .238, .02, -.02), (.030, .056, .060), "stoff", "#ff8a1f", seg=18)
            b.kugel((s * .258, .02, -.02), (.018, .040, .044), "glatt", "#26262c", seg=16)

    def kleid(k):
        gr = "#2aa866"
        grundkleid(k, "#33507a", ringel("#ffffff", "#e8463a", .055), ausschnitt=RUNDHALS)
        k.guertel("#e8e0d0", schnalle="#c9c9d0")
        k.beine("#33507a", saum=1.0)
        k.schuhe("#e8463a", "#ffffff", streifen="#ffffff")
        a = lambda z: .26 + .30 * stufe(.95, 1.24, z)
        k.schicht(.68, 1.245, .028, lambda u, z: misch(gr, "#ffd83a", stufe(1.0, 1.008, z) * stufe(1.075, 1.067, z)), "glatt", a, lambda z: 2 * PI - a(z), falten=.003)
        k.schicht(.67, .72, .032, F(gr) * .7, "stoff", a, lambda z: 2 * PI - a(z), nv=6)
        k.kragen(F(gr) * .8, offen=.55, hoehe=.05, spitze=.0)
        k.arme(.95, gr, "glatt", weit=.022, buendchen=F(gr) * .7)
        k.b.kasten(k.punkt(.75, .80, .05), (.085, .04, .115), "glatt", "#ffcc33", rund=.3)


@figur("passant_g", 3, frau=True, gr=.98, grund=("#8af0e8", "#f05aa0"))
class PassantG:
    def kopf(b, **a):
        kf = Kopf(b, frau=True, haut=a["haut"], blick=a["blick"], iris="#3a80a0", braue="#9a6a2a", laecheln=1.2, lippen="#ff5a9a", lidschatten="#4ac0e0", rouge=.6)
        kf.haar("#eab84a", .062, k=40, rille=.010, hell=1.35, wild=1.8, lumpen=.012, lk=36, stirn=.13)
        kf.mantel("#eab84a", unten=-.27, weit=.092, unten_weit=.030, auf=1.05, welle=.018, rille=.013, k=13, hell=1.35)
        kf.band("#ff3fa0", z=.118, neig=.01, breite=.026, ab=.030)
        kf.ohrringe(.03, "#4ae0e0")

    def kleid(k):
        rosa = "#ff4fa8"
        grundkleid(k, rosa, lambda u, z: misch(rosa, "#ffe14d", stufe(.5, .4, np.abs((z * 1.0 + np.abs(u) * .12 - .98) / .05))), ausschnitt=VAUS(.09), art="glatt")
        k.beine("#7a4ad0", "glatt", weite=.82, saum=.70, falten=.0008)
        k.guertel("#4ae0e0", schnalle="#ffffff", z=.80)
        k.arme(0)
        for s in (1, -1):
            f, kn = k.h.fuss[s], k.h.knie[s]
            a, e = f[:3, 3], f[:3, 3] * .42 + kn * .58
            t = np.linspace(0, 1, 9)
            k.b.rohr(a + (e - a) * t[:, None], .062 + .008 * np.sin(t * 24) + .006 * t, "stoff", ringel_glied("#ff8ac8", "#ffffff"), seg=16)
            k.b.rohr([anw(k.h.hand[s], np.array([0, 0, z])) for z in (.0, .03, .055)], .050, "stoff", "#ffe14d", seg=14)
        k.schuhe("#ffffff", "#ff4fa8", streifen="#4ae0e0")


def ringel_glied(a, b, n=4):
    return lambda t, w: misch(a, b, stufe(.4, .6, .5 + .5 * np.sin(t * 2 * PI * n)))


@figur("passant_h", 4, gr=.96, bauch=.02, grund=("#f0d8a0", "#5a8a5a"))
class PassantH:
    def kopf(b, **a):
        kf = Kopf(b, hut=True, haut=a["haut"], blick=a["blick"], iris="#4a3018", braue="#e8e4de", brauen=1.3, laecheln=.9, alter=1.1, nase=1.25, lid=.85)
        kf.haar("#dedad4", .020, k=80, kotelette=-.06, hell=1.2)
        kf.schnurrbart("#ece8e2", breit=.085, dick=.0165, haengend=.004, hell=1.15)
        # Schiebermütze
        c = karo("#8a6a48", "#5a4028", "#3a281a", .06)
        r = .245

        def form(P, w):
            P = P.copy()
            P[..., 1] -= .055 * stufe(.02, .10, P[..., 2])
            P[..., 2] -= .045 * np.clip(np.cos(w), -.4, 1) * stufe(.03, .12, P[..., 2])
            return P
        pr = np.array([(r - .012, -.028), (r - .002, -.02), (r + .024, .03), (r + .026, .062), (r - .012, .104), (r - .10, .130), (.001, .138)])
        kf.b.dreher(pr, "stoff", "#7a5a3c", schieb(0, .012, .115), sx=.98, sy=1.06, seg=48, verform=form, kante=60)
        kf.schirm("#5f4329", z=.098, laenge=.085, neig=.35)

    def kleid(k):
        cr = "#faf3e2"
        grundkleid(k, "#8a7a5c", cr, ausschnitt=RUNDHALS)
        k.beine("#8a7a5c", saum=1.05)
        k.schuhe("#6a3f24", "#22140a")
        bluse(k, cr, z0=.58, aermel=.50, tief=1.13, knoepfe="#c8a060", spitze=.05, weit=.018)
        for u in (-.78, -.52, .52, .78):       # Biesen der Guayabera
            k.schicht(.60, 1.19, .026, "#e0d2b0", "stoff", lambda z, u=u: u - .035, lambda z, u=u: u + .035, nu=5, nv=24, dicke=.008)
        for s in (1, -1):
            k.schicht(.67, .77, .034, "#f2e8d0", "stoff", lambda z, s=s: s * .65 - .24, lambda z, s=s: s * .65 + .24, nu=8, nv=8)
        k.schicht(1.0, 1.075, .032, "#f2e8d0", "stoff", lambda z: .45, lambda z: .87, nu=8, nv=8)


def uniformhemd(k, col, dunkel, marke="#f5c23a", krawatte_="#1a2440"):
    bluse(k, col, z0=.76, aermel=.95, tief=1.17, knoepfe=None, spitze=.045)
    k.arme(.95, col, weit=.022, buendchen=dunkel)
    krawatte(k, krawatte_, ab=.042)
    for s in (1, -1):
        k.schicht(1.0, 1.08, .026, F(col) * .85, "stoff", lambda z, s=s: s * .66 - .2, lambda z, s=s: s * .66 + .2, nu=8, nv=8)
        k.schicht(1.055, 1.085, .031, dunkel, "stoff", lambda z, s=s: s * .66 - .22, lambda z, s=s: s * .66 + .22, nu=8, nv=5)
        a, b_ = anw(k.h.brust, np.array([s * .13, .01, 1.232])), k.h.schulter[s] + np.array([0, 0, .085])
        k.b.rohr([a, b_ + [s * .0, 0, .008]], [.03, .034], "stoff", dunkel, seg=12, bezug=(0, 1, 0), flach=.4)
        k.b.kugel(b_ + [0, -.0, .02], (.012, .012, .006), "gold", marke, seg=8)


@figur("polizist", 4, frau=True, gr=1.0, grund=("#a8c8f0", "#28408a"))
class Polizist:
    def kopf(b, **a):
        kf = Kopf(b, hut=True, frau=True, haut=a["haut"], blick=a["blick"], iris="#4a2c14", braue="#1c110c", brauen=1.1, laecheln=.25, zorn=.35, lippen="#a04a42")
        kf.haar("#1f130e", .022, k=80, rille=.004, hell=2.2)
        kf.locke([(0, .21, -.10), (0, .27, -.11)], [.062, .058], "#1f130e", hell=2.2, k=6, dreh_=8)
        kf.tellermuetze("#2348a0", "#182f6c")

    def kleid(k):
        dk = "#182f6c"
        grundkleid(k, dk, "#4a7fd8")
        k.beine(lambda t, w: misch(dk, "#f5c23a", stufe(.16, .10, np.abs(np.sin(w)) * (np.abs(np.cos(w)) > .5))), saum=.98)
        k.schuhe("#17151a", "#0c0b0d")
        uniformhemd(k, "#4a7fd8", dk)
        k.guertel("#17151a", z=.765, ab=.030, breite=.05)
        for u, g in ((1.15, (.05, .06, .09)), (-1.2, (.05, .07, .12)), (.62, (.045, .035, .055))):
            k.b.kasten(k.punkt(u, .745, .05), g, "leder", "#1f1c22", rund=.4)
        st = k.punkt(.66, 1.03, .04)
        k.b.kugel(st, (.026, .010, .030), "gold", "#ffd24a", seg=12)


@figur("soldat", 1, gr=1.04, breite=1.1, grund=("#c8d0a0", "#4a5a34"))
class Soldat:
    muster = staticmethod(tarn(["#7a8748", "#4f5c2c", "#9aa060", "#5c4a2c"], 8))

    def kopf(b, **a):
        kf = Kopf(b, hut=True, haut=a["haut"], blick=a["blick"], iris="#5a6a3a", braue="#6a4a28", brauen=1.15, laecheln=-.1, zorn=.7, kiefer=1.25, bartschatten=.4)
        kf.haar("#6a4a28", .008, k=90, kotelette=-.02)
        kf.helm("#66733a", rand=.026, tief=.03)

    def kleid(k):
        m = Soldat.muster
        grundkleid(k, m, m)
        k.beine(am_glied(m), weite=1.12, saum=.85)
        k.schuhe("#241f1a", "#100d0a", "stiefel")
        bluse(k, m, z0=.66, aermel=.95, tief=1.14, knoepfe=None, spitze=.03, kcol="#66733a", buendchen="#4f5c2c")
        # Weste mit Taschen
        a = lambda z: .03
        ve = "#56612f"
        k.schicht(.80, 1.19, .034, ve, "stoff", lambda z: .02 + .25 * stufe(1.1, 1.19, z), lambda z: 2 * PI - .02 - .25 * stufe(1.1, 1.19, z), falten=.001, dicke=.02)
        for u in (-.62, -.22, .22, .62):
            k.b.kasten(k.punkt(u, .885, .052), (.082, .05, .10), "stoff", "#454f24", dreh("Z", 0), rund=.4)
        k.guertel("#33301c", z=.775, ab=.032, breite=.045, schnalle="#8a8a70")


@figur("raeuber", 3, frau=True, gr=.99, breite=1.12, grund=("#8a90b0", "#2a2438"))
class Raeuber:
    def kopf(b, **a):
        kf = Kopf(b, haut=a["haut"], blick=a["blick"], iris="#6a7a3a", braue="#1c120e", brauen=1.1, laecheln=0, zorn=1.0, haube="#2c2a36", nase=.8, lid=.92)
        w = np.linspace(0, 2 * PI, b.n(40), endpoint=False)
        r = (np.abs(np.cos(w)) ** 4 + np.abs(np.sin(w)) ** 4) ** -.25
        b.rohr(kf.vorn(np.cos(w) * r * .163, .012 + np.sin(w) * r * .060, .003), .0085, "stoff", "#e23a3a", seg=8, bezug=(0, 1, .1), zu=True)

    def kleid(k):
        c = "#4a4660"
        grundkleid(k, "#2e2c38", c)
        k.beine("#2e2c38", weite=1.08, saum=.9)
        k.schuhe("#e8e4dc", "#c03030", streifen="#1c1a20")
        k.schicht(.64, 1.245, lambda z: .030 + .008 * stufe(.75, .7, z), c, falten=.004)
        k.schicht(.63, .69, .034, F(c) * .7, nv=6)
        k.schicht(.72, .88, .040, F(c) * .85, "stoff", lambda z: -.75 + .35 * stufe(.78, .88, z), lambda z: .75 - .35 * stufe(.78, .88, z), nu=16, nv=10)
        k.arme(.95, c, weit=.026, falten=.004, handschuh="#1c1a20", buendchen=F(c) * .7)
        w = np.linspace(-PI, PI, k.b.n(40), endpoint=False)     # Kapuze im Nacken
        r = .115 + .055 * (.5 - .5 * np.cos(w))
        p = np.stack([np.sin(w) * r, -np.cos(w) * r + .02, 1.235 + .035 * (.5 - .5 * np.cos(w)) - .03 * (.5 + .5 * np.cos(w))], 1)
        k.b.rohr(anw(k.h.brust, p), .034 + .028 * (.5 - .5 * np.cos(w)), "stoff", F(c) * .85, seg=14, bezug=(0, 0, 1), zu=True)
        for s in (1, -1):
            q = [k.punkt(s * .22, 1.2, .045), k.punkt(s * .20, 1.12, .045), k.punkt(s * .21, 1.04, .044)]
            k.b.rohr(q, .0065, "stoff", "#e8e4dc", seg=6)


@figur("vipern", 2, frau=True, gr=1.01, grund=("#a6f06a", "#0f4a3a"))
class Vipern:
    def kopf(b, **a):
        kf = Kopf(b, frau=True, haut=a["haut"], blick=a["blick"], iris="#3fae3a", braue="#100c10", laecheln=.4, schief=-.9, zorn=.7, lippen="#5a1f3a", lidschatten="#2f9a4a", lid=.88)
        kf.haar("#17131a", .044, k=46, rille=.007, hell=2.6, stirn=.135)
        kf.mantel("#17131a", unten=-.33, weit=.045, unten_weit=.02, auf=.98, welle=.003, hell=2.6, k=15)
        kf.locke([(.03, -.13, .265), (.11, -.215, .18), (.205, -.17, .04), (.225, -.13, -.13), (.205, -.13, -.30)], [.026, .034, .034, .032, .010], "#27a82c", hell=2.0, k=6)
        kf.locke([(-.02, -.13, .265), (-.10, -.215, .17), (-.20, -.17, .04), (-.22, -.13, -.10)], [.026, .034, .034, .010], "#17131a", hell=2.6)
        kf.ohrringe(.028, "#7af04a")

    def kleid(k):
        schuppe = lambda u, z: misch("#1f8a3a", "#63d846", stufe(.35, .7, np.abs(np.sin(np.asarray(u) * 15 + z * 45)) * np.abs(np.sin(np.asarray(u) * 15 - z * 45))))
        grundkleid(k, "#232028", "#35c234", ausschnitt=VAUS(.07))
        k.guertel("#0f0d10", schnalle="#7af04a")
        k.beine(am_glied(schuppe, .3), "glatt", weite=.88, saum=.8, falten=.001)
        k.schuhe("#17141a", "#0c0a0d", "stiefel")
        sakko(k, "#232028", schuppe, z0=.72, knopf=.79, offen=.30, breit=.50, art="leder", revers_art="glatt")
        k.kette(.10, .007, col="#f5c23a", anhaenger="#55e03a", ab=.010)


@figur("krone", 2, gr=1.04, breite=1.08, grund=("#ffd24a", "#5a2a9a"))
class Krone:
    def kopf(b, **a):
        kf = Kopf(b, hut=True, haut=a["haut"], blick=a["blick"], iris="#5a3a18", braue="#16100f", brauen=1.1, laecheln=.5, schief=.8, zorn=.4, nase=1.15, bartschatten=.35)
        kf.haar("#16100f", .024, k=80, kotelette=-.075, hell=2.4)
        kf.schnurrbart("#16100f", breit=.060, dick=.008, haengend=.006)
        kf.bart("#16100f", kinn=True, dicke=.010)
        kf.hut("#6a2fb8", "#f5bd3a", krempe=.108, hoehe=.185)

    def kleid(k):
        lila = lambda u, z: misch("#6a2fb8", "#8a50d8", glocke(((np.asarray(u) / .19) % 1) - .5, .10))
        grundkleid(k, "#6a2fb8", "#ffc93a", ausschnitt=VAUS(.10))
        k.guertel("#1a1218", schnalle="#ffd24a")
        k.beine(lambda t, w: misch("#6a2fb8", "#8a50d8", glocke(((w / .8) % 1) - .5, .10)), saum=1.15)
        k.schuhe("#f6f0e6", "#3a1a5a")
        k.kragen("#ffc93a", offen=.55, hoehe=.06, spitze=.075)
        sakko(k, lila, "#4a1a8a", z0=.53, knopf=.85, breit=.52, knoepfe="#ffd24a", offen=.10)
        k.kette(.135, .011, anhaenger="#ffd24a", ab=.016)
        k.kette(.085, .007, ab=.016)


@figur("haendler", 1, frau=True, gr=1.04, grund=("#e8b878", "#5a3040"))
class Haendler:
    def kopf(b, **a):
        kf = Kopf(b, hut=True, frau=True, haut=a["haut"], blick=a["blick"], iris="#6a90a8", braue="#8a8078", laecheln=.15, schief=.7, lippen="#a81c2c", lidschatten="#6a5a6a", alter=.45, lid=.82, zorn=.3)
        kf.haar("#e4dccb", .034, k=56, rille=.004, hell=1.25, stirn=.135)
        kf.mantel("#e4dccb", unten=-.20, weit=.046, unten_weit=.022, auf=.98, welle=.002, rille=.005, hell=1.25, k=16)
        kf.hut("#4a3428", "#a81c2c", krempe=.125, hoehe=.18)
        kf.ohrringe(.018, "#f5bd3a", perle="gold")

    def kleid(k):
        tr = "#cfa66a"
        grundkleid(k, "#33292c", "#33292c", ausschnitt=None)
        k.beine("#33292c", weite=.9, saum=.85)
        k.schuhe("#2a1a18", "#0f0908", "stiefel")
        sakko(k, tr, "#dcb67c", z0=.30, knopf=.93, breit=.50, offen=.16, knoepfe="#5a3a20", zweireihig=True, weit=.034)
        k.guertel("#a87c44", z=.80, ab=.052, breite=.05, schnalle="#5a3a20")
        w = np.linspace(-PI, PI, k.b.n(36), endpoint=False)     # Schal
        p = np.stack([np.sin(w) * .105, -np.cos(w) * .108 + .01, 1.262 - .022 * np.cos(w)], 1)
        k.b.rohr(anw(k.h.brust, p), .034 + .005 * np.sin(w * 5), "stoff", "#a81c2c", seg=12, bezug=(0, 0, 1), zu=True)
        k.schicht(.98, 1.21, .034, "#a81c2c", "stoff", lambda z: -.16, lambda z: .20, nu=8, nv=14)


@figur("kontakt", 6, gr=1.0, breite=1.12, bauch=.035, grund=("#8ad8f0", "#1f4a7a"))
class Kontakt:
    def kopf(b, **a):
        kf = Kopf(b, hut=True, haut=a["haut"], blick=a["blick"], iris="#4a3018", braue="#e4e0da", brauen=1.3, laecheln=.7, schief=.4, alter=.8, nase=1.25, lippenfuelle=1.1)
        kf.haar("#dcd8d2", .022, k=75, lumpen=.005, lk=80, kotelette=-.08, hell=1.2)
        kf.bart("#e4e0da", dicke=.034, hell=1.15)
        kf.tellermuetze("#fbf8f0", "#1c2a52", weit=.285, abzeichen="#ffcc3a")

    def kleid(k):
        na = "#22386e"
        ringe = lambda t, w: misch(na, "#f5c23a", ((np.abs(t - .86) < .013) | (np.abs(t - .91) < .013)) * 1.0)
        grundkleid(k, "#f2ecdc", ringel("#fbf8f0", "#2f55a8", .05), ausschnitt=RUNDHALS)
        k.beine("#f2ecdc", saum=1.1)
        k.schuhe("#2a1c16", "#100a08")
        sakko(k, na, "#2c478a", z0=.57, knopf=.93, breit=.46, knoepfe="#ffcc3a", zweireihig=True, aermel=None)
        k.arme(.96, ringe, weit=.022, falten=.003)
        for s in (1, -1):
            q = k.h.schulter[s] + np.array([-s * .02, 0, .10])
            k.b.kasten(q, (.11, .09, .022), "gold", "#f5c23a", rund=.5)


@figur("politiker", 3, frau=True, gr=1.0, grund=("#f0e0b0", "#a83a3a"))
class Politiker:
    def kopf(b, **a):
        kf = Kopf(b, frau=True, haut=a["haut"], blick=a["blick"], iris="#5a4020", braue="#4a2a18", laecheln=1.1, lippen="#c0282e", lidschatten="#a87a5a", alter=.35)
        kf.haar("#5a2e18", .066, k=40, rille=.007, hell=1.8, stirn=.135, form=lambda A, d, P: 1 + .55 * stufe(.05, .25, P[..., 2]))
        kf.mantel("#5a2e18", unten=-.17, weit=.085, unten_weit=.0, auf=1.05, welle=.006, hell=1.8, k=13)
        for s in (1, -1):
            kf.locke([(s * .17, -.17, .12), (s * .245, -.13, .02), (s * .265, -.09, -.08), (s * .285, -.12, -.135)], [.03, .046, .042, .014], "#5a2e18", hell=1.8)
        kf.ohrringe(.017, "#ffffff", perle=True)

    def kleid(k):
        an = "#2c3f78"
        grundkleid(k, an, "#ffffff", ausschnitt=VAUS(.05))
        k.beine(None, struempfe="#b8855e")
        rock(k, an, z0=.36, weit=.0, falten=0)
        k.schuhe("#c0282e", "#5a1012", "pumps")
        sakko(k, an, "#3c549a", z0=.66, knopf=.90, breit=.44, knoepfe="#f5c23a", offen=.06)
        for i, c in enumerate(("#c0282e", "#fff3d0", "#c0282e")):  # Schärpe von der linken Schulter zur rechten Hüfte
            m = lambda z: .82 - (1.23 - z) * 3.5
            k.schicht(.72, 1.232, .050 + (.002 if i == 1 else 0), c, "glatt", lambda z, i=i: m(z) - .27 + i * .18, lambda z, i=i: m(z) - .27 + (i + 1) * .18, nu=5, nv=34, dicke=.03)
        k.b.kugel(k.punkt(-.80, .775, .075), (.034, .018, .034), "gold", "#f5c23a", seg=16)
        k.kette(.045, .0085, "glatt", "#ffffff", perlen=True, ab=.010)


REIHE = ["spieler_a", "spieler_b", "spieler_c", "spieler_d", "dealer_a", "dealer_b", "dealer_c", "kaempfer_a", "kaempfer_b", "kaempfer_c",
         "laeufer_a", "arbeiter_a", *[f"passant_{c}" for c in "abcdefgh"], "polizist", "soldat", "raeuber", "vipern", "krone", "haendler", "kontakt", "politiker"]


# ---------------------------------------------------------------- Szene und Export

def pistole(k):
    M = schieb(*(anw(k.h.hand[-1], np.array([0, 0, -.075]))))
    k.b.kasten((0, -.095, .055), (.042, .25, .058), "stahl", "#3a3d46", M, rund=.3)
    k.b.kasten((0, -.09, .022), (.034, .20, .022), "stahl", "#22242a", M, rund=.3)
    k.b.kasten((0, .0, -.01), (.036, .055, .11), "leder", "#2a1d18", M @ dreh("X", 12), rund=.4)


def szene(samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 4
    s.render.threads_mode = "FIXED"
    s.render.threads = 2
    s.render.film_transparent = True
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.view_settings.view_transform = "Standard"
    # Himmel oben hell und kühl, unten warmes Dunkel: gibt den Körpern Form, ohne dass es einen Boden braucht
    w = bpy.data.worlds.new("Himmel")
    s.world = w
    w.use_nodes = True
    n, l = w.node_tree.nodes, w.node_tree.links
    k, t, r = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeSeparateXYZ"), n.new("ShaderNodeValToRGB")
    ab = n.new("ShaderNodeMapRange")
    ab.inputs[1].default_value = -1
    l.new(k.outputs["Generated"], t.inputs[0])
    l.new(t.outputs[2], ab.inputs[0])
    l.new(ab.outputs[0], r.inputs[0])
    e = r.color_ramp.elements
    e[0].position, e[0].color = 0.25, (0.16, 0.12, 0.13, 1)
    e[1].position, e[1].color = 0.75, (0.72, 0.84, 1.0, 1)
    m = e.new(0.5)
    m.color = (0.55, 0.52, 0.56, 1)
    l.new(r.outputs[0], n["Background"].inputs[0])
    n["Background"].inputs[1].default_value = 0.75
    return s


def lampe(art, staerke, col, dreh_=None, ort=None, ziel=None, groesse=1.0):
    d = bpy.data.lights.new(art, art)
    d.energy, d.color = staerke, col
    if art == "SUN":
        d.angle = groesse
    else:
        d.size = groesse
    o = bpy.data.objects.new(art, d)
    if ziel is not None:
        o.location = ort
        o.rotation_euler = (Vector(ziel) - Vector(ort)).to_track_quat("-Z", "Y").to_euler()
    else:
        o.rotation_euler = dreh_
    bpy.context.scene.collection.objects.link(o)


def stelle(teile, M):
    for d, L in teile:
        o = bpy.data.objects.new(d.name, d)
        o.matrix_world = Matrix((M @ L).tolist())
        bpy.context.scene.collection.objects.link(o)


def baue(name, h, fein, portrait, kopfteile=None, blick=(0, -1, -0.12)):
    f = FIGUREN[name]
    b = Bau(fein, portrait)
    k = Koerper(b, h, frau=f["frau"], haut=f["haut"], **f["koerper"])
    f["klasse"].kleid(k)
    k.hals()
    if h.art == "zielen":
        pistole(k)
    if kopfteile is None:
        kb = Bau(fein, portrait)
        f["klasse"].kopf(kb, haut=f["haut"], blick=blick)
        kopfteile = kb.teile
    return b.teile + [(d, h.kopf @ L) for d, L in kopfteile], kopfteile


def halte(name, art, phase=0.0):
    f = FIGUREN[name]
    return Haltung(art, phase, f["frau"], f["koerper"].get("breite", 1.0))


def liegend_einpassen(teile, M, ganz, hoch, o):
    """Schiebt und verkleinert die liegende Figur so, dass sie im Einzelbild bleibt."""
    p = []
    for d, L in teile:
        v = np.empty(len(d.vertices) * 3, np.float32)
        d.vertices.foreach_get("co", v)
        p.append(anw(M @ ganz @ L, v.reshape(-1, 3))[::3])
    p = np.vstack(p) - o
    x, y = p[:, 0] * PX, p @ hoch * PX
    f = min(0.95, 86 / np.ptp(x))
    lage = np.array([1.0, 0, 0]) * (-(x.min() + x.max()) / 2 * f / PX) + hoch * ((-9 - y.min() * f) / PX)
    return schieb(*(lage + o * (1 - f))) @ skal(f) @ M


def bogen_rendern(name, ziel, spalten=range(SPALTEN)):
    s = szene(20)
    lampe("SUN", 2.9, (1.0, 0.92, 0.78), (math.radians(38), math.radians(-30), 0), groesse=math.radians(8))
    lampe("SUN", 0.75, (0.85, 0.9, 1.0), (math.radians(62), math.radians(18), 0), groesse=math.radians(40))
    kopf = None
    hoch = np.array([0, math.sin(NEIGUNG), math.cos(NEIGUNG)])
    blick = np.array([0, math.cos(NEIGUNG), -math.sin(NEIGUNG)])
    gr = FIGUREN[name]["gr"]
    for sp in spalten:
        h = halte(name, *(("gehen", sp / 8) if sp < 8 else ("stehen",) if sp == 8 else ("zielen",) if sp == 9 else ("liegen",)))
        teile, kopf = baue(name, h, 1.0, False, kopf)
        for ze in range(4):
            # in Blickrichtung weit auseinander: im Bild unverändert, aber keine fremden Schatten
            o = np.array([1.0, 0, 0]) * ((sp + .5) * FB / PX) - hoch * (ze * FH + AY) / PX + blick * (sp * 4 + ze) * 6
            winkel = LIEGEN[ze] if sp == 10 else DREHUNG[ze]
            M = schieb(*o) @ dreh("Z", winkel) @ skal(gr)
            if sp == 10:
                M = liegend_einpassen(teile, M, h.ganz, hoch, o)
            stelle(teile, M @ h.ganz)
    B, H = SPALTEN * FB, 4 * FH
    kam = bpy.data.objects.new("Kamera", bpy.data.cameras.new("Kamera"))
    s.collection.objects.link(kam)
    s.camera = kam
    kam.data.type = "ORTHO"
    kam.data.ortho_scale = B / PX
    kam.data.clip_end = 2000
    kam.rotation_euler = (PI / 2 - NEIGUNG, 0, 0)
    kam.location = Vector(np.array([1.0, 0, 0]) * (B / 2 / PX) - hoch * (H / 2 / PX) - blick * 100)
    s.render.resolution_x, s.render.resolution_y = B * UEBER, H * UEBER
    s.render.filepath = str(ziel)
    bpy.ops.render.render(write_still=True)


def klein(bild, gr):
    """Verkleinern mit vormultipliziertem Alpha, sonst bekommen die Ränder dunkle Säume."""
    a = np.asarray(bild.convert("RGBA"), np.float32) / 255
    a[..., :3] *= a[..., 3:]
    k = np.stack([np.asarray(Image.fromarray(a[..., i]).resize(gr, Image.LANCZOS)) for i in range(4)], -1).clip(0, 1)
    k[..., :3] = np.where(k[..., 3:] > 0.002, k[..., :3] / np.maximum(k[..., 3:], 0.002), 0).clip(0, 1)
    return k


def bogen_fertig(roh, ziel):
    k = klein(Image.open(roh), (SPALTEN * FB, 4 * FH))
    voll = np.zeros_like(k)
    rand_warnung = []
    for ze in range(4):
        for sp in range(SPALTEN):
            y, x = ze * FH, sp * FB
            z = k[y:y + FH, x:x + FB]
            al = z[..., 3]
            if max(al[0].max(), al[-1].max(), al[:, 0].max(), al[:, -1].max()) > 0.1:
                rand_warnung.append((ZEILEN[ze], sp))
            yy, xx = np.mgrid[0:FH, 0:FB]
            if sp == 10:
                m = Image.fromarray((al * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))
                sch = np.roll(np.asarray(m, np.float32) / 255, 4, 0) * 0.42
                sch[:4] = 0
            else:
                r = np.sqrt(((xx + .5 - AX) / 27) ** 2 + ((yy + .5 - AY + 2) / 12.5) ** 2)
                sch = 0.46 * (1 - stufe(0.25, 1.0, r))
            # feine dunkle Kontur, damit sich Figuren von jedem Untergrund lösen
            m = Image.fromarray((al * 255).astype(np.uint8))
            kon = np.asarray(m.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255 * 0.62
            unter = 1 - (1 - sch) * (1 - kon)
            dunkel = np.array([0.10, 0.07, 0.13])
            aus = al + unter * (1 - al)
            rgb = (z[..., :3] * al[..., None] + dunkel * (unter * (1 - al))[..., None]) / np.maximum(aus, 1e-4)[..., None]
            voll[y:y + FH, x:x + FB] = np.dstack([rgb, aus])
    if rand_warnung:
        print("  Achtung, Rand berührt:", Path(ziel).stem, rand_warnung)
    ziel.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray((voll.clip(0, 1) * 255 + .5).astype(np.uint8)).save(ziel, quality=88, alpha_quality=88, method=6)


def portrait_rendern(name, ziel, gross=512, samples=48):
    s = szene(samples)
    h = halte(name, "portrait")
    dreht = 24
    h.kopf = h.kopf @ schieb(0, .005, -.2) @ dreh("Z", -11) @ dreh("Y", 3.5) @ schieb(0, -.005, .2)
    kam_ort = np.array([0.0, -4.2, 1.50])
    M = dreh("Z", dreht)
    aug = (M @ h.kopf)
    blick = np.linalg.inv(aug)[:3, :3] @ einheit(kam_ort - aug[:3, 3])
    teile, _ = baue(name, h, 3.0, True, blick=blick)
    stelle(teile, M)
    lampe("AREA", 95, (1.0, 0.90, 0.78), ort=(-1.7, -2.2, 3.0), ziel=(0, 0, 1.4), groesse=1.3)
    lampe("AREA", 26, (0.72, 0.84, 1.0), ort=(2.4, -2.2, 1.5), ziel=(0, 0, 1.4), groesse=2.0)
    lampe("AREA", 85, (1.0, 0.86, 0.70), ort=(1.6, 2.0, 2.6), ziel=(0, 0, 1.45), groesse=0.9)
    kam = bpy.data.objects.new("Kamera", bpy.data.cameras.new("Kamera"))
    s.collection.objects.link(kam)
    s.camera = kam
    ziel_p = Vector((0, 0, 1.445))
    kam.location = Vector(kam_ort)
    kam.rotation_euler = (ziel_p - kam.location).to_track_quat("-Z", "Y").to_euler()
    kam.data.angle = 2 * math.atan(0.545 / 4.2)
    s.render.resolution_x = s.render.resolution_y = gross
    s.render.filepath = str(ziel)
    bpy.ops.render.render(write_still=True)


def portrait_fertig(roh, name, ziel):
    n = 256
    k = klein(Image.open(roh), (n, n))
    a, b = (np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]) for c in FIGUREN[name]["grund"])
    yy, xx = np.mgrid[0:n, 0:n] / (n - 1)
    t = np.clip(0.15 + 0.85 * yy + 0.12 * (xx - .5), 0, 1)[..., None]
    g = a * (1 - t) + b * t
    g = g + 0.16 * (np.exp(-(((xx - .42) / .38) ** 2 + ((yy - .38) / .38) ** 2)))[..., None]   # Schein hinter dem Kopf
    schatten = Image.fromarray((k[..., 3] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9))
    g = g * (1 - 0.30 * np.roll(np.asarray(schatten, np.float32) / 255, 7, 1)[..., None])
    al = k[..., 3:]
    voll = (k[..., :3] * al + g * (1 - al)).clip(0, 1)
    ziel.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray((voll * 255 + .5).astype(np.uint8)).save(ziel, quality=90, method=6)


def fingerabdruck(name):
    """Quelltext ohne die übrigen Figuren: Wer eine Figur ändert, muss nur diese neu rechnen."""
    teile = re.split(r'(?m)^(?=@figur\(|def |REIHE = )', Path(__file__).read_text(encoding="utf-8"))
    return hashlib.sha1("".join(x for x in teile if not x.startswith("@figur(") or x.startswith(f'@figur("{name}"')).encode()).hexdigest()


def main():
    arg = sys.argv[1:]
    neu, nur_p, nur_b = "--neu" in arg, "--nur-portrait" in arg, "--nur-bogen" in arg
    namen = [a for a in arg if not a.startswith("--")] or REIHE
    unbekannt = [n for n in namen if n not in FIGUREN]
    if unbekannt:
        sys.exit(f"Unbekannt: {unbekannt}")
    ZWISCHEN.mkdir(parents=True, exist_ok=True)
    for n in namen:
        stand = fingerabdruck(n)
        for teil, machen, fertig in (("bogen", bogen_rendern, lambda r: bogen_fertig(r, ORDNER / "figuren" / f"{n}.webp")),
                                     ("portrait", portrait_rendern, lambda r: portrait_fertig(r, n, ORDNER / "portraits" / f"{n}.webp"))):
            if (teil == "bogen" and nur_p) or (teil == "portrait" and nur_b):
                continue
            roh, merk = ZWISCHEN / f"{n}_{teil}.png", ZWISCHEN / f"{n}_{teil}.txt"
            if neu or not roh.exists() or not merk.exists() or merk.read_text() != stand:
                machen(n, roh)
                merk.write_text(stand)
            fertig(roh)
            print("fertig:", n, teil, flush=True)
    (ORDNER / "figuren.json").write_text(json.dumps({
        "breite": FB, "hoehe": FH, "ankerX": AX, "ankerY": AY, "massstab": 2, "spalten": SPALTEN,
        "animationen": {"gehen": [0, 8], "stehen": [8, 1], "zielen": [9, 1], "liegen": [10, 1]},
        "zeilen": ZEILEN, "aussehen": REIHE}, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
