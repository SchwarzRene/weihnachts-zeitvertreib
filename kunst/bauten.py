"""Kulisse: Gebäude, Natur, Requisiten und Fahrzeuge als Blender-Modelle -> bilder/bauten.webp + bauten.json.

    python kunst/bauten.py                  alles, was noch nicht im Zwischenspeicher liegt, dann Atlas packen
    python kunst/bauten.py haus_a villa     nur diese neu rendern, dann Atlas packen
    python kunst/bauten.py --nur-rendern …  ohne Packen (für mehrere Prozesse nebeneinander)
    python kunst/bauten.py --packen         nur den Atlas aus dem Zwischenspeicher packen

Zwischenspeicher: Umgebungsvariable KUNST_CACHE, sonst <temp>/schneekoenig_bauten.
Maße in Feldern. Fast alle Helfer nehmen (x, y) als Mitte und z als UNTERKANTE.
"""
import json
import math
import os
import random
import sys
import tempfile
import time
from pathlib import Path

import bpy  # muss vor bmesh stehen
import bmesh
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
import gemeinsam as g  # noqa: E402

PI = math.pi
WURZEL = Path(__file__).resolve().parent.parent
CACHE = Path(os.environ.get("KUNST_CACHE") or Path(tempfile.gettempdir()) / "schneekoenig_bauten")
R = random.Random(1)
_netze = {}

# ---------------------------------------------------------------- Material


def lin(farbe):
    rgb = [int(farbe[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]


def M(farbe, art="", rauh=0.7, metall=0.0, streu=0.0, leucht=0.0, ao=0.75):
    """Handgemalt wirkendes Material. art: '' | 'putz' (Schlieren, dunkler Sockel) | 'holz' | 'blatt' (Punktfarben).
    streu = Helligkeitsunterschied zwischen einzelnen Objekten (Dachziegel, Bretter)."""
    name = f"{farbe}{art}{rauh}{metall}{streu}{leucht}{ao}"
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Roughness"].default_value = rauh
    b.inputs["Metallic"].default_value = metall
    f = lin(farbe)
    if leucht:
        b.inputs["Base Color"].default_value = (*f, 1)
        b.inputs["Emission Color"].default_value = (*f, 1)
        b.inputs["Emission Strength"].default_value = leucht
        return m

    def rechne(op, a, c):
        k = n.new("ShaderNodeMath")
        k.operation = op
        for i, v in enumerate((a, c)):
            if isinstance(v, (int, float)):
                k.inputs[i].default_value = v
            else:
                l.new(v, k.inputs[i])
        return k.outputs[0]

    def mal(farb, faktor):  # Farbe mit Skalar multiplizieren
        k = n.new("ShaderNodeVectorMath")
        k.operation = "SCALE"
        l.new(farb, k.inputs[0])
        l.new(faktor, k.inputs["Scale"])
        return k.outputs[0]

    def rauschen(skala, streck=(1, 1, 1), detail=2.0):
        geo = n.new("ShaderNodeNewGeometry")
        k = n.new("ShaderNodeVectorMath")
        k.operation = "MULTIPLY"
        k.inputs[1].default_value = streck
        l.new(geo.outputs["Position"], k.inputs[0])
        t = n.new("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = skala
        t.inputs["Detail"].default_value = detail
        l.new(k.outputs[0], t.inputs["Vector"])
        return t.outputs[0]

    if art == "blatt":
        a = n.new("ShaderNodeAttribute")
        a.attribute_name = "Col"
        farb = a.outputs["Color"]
    else:
        k = n.new("ShaderNodeRGB")
        k.outputs[0].default_value = (*f, 1)
        farb = k.outputs[0]
        fleck = rauschen(2.2)
        farb = mal(farb, rechne("ADD", 0.80, rechne("MULTIPLY", fleck, 0.4)))
    if art == "putz":
        schliere = rauschen(1.0, (7, 7, 0.7), 3)
        farb = mal(farb, rechne("ADD", 0.86, rechne("MULTIPLY", schliere, 0.28)))
        geo = n.new("ShaderNodeNewGeometry")
        z = n.new("ShaderNodeSeparateXYZ")
        l.new(geo.outputs["Position"], z.inputs[0])
        hoch = rechne("ADD", rechne("MULTIPLY", z.outputs[2], 0.9), rechne("MULTIPLY", rauschen(5), 0.5))
        farb = mal(farb, rechne("ADD", 0.74, rechne("MULTIPLY", rechne("MINIMUM", hoch, 1.0), 0.26)))
    if art == "tarn":
        for skala, c in ((1.3, nachbarn(farbe)[1]), (1.7, "#a59a5c")):
            k2 = n.new("ShaderNodeMix")
            k2.data_type = "RGBA"
            k2.inputs["B"].default_value = (*lin(c), 1)
            l.new(rechne("GREATER_THAN", rauschen(skala, detail=1.0), .56), k2.inputs["Factor"])
            l.new(farb, k2.inputs["A"])
            farb = k2.outputs["Result"]
    if art == "holz":
        farb = mal(farb, rechne("ADD", 0.72, rechne("MULTIPLY", rauschen(2, (9, 9, 1.2), 4), 0.56)))
    if streu:
        zuf = n.new("ShaderNodeObjectInfo").outputs["Random"]
        farb = mal(farb, rechne("ADD", 1 - streu, rechne("MULTIPLY", zuf, 2 * streu)))
    if ao:
        k = n.new("ShaderNodeAmbientOcclusion")
        k.samples = 4
        k.inputs["Distance"].default_value = 0.35
        mix = n.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        ton = n.new("ShaderNodeVectorMath")
        ton.operation = "MULTIPLY"
        ton.inputs[1].default_value = (1 - ao * 0.62, 1 - ao * 0.80, 1 - ao * 0.60)  # Ritzen ins Violette statt ins Graue
        l.new(farb, ton.inputs[0])
        l.new(rechne("POWER", k.outputs["AO"], 1.3), mix.inputs["Factor"])
        l.new(ton.outputs[0], mix.inputs["A"])
        l.new(farb, mix.inputs["B"])
        farb = mix.outputs["Result"]
    l.new(farb, b.inputs["Base Color"])
    return m


def glas(hell=False):
    return M("#6fb7cf" if hell else "#2f5f7e", rauh=0.12, ao=0.3)


CREME, WEISS, HOLZ, DUNKEL = "#fff0d2", "#fbf6ea", "#94582f", "#3a2f3a"
ZIEGEL = "#d9612f"

# ---------------------------------------------------------------- Grundformen


def _objekt(me, mat, matrix):
    o = bpy.data.objects.new("t", me)
    bpy.context.scene.collection.objects.link(o)
    if not me.materials:
        me.materials.append(None)
    o.material_slots[0].link = "OBJECT"
    o.material_slots[0].material = mat
    o.matrix_world = matrix
    return o


def _weich(me):
    """Glatte Kanten, aber große Flächen bleiben flach: Eckennormalen nach Fläche gewichtet."""
    norm = [Vector() for _ in me.vertices]
    for p in me.polygons:
        p.use_smooth = True
        for v in p.vertices:
            norm[v] += p.normal * p.area
    me.normals_split_custom_set_from_vertices([v.normalized() if v.length else (0, 0, 1) for v in norm])


def _aus_bm(bm, weich=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("n")
    bm.to_mesh(me)
    bm.free()
    if weich:
        _weich(me)
    return me


def lage(x, y, z, rot=(0, 0, 0)):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X")


def box(x, y, z, b, t, h, mat, k=0.025, rot=(0, 0, 0), oben=1.0):
    """Quader, z = Unterkante. oben < 1 verjüngt nach oben."""
    k = min(k, b * 0.45, t * 0.45, h * 0.45)
    key = ("box", round(b, 3), round(t, 3), round(h, 3), round(k, 3), oben)
    if key not in _netze:
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            f = oben if v.co.z > 0 else 1
            v.co = (v.co.x * b * f, v.co.y * t * f, v.co.z * h)
        if k > 0.002:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=k, segments=2, profile=0.6, affect="EDGES")
        _netze[key] = _aus_bm(bm)
    return _objekt(_netze[key], mat, lage(x, y, z + h / 2, rot))


def zyl(x, y, z, r, h, mat, r2=None, k=0.015, rot=(0, 0, 0), ecken=24):
    """Zylinder/Kegel, z = Unterkante (gedreht wird um die Mitte)."""
    r2 = r if r2 is None else r2
    k = min(k, r * 0.45, h * 0.45)
    key = ("zyl", round(r, 3), round(r2, 3), round(h, 3), round(k, 3), ecken)
    if key not in _netze:
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=ecken, radius1=r, radius2=max(r2, 0.0005), depth=h)
        rand = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-5 and len(e.link_faces) == 2]
        if k > 0.002 and r2 > k:
            bmesh.ops.bevel(bm, geom=rand, offset=k, segments=2, profile=0.6, affect="EDGES")
        _netze[key] = _aus_bm(bm)
    return _objekt(_netze[key], mat, lage(x, y, z + h / 2, rot))


def ball(x, y, z, r, mat, skala=(1, 1, 1), rot=(0, 0, 0)):
    """Kugel, z = Mitte."""
    if "ball" not in _netze:
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=1)
        _netze["ball"] = _aus_bm(bm)
    return _objekt(_netze["ball"], mat, lage(x, y, z, rot) @ Matrix.Diagonal((r * skala[0], r * skala[1], r * skala[2], 1)))


def platte(punkte, y, dicke, mat, k=0.012, x=0, z=0, matrix=None):
    """Vieleck in der xz-Ebene, Vorderseite bei y, nach hinten `dicke` tief."""
    bm = bmesh.new()
    vs = [bm.verts.new((px, 0, pz)) for px, pz in punkte]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[e for e in r["geom"] if isinstance(e, bmesh.types.BMVert)], vec=(0, dicke, 0))
    if k:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(k, dicke * 0.4), segments=2, profile=0.6, affect="EDGES")
    return _objekt(_aus_bm(bm), mat, matrix or lage(x, y, z))


def drehkoerper(profil, mat, x=0, y=0, z=0, ecken=32, rot=(0, 0, 0)):
    """Profil [(r, z), …] um die Hochachse gedreht."""
    ev, fl = [], []
    for r, h in profil:
        for i in range(ecken):
            a = 2 * PI * i / ecken
            ev.append((r * math.cos(a), r * math.sin(a), h))
    for j in range(len(profil) - 1):
        for i in range(ecken):
            k = (i + 1) % ecken
            fl.append((j * ecken + i, j * ecken + k, (j + 1) * ecken + k, (j + 1) * ecken + i))
    fl.append(tuple(range(ecken - 1, -1, -1)))
    fl.append(tuple((len(profil) - 1) * ecken + i for i in range(ecken)))
    return flaechen(ev, fl, mat, lage(x, y, z, rot))


def flaechen(ecken, fl, mat, matrix=None, weich=True, k=0):
    me = bpy.data.meshes.new("n")
    me.from_pydata([tuple(e) for e in ecken], [], fl)
    if k:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=k, segments=3, profile=0.6, affect="EDGES")
        me = _aus_bm(bm)
    elif weich:
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(38))
    return _objekt(me, mat, matrix or Matrix())


def rohr(punkte, r, mat, rund=True, zu=False):
    """Schlauch durch die Punkte. r = Zahl oder Liste je Punkt."""
    c = bpy.data.curves.new("k", "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = 1
    c.bevel_resolution = 3
    c.use_fill_caps = True
    s = c.splines.new("NURBS" if rund and len(punkte) > 2 else "POLY")
    s.points.add(len(punkte) - 1)
    for i, p in enumerate(punkte):
        s.points[i].co = (*p, 1)
        s.points[i].radius = r[i] if isinstance(r, (list, tuple)) else r
    s.use_cyclic_u = zu
    if rund and len(punkte) > 2:
        s.order_u = 3
        s.use_endpoint_u = True
    c.materials.append(mat)
    o = bpy.data.objects.new("r", c)
    bpy.context.scene.collection.objects.link(o)
    return o


def ring(x, y, z, r, d, mat, achse="y", ecken=24):
    p = []
    for i in range(ecken):
        a = 2 * PI * i / ecken
        u, v = r * math.cos(a), r * math.sin(a)
        p.append((x + u, y, z + v) if achse == "y" else (x + u, y + v, z) if achse == "z" else (x, y + u, z + v))
    return rohr(p, d, mat, zu=True)


def bogen(cx, cz, r, a0, a1, n=12, rz=None):
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cz + (rz or r) * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def gruppe():
    return len(bpy.context.scene.collection.objects)


def setzen(n0, matrix):
    """Verschiebt alle seit n0 = gruppe() angelegten Objekte (zum Bauen um den Ursprung)."""
    for o in list(bpy.context.scene.collection.objects)[n0:]:
        o.matrix_world = matrix @ o.matrix_world


# ---------------------------------------------------------------- Dächer


def _pfanne():
    if "pfanne" not in _netze:
        ev, fl, n = [], [], 6
        for y, r, z0 in ((-0.5, 0.5, 0.0), (-0.47, 0.54, 0.02), (0.5, 0.42, -0.02)):
            for i in range(n + 1):
                a = PI * i / n
                ev.append((-r * math.cos(a), y, z0 + r * math.sin(a) * 0.95))
        for j in range(2):
            for i in range(n):
                a = j * (n + 1) + i
                fl.append((a, a + 1, a + n + 2, a + n + 1))
        fl.append(tuple(range(n, -1, -1)))
        me = bpy.data.meshes.new("pfanne")
        me.from_pydata(ev, [], fl)
        for p in me.polygons:
            p.use_smooth = len(p.vertices) == 4
        _netze["pfanne"] = me
    return _netze["pfanne"]


def nachbarn(farbe):
    """(etwas heller, etwas dunkler)"""
    r, gr, b = [int(farbe[i:i + 2], 16) for i in (1, 3, 5)]

    def f(*t):
        return "#" + "".join(f"{max(0, min(255, int(w))):02x}" for w in t)
    return f(r * 1.08 + 6, gr * 1.12 + 5, b * 1.05), f(r * 0.90, gr * 0.84, b * 0.90)


def ziegelfeld(a, b, c, d, farbe=ZIEGEL, breite=0.19, laenge=0.3, luecken=0.0):
    """Dachfläche a-b (Traufe), c-d (First) mit einzelnen Mönchspfannen."""
    a, b, c, d = map(Vector, (a, b, c, d))
    u = (b - a).normalized()
    nrm = (b - a).cross(d - a).normalized()
    v = nrm.cross(u)
    hv = (d - a).dot(v)
    flaechen([a, b, c, d], [(0, 1, 2, 3)], M("#7d2f22"))
    lb = (b - a).length
    da, cb = (d - a).dot(u), (c - a).dot(u)
    reihen = max(1, round(hv / (laenge * 0.8)))
    schritt = hv / reihen
    n = max(1, round(lb / breite))
    bw = lb / n
    mats = [M(f, streu=0.09, rauh=0.6) for f in (farbe, *nachbarn(farbe))]
    for i in range(reihen):
        s = (i + 0.35) * schritt
        t = s / hv
        links, rechts = da * t, lb + (cb - lb) * t
        for j in range(n):
            q = (j + 0.5) * bw
            if q < links + bw * 0.2 or q > rechts - bw * 0.2 or R.random() < luecken:
                continue
            p = a + u * q + v * s + nrm * 0.01
            kipp = Matrix.Rotation(-0.10 + R.uniform(-0.02, 0.02), 3, "X") @ Matrix.Rotation(R.uniform(-0.03, 0.03), 3, "Z")
            m3 = Matrix((u, v, nrm)).transposed() @ kipp @ Matrix.Diagonal((bw * 1.02, schritt * 1.3, bw * 0.8))
            _objekt(_pfanne(), R.choices(mats, (6, 2, 2))[0], Matrix.Translation(p) @ m3.to_4x4())


def firstziegel(p, q, farbe=ZIEGEL, r=0.1):
    p, q = Vector(p), Vector(q)
    n = max(1, round((q - p).length / 0.24))
    ry = (q - p).normalized()
    rx = ry.cross(Vector((0, 0, 1))).normalized()
    m = Matrix((rx, ry, rx.cross(ry))).transposed().to_4x4()
    for i in range(n):
        t = (i + 0.5) / n
        _objekt(_pfanne(), M(farbe, streu=0.13, rauh=0.6),
                Matrix.Translation(p.lerp(q, t)) @ m @ Matrix.Diagonal((r * 2.2, (q - p).length / n * 1.25, r * 1.9, 1)))


def satteldach(x0, x1, y0, y1, z, h, farbe=ZIEGEL, ueb=0.16, wand=None, holz=HOLZ):
    """First quer (parallel zur Straße)."""
    ym = (y0 + y1) / 2
    st = h / (ym - y0)
    a, b, zz = x0 - ueb, x1 + ueb, z - st * ueb
    if wand:
        for x in (x0 + 0.01, x1 - 0.11):
            flaechen([(x + dx, y, zz_) for dx in (0, 0.1) for y, zz_ in ((y0, z), (y1, z), (ym, z + h - 0.03))],
                     [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], wand)
    ziegelfeld((a, y0 - ueb, zz), (b, y0 - ueb, zz), (b, ym, z + h), (a, ym, z + h), farbe)
    ziegelfeld((b, y1 + ueb, zz), (a, y1 + ueb, zz), (a, ym, z + h), (b, ym, z + h), farbe)
    firstziegel((a, ym, z + h + 0.02), (b, ym, z + h + 0.02), farbe)
    box((a + b) / 2, y0 - ueb + 0.05, zz - 0.09, b - a, 0.06, 0.09, M(holz, "holz"))
    n = round((b - a) / 0.42)
    for i in range(n + 1):  # Sparrenköpfe
        box(a + 0.06 + (b - a - 0.12) * i / n, y0 - ueb / 2 + 0.02, zz - 0.12, 0.08, ueb + 0.06, 0.09, M(holz, "holz"), 0.012)
    for x in (a, b):
        firstziegel((x, y0 - ueb, zz + 0.02), (x, ym, z + h + 0.02), farbe, 0.08)


def giebeldach(x0, x1, y0, y1, z, h, farbe=ZIEGEL, ueb=0.16, wand=None, holz=HOLZ):
    """First längs (Giebel zur Straße)."""
    xm = (x0 + x1) / 2
    st = h / (xm - x0)
    zz = z - st * ueb
    vorn = y0 - ueb
    if wand:
        for y in (y0, y1 - 0.1):
            platte([(x0, z - 0.02), (x1, z - 0.02), (xm, z + h - 0.03)], y, 0.1, wand, 0)
    ziegelfeld((x0 - ueb, y1, zz), (x0 - ueb, vorn, zz), (xm, vorn, z + h), (xm, y1, z + h), farbe)
    ziegelfeld((x1 + ueb, vorn, zz), (x1 + ueb, y1, zz), (xm, y1, z + h), (xm, vorn, z + h), farbe)
    firstziegel((xm, vorn, z + h + 0.02), (xm, y1, z + h + 0.02), farbe)
    for s, xa in ((1, x0 - ueb), (-1, x1 + ueb)):
        w = math.atan2(h + st * ueb, xm - x0 + ueb)
        l = math.hypot(h + st * ueb, xm - x0 + ueb)
        box((xa + xm) / 2, vorn + 0.03, (zz + z + h) / 2 - 0.13, l, 0.07, 0.13, M(holz, "holz"), 0.015, (0, -s * w, 0))
        firstziegel((xa, vorn, zz + 0.03), (xm, vorn, z + h + 0.03), farbe, 0.075)


def walmdach(x0, x1, y0, y1, z, h, farbe=ZIEGEL, ueb=0.18, first=None, holz=HOLZ):
    x0, x1, y0, y1 = x0 - ueb, x1 + ueb, y0 - ueb, y1 + ueb
    ym = (y0 + y1) / 2
    e = (y1 - y0) / 2 * 0.95 if first is None else (x1 - x0 - first) / 2
    e = min(e, (x1 - x0) / 2 - 0.02)
    A, B, C, D = (x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)
    P, Q = (x0 + e, ym, z + h), (x1 - e, ym, z + h)
    box((x0 + x1) / 2, ym, z - 0.1, x1 - x0 - 0.06, y1 - y0 - 0.06, 0.1, M(holz, "holz"))
    ziegelfeld(A, B, Q, P, farbe)
    ziegelfeld(C, D, P, Q, farbe)
    ziegelfeld(B, C, Q, Q, farbe)
    ziegelfeld(D, A, P, P, farbe)
    for p, q in ((A, P), (D, P), (B, Q), (C, Q), (P, Q)):
        if (Vector(p) - Vector(q)).length > 0.1:
            firstziegel(p, q, farbe, 0.09)


def flachdach(x0, x1, y0, y1, z, farbe, sims=CREME, boden="#d9b48a", h=0.28):
    """Flachdach mit Brüstung und Abdeckplatte."""
    xm, ym, b, t = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
    box(xm, ym, z - 0.05, b - 0.1, t - 0.1, 0.09, M(boden, "putz"))
    w, s = M(farbe, "putz"), M(sims)
    for y in (y0 + 0.07, y1 - 0.07):
        box(xm, y, z - 0.05, b, 0.14, h, w)
        box(xm, y, z + h - 0.06, b + 0.08, 0.2, 0.07, s)
    for x in (x0 + 0.07, x1 - 0.07):
        box(x, ym, z - 0.05, 0.138, t - 0.2, h - 0.004, w)
        box(x, ym, z + h - 0.064, 0.2, t - 0.24, 0.07, s)
    box(xm, y0 - 0.03, z - 0.12, b + 0.1, 0.1, 0.09, s)


def welle(a, b, c, d, mat, periode=0.16, tiefe=0.03):
    """Wellblech über das Viereck a-b-c-d, Wellen laufen von a-b nach d-c."""
    a, b, c, d = map(Vector, (a, b, c, d))
    nrm = (b - a).cross(d - a).normalized()
    n = max(8, round((b - a).length / periode) * 8)
    ev, fl = [], []
    for i in range(n + 1):
        t = i / n
        w = nrm * (math.sin(t * n / 8 * 2 * PI) * tiefe)
        ev += [a.lerp(b, t) + w, d.lerp(c, t) + w]
    for i in range(n):
        fl.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    return flaechen(ev, fl, mat)


# ---------------------------------------------------------------- Fassade


def koerper(x0, x1, y0, y1, h, farbe, sockel="#c9a184", ecken=None, sh=0.22):
    box((x0 + x1) / 2, (y0 + y1) / 2, 0, x1 - x0, y1 - y0, h, M(farbe, "putz"), 0.04)
    if sockel:
        box((x0 + x1) / 2, (y0 + y1) / 2, 0, x1 - x0 + 0.08, y1 - y0 + 0.08, sh, M(sockel, "putz"), 0.03)
    if ecken:
        m = M(ecken, streu=0.05)
        z, i = sh + 0.02, 0
        while z < h - 0.15:
            for x, s in ((x0, 1), (x1, -1)):
                b = 0.3 if i % 2 else 0.2
                box(x + s * (b / 2 - 0.025), y0 + 0.03, z, b, 0.12, 0.17, m, 0.02)
            z += 0.19
            i += 1


def fenster(x, y, z, b=0.6, h=0.8, rahmen=WEISS, laden=None, kasten=False, gitter=False, sims=True, bogenform=False,
            licht=False, sprossen=2, vorhang=None):
    """Fenster in einer Wand mit Vorderseite y; z = Unterkante der Öffnung."""
    r = M(rahmen)
    box(x, y, z, b, 0.05, h, M("#ffd27a", leucht=1.0) if licht else glas(), 0.01)
    if not licht:  # Himmelsspiegelung als schräge helle Streifen
        for dx, w in ((-0.2 * b, 0.18 * b), (0.12 * b, 0.08 * b)):
            s = h * 0.2
            platte([(x + dx - w - s, z + h * .1), (x + dx - s, z + h * .1), (x + dx + s, z + h * .92), (x + dx - w + s, z + h * .92)],
                   y - 0.029, 0.004, M("#8fd0df", rauh=0.2, ao=0.2), 0)
    if vorhang:
        for s in (-1, 1):
            box(x + s * b * 0.36, y - 0.032, z, b * 0.26, 0.012, h, M(vorhang), 0.004)
    d = 0.07
    for s in (-1, 1):
        box(x + s * b / 2, y - 0.03, z - 0.02, d, 0.1, h + 0.04, r, 0.012)
    box(x, y - 0.03, z + h - 0.02, b + d, 0.1, d, r, 0.012)
    for i in range(1, sprossen):
        box(x - b / 2 + b * i / sprossen, y - 0.03, z, 0.035, 0.05, h, r, 0.008)
    box(x, y - 0.03, z + h * 0.55, b, 0.05, 0.035, r, 0.008)
    if bogenform:
        platte([(x - b / 2 - .05, z + h)] + bogen(x, z + h, b / 2 + .05, PI, 0)[1:], y - 0.07, 0.1, r)
        platte(bogen(x, z + h + .03, b / 2 - .05, PI, 0), y - 0.09, 0.04, glas())
        box(x, y - 0.09, z + h, 0.035, 0.04, b / 2 - .03, r, 0.008)
    if sims:
        box(x, y - 0.08, z - 0.08, b + 0.2, 0.2, 0.07, r, 0.015)
    if laden:
        m = M(laden, streu=0.04)
        lb = b * 0.42
        for s in (-1, 1):
            lx = x + s * (b / 2 + lb / 2 + 0.05)
            box(lx, y - 0.035, z - 0.01, lb, 0.06, h + 0.02, m, 0.012)
            k = max(3, int(h / 0.1))
            for i in range(k):
                box(lx, y - 0.07, z + 0.05 + (h - 0.12) * i / k, lb - 0.08, 0.035, 0.05, m, 0.008, (0.5, 0, 0))
    if gitter:
        e = M("#3d3540", metall=0.3, rauh=0.5)
        for i in range(5):
            rohr([(x - b / 2 + b * i / 4, y - 0.13, z), (x - b / 2 + b * i / 4, y - 0.13, z + h)], 0.012, e, False)
        for q in (0.12, 0.88):
            rohr([(x - b / 2 - .02, y - 0.13, z + h * q), (x + b / 2 + .02, y - 0.13, z + h * q)], 0.014, e, False)
    if kasten:
        box(x, y - 0.16, z - 0.12, b + 0.1, 0.18, 0.16, M("#b5532f"), 0.02)
        blumen(x, y - 0.17, z + 0.07, b * 0.55, 0.1, 0.14, 26 if b > .4 else 16)


def tuer(x, y, b=0.72, h=1.45, farbe="#1f8a8c", rahmen=WEISS, stufen=2, glasteil=True, z=None, vordach=None, doppelt=False):
    st = 0.09
    z = stufen * st if z is None else z
    for i in range(stufen):
        t = 0.2 * (stufen - i)
        box(x, y - t / 2, i * st, b + 0.34 + 0.12 * (stufen - i), t + 0.1, st, M("#d8c3a5", "putz"), 0.02)
    r = M(rahmen)
    box(x, y, z, b, 0.06, h, M(DUNKEL), 0.01)
    for s in (-1, 1):
        box(x + s * (b / 2 + 0.03), y - 0.03, z, 0.1, 0.13, h + 0.05, r, 0.015)
    box(x, y - 0.03, z + h, b + 0.2, 0.15, 0.1, r, 0.02)
    f = M(farbe, "holz")
    teile = [(-b / 4, b / 2 - 0.02), (b / 4, b / 2 - 0.02)] if doppelt else [(0, b - 0.02)]
    for dx, bb in teile:
        box(x + dx, y - 0.015, z, bb, 0.07, h - 0.01, f, 0.015)
        fb = bb * 0.66
        if glasteil:
            box(x + dx, y - 0.045, z + h * 0.52, fb, 0.03, h * 0.38, glas(True), 0.008)
            box(x + dx, y - 0.06, z + h * 0.52, 0.03, 0.03, h * 0.38, f, 0.006)
            box(x + dx, y - 0.06, z + h * 0.70, fb, 0.03, 0.03, f, 0.006)
        else:
            box(x + dx, y - 0.05, z + h * 0.52, fb, 0.03, h * 0.38, f, 0.012)
        box(x + dx, y - 0.05, z + h * 0.1, fb, 0.03, h * 0.32, f, 0.012)
        s = 1 if dx <= 0 else -1
        ball(x + dx + s * bb * 0.4, y - 0.09, z + h * 0.46, 0.035, M("#ffce4a", metall=0.6, rauh=0.3))
    if vordach:
        ziegelfeld((x - b / 2 - .28, y - .42, z + h + .2), (x + b / 2 + .28, y - .42, z + h + .2),
                   (x + b / 2 + .28, y, z + h + .42), (x - b / 2 - .28, y, z + h + .42), vordach, 0.15, 0.22)
        for s in (-1, 1):
            xx = x + s * (b / 2 + .18)
            rohr([(xx, y, z + h - .12), (xx, y - .1, z + h + .08), (xx, y - .34, z + h + .16)], 0.03, M(HOLZ, "holz"))


def markise(x, y, z, b, t=0.45, farben=("#e8493f", WEISS), h=0.32, streifen=None):
    """Gestreifte Markise mit Bogenkante, Oberkante an der Wand bei z+h."""
    n = streifen or max(4, round(b / 0.2))
    w = b / n
    for i in range(n):
        m = M(farben[i % len(farben)], rauh=0.85)
        x0 = x - b / 2 + i * w
        ev, fl, seg = [], [], 5
        for j in range(seg + 1):
            q = j / seg
            yy, zz = y - t * q, z + h * (1 - q ** 1.25)
            ev += [(x0, yy, zz), (x0 + w, yy, zz)]
        for j in range(seg):
            fl.append((2 * j, 2 * j + 2, 2 * j + 3, 2 * j + 1))
        flaechen(ev, fl, m)
        platte([(x0 + w, z), (x0, z)] + bogen(x0 + w / 2, z - 0.09, w / 2, PI, 2 * PI, 6), y - t, 0.02, m, 0)
    rohr([(x - b / 2, y - t, z + .005), (x + b / 2, y - t, z + .005)], 0.016, M(farben[0]), False)
    e = M("#6b5a5a", metall=0.4, rauh=0.5)
    for s in (-1, 1):
        rohr([(x + s * (b / 2 - .03), y, z - 0.12), (x + s * (b / 2 - .03), y - t + .02, z)], 0.015, e, False)


def gelaender(x0, x1, y, z, h=0.42, farbe="#3d3540", art="eisen", tiefe=0):
    n = max(2, round((x1 - x0) / (0.1 if art == "eisen" else 0.17)))
    if art == "eisen":
        m = M(farbe, metall=0.2, rauh=0.5)
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n
            rohr([(x, y, z), (x, y, z + h)], 0.011, m, False)
        for zz, d in ((z + h, 0.024), (z + 0.05, 0.015)):
            p = [(x0, y, zz), (x1, y, zz)]
            if tiefe:
                p = [(x0, y + tiefe, zz), *p, (x1, y + tiefe, zz)]
            rohr(p, d, m, False)
        if tiefe:
            for x in (x0, x1):
                for i in range(1, max(2, round(tiefe / .1))):
                    yy = y + tiefe * i / max(2, round(tiefe / .1))
                    rohr([(x, yy, z), (x, yy, z + h)], 0.011, m, False)
    else:
        m = M(farbe)
        for i in range(n + 1):
            drehkoerper([(0.045, 0), (0.045, 0.04), (0.025, 0.06), (0.05, h * 0.35), (0.022, h * 0.7), (0.045, h - 0.06), (0.045, h)], m,
                        x0 + (x1 - x0) * i / n, y, z, 10)
        box((x0 + x1) / 2, y, z + h, x1 - x0 + 0.14, 0.14, 0.07, m)
        box((x0 + x1) / 2, y, z - 0.03, x1 - x0 + 0.14, 0.14, 0.05, m)


def balkon(x, y, z, b, t=0.45, platte_f=CREME, farbe="#3d3540", art="eisen"):
    box(x, y - t / 2, z - 0.1, b, t, 0.1, M(platte_f, "putz"), 0.02)
    for s in (-1, 1):
        box(x + s * (b / 2 - 0.12), y - 0.12, z - 0.25, 0.1, 0.24, 0.16, M(platte_f, "putz"), 0.03)
    gelaender(x - b / 2 + 0.04, x + b / 2 - 0.04, y - t + 0.05, z, farbe=farbe, art=art, tiefe=t - 0.05 if art == "eisen" else 0)


# ---------------------------------------------------------------- Kleinteile am Bau


def klimageraet(x, y, z, wand=True, s=1.0):
    w, d = M("#e9e4d8"), M("#6c6a72")
    box(x, y - 0.12 * s if wand else y, z, 0.42 * s, 0.26 * s, 0.3 * s, w, 0.02)
    yy = (y - 0.12 * s if wand else y) - 0.13 * s
    for i in range(4):
        box(x - 0.06 * s, yy, z + (0.05 + i * 0.055) * s, 0.24 * s, 0.015, 0.028 * s, d, 0.004)
    zyl(x + 0.13 * s, yy, z + 0.12 * s, 0.04 * s, 0.02, d, rot=(PI / 2, 0, 0))
    if wand:
        box(x, y - 0.1, z - 0.04, 0.36 * s, 0.2, 0.03, d, 0.005)


def dachkasten(x, y, z, s=1.0):
    """Lüftungsgerät auf dem Dach."""
    box(x, y, z, 0.62 * s, 0.5 * s, 0.32 * s, M("#d7d3c8"), 0.03)
    zyl(x, y, z + 0.32 * s, 0.19 * s, 0.03, M("#5a5862"), k=0.008)
    for i in range(3):
        box(x, y, z + 0.35 * s, 0.34 * s, 0.03 * s, 0.015, M("#b9b5ab"), 0.004, (0, 0, i * PI / 3))
    for i in range(4):
        box(x, y - 0.255 * s, z + 0.06 * s + i * 0.055 * s, 0.5 * s, 0.015, 0.025 * s, M("#8d8a86"), 0.004)


def wassertank(x, y, z, r=0.32, h=0.55, farbe="#3f8fb5", beine=0.2):
    e = M("#6b5a5a", metall=0.3)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(x + sx * r * 0.65, y + sy * r * 0.65, z, 0.05, 0.05, beine + 0.02, e, 0.01)
    box(x, y, z + beine - 0.03, r * 1.8, r * 1.8, 0.05, e, 0.01)
    m = M(farbe)
    zyl(x, y, z + beine, r, h, m, k=0.03)
    for q in (0.25, 0.5, 0.75):
        ring(x, y, z + beine + h * q, r, 0.018, m, "z")
    zyl(x, y, z + beine + h, r * 0.98, 0.14, m, r * 0.3, 0.02)
    zyl(x, y, z + beine + h + 0.12, r * 0.3, 0.06, m)


def antenne(x, y, z, h=0.9):
    e = M("#5a5560", metall=0.4, rauh=0.4)
    rohr([(x, y, z), (x, y, z + h)], 0.016, e, False)
    for i, l in enumerate((0.5, 0.4, 0.3)):
        zz = z + h - 0.05 - i * 0.12
        rohr([(x - l / 2, y, zz), (x + l / 2, y, zz)], 0.011, e, False)


def schuessel(x, y, z, r=0.26):
    e = M("#6b6670")
    rohr([(x, y, z), (x, y, z + 0.25)], 0.025, e, False)
    drehkoerper([(0.02, 0), (r * 0.5, 0.03), (r * 0.85, 0.1), (r, 0.17), (r * 0.94, 0.17), (r * 0.5, 0.06), (0.01, 0.035)], M("#eceae2"),
                x, y, z + 0.25, 24, (0.9, 0, 0.4))
    rohr([(x, y, z + .28), (x + .06, y - .2, z + .5)], 0.012, e, False)


def schornstein(x, y, z, h=0.6, b=0.34, farbe="#c96f4d"):
    m = M(farbe, streu=0.12)
    box(x, y, z, b - 0.03, b - 0.03, h, M("#9c8573"))
    for i in range(int(h / 0.1)):
        for j in range(3):
            o = (j - 1) * b / 3 + (0.03 if i % 2 else -0.03)
            box(x + max(-b / 3, min(b / 3, o)), y - b / 2, z + i * 0.1 + 0.005, b / 3 - 0.02, 0.06, 0.085, m, 0.012)
    box(x, y, z + h, b + 0.1, b + 0.1, 0.08, M(CREME))
    zyl(x, y, z + h + 0.08, b * 0.3, 0.16, M(ZIEGEL), b * 0.26)
    zyl(x, y, z + h + 0.225, b * 0.19, 0.02, M(DUNKEL), k=0)


def waescheleine(p, q, n=5):
    p, q = Vector(p), Vector(q)
    mitte = (p + q) / 2 - Vector((0, 0, 0.08))
    rohr([p, mitte, q], 0.008, M("#efe6d2"))
    w = (q - p).length / n * 0.38
    for i in range(n):
        t = (i + 0.7) / (n + 0.4)
        o = p.lerp(q, t) - Vector((0, 0, 0.16 * t * (1 - t) + 0.01))
        m = M(R.choice(["#e8493f", "#fbf6ea", "#3f8fd0", "#f6c65b", "#e87fa8", "#69b578"]))
        if i % 2:
            form = [(-w, 0), (w, 0), (w, -0.3), (-w, -0.3)]
        else:
            form = [(-w * .7, 0), (-w * .25, -.03), (w * .25, -.03), (w * .7, 0), (w * 1.25, -.12), (w * .95, -.17), (w * .7, -.12), (w * .7, -.36),
                    (-w * .7, -.36), (-w * .7, -.12), (-w * .95, -.17), (-w * 1.25, -.12)]
        platte(form, 0, 0.02, m, 0, matrix=lage(o.x, o.y, o.z, (0, 0, math.atan2(q.y - p.y, q.x - p.x))))


def wandlampe(x, y, z, farbe="#ffd98a"):
    e = M("#3d3540", metall=0.4, rauh=0.4)
    rohr([(x, y, z), (x, y - 0.14, z + 0.06), (x, y - 0.16, z - 0.02)], 0.014, e)
    zyl(x, y - 0.16, z - 0.05, 0.09, 0.05, e, 0.03)
    ball(x, y - 0.16, z - 0.07, 0.05, M(farbe, leucht=1.4))


def ziegelflecken(x, y, z, b, h, farbe="#c4694a"):
    """Abgeplatzter Putz mit sichtbaren Backsteinen."""
    m = M(farbe, streu=0.14)
    for i in range(max(1, int(h / 0.09))):
        q = abs((i + .5) * 0.09 / h - 0.5) * 2
        w = b * math.sqrt(max(0.05, 1 - q * q)) * R.uniform(0.8, 1.05)
        k = max(1, round(w / 0.17))
        for j in range(k):
            box(x - w / 2 + (j + .5) * w / k + (0.04 if i % 2 else 0), y + 0.005, z + i * 0.09, 0.155, 0.03, 0.075, m, 0.012)


def backstein(x0, x1, y, z0, z1, farbe="#b9553c", hb=0.12, bb=0.26, aussparung=()):
    """Vorderwand aus einzelnen Steinen; aussparung = [(x0,x1,z0,z1)]."""
    m = [M(farbe, streu=0.13), M(nachbarn(farbe)[1], streu=0.1), M(nachbarn(farbe)[0], streu=0.1)]
    for i in range(round((z1 - z0) / hb)):
        z = z0 + i * hb
        x = x0 - (bb / 2 if i % 2 else 0)
        while x < x1 - 0.02:
            a, b = max(x, x0), min(x + bb, x1)
            if b - a > 0.05 and not any(a < q[1] and b > q[0] and q[2] < z + hb / 2 < q[3] for q in aussparung):
                box((a + b) / 2, y, z, b - a - 0.018, 0.07, hb - 0.018, R.choices(m, (6, 2, 1))[0], 0.014)
            x += bb


# ---------------------------------------------------------------- Pflanzen

GRUEN = ("#1f5f33", "#3f9440", "#93c94a")
TIEF = ("#1b5240", "#2f8250", "#7cbf55")


def _mischen(farben, t):
    f = [np.array(lin(c)) for c in farben]
    t = max(0, min(0.9999, t)) * (len(f) - 1)
    i = int(t)
    return f[i] * (1 - (t - i)) + f[i + 1] * (t - i)


def blattnetz(blaetter):
    """[(Punkt, Richtung, Seite, Normale, Länge, Breite, Farbe)] -> ein Netz aus gefalteten Blättern."""
    ev, fl, farb, norm = [], [], [], []
    for p, r, s, n, l, b, c in blaetter:
        if r.cross(s).dot(n) < 0:
            s = -s
        i = len(ev)
        ev += [p, p + r * l * .45 + s * b / 2 + n * b * .12, p + r * l, p + r * l * .45 - s * b / 2 + n * b * .12, p + r * l * .5]
        fl += [(i, i + 4, i + 1), (i + 1, i + 4, i + 2), (i + 2, i + 4, i + 3), (i + 3, i + 4, i)]
        farb += [c * .82, c, c * 1.12, c, c * .9]
        norm += [n] * 5
    me = bpy.data.meshes.new("blatt")
    me.from_pydata([tuple(e) for e in ev], [], fl)
    a = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.concatenate([np.clip(np.array(farb), 0, 1), np.ones((len(farb), 1))], 1).ravel().astype(np.float32))
    for q in me.polygons:
        q.use_smooth = True
    me.normals_split_custom_set_from_vertices([tuple(v) for v in norm])
    return _objekt(me, M("#ffffff", "blatt", rauh=0.6, ao=0.5), Matrix())


def _zufallsrichtung():
    z = R.uniform(-1, 1)
    a = R.uniform(0, 2 * PI)
    w = math.sqrt(1 - z * z)
    return Vector((w * math.cos(a), w * math.sin(a), z))


def laub(klumpen, farben=GRUEN, blatt=0.13, dichte=300):
    """Blätterwolke aus Kugelklumpen [(x, y, z, r)]: viele einzelne Blätter um dunkle Kerne."""
    zmin = min(k[2] - k[3] for k in klumpen)
    zmax = max(k[2] + k[3] for k in klumpen)
    kern = M(farben[0])
    licht = Vector((-0.45, -0.45, 0.77))
    bl = []
    for nr, (x, y, z, r) in enumerate(klumpen):
        c = Vector((x, y, z))
        ball(x, y, z, r * 0.86, kern)
        for _ in range(int(dichte * r * r / 0.12)):
            d = _zufallsrichtung()
            if d.z < -0.75 or d.y > 0.8:
                continue
            p = c + d * r * R.uniform(0.84, 1.04)
            if any((p - Vector(k[:3])).length < k[3] * 0.8 for i, k in enumerate(klumpen) if i != nr):
                continue
            n = (d + _zufallsrichtung() * 0.28).normalized()
            unten = Vector((R.uniform(-.7, .7), R.uniform(-.3, .3), -1))
            ri = (unten - n * unten.dot(n)).normalized()
            t = 0.12 + 0.38 * (p.z - zmin) / (zmax - zmin) + 0.36 * max(0, d.dot(licht)) + R.uniform(-0.12, 0.14)
            l = blatt * R.uniform(0.8, 1.3)
            bl.append((p - ri * l * .3, (ri + n * .25).normalized(), ri.cross(n), n, l, l * 0.62, _mischen(farben, t)))
    blattnetz(bl)


def bluete(x, y, z, farbe, r=0.05):
    m = M(farbe, ao=0.2)
    for i in range(5):
        a = i * 2 * PI / 5
        ball(x + math.cos(a) * r * .75, y - .01, z + math.sin(a) * r * .75, r * .6, m, (1, .5, 1))
    ball(x, y - r * .4, z, r * .4, M("#ffd23f", ao=0.2))


def strauch(x, y, r=0.25, farben=GRUEN, z=0, blueten=None, blatt=0.11):
    k = [(x, y, z + r * .75, r * .8)]
    for i in range(4):
        a = i * PI / 2 + R.uniform(0, 1)
        k.append((x + math.cos(a) * r * .55, y + math.sin(a) * r * .4, z + r * .5, r * .55))
    laub(k, farben, blatt, 260)
    if blueten:
        for _ in range(int(14 * r / .25)):
            a, q = R.uniform(0, 2 * PI), R.uniform(.2, 1)
            bluete(x + math.cos(a) * r * q * .95, y - abs(math.sin(a)) * r * q * .8, z + r * (1.5 - q * .8), R.choice(blueten), 0.045)


def blumen(x, y, z, bx, by, h, n=30, farben=("#ff5d73", "#ffd23f", "#ff9ed2", "#ffffff")):
    """Kleines Blumenbeet im Rechteck ±bx/±by."""
    k = max(1, round(bx / .08))
    laub([(x - bx + 2 * bx * (i + .5) / k, y, z, max(by, 0.09)) for i in range(k)], GRUEN, 0.09, 260)
    for _ in range(n // 2):
        bluete(x + R.uniform(-bx, bx), y - R.uniform(0, by), z + R.uniform(.05, h), R.choice(farben), 0.04)


def palmwedel(x, y, z, l=1.2, n=13, farben=("#1f6b3a", "#3fa04a", "#a5d455"), haengen=0.9, start=0.0, fein=False):
    bl = []
    for i in range(n):
        a = start + i * 2 * PI / n + R.uniform(-.15, .15)
        stufe = i % 3
        steig = (0.15, 0.55, 0.95)[stufe]
        ll = l * R.uniform(0.88, 1.08) * (1, 1, .85)[stufe]
        h = Vector((math.cos(a), math.sin(a), 0))
        seite = Vector((-math.sin(a), math.cos(a), 0))
        pts = []
        for k in range(13):
            t = k / 12
            pts.append(Vector((x, y, z)) + h * ll * (t * .96 - .1 * t * t) + Vector((0, 0, ll * (steig * t - haengen * t * t))))
        rohr(pts, [0.022 * l * (1 - .8 * k / 12) for k in range(13)], M("#8fb54a"))
        zahl, dicke = (44, 0.05) if fein else (26, 0.085)
        for k in range(zahl):
            t = 0.1 + 0.9 * k / zahl
            q = t * 12
            j = min(11, int(q))
            p = pts[j].lerp(pts[j + 1], q - j)
            tan = (pts[j + 1] - pts[j]).normalized()
            up = seite.cross(tan).normalized()
            up = -up if up.z < 0 else up
            fl_l = ll * 0.36 * math.sin(PI * min(1, .16 + t * .86)) + .05 * l
            for s in (-1, 1):
                r = (seite * s * .95 + tan * .62 - Vector((0, 0, .38))).normalized()
                nn = (up + seite * s * .25).normalized()
                c = _mischen(farben, .28 + .2 * stufe + .22 * t + R.uniform(-.1, .1) + (.1 if (seite * s).x < 0 else 0))
                bl.append((p, r, tan, nn, fl_l, dicke * l, c))
    blattnetz(bl)


def topf(x, y, art="agave", s=1.0, farbe="#c9562f", z=0):
    drehkoerper([(0.11 * s, 0), (0.15 * s, 0.2 * s), (0.19 * s, 0.24 * s), (0.19 * s, 0.31 * s), (0.15 * s, 0.31 * s), (0.14 * s, 0.26 * s)], M(farbe), x, y, z, 20)
    zz = z + 0.28 * s
    if art == "agave":
        bl = []
        for i in range(18):
            a = i * 2.4
            st = 0.25 + 1.1 * i / 18
            r = Vector((math.cos(a) * math.cos(st), math.sin(a) * math.cos(st) * .8, math.sin(st)))
            s_ = Vector((-math.sin(a), math.cos(a), 0))
            nn = r.cross(s_).normalized()
            bl.append((Vector((x, y, zz)), r, s_, nn if nn.z > 0 else -nn, 0.42 * s, 0.15 * s,
                       _mischen(("#2f7d62", "#58b07a", "#b7dc7e"), 0.3 + R.random() * .6)))
        blattnetz(bl)
    elif art == "kugel":
        laub([(x, y, zz + 0.2 * s, 0.22 * s)], GRUEN, 0.08 * s, 420)
    elif art == "blumen":
        strauch(x, y, 0.2 * s, z=zz - .05, blueten=("#ff5d73", "#ff9ed2", "#ffffff"))
    elif art == "palme":
        palmwedel(x, y, zz + 0.3 * s, 0.55 * s, 13, haengen=.6)
        rohr([(x, y, zz - .05), (x, y, zz + 0.27 * s)], 0.04 * s, M("#9b7043"), False)


def ranke(punkte, farben=("#1f5f33", "#3f9440", "#7fbf4a"), blueten=("#e0307f", "#f05aa0", "#c81f6d"), r=0.17, dicht=11):
    """Bougainvillea: Laubklumpen entlang der Punkte, dicht mit Blüten besetzt."""
    laub([(*p, r * R.uniform(.8, 1.15)) for p in punkte], farben, 0.1, 260)
    bl = []
    for p in punkte:
        for _ in range(dicht * 3):
            n = _zufallsrichtung()
            if n.y > 0.2:
                continue
            q = Vector(p) + n * r * 1.08
            ri = Vector((R.uniform(-1, 1), 0, R.uniform(-1, 1)))
            ri = (ri - n * ri.dot(n)).normalized()
            c = np.array(lin(R.choice(blueten))) * R.uniform(.85, 1.25)
            for w in (0, 2.1, 4.2):
                r2 = Matrix.Rotation(w, 3, n) @ ri
                bl.append((q, (r2 + n * .4).normalized(), r2.cross(n), n, 0.075, 0.07, c))
    blattnetz(bl)


def gras(x, y, n=9, h=0.16, z=0):
    bl = []
    for _ in range(n):
        a = R.uniform(0, 2 * PI)
        r = Vector((math.cos(a) * .5, math.sin(a) * .4, 1)).normalized()
        s = Vector((-math.sin(a), math.cos(a), 0))
        bl.append((Vector((x + R.uniform(-.06, .06), y + R.uniform(-.03, .03), z)), r, s, Vector((0, -.6, .8)), h * R.uniform(.7, 1.3), .05,
                   _mischen(GRUEN, R.uniform(.35, .95))))
    blattnetz(bl)


def gruenzeug(x0, x1, y=0.0, n=6):
    for _ in range(n):
        gras(R.uniform(x0, x1), y - R.uniform(0, .06), 7)


# ---------------------------------------------------------------- Requisiten-Bausteine


def holzkiste(x, y, z=0, b=0.6, t=0.6, h=0.55, farbe="#c98a4b", rot=0):
    n0 = gruppe()
    m, r = M(farbe, "holz", streu=0.1), M(nachbarn(farbe)[1], "holz", streu=0.06)
    box(0, 0, 0.02, b - .06, t - .06, h - .04, m)
    n = max(3, round(h / 0.15))
    for i in range(n):
        for s in (-1, 1):
            box(0, s * (t / 2 - .03), i * h / n + .01, b - .04, .04, h / n - .015, m, .01)
            box(s * (b / 2 - .03), 0, i * h / n + .01, .04, t - .04, h / n - .015, m, .01)
    k = max(3, round(b / 0.15))
    for i in range(k):
        box(-b / 2 + (i + .5) * b / k, 0, h - .04, b / k - .012, t - .02, .04, m, .01)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(sx * (b / 2 - .03), sy * (t / 2 - .02), 0, .09, .07, h, r, .012)
        box(sx * (b / 2 - .04), 0, h - .02, .09, t, .045, r, .012)
    for zz in (0.0, h - .09):
        box(0, -t / 2, zz, b - .06, .05, .09, r, .012)
    w = math.atan2(h - .16, b - .12)
    box(0, -t / 2 + .005, h / 2 - .04, math.hypot(h - .16, b - .12), .035, .08, r, .01, (0, w, 0))
    setzen(n0, lage(x, y, z, (0, 0, rot)))


def tonne(x, y, z=0, r=0.24, h=0.66, farbe="#3f8fb5", liegt=False):
    n0 = gruppe()
    m = M(farbe, rauh=0.5)
    zyl(0, 0, 0, r, h, m, k=.02)
    for q in (0.02, .35, .65, .98):
        ring(0, 0, h * q, r, 0.02, m, "z")
    zyl(0, 0, h - .015, r * .9, .02, M(nachbarn(farbe)[1], rauh=.5), k=.004)
    zyl(r * .5, 0, h, r * .16, .03, M("#e8e0d0"), k=.005)
    setzen(n0, lage(x, y, z + r, (PI / 2, 0, PI / 2)) if liegt else lage(x, y, z))


def reifen(x, y, z=0, r=0.24, d=0.09, stehend=False):
    if stehend:
        ring(x, y, z + r, r - d, d, M("#35313b"), "y")
    else:
        ring(x, y, z + d, r - d, d, M("#35313b"), "z")


def sack(x, y, z=0, s=1.0, farbe="#d9bd8a"):
    ball(x, y, z + .11 * s, .2 * s, M(farbe, "holz", streu=.08), (1.15, .8, .58), (0, 0, R.uniform(-.2, .2)))


def fahne(x, y, z, h=1.6, farben=("#2a9d8f", "#fff0d2", "#e8493f"), b=0.75):
    e = M("#e8e0d0", metall=.2, rauh=.4)
    rohr([(x, y, z), (x, y, z + h)], .025, e, False)
    ball(x, y, z + h, .05, M("#ffce4a", metall=.5, rauh=.3))
    fh = .16
    for i, f in enumerate(farben):
        ev, fl, n = [], [], 14
        for k in range(n + 1):
            t = k / n
            yy = y + math.sin(t * 7) * .07 * t
            zz = z + h - .08 - i * fh - .05 * t * t + math.sin(t * 7) * .02
            ev += [(x + t * b, yy, zz), (x + t * b, yy, zz - fh)]
        for k in range(n):
            fl.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
        flaechen(ev, fl, M(f, ao=.2))


def stern(x, y, z, r, mat, dicke=0.05, zacken=5, innen=0.45):
    p = []
    for i in range(zacken * 2):
        a = PI / 2 + i * PI / zacken
        q = r if i % 2 == 0 else r * innen
        p.append((math.cos(a) * q, math.sin(a) * q))
    return platte(p, y, dicke, mat, .01, x, z)


def neon(punkte, farbe, r=0.022, zu=False):
    return rohr(punkte, r, M(farbe, leucht=1.15), False, zu)


def schildtafel(x, y, z, b, h, farbe, rand=CREME, dicke=0.1):
    """Schild ohne Schrift; z = Mitte. Das Zeichen kommt danach davor."""
    box(x, y, z - h / 2, b, dicke, h, M(rand), .03)
    box(x, y - .02, z - h / 2 + .05, b - .1, dicke, h - .1, M(farbe), .02)


def rolltor(x, y, b, h, farbe="#8d99a6", z=0):
    m = M(farbe, rauh=.5)
    n = round(h / .11)
    for i in range(n):
        box(x, y, z + i * h / n, b, .06, h / n - .008, m, .02)
    e = M("#5a5560")
    for s in (-1, 1):
        box(x + s * (b / 2 + .04), y - .02, z, .1, .12, h + .06, e, .015)
    box(x, y - .05, z + h, b + .2, .18, .16, e, .04)
    box(x, y - .05, z + .06, .2, .03, .05, M("#3d3540"), .01)

# ================================================================ Sprites
SPRITES = {}


def sprite(b, t, **extra):
    def deko(f):
        SPRITES[f.__name__] = (f, (b, t), extra)
        return f
    return deko


@sprite(4, 3)
def haus_a():
    """Korallenrotes Haus mit Ziegeldach, Fensterläden und Bougainvillea."""
    x0, x1, y0, y1, h = -1.8, 1.8, 0.35, 2.55, 3.05
    koerper(x0, x1, y0, y1, h, "#f2866b", ecken=CREME)
    box(0, y0, 1.72, 3.66, .1, .1, M(CREME))
    satteldach(x0, x1, y0, y1, h, .85, wand=M("#f2866b", "putz"))
    tuer(-.75, y0, farbe="#1f8a8c", vordach=ZIEGEL)
    fenster(.75, y0, .62, .8, .75, laden="#1f8a8c", kasten=True, bogenform=False, vorhang="#ffe9c4")
    for x in (-1.1, 0, 1.1):
        fenster(x, y0, 1.98, .5, .68, laden="#1f8a8c", vorhang="#ffe9c4" if x else None)
    wandlampe(-.08, y0, 1.35)
    schornstein(1.05, 2.0, h + .3, .75)
    ranke([(-1.7, y0 - .05, .3), (-1.68, y0 - .06, .65), (-1.72, y0 - .06, 1.0), (-1.62, y0 - .08, 1.35), (-1.5, y0 - .1, 1.6),
           (-1.75, y0 - .05, 1.75), (-1.25, y0 - .1, 1.72)])
    topf(-1.38, .12, "agave", .9)
    topf(1.5, .14, "blumen", .9)
    gruenzeug(-.1, 1.7, y0 - .06, 7)

@sprite(4, 3)
def haus_b():
    """Mintgrünes Haus mit Flachdach, Balustradenbalkon und Wäsche auf dem Dach."""
    x0, x1, y0, y1, h = -1.8, 1.8, 0.5, 2.7, 3.2
    f = "#8edcc0"
    koerper(x0, x1, y0, y1, h, f, ecken=WEISS)
    flachdach(x0, x1, y0, y1, h, f, WEISS, "#e2a377")
    box(0, y0 - .02, 1.72, 3.66, .1, .1, M(WEISS))
    tuer(1.0, y0, farbe="#e4573d", stufen=2)
    platte(bogen(1.0, 1.74, .4, PI, 0), y0 - .08, .1, M(WEISS))
    fenster(-1.0, y0, .62, .7, .8, gitter=True, vorhang="#ffd9c9")
    fenster(0, y0, .62, .55, .8, gitter=True)
    balkon(-.45, y0, 1.86, 2.1, .5, WEISS, WEISS, "stein")
    fenster(-.45, y0, 1.95, .8, 1.0, sims=False, laden="#e4573d", vorhang="#ffe9c4")
    fenster(1.15, y0, 2.1, .6, .75, laden="#e4573d")
    topf(-1.28, y0 - .2, "blumen", .7, z=1.88)
    topf(.38, y0 - .2, "blumen", .7, z=1.88)
    klimageraet(1.52, y0, 1.35, s=.8)
    wassertank(1.25, 2.15, h, .34, .55)
    dachkasten(-1.2, 2.15, h, .9)
    for x in (-1.35, .55):
        rohr([(x, 1.35, h), (x, 1.35, h + .72)], .025, M(HOLZ, "holz"), False)
    waescheleine((-1.35, 1.35, h + .7), (.55, 1.35, h + .7), 6)
    topf(.35, 2.2, "agave", .9, z=h)
    antenne(.8, 2.4, h, .9)
    topf(-1.55, .22, "palme", 1.0)
    topf(1.62, .25, "agave", .9)
    gruenzeug(-1.2, .4, y0 - .06, 7)


@sprite(4, 3)
def haus_c():
    """Sonnengelbes Haus mit Walmdach, vorgezogenem Giebel und Veranda."""
    f = "#f8c653"
    koerper(-1.8, 1.8, .85, 2.6, 2.5, f, ecken=CREME)
    walmdach(-1.8, 1.8, .85, 2.6, 2.5, .8, "#c95a3c")
    koerper(-1.7, -.15, .3, 1.2, 2.45, f, ecken=CREME)
    giebeldach(-1.7, -.15, .3, 1.7, 2.45, .72, "#c95a3c", .14, M(f, "putz"))
    zyl(-.925, .27, 2.6, .17, .06, M(CREME), rot=(PI / 2, 0, 0))
    zyl(-.925, .235, 2.66, .1, .04, glas(), rot=(PI / 2, 0, 0))
    fenster(-.925, .3, .62, .72, .82, laden="#3d7fb8", kasten=True, vorhang="#ffffff")
    fenster(-.925, .3, 1.72, .5, .55, laden="#3d7fb8")
    ziegelfeld((-.12, .16, 1.72), (1.98, .16, 1.72), (1.98, .85, 2.08), (-.12, .85, 2.08), "#c95a3c")
    holz = M("#fff0d2", "holz")
    box(.93, .24, 1.6, 2.06, .1, .12, holz)
    box(.93, .52, 0, 2.0, .68, .16, M("#d8b48c", "putz"))
    for x in (.0, .98, 1.84):
        box(x, .24, .16, .12, .12, 1.45, holz)
        box(x, .24, 1.45, .2, .16, .08, holz)
    gelaender(1.05, 1.8, .24, .16, .45, "#fff0d2")
    tuer(.52, .85, farbe="#3d7fb8", stufen=1, z=.16)
    box(.52, .1, 0, .8, .22, .08, M("#d8b48c", "putz"))
    fenster(1.38, .85, .62, .55, .75, vorhang="#ffffff")
    fenster(.95, .85, 2.02, .001 + .6, .32, sims=False)
    topf(1.45, .5, "blumen", .75, z=.16)
    schornstein(1.0, 2.1, 2.75, .7)
    strauch(-1.45, .1, .2, blueten=("#ffffff", "#ff9ed2"))
    strauch(-.5, .1, .17, blueten=("#ffffff", "#ff9ed2"))
    strauch(1.5, .06, .2, TIEF)


@sprite(5, 4)
def wohnblock_a():
    """Rosa Wohnblock mit Balkonen, Klimageräten und vollem Dach."""
    x0, x1, y0, y1, h = -2.3, 2.3, .5, 3.5, 5.0
    f = "#f5a3a8"
    koerper(x0, x1, y0, y1, h, f)
    flachdach(x0, x1, y0, y1, h, f, CREME, "#d8a98a")
    for x in (x0 + .12, -.62, .62, x1 - .12):
        box(x, y0 - .03, 0, .2, .14, h - .1, M("#fbd9c4", "putz"))
    for z in (1.72, 3.32):
        box(0, y0 - .02, z, 4.66, .12, .09, M(CREME))
    tuer(0, y0, .95, 1.4, "#7a4a2c", doppelt=True)
    box(0, y0 - .22, 1.66, 1.3, .55, .1, M("#2f9c95"))
    for x in (-1.45, 1.45):
        fenster(x, y0, .6, 1.0, .8, gitter=True, vorhang="#ffe9c4", sprossen=3)
    for z in (1.95, 3.55):
        for x in (-1.45, 1.45):
            fenster(x - .22, y0, z + .05, .55, 1.05, sims=False, vorhang=R.choice(["#ffe9c4", "#cfe8e6", "#ffd0c4"]), licht=(x > 0 and z > 3))
            fenster(x + .45, y0, z + .4, .42, .6, sims=False)
            balkon(x, y0, z, 1.45, .45, CREME, "#2f7f86")
        fenster(0, y0, z + .3, .6, .75, kasten=True, laden="#2f9c95")
    waescheleine((-2.1, .1, 2.33), (-.8, .1, 2.33), 5)
    waescheleine((.8, .1, 3.93), (2.1, .1, 3.93), 5)
    for x, z in ((-1.9, 3.62), (1.05, 2.02)):
        topf(x, .28, "blumen", .55, z=z)
    klimageraet(-.45, y0, 1.95, s=.75)
    klimageraet(.42, y0, 3.55, s=.75)
    box(-1.0, 2.6, h, 1.3, 1.0, .8, M("#fbd9c4", "putz"))
    box(-1.0, 2.6, h + .8, 1.45, 1.15, .1, M(CREME))
    box(-1.0, 2.1, h, .5, .06, .66, M("#7a4a2c", "holz"))
    wassertank(.55, 2.9, h, .38, .6, "#3f8fb5")
    wassertank(1.5, 2.9, h, .38, .6, "#48a9a0")
    dachkasten(1.7, 1.35, h, .9)
    dachkasten(-.2, 1.3, h, .75)
    sonnenschirm(.75, 1.75, h, .5, ("#ffb53d", WEISS))
    schuessel(-1.8, 1.2, h, .3)
    antenne(-.6, 2.7, h + .9, .8)
    topf(-1.0, .22, "agave", 1.0)
    topf(1.0, .22, "agave", 1.0)
    gruenzeug(1.3, 2.3, y0 - .08, 6)


@sprite(5, 4)
def wohnblock_b():
    """Himmelblaues Kolonialhaus: Arkaden unten, Fensterläden, Ziegeldach."""
    x0, x1, y0, y1, h = -2.3, 2.3, .45, 3.2, 4.75
    f = "#74bfe0"
    koerper(x0, x1, y0, y1, h, f, ecken=WEISS)
    walmdach(x0, x1, y0, y1, h, .85, "#d4693a", .2)
    for z in (1.85, 3.3):
        box(0, y0 - .03, z, 4.7, .14, .12, M(WEISS))
    for i in range(16):
        box(-2.2 + i * 4.4 / 15, y0 - .1, h - .3, .1, .14, .16, M(WEISS))
    n = 5
    for i in range(n):
        x = -1.84 + i * .92
        platte([(x - .34, .2), (x - .34, 1.3)] + bogen(x, 1.3, .34, PI, 0)[1:] + [(x + .34, .2)], y0 - .03, .05, M("#274b63"), 0)
        rohr([(x - .37, y0 - .05, .2), (x - .37, y0 - .05, 1.3)] + [(a, y0 - .05, b) for a, b in bogen(x, 1.3, .37, PI, 0)] + [(x + .37, y0 - .05, .2)], .05, M(WEISS), False)
        if i == 2:
            tuer(x, y0 - .04, .56, 1.25, "#d1493f", stufen=1, glasteil=True)
        else:
            box(x, y0 - .05, .2, .62, .06, .5, M(("#f6c65b", "#69b578", "", "#e87fa8", "#f6c65b")[i], "holz"))
            box(x, y0 - .05, .74, .6, .04, .05, M(WEISS))
            for k in range(4):
                ball(x - .2 + k * .13, y0 - .08, .84, .07, M(R.choice(["#ff8a3d", "#ffd23f", "#e8493f", "#8fcf4a"])))
    for z, b in ((2.1, True), (3.5, False)):
        for i, x in enumerate((-1.6, -.53, .53, 1.6)):
            fenster(x, y0, z, .5, .85 if b else .75, laden="#f2f0e4" if b else "#2f6f9c", kasten=not b and i % 2 == 0, vorhang="#ffe9c4" if i % 2 else None)
    balkon(0, y0, 2.02, 2.0, .42, WEISS, "#2d3f55")
    for x in (-1.38, 1.38):
        markise(x, y0, 1.42, 1.5, .4, ("#f29a3f" if x < 0 else "#3f9c8f", WEISS), .3)
    dachkasten(-1.6, 2.7, h + .25, .7)
    for x in (-.45, .45):
        topf(x, .16, "kugel", .8)
    ranke([(2.1, y0 - .06, .4), (2.15, y0 - .06, .8), (2.12, y0 - .08, 1.2), (2.05, y0 - .1, 1.6), (2.15, y0 - .1, 2.0), (2.1, y0 - .1, 2.4), (1.95, y0 - .12, 2.75)])
    antenne(1.3, 2.9, h + .3, .8)


def obstkiste(x, y, z, farbe, b=.44, form="kugel"):
    n0 = gruppe()
    h = M("#c98a4b", "holz", streu=.08)
    box(0, 0, 0, b, .34, .05, h, .01)
    for s in (-1, 1):
        box(0, s * .16, 0, b, .03, .16, h, .01)
        box(s * b / 2, 0, 0, .03, .34, .16, h, .01)
    m = [M(farbe, streu=.1), M(nachbarn(farbe)[0], streu=.1)]
    for i in range(4):
        for j in range(3):
            xx, yy = (i - 1.5) * b / 4.4, (j - 1) * .1
            if form == "banane":
                rohr([(xx - .06, yy, .14), (xx, yy, .2), (xx + .07, yy, .15)], [.02, .035, .015], m[0])
            else:
                ball(xx + R.uniform(-.01, .01), yy, .15 + R.uniform(0, .03), .062, R.choice(m))
    for _ in range(3):
        ball(R.uniform(-.1, .1), R.uniform(-.05, .05), .23, .06, m[0])
    setzen(n0, lage(x, y, z, (.32, 0, 0)))


def schaufenster(x, y, z, b, h, rahmen=WEISS, sprossen=3):
    r = M(rahmen)
    box(x, y, z, b, .05, h, M("#3c7d9b", rauh=.12, ao=.3), .01)
    for i in range(3):
        xx = x - b * .3 + i * b * .28
        platte([(xx - .16, z + .05), (xx - .04, z + .05), (xx + .16, z + h - .05), (xx + .04, z + h - .05)], y - .03, .004, M("#8fd0df", rauh=.2, ao=.2), 0)
    box(x, y - .04, z - .07, b + .14, .16, .08, r)
    box(x, y - .04, z + h, b + .14, .14, .08, r)
    for i in range(sprossen + 1):
        box(x - b / 2 + b * i / sprossen, y - .04, z, .06, .1, h, r, .012)


@sprite(4, 3)
def laden_a():
    """Bäckerei-Café: rosa Front, grün-weiße Markise, Tasse auf dem Dach."""
    x0, x1, y0, y1, h = -1.8, 1.8, .6, 2.75, 2.7
    f = "#f7b6a6"
    koerper(x0, x1, y0, y1, h, f, "#8a5a44")
    flachdach(x0, x1, y0, y1, h, f, WEISS, "#c99a7a")
    platte([(-1.25, 0), (1.25, 0), (1.25, .3), (.85, .3), (.85, .62), (-.85, .62), (-.85, .3), (-1.25, .3)], y0 - .04, .16, M(f, "putz"), .02, 0, h)
    schaufenster(-.75, y0, .55, 1.75, .95, "#7a4a2c")
    tuer(.98, y0, .78, 1.4, "#7a4a2c", "#7a4a2c", 1)
    markise(0, y0 - .02, 1.62, 3.5, .5, ("#3a9a6a", WEISS), .36)
    fenster(-1.05, y0, 2.18, .5, .36, sims=False, laden=None)
    fenster(1.05, y0, 2.18, .5, .36, sims=False)
    n0 = gruppe()   # dampfende Tasse
    zyl(0, 0, 0, .6, .1, M("#8a4a2c"), rot=(PI / 2, 0, 0))
    zyl(0, -.04, .04, .52, .1, M("#ffe3b0"), rot=(PI / 2, 0, 0))
    platte([(-.24, .5), (.2, .5), (.15, .2), (.06, .14), (-.1, .14), (-.19, .2)], -.16, .12, M("#e4573d"), .03, 0, .22)
    ring(.24, -.1, .58, .1, .03, M("#e4573d"))
    box(0, -.14, .3, .56, .1, .05, M(WEISS))
    for s in (-1, 1):
        rohr([(s * .08 - .02, -.12, .78), (s * .08 + .04, -.12, .86), (s * .08 - .03, -.12, .94), (s * .08 + .02, -.12, 1.0)], .02, M(WEISS))
    setzen(n0, lage(0, y0 - .1, h - .22))
    for i in range(7):   # Brote in der Auslage
        ball(-1.45 + i * .23, y0 - .1, .66, .1, M(R.choice(["#d98a3d", "#c26f2c", "#e8a855"])), (1.15, .7, .75))
    box(-.75, y0 - .12, .5, 1.7, .22, .06, M("#c98a4b", "holz"))
    for x, y in ((-1.2, .02), (.02, .04)):   # Tischchen
        zyl(x, y, 0, .13, .03, M("#3d3540"))
        rohr([(x, y, 0), (x, y, .46)], .025, M("#3d3540"), False)
        zyl(x, y, .45, .24, .04, M(WEISS))
        zyl(x - .05, y, .49, .05, .07, M("#e4573d"))
        for s in (-1, 1):
            zyl(x + s * .36, y + .05, .26, .12, .04, M("#3a9a6a"))
            for a in (0, 2.1, 4.2):
                rohr([(x + s * .36, y + .05, .27), (x + s * .36 + .1 * math.cos(a), y + .05 + .1 * math.sin(a), 0)], .014, M("#3d3540"), False)
    dachkasten(1.1, 2.0, h, .9)
    wassertank(-1.2, 2.1, h, .3, .45, "#48a9a0")
    schornstein(.1, 2.2, h, .5, .3)
    topf(1.62, .3, "kugel", .9)


@sprite(4, 3)
def laden_b():
    """Fischladen: türkis, blaues Ziegeldach, großer Fisch über der Tür."""
    x0, x1, y0, y1, h = -1.8, 1.8, .55, 2.55, 2.75
    f = "#fbe3b4"
    koerper(x0, x1, y0, y1, h, f, "#2f7f9c")
    for i in range(18):   # Holzverkleidung unten
        box(-1.7 + i * .2, y0 - .01, .1, .185, .06, 1.55, M("#37a6b5", "holz", streu=.06), .015)
    satteldach(x0, x1, y0, y1, h, .75, "#3f7fb5", .16, M(f, "putz"), "#e8e0d0")
    schaufenster(.72, y0 - .02, .6, 1.6, .85)
    tuer(-1.0, y0 - .02, .74, 1.4, "#e8693f", stufen=1)
    markise(.72, y0 - .03, 1.55, 1.95, .5, ("#2f6fb0", WEISS), .32)
    n0 = gruppe()
    b = M("#ff8a4a")
    k = [(.62 * math.cos(a), .27 * math.sin(a)) for a in [i * PI / 14 for i in range(28)]]
    platte(k, 0, .14, b, .05)
    platte([(.5, 0), (.92, .3), (.84, 0), (.92, -.3)], .02, .1, M("#f2643a"), .03)
    platte([(-.1, .22), (.1, .42), (.3, .2)], .03, .08, M("#f2643a"), .02)
    platte([(-.05, -.22), (.12, -.38), (.22, -.2)], .03, .08, M("#f2643a"), .02)
    rohr([(-.28, -.01, .2), (-.2, -.01, 0), (-.28, -.01, -.2)], .022, M("#fff0d2"))
    for i, j in ((0, 0), (.16, .09), (.16, -.09), (.32, 0), (0, .15), (0, -.15)):
        ring(i, -.0, j, .05, .013, M("#fff0d2"))
    zyl(-.42, -.02, .03, .07, .04, M(WEISS), rot=(PI / 2, 0, 0))
    zyl(-.43, -.05, .055, .035, .03, M(DUNKEL), rot=(PI / 2, 0, 0))
    setzen(n0, lage(-.1, y0 - .2, 3.28) @ Matrix.Scale(1.15, 4))
    for x in (-.45, .3):
        rohr([(x, y0 - .02, 3.0), (x, y0 + .3, 2.95)], .03, M("#5a5560"), False)
    for x in (-.45, .45):
        fenster(x, y0, 2.0, .42, .5, sims=False)
    fenster(-1.32, y0, 2.0, .42, .5, sims=False)
    fenster(1.38, y0, 2.0, .42, .5, sims=False)
    for i in range(3):   # Auslage mit Eis
        x = .1 + i * .6
        n1 = gruppe()
        box(0, 0, 0, .55, .42, .2, M("#eef6f8"), .03)
        box(0, 0, .17, .47, .34, .05, M("#bfe6f2"), .02)
        for j in range(3):
            ball(-.14 + j * .14, 0, .25, .1, M(("#8fa9bd", "#f0866a", "#7fb0c9")[i]), (.42, 1.25, .4))
        setzen(n1, lage(x, .12, .3, (.3, 0, 0)))
        for s in (-1, 1):
            box(x + s * .2, .14, 0, .05, .3, .32, M(HOLZ, "holz"))
    ring(1.72, y0 - .1, 1.0, .19, .06, M("#e8493f"))
    schornstein(1.2, 2.1, h + .15, .6)
    tonne(-1.62, .3, 0, .18, .45, "#94582f")


@sprite(4, 3)
def eckladen():
    """Eckladen mit abgeschrägter Ecke, rot-weißer Markise, Obstkisten und Eiswaffel."""
    y0, y1, h = .55, 2.75, 2.85
    f = M("#fff0c9", "putz")
    g_ = M("#3f9a5f")
    grund = [(-1.8, y0), (1.15, y0), (1.8, y0 + .65), (1.8, y1), (-1.8, y1)]

    def prisma(p, z, hh, mat, k=.03):
        n = len(p)
        return flaechen([(x, y, z) for x, y in p] + [(x, y, z + hh) for x, y in p],
                        [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat, k=k)

    def groesser(d):
        return [(-1.8 - d, y0 - d), (1.15 + d * .4, y0 - d), (1.8 + d, y0 + .65 - d * .4), (1.8 + d, y1 + d), (-1.8 - d, y1 + d)]
    prisma(grund, 0, h, f)
    prisma(groesser(.04), 0, .24, M("#a84a34", "putz"))
    prisma(groesser(.06), 1.98, .12, g_)
    prisma(groesser(.03), h - .02, .3, f)
    prisma(groesser(.1), h + .26, .08, g_)
    prisma([(-1.62, y0 + .16), (1.08, y0 + .16), (1.62, y0 + .7), (1.62, y1 - .16), (-1.62, y1 - .16)], h + .3, .05, M("#cf9a72", "putz"), 0)
    schaufenster(-.95, y0, .62, 1.45, .9, "#3f9a5f")
    schaufenster(.42, y0, .62, .85, .9, "#3f9a5f", 2)
    n0 = gruppe()    # Eingang in der Schräge
    tuer(0, 0, .62, 1.4, "#c23b30", "#3f9a5f", 1)
    setzen(n0, lage(1.475, y0 + .325, 0, (0, 0, PI / 4)))
    markise(-.35, y0 - .02, 1.6, 2.9, .52, ("#e23f37", WEISS), .36, 15)
    n0 = gruppe()
    markise(0, 0, 1.6, .85, .42, ("#e23f37", WEISS), .36, 5)
    setzen(n0, lage(1.475, y0 + .325, 0, (0, 0, PI / 4)))
    for x in (-1.3, -.45, .4):
        fenster(x, y0, 2.2, .5, .48, sims=True, laden="#3f9a5f")
    for i, (farbe, form) in enumerate((("#ff8a2d", ""), ("#e8352f", ""), ("#ffd52f", "banane"), ("#8fcf3f", ""), ("#b8437a", ""))):
        x = -1.55 + i * .5
        obstkiste(x, .22, .36, farbe, form=form)
        obstkiste(x, -.04, .12, ("#8fcf3f", "#ffd52f", "#e8602f", "#e8352f", "#ff8a2d")[i])
    box(-.55, .24, 0, 2.55, .34, .34, M("#8a5a38", "holz"))
    box(-.55, -.03, 0, 2.55, .3, .1, M("#8a5a38", "holz"))
    n0 = gruppe()    # Eiswaffel
    zyl(0, 0, 0, .025, .7, M("#6b5a5a", metall=.3))
    drehkoerper([(.02, 0), (.21, .55), (.24, .58), (.24, .64), (.2, .64)], M("#e8a24a"), 0, 0, .42, 24)
    for a in range(6):
        w = a * PI / 3
        for s in (-1, 1):
            rohr([(.03 * math.cos(w), .03 * math.sin(w), .45), (.215 * math.cos(w + s * .8), .215 * math.sin(w + s * .8), .97)], .01, M("#b8722c"), False)
    for x, z, r, c in ((-.13, 1.13, .19, "#ff9ec4"), (.13, 1.13, .19, "#fff3d0"), (0, 1.36, .2, "#8a4f32")):
        ball(x, 0, z, r, M(c))
        for k in range(7):
            ball(x + math.cos(k * .9) * r * .85, math.sin(k * .9) * r * .85, z - r * .55, r * .3, M(c))
    ball(.02, -.02, 1.6, .075, M("#e2283a", rauh=.3))
    rohr([(.02, 0, 1.64), (.08, 0, 1.76)], .012, M("#3f7a3a"), False)
    setzen(n0, lage(.7, .95, h + .3) @ Matrix.Scale(1.45, 4))
    dachkasten(-1.0, 2.05, h + .33, .9)
    zyl(-.1, 2.1, h + .33, .12, .3, M("#b9b5ab"))
    zyl(-.1, 2.1, h + .6, .19, .08, M("#8d8a86"), .06)
    antenne(-1.5, 1.4, h + .3, .7)
    box(1.62, .32, 0, .3, .3, .75, M("#d8413a"), .04)   # Zeitungskasten
    box(1.62, .16, .4, .22, .02, .24, glas(True), .005)


def saeule(x, y, z, h, r=.14, farbe=WEISS):
    m = M(farbe)
    box(x, y, z, r * 2.7, r * 2.7, .09, m, .015)
    zyl(x, y, z + .09, r * 1.2, .07, m)
    p = []
    n = 40
    for i in range(n):   # kannelierter Schaft
        a = 2 * PI * i / n
        q = r * (1 if i % 4 else .9)
        p.append((q * math.cos(a), q * math.sin(a)))
    hh = h - .36
    flaechen([(a, b, 0) for a, b in p] + [(a * .88, b * .88, hh) for a, b in p],
             [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m, lage(x, y, z + .14))
    zyl(x, y, z + h - .24, r * .95, .1, m, r * 1.3)
    box(x, y, z + h - .14, r * 2.9, r * 2.9, .14, m, .02)


def dreiecksgiebel(x, y, z, b, h, t, wand, rand=WEISS):
    platte([(-b / 2, 0), (b / 2, 0), (0, h)], y + .04, t - .04, M(wand, "putz"), .01, x, z)
    w = math.atan2(h, b / 2)
    l = math.hypot(h, b / 2)
    m = M(rand)
    box(x, y + t / 2 - .04, z - .1, b + .24, t + .16, .13, m, .025)
    for s in (-1, 1):
        box(x + s * b / 4, y + t / 2 - .04, z + h / 2 - .01, l + .16, t + .16, .12, m, .025, (0, s * w, 0))


@sprite(6, 4)
def villa():
    """Weiße Villa: Mittelbau mit Säulenportikus, Seitenflügel, Balustraden."""
    f = "#fdf3e0"
    koerper(-2.75, 2.75, 1.0, 3.3, 2.7, f, "#d9b99a", WEISS)
    walmdach(-2.75, 2.75, 1.0, 3.3, 2.7, .85, "#d0603a", .2)
    koerper(-1.25, 1.25, .62, 3.2, 3.75, f, "#d9b99a", WEISS)
    walmdach(-1.25, 1.25, .62, 3.0, 3.75, .75, "#d0603a", .2, .5)
    box(0, .72, 1.98, 5.6, .1, .1, M(WEISS))
    for i in range(4):
        box(0, .27 - i * .0, 0 + i * .07, 2.7 - i * .2, .62 - i * .12, .07, M("#eadbc2", "putz"))
    for x in (-1.0, -.42, .42, 1.0):
        saeule(x, .32, .28, 1.62, .11)
    box(0, .5, 1.88, 2.5, .6, .16, M(WEISS))
    gelaender(-1.15, 1.15, .25, 2.05, .4, WEISS, "stein")
    tuer(0, .62, .85, 1.35, "#8a3f2c", z=.28, stufen=0, doppelt=True)
    fenster(0, .62, 2.15, .7, 1.05, sims=False, bogenform=True, vorhang="#ffe9c4")
    for x in (-.85, .85):
        fenster(x, .62, 2.35, .36, .85, laden=None, vorhang="#ffe9c4")
    for s in (-1, 1):
        for x in (1.62, 2.35):
            fenster(s * x, 1.0, .55, .46, .95, bogenform=True, sims=True)
            fenster(s * x, 1.0, 1.98 + .1, .4, .42, laden="#4f9a83", sims=False)
        topf(s * 1.45, .2, "kugel", 1.2, "#e8dcc4")
        for i in range(4):
            strauch(s * (1.72 + i * .3), .62, .19, TIEF if i % 2 else GRUEN, blueten=("#ffffff", "#ff7fae"))
        gelaender(s * 2.32 - .5, s * 2.32 + .5, .14, .06, .4, WEISS, "stein")
    ranke([(-2.6, .95, z / 10) for z in range(4, 24, 4)] + [(-2.3, .93, 2.45), (-2.0, .93, 2.52)], blueten=("#a05ae0", "#c98af0", "#e0a0ff"))
    schornstein(2.1, 2.6, 2.95, .7)
    schornstein(-2.1, 2.6, 2.95, .7)


def sonnenschirm(x, y, z, r=.55, farben=("#e8493f", WEISS), h=.95, tisch=True):
    rohr([(x, y, z), (x, y, z + h)], .022, M(WEISS), False)
    n = 8
    for i in range(n):
        ev, fl = [(0, 0, .26)], []
        for k in range(5):
            a = 2 * PI * (i + k / 4) / n
            ev += [(math.cos(a) * r * .55, math.sin(a) * r * .55, .18), (math.cos(a) * r, math.sin(a) * r, -.01 - .03 * math.sin(PI * k / 4))]
        for k in range(4):
            fl += [(0, 1 + 2 * k, 3 + 2 * k), (1 + 2 * k, 2 + 2 * k, 4 + 2 * k, 3 + 2 * k)]
        flaechen(ev, fl, M(farben[i % len(farben)], rauh=.85), lage(x, y, z + h - .18))
    ball(x, y, z + h + .09, .035, M(farben[0]))
    if tisch:
        zyl(x, y, z + .36, r * .55, .04, M(WEISS))
        for a in (.5, 2.6, 4.7):
            zyl(x + math.cos(a) * r * .85, y + math.sin(a) * r * .85, z, .11, .24, M(farben[0]))


def lichterkette(p, q, farbe="#ffe08a", abstand=.13, r=.035):
    p, q = Vector(p), Vector(q)
    n = max(1, round((q - p).length / abstand))
    m = M(farbe, leucht=1.7)
    for i in range(n + 1):
        v = p.lerp(q, i / n)
        ball(v.x, v.y, v.z, r, m)


def neonpalme(x, y, z, s=1.0, dreh=1):
    neon([(x, y, z), (x + .05 * s * dreh, y, z + .35 * s), (x + .02 * s * dreh, y, z + .72 * s)], "#ffb53d", .026)
    for a, l in ((.1, .36), (.8, .32), (1.6, .26), (2.4, .32), (3.05, .36)):
        c, si = math.cos(a), math.sin(a)
        neon([(x + .02 * s * dreh, y, z + .72 * s), (x + .02 * s * dreh + c * l * .6 * s, y, z + (.78 + si * l * .75) * s),
              (x + .02 * s * dreh + c * l * 1.1 * s, y, z + (.64 + si * l * .6) * s)], "#3dff9a", .024)


@sprite(5, 4, glut=True)
def klub():
    """Nachtklub: violette Stufenfassade, Neon-Cocktail, Leuchtbänder, roter Teppich."""
    f = "#5b2f86"
    y0, h = .7, 3.0
    koerper(-2.3, 2.3, y0, 3.4, h, f, "#2c1d45")
    flachdach(-2.3, 2.3, y0, 3.4, h, f, "#ff7ac2", "#4a3a63")
    d = M("#6f3aa0", "putz")
    for b, hh, y in ((2.6, 3.75, .62), (1.9, 4.25, .56), (1.25, 4.6, .5)):
        box(0, y + .2, 0, b, .4, hh, d, .05)
        neon([(-b / 2, y - .02, 1.95), (-b / 2, y - .02, hh), (b / 2, y - .02, hh), (b / 2, y - .02, 1.95)], "#ff4fb0", .024)
    n0 = gruppe()   # Cocktailglas
    r = .032
    neon([(-.42, 0, .95), (.42, 0, .95), (0, 0, .42)], "#4fe8ff", r, True)
    neon([(0, 0, .42), (0, 0, .02)], "#4fe8ff", r)
    neon([(-.22, 0, 0), (.22, 0, 0)], "#4fe8ff", r)
    platte([(-.29, .82), (.29, .82), (0, .47)], .0, .02, M("#ff5fa8", leucht=1.2), 0)
    ball(.12, -.03, .78, .08, M("#a6ff4f", leucht=1.3))
    neon([(-.12, -.02, .68), (.4, -.02, 1.22)], "#ffd84f", .02)
    setzen(n0, lage(0, .45, 2.95) @ Matrix.Scale(1.25, 4))
    tuer(0, .5, 1.05, 1.45, "#c22f6a", "#ffce4a", 1, doppelt=True)
    box(0, .22, 1.7, 2.3, .75, .2, M("#33204f"), .04)
    for i in range(9):
        box(-1.0 + i * .25, .24, 1.89, .1, .62, .025, M("#ffce4a" if i % 2 == 0 else "#ff4fb0"), .008)
    for z in (1.72, 1.88):
        lichterkette((-1.13, -.17, z), (1.13, -.17, z))
    for i in range(7):
        ball(-.9 + i * .3, .1, 1.69, .04, M("#ffe08a", leucht=1.5))
    box(0, -.12, 0, .95, 1.0, .03, M("#d22a3f"))
    for s in (-1, 1):
        for y in (-.1, -.5):
            zyl(s * .62, y, 0, .09, .03, M("#e8b83a", metall=.5, rauh=.3))
            rohr([(s * .62, y, 0), (s * .62, y, .5)], .024, M("#e8b83a", metall=.5, rauh=.3), False)
            ball(s * .62, y, .52, .045, M("#e8b83a", metall=.5, rauh=.3))
        rohr([(s * .62, -.1, .45), (s * .62, -.3, .3), (s * .62, -.5, .45)], .025, M("#b81f45"))
        neonpalme(s * 1.82, y0 - .06, 1.35, 1.25, -s)
        fenster(s * 1.82, y0, .5, .6, .62, "#ff7ac2", licht=False, vorhang="#ff9a4f")
        for z in (2.80, 2.90):
            neon([(s * 1.35, y0 - .03, z), (s * 2.28, y0 - .03, z)], "#4fe8ff", .018)
        topf(s * 1.25, .3, "palme", 1.1, "#e8b83a")
        sonnenschirm(s * 1.65, 1.7, h, .5, ("#ff5fa8", "#ffd9ec"))
    box(0, 2.35, h, 1.5, 1.0, .22, M("#33204f"))
    for i in range(3):
        for j in range(2):
            box(-.45 + i * .45, 2.12 + j * .46, h + .2, .4, .4, .06, M(("#ff5fa8", "#4fe8ff", "#ffd84f")[(i + j) % 3], leucht=.8), .02)
    dachkasten(1.3, 2.7, h)
    dachkasten(-1.4, 2.7, h, .85)



GOLD = "#ffc23d"


def gold():
    return M(GOLD, metall=.35, rauh=.32, ao=.6)


def uhr(x, y, z, r, rand=GOLD):
    zyl(x, y, z - .05, r, .1, M(rand, metall=.2, rauh=.4), rot=(PI / 2, 0, 0), ecken=36)
    zyl(x, y - .04, z - .05, r * .84, .1, M("#fffaf0"), rot=(PI / 2, 0, 0), ecken=36)
    for i in range(12):
        a = i * PI / 6
        box(x + math.sin(a) * r * .68, y - .095, z + math.cos(a) * r * .68 - .015, .035 * r / .3, .015, .035 * r / .3, M(DUNKEL), .003)
    rohr([(x, y - .11, z), (x + r * .3, y - .11, z + r * .3)], .022 * r / .3, M(DUNKEL), False)
    rohr([(x, y - .11, z), (x - r * .1, y - .11, z + r * .6)], .016 * r / .3, M(DUNKEL), False)


def wuerfel(x, y, z, s, rot, farbe="#fffaf0", punkte="#d8283a", seiten=(5, 3, 1)):
    n0 = gruppe()
    box(0, 0, -s / 2, s, s, s, M(farbe, rauh=.35), s * .14)
    e = s * .25
    muster = {1: [(0, 0)], 3: [(-e, -e), (0, 0), (e, e)], 5: [(-e, -e), (e, -e), (0, 0), (-e, e), (e, e)]}
    m = M(punkte, rauh=.4)
    for (a, b) in muster[seiten[0]]:
        ball(a, -s / 2, b, s * .1, m, (1, .3, 1))
    for (a, b) in muster[seiten[1]]:
        ball(a, b, s / 2, s * .1, m, (1, 1, .3))
    for (a, b) in muster[seiten[2]]:
        ball(s / 2, a, b, s * .1, m, (.3, 1, 1))
    setzen(n0, lage(x, y, z, rot))


def herz(x, y, z, r, mat, dicke=.05, matrix=None, spitze=1):
    p = []
    for i in range(28):
        t = 2 * PI * i / 28
        a = (r * math.sin(t) ** 3, spitze * r * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 15)
        if not p or math.dist(a, p[-1]) > r * .02:
            p.append(a)
    return platte(p, y, dicke, mat, 0, x, z, matrix)


def spielkarte(x, y, z, h, w, art, rot):
    n0 = gruppe()
    b = h * .68
    box(0, 0, -h / 2, b, .06, h, M("#fffaf0"), .025)
    m = M("#d8283a" if art == "herz" else "#2a2433")
    auf = 1 if art == "herz" else -1
    herz(0, -.045, 0, h * .2, m, .02, spitze=auf)
    if art != "herz":
        platte([(-.05 * h, -.27 * h), (.05 * h, -.27 * h), (0, 0)], -.045, .02, m, 0)
    for s in (-1, 1):
        herz(-s * b * .33, -.045, s * h * .36, h * .055, m, .02, spitze=auf)
    setzen(n0, lage(x, y, z, (0, rot, 0)) @ lage(0, 0, w))


def spielchip(x, y, z, r, farbe, rot=(PI / 2, 0, 0)):
    n0 = gruppe()
    zyl(0, 0, -.05, r, .1, M(farbe), k=.02, ecken=36)
    for i in range(6):
        a = i * PI / 3
        box(math.cos(a) * r * .87, math.sin(a) * r * .87, -.055, r * .28, r * .3, .11, M(WEISS), .01, (0, 0, a))
    zyl(0, 0, -.06, r * .62, .12, M(WEISS), k=.01, ecken=36)
    zyl(0, 0, -.065, r * .5, .13, M(farbe), k=.01, ecken=36)
    setzen(n0, lage(x, y, z, rot))


@sprite(6, 4, glut=True)
def kasino():
    """Kasino: Art-Deco-Turm mit Strahlenkranz, Würfel, Karten, Chips, Glühbirnen."""
    f, rot = "#fbe6bd", "#c8263c"
    y0, h = .85, 3.0
    koerper(-2.8, 2.8, y0, 3.4, h, f, "#7a2036")
    flachdach(-2.8, 2.8, y0, 3.4, h, f, GOLD, "#a8545a")
    for s in (-1, 1):       # Seitenflügel
        for i in range(4):  # rote Lisenen mit goldener Spitze
            x = s * (1.42 + i * .42)
            box(x, y0 - .03, .22, .12, .12, 2.75, M(rot), .03)
            box(x, y0 - .05, 2.95, .17, .16, .16, gold(), .03)
        for i in range(3):
            x = s * (1.63 + i * .42)
            fenster(x, y0, .55, .2, .8, GOLD, sprossen=1, sims=False, licht=True)
            fenster(x, y0, 1.85, .2, .7, GOLD, sprossen=1, sims=False, licht=True)
        box(s * 2.1, y0 - .24, 1.5, 1.45, .5, .1, M(rot), .03)
        lichterkette((s * 1.4, y0 - .5, 1.55), (s * 2.8, y0 - .5, 1.55), abstand=.14)
        lichterkette((s * 1.4, y0 - .06, h + .26), (s * 2.8, y0 - .06, h + .26), abstand=.18)
        topf(s * 1.75, .2, "palme", 1.25, GOLD)
        for i in range(3):
            strauch(s * (2.15 + i * .28), .3, .17, TIEF, blueten=("#ff4f5f", "#ffd23f"))
    d = M(rot, "putz")
    for b, hh, y in ((2.7, 3.7, .72), (2.2, 4.3, .64)):
        box(0, y + .3, 0, b, .6, hh, d, .05)
        box(0, y + .3, hh - .02, b + .1, .7, .09, gold(), .03)
    mitte = 3.55
    for i in range(13):     # Strahlenkranz
        a = PI * i / 12
        l = 1.5 if i % 2 == 0 else 1.25
        n0 = gruppe()
        box(l / 2, 0, -.055, l, .08, .11, M(GOLD if i % 2 == 0 else "#ff8f3d", metall=.2, rauh=.4), .02)
        setzen(n0, lage(0, .56, mitte, (0, -a, 0)))
        ball(math.cos(a) * l, .52, mitte + math.sin(a) * l, .07, M("#ffe08a", leucht=1.3))
    neon([(p, .5, q) for p, q in bogen(0, mitte, 1.02, PI, 0, 24)], "#ff3fa0", .03)
    zyl(0, .52, mitte - .05, .82, .1, M("#7a1530"), rot=(PI / 2, 0, 0), ecken=40)
    wuerfel(-.32, .25, mitte + .05, .62, (.25, .15, .35))
    wuerfel(.36, .15, mitte - .12, .56, (.35, -.25, -.5), punkte="#2a2433", seiten=(3, 5, 1))
    tuer(0, .62, 1.2, 1.45, "#7a1530", GOLD, 0, doppelt=True, z=.16)
    n0 = gruppe()    # Vordach mit Goldrippen
    drehkoerper([(1.35, 0), (1.35, .3), (1.25, .34)], M(rot), ecken=48)
    for i in range(1, 12):
        a = PI + PI * i / 12
        rohr([(.25 * math.cos(a), .25 * math.sin(a), .35), (1.24 * math.cos(a), 1.24 * math.sin(a), .35)], .022, gold(), False)
    zyl(0, 0, .3, .26, .08, gold())
    setzen(n0, lage(0, .72, 1.8) @ Matrix.Diagonal((1, .5, 1, 1)))
    for z in (1.84, 2.07):
        for i in range(17):
            a = PI + PI * (i + .5) / 17
            ball(1.37 * math.cos(a), .72 + .7 * math.sin(a), z, .045, M("#ffe08a", leucht=1.5))
    neon([(1.38 * math.cos(PI + PI * i / 24), .72 + .71 * math.sin(PI + PI * i / 24), 1.955) for i in range(25)], "#40e0ff", .025)
    for r, z in ((1.15, 0), (.95, .08)):
        drehkoerper([(r, 0), (r, .08)], M("#ead2ae", "putz"), 0, .55, z, 40)
    box(0, .0, .0, .85, 1.0, .03, M("#d22a3f"))
    box(0, .2, .09, .85, .6, .09, M("#d22a3f"))
    spielkarte(-1.95, y0 + .02, 3.35, .8, .35, "herz", -.35)    # Kartenfächer links
    spielkarte(-1.95, y0 - .05, 3.35, .8, .35, "pik", .05)
    spielkarte(-1.95, y0 - .12, 3.35, .8, .35, "herz", .42)
    spielchip(1.72, y0 + .02, 3.75, .36, "#2f9c68")
    spielchip(2.3, y0 + .02, 3.72, .36, "#3a62c8")
    spielchip(2.0, y0 - .1, 3.98, .38, "#d8283a")
    for s in (-1, 1):
        for x in (1.6, 2.35):
            rohr([(s * x, y0 + .15, h), (s * x, y0 + .15, h + .7)], .03, M("#5a5560"), False)
    dachkasten(-1.9, 2.6, h)
    dachkasten(1.9, 2.6, h)
    box(0, 2.6, h, 1.5, .9, .4, M(f, "putz"))
    box(0, 2.6, h + .4, 1.6, 1.0, .08, gold())


def stier(x, y, z, s=1.0, farbe=GOLD):
    """Bulle, Kopf nach links gesenkt."""
    n0 = gruppe()
    m = M(farbe, metall=.35, rauh=.3, ao=.7)
    ball(.12, 0, .52, .27, m, (1.35, .85, .9))
    ball(-.2, 0, .6, .29, m, (1.0, .92, .98))
    ball(-.28, 0, .8, .17, m, (1.1, .8, .7))
    ball(-.52, 0, .56, .16, m, (1.15, .85, .9))
    ball(-.66, 0, .48, .1, m, (1.0, .9, .8))
    for q in (-1, 1):
        rohr([(-.48, q * .08, .68), (-.47, q * .22, .72), (-.47, q * .32, .82), (-.5, q * .33, .97)], [.05, .045, .032, .008], M("#fff6dc"))
        ball(-.42, q * .2, .64, .06, m, (.6, 1.4, .5))
        for xx, k in ((-.28, -.1), (.34, .06)):
            rohr([(xx, q * .13, .45), (xx + k, q * .14, .2), (xx + k * .5, q * .14, .02)], [.1, .06, .05], m)
            zyl(xx + k * .5, q * .14, 0, .065, .06, M("#8a5a1c"))
        ball(-.6, q * .1, .6, .025, M(DUNKEL))
    rohr([(.44, 0, .62), (.58, 0, .7), (.62, 0, .5), (.7, 0, .42)], [.03, .025, .02, .04], m)
    setzen(n0, lage(x, y, z) @ Matrix.Scale(s, 4))


@sprite(6, 4)
def boerse():
    """Börse: Säulenportikus auf Freitreppe, goldene Kurslinie im Giebel, Bulle davor."""
    f = "#dfe2ea"
    y1 = 3.45
    for i in range(5):
        box(0, (y1 + .28 + i * .14) / 2, i * .09, 5.9 - i * .14, y1 - .28 - i * .14, .09, M("#cfd0d8", "putz"), .015)
        box(0, .1 + i * .13, i * .09, 3.9 - i * .06, .3, .09, M("#e6e4e4", "putz"), .015)
    z = .45
    box(0, 2.35, z, 5.2, 2.0, 2.75, M(f, "putz"), .04)
    box(0, 1.3, z, 4.6, .2, 2.7, M("#b9c0d0", "putz"), .02)
    tuer(0, 1.18, 1.0, 1.7, "#2f5a52", GOLD, 0, doppelt=True, z=z)
    for x in (-1.72, -.95, .95, 1.72):
        fenster(x, 1.18, z + .45, .42, 1.25, "#c9a24a", sprossen=2, sims=True)
    for i in range(6):
        saeule(-2.2 + i * .88, .85, z, 2.35, .16, "#f7f4ee")
    box(0, 1.25, z + 2.35, 5.0, 1.1, .32, M("#eceaea", "putz"), .03)
    for i in range(15):
        box(-2.31 + i * .33, .68, z + 2.45, .13, .04, .13, gold(), .012)
    box(0, 1.25, z + 2.66, 5.2, 1.3, .1, M("#f7f4ee"), .03)
    dreiecksgiebel(0, .74, z + 2.84, 4.9, 1.0, .9, "#2f5f78", "#f7f4ee")
    kurs = [(-1.35, .16), (-.95, .3), (-.68, .2), (-.3, .46), (-.02, .34), (.42, .66)]
    zz = z + 2.86
    for i, k in enumerate((.1, .2, .14, .32, .24, .42)):
        box(-1.35 + i * .33, .73, zz + .03, .2, .05, k, M("#7fd6c2" if i % 3 != 2 else "#f0866a"), .012)
    rohr([(a, .66, zz + b) for a, b in kurs], .045, gold(), False)
    platte([(.62, .84), (.3, .72), (.52, .5)], .63, .07, gold(), .01, 0, zz)
    for s in (-1, 1):
        ball(s * 2.45, 1.2, zz + .12, .11, gold())
    ball(0, 1.2, zz + 1.13, .14, gold())
    flachdach(-2.6, 2.6, 1.75, 3.35, z + 2.78, f, "#f7f4ee", "#9fa6b8", .24)
    gr = M("#3f8f80")

    def tonnendach(x, a, r=1.0):
        return (x, 2.65 - math.cos(a) * .55 * r, z + 2.8 + math.sin(a) * .6 * r)
    for i in range(12):     # gläserne Tonne über dem Handelssaal
        flaechen([tonnendach(x, a) for a in (PI * i / 12, PI * (i + 1) / 12) for x in (-1.6, 1.6)], [(0, 1, 3, 2)], M("#6fc3d8", rauh=.15, ao=.2))
    for x in np.linspace(-1.6, 1.6, 8):
        rohr([tonnendach(x, a, 1.02) for a in np.linspace(0, PI, 13)], .03, gr, False)
    for a in (.55, 1.1, PI / 2):
        rohr([tonnendach(-1.6, a, 1.02), tonnendach(1.6, a, 1.02)], .022, gr, False)
    for s in (-1, 1):
        fahne(s * 2.3, 2.0, z + 2.8, 1.5, ("#2f8f7f", GOLD))
        box(s * 2.4, .3, 0, 1.0, .62, .42, M("#c4c2cc", "putz"), .04)
        box(s * 2.4, .3, .42, 1.1, .7, .07, M("#f7f4ee"), .02)
        rohr([(s * 1.75, .05, 0), (s * 1.75, .05, 1.3)], .04, M("#2f3f4a"), False)
        ball(s * 1.75, .05, 1.38, .12, M("#fff0c0", leucht=1.0))
    n0 = gruppe()
    stier(0, 0, 0, 1.12)
    setzen(n0, lage(2.42, .32, .49, (0, 0, .5)))
    topf(-2.4, .3, "kugel", 1.5, "#8a8fa3", .49)


def wappen(x, y, z, s=1.0, grund="#2f5fb0", rand=GOLD):
    p = [(-.42, .42), (-.2, .46), (0, .56), (.2, .46), (.42, .42), (.42, 0), (.3, -.3), (0, -.54), (-.3, -.3), (-.42, 0)]
    n0 = gruppe()
    platte(p, 0, .1, M(rand, metall=.3, rauh=.35), .03)
    platte([(a * .82, b * .82) for a, b in p], -.04, .1, M(grund), .02)
    stern(0, -.09, .02, .27, M(rand, metall=.3, rauh=.35), .06)
    setzen(n0, lage(x, y, z) @ Matrix.Scale(s, 4))


def gittermast(x, y, z, h, b=.22, farbe="#e4573d", stufen=6):
    for s in (-1, 1):
        rohr([(x + s * b, y, z), (x, y, z + h)], .03, M(farbe), False)
    for i in range(stufen):
        w, w2 = b * (1 - i / stufen), b * (1 - (i + 1) / stufen)
        za, zb = z + h * i / stufen, z + h * (i + 1) / stufen
        rohr([(x - w, y, za), (x + w2, y, zb)], .018, M(WEISS), False)
        rohr([(x + w, y, za), (x - w2, y, zb)], .018, M(WEISS), False)
    ball(x, y, z + h + .05, .075, M("#ff4040", leucht=1.0))


@sprite(6, 4, glut=True)
def polizei():
    """Polizeiwache: weiß-blau, Sternwappen, Blaulichter, Garage, Funkmast."""
    f, bl = "#f4f3ee", "#2f62b8"
    y0 = .6
    koerper(-2.75, 2.75, y0 + .2, 3.4, 2.5, f, "#5b6478")
    flachdach(-2.75, 2.75, y0 + .2, 3.4, 2.5, f, bl, "#aab2c0")
    koerper(-1.1, 1.1, y0, 3.2, 3.45, f, "#5b6478", "#cdd6e6")
    flachdach(-1.1, 1.1, y0, 3.2, 3.45, f, bl, "#aab2c0")
    for a, b in ((-2.76, -1.1), (1.1, 2.76)):
        box((a + b) / 2, y0 + .17, 1.62, b - a, .1, .28, M(bl), .02)
        for i in range(8):
            for j in range(2):
                if (i + j) % 2 == 0:
                    box(a + .1 + i * .208, y0 + .1, 1.63 + j * .13, .2, .04, .12, M(WEISS), .005)
    tuer(0, y0, 1.0, 1.4, bl, "#cdd6e6", 2, doppelt=True)
    box(0, y0 - .25, 1.7, 1.6, .6, .12, M(bl), .03)
    for s in (-1, 1):
        rohr([(s * .68, y0 - .48, 0), (s * .68, y0 - .48, 1.7)], .045, M(WEISS), False)
        zyl(s * .92, y0 - .1, 1.32, .09, .2, M("#4fa0ff", leucht=1.0))
        zyl(s * .92, y0 - .1, 1.26, .1, .06, M(DUNKEL))
        zyl(s * .92, y0 - .1, 1.52, .1, .05, M(DUNKEL))
        fenster(s * .78, y0, 2.15, .34, .7, "#cdd6e6")
    wappen(0, y0 - .14, 2.62, 1.25, bl)
    rolltor(-1.95, y0 + .17, 1.3, 1.3, "#dfe4ea")
    for i in range(7):
        box(-2.55 + i * .2, y0, .0, .13, .5, .012, M("#ffd23f" if i % 2 else DUNKEL), .002, (0, 0, .4))
    for x in (1.5, 2.25):
        fenster(x, y0 + .2, .62, .5, .7, "#cdd6e6", gitter=True)
    for x in (-2.3, -1.5, 1.5, 2.25):
        fenster(x, y0 + .2, 2.0, .45, .32, "#cdd6e6", sims=False)
    box(0, 1.2, 3.42, 1.1, .3, .28, M(DUNKEL))     # Blaulichtbalken
    for s in (-1, 1):
        box(s * .28, 1.2, 3.7, .5, .26, .22, M("#3f8fff" if s < 0 else "#ff4040", leucht=1.0), .05)
    gittermast(1.95, 2.7, 2.5, 2.1)
    schuessel(1.5, 1.7, 2.5, .3)
    dachkasten(-1.9, 2.6, 2.5)
    dachkasten(.1, 2.5, 3.45, .9)
    fahne(-2.45, 1.3, 2.5, 1.5, (bl, WEISS, bl))
    for x in (1.35, 1.72, 2.1, 2.48):
        strauch(x, .45, .19, TIEF)
    topf(-1.12, .25, "agave", .9, "#5b6478")


@sprite(7, 4)
def rathaus():
    """Rathaus: gelb-weiß, Portikus, Uhrturm mit Kupferkuppel, Fahnen."""
    f = "#f9dd9a"
    koerper(-3.25, 3.25, .95, 3.35, 2.95, f, "#d4b08a", WEISS)
    walmdach(-3.25, 3.25, .95, 3.35, 2.95, .75, "#c9553a", .2)
    box(0, .93, 1.66, 6.6, .12, .1, M(WEISS))
    for s in (-1, 1):
        for x in (1.72, 2.3, 2.88):
            fenster(s * x, .95, .55, .36, .8)
            fenster(s * x, .95, 1.95, .36, .7, kasten=x == 2.3)
    koerper(-1.4, 1.4, .8, 3.0, 2.8, f, "#d4b08a")
    for i in range(4):
        box(0, .32 + i * .05, i * .08, 3.3 - i * .14, .72 - i * .1, .08, M("#eadfcc", "putz"), .015)
    for x in (-1.2, -.6, .6, 1.2):
        saeule(x, .38, .32, 2.2, .13)
    box(0, .6, 2.5, 2.9, .7, .24, M(WEISS), .03)
    dreiecksgiebel(0, .32, 2.84, 2.8, .62, .8, "#e8b26a")
    ring(0, .27, 3.05, .13, .035, gold())
    stern(0, .28, 3.05, .1, gold(), .04)
    tuer(0, .8, 1.0, 1.55, "#7a4a2c", WEISS, 0, z=.32, doppelt=True)
    platte(bogen(0, 2.0, .5, PI, 0), .72, .1, glas(True))
    for x in (-.9, .9):
        fenster(x, .8, .8, .3, .95)
    # Turm
    box(0, 2.0, 2.5, 1.35, 1.2, 2.6, M(f, "putz"), .04)
    for s in (-1, 1):
        box(s * .62, 1.42, 2.6, .16, .14, 2.5, M(WEISS))
    for z in (4.05, 5.05):
        box(0, 2.0, z, 1.55, 1.4, .13, M(WEISS), .03)
    uhr(0, 1.36, 4.62, .42)
    for s in (-1, 1):
        for y in (1.52, 2.45):
            box(s * .5, y, 5.15, .16, .16, .62, M(WEISS))
    ball(0, 1.95, 5.42, .2, gold(), (1, 1, 1.1))
    box(0, 2.0, 5.72, 1.35, 1.2, .12, M(WEISS), .03)
    drehkoerper([(.6, 0), (.62, .08), (.56, .3), (.4, .52), (.2, .64), (.12, .68), (.12, .85), (.02, .95)], M("#58b8a0", rauh=.5), 0, 2.0, 5.82, 24)
    for i in range(8):
        a = i * PI / 4 + .2
        rohr([(math.cos(a) * r, 2.0 + math.sin(a) * r, 5.82 + z) for r, z in ((.63, .08), (.58, .3), (.42, .52), (.2, .65))], .022, M("#3f9484"), False)
    fahne(0, 2.0, 6.7, .95, b=.65)
    for s in (-1, 1):
        n0 = gruppe()
        fahne(0, 0, 0, 1.1, b=.55)
        setzen(n0, lage(s * 2.1, .85, 2.62, (.45, 0, 0)))
        topf(s * 1.85, .3, "kugel", 1.3, "#e8dcc4")
        for i in range(3):
            strauch(s * (2.3 + i * .35), .55, .2, blueten=("#ff5d73", "#ffd23f"))


def blechdach(x0, x1, y0, y1, z, h, farbe, periode=.2, tiefe=.035, wand=None, art=""):
    """Satteldach aus Wellblech, First quer."""
    ym = (y0 + y1) / 2
    m = M(farbe, art, rauh=.5)
    welle((x0, y0, z), (x1, y0, z), (x1, ym, z + h), (x0, ym, z + h), m, periode, tiefe)
    welle((x1, y1, z), (x0, y1, z), (x0, ym, z + h), (x1, ym, z + h), m, periode, tiefe)
    rohr([(x0 - .02, ym, z + h + .02), (x1 + .02, ym, z + h + .02)], .065, M(nachbarn(farbe)[1], rauh=.5), False)
    if wand:
        for x in (x0 + .2, x1 - .3):
            flaechen([(x + dx, y, zz) for dx in (0, .1) for y, zz in ((y0 + .2, z), (y1 - .2, z), (ym, z + h - .05))],
                     [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], M(wand, "putz"))


@sprite(6, 4)
def kaserne():
    """Kaserne: olivfarbene Halle, Wachturm mit Tarnnetz, Sandsäcke, Schranke."""
    f, ol, dol = "#d8c08a", "#7d8a4a", "#5d6838"
    y0 = .95
    koerper(-2.7, 1.2, y0, 3.3, 2.35, f, "#8a7350")
    for i in range(20):
        box(-2.6 + i * .195, y0 - .02, .2, .18, .05, .75, M("#8d9a55", "holz", streu=.06), .01)
    box(-.75, y0 - .03, .95, 3.95, .08, .08, M(dol))
    blechdach(-2.9, 1.4, y0 - .2, 3.5, 2.27, .85, ol, wand=f, art="tarn")
    for x in (-1.9, .4):
        zyl(x, 1.55, 2.6, .13, .35, M(dol))
        zyl(x, 1.55, 2.95, .2, .1, M(dol), .05)
    tuer(-.75, y0, .95, 1.4, "#4f5a30", "#6c793f", 1, glasteil=False, doppelt=True)
    box(-.75, y0 - .25, 1.58, 1.4, .55, .08, M("#6c793f"), .02)
    n0 = gruppe()       # Winkel-Abzeichen
    box(0, 0, -.32, .75, .08, .64, M(dol), .05)
    for i in range(3):
        for s in (-1, 1):
            box(s * .13, -.05, -.17 + i * .15, .32, .06, .08, gold(), .015, (0, s * .6, 0))
    setzen(n0, lage(-.75, y0 - .25, 2.0))
    for x in (-2.25, -1.65, .15, .75):
        fenster(x, y0, 1.15, .4, .55, dol, gitter=True)
    # Wachturm
    tx, ty = 2.1, 1.7
    h = M("#9a6a3c", "holz")
    for sx in (-1, 1):
        for sy in (-1, 1):
            rohr([(tx + sx * .62, ty + sy * .55, 0), (tx + sx * .48, ty + sy * .42, 3.0)], .06, h, False)
    for z0, z1 in ((.1, 1.2), (1.2, 2.3)):
        for s in (-1, 1):
            q0, q1 = .62 - z0 * .045, .62 - z1 * .045
            rohr([(tx - s * q0, ty - .5, z0), (tx + s * q1, ty - .47, z1)], .035, h, False)
    box(tx, ty, 2.35, 1.35, 1.2, .1, h)
    latte = M("#8d9a55", "holz", streu=.08)
    for i in range(8):
        box(tx - .59 + i * .169, ty - .57, 2.45, .15, .05, .5, latte, .01)
    for s in (-1, 1):
        for i in range(7):
            box(tx + s * .65, ty - .5 + i * .165, 2.45, .05, .15, .5, latte, .01)
        for sy in (-1, 1):
            box(tx + s * .58, ty + sy * .5, 2.4, .08, .08, 1.05, h)
    box(tx, ty + .3, 2.5, 1.0, .1, .7, M(DUNKEL))
    blechdach(tx - .8, tx + .8, ty - .75, ty + .75, 3.4, .35, ol, art="tarn")
    zyl(tx - .35, ty - .62, 2.95, .13, .22, M("#3d3540"), .17, rot=(PI / 2, 0, 0))
    zyl(tx - .35, ty - .75, 2.96, .14, .02, M("#fff0a0", leucht=1.2), rot=(PI / 2, 0, 0))
    for i in range(9):      # Leiter
        box(tx, ty - .62 + i * .012, .15 + i * .25, .32, .04, .04, h, .008)
    laub([(tx - .6, ty - .5, 3.62, .2), (tx - .3, ty - .55, 3.6, .17), (tx + .65, ty - .3, 3.65, .2), (tx + .6, ty + .2, 3.7, .18)],
         ("#4a5528", "#75823f", "#a8ae62"), .12)
    for r, n, z in ((0, 7, 0), (1, 6, .15), (2, 5, .3)):    # Sandsäcke
        for i in range(n):
            sack(-2.55 + i * .32 + r * .16, .3 + r * .02, z, .95, "#d6bd88")
            if r < 2 and i < n - 1:
                sack(.75 + i * .26 + r * .16, .3 + r * .02, z, .85, "#d6bd88")
    box(-.05, .18, 0, .22, .22, .6, M(ol))      # Schranke
    n0 = gruppe()
    for i in range(7):
        box(-.12 - i * .2, 0, 0, .2, .07, .09, M("#e23f37" if i % 2 == 0 else WEISS), .008)
    setzen(n0, lage(-.05, .1, .55, (0, .28, 0)))
    fahne(-2.55, 1.0, 2.4, 1.6, (ol, "#e8d9a0", ol))
    holzkiste(1.35, .62, 0, .5, .4, .4, "#8d9a55")
    tonne(2.65, .55, 0, .2, .55, ol)


def zielscheibe(x, y, z, r):
    for i, (q, c) in enumerate(((1, "#d8323a"), (.78, WEISS), (.56, "#d8323a"), (.34, WEISS), (.15, "#d8323a"))):
        zyl(x, y - i * .02, z - .05, r * q, .1, M(c), rot=(PI / 2, 0, 0), k=.012, ecken=36)


@sprite(4, 3)
def waffenladen():
    """Waffenladen: Backstein, Gitter, dunkle Holzblende mit Zielscheibe und Patronen."""
    x0, x1, y0, y1, h = -1.8, 1.8, .5, 2.7, 2.7
    koerper(x0, x1, y0 + .03, y1, h, "#a04a34", "#5a4a4a")
    backstein(x0, x1, y0 + .02, .24, h, "#b5523a", aussparung=[(-1.42, .22, .55, 1.4), (.62, 1.42, 0, 1.62)])
    flachdach(x0, x1, y0, y1, h, "#a04a34", "#4a3d44", "#8a7468")
    schaufenster(-.6, y0, .58, 1.55, .8, "#3d3038")
    e = M("#2f2a33", metall=.4, rauh=.4)
    for i in range(9):
        rohr([(-1.36 + i * .19, y0 - .12, .5), (-1.36 + i * .19, y0 - .12, 1.42)], .016, e, False)
    for z in (.7, 1.25):
        rohr([(-1.42, y0 - .12, z), (.22, y0 - .12, z)], .018, e, False)
    tuer(1.02, y0, .74, 1.4, "#3d5a48", "#3d3038", 1, glasteil=False)
    markise(-.6, y0 - .02, 1.52, 1.9, .42, ("#2f4a3c", "#c9a24a"), .28, 10)
    blende = [(-1.5, 0), (1.5, 0), (1.5, .55), (1.2, .55), (1.0, .85), (-1.0, .85), (-1.2, .55), (-1.5, .55)]
    platte(blende, y0 - .1, .18, M("#4a3340", "holz"), .03, 0, 2.35)
    rohr([(a, y0 - .12, 2.35 + b) for a, b in blende], .035, gold(), False, True)
    zielscheibe(0, y0 - .18, 2.8, .4)
    for q in ((-.55, 0, -.3, 0), (.55, 0, .3, 0), (0, .55, 0, .3), (0, -.55, 0, -.3)):
        rohr([(q[0], y0 - .3, 2.8 + q[1]), (q[2], y0 - .3, 2.8 + q[3])], .03, M("#2a2433"), False)
    for s in (-1, 1):
        for i in range(3):
            x = s * (.72 + i * .22)
            zyl(x, y0 - .16, 2.5, .07, .3, gold())
            zyl(x, y0 - .16, 2.8, .068, .18, M("#c8713f", metall=.4, rauh=.35), .015)
    dachkasten(1.0, 2.0, h)
    schornstein(-1.2, 2.2, h, .5)
    box(-.1, 2.0, h, .8, .7, .1, M("#6b5a5a"))
    box(-.1, 2.0, h + .08, .68, .58, .06, M("#5a8fa8", rauh=.2))
    klimageraet(-1.55, y0, 1.7, s=.7)
    holzkiste(-1.5, .2, 0, .42, .36, .36, "#7d8a4a")
    topf(1.62, .2, "agave", .8, "#4a3d44")


def palette(x, y, z=0, b=.8, t=.6):
    h = M("#b98a54", "holz", streu=.1)
    for i in range(3):
        box(x, y + (i - 1) * t * .42, z, b, .07, .07, h, .01)
    for i in range(5):
        box(x + (i - 2) * b * .21, y, z + .07, b * .16, t, .035, h, .008)


@sprite(6, 4)
def lagerhalle():
    """Lagerhalle: Wellblechgiebel, offenes Schiebetor mit Kisten, Verladerampe, Bürobau."""
    f, orange = "#4f9aa8", "#e8743d"
    x0, x1, y0, y1, h = -2.7, 1.35, .75, 3.4, 2.35
    xm = (x0 + x1) / 2
    box(xm, (y0 + y1) / 2 + .05, 0, x1 - x0 - .06, y1 - y0 - .1, h - .1, M(f, "putz"))
    ev = []     # Giebelfläche aus Wellblech, oben schräg geschnitten
    for i in range(193):
        x = x0 + (x1 - x0) * i / 192
        yy = y0 - .02 + math.sin((x - x0) / .17 * 2 * PI) * .03
        ev += [(x, yy, .3), (x, yy, h - .06 + .95 * (1 - abs(x - xm) / (xm - x0)))]
    flaechen(ev, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(192)], M(f, "putz", rauh=.5))
    box(xm, (y0 + y1) / 2, 0, x1 - x0 + .1, y1 - y0 + .1, .32, M("#a89a92", "putz"), .03)
    dl = M("#8fa0a8", rauh=.45)
    ue, zt, zf = .2, h - .1, h + .98
    for s, xa in ((1, x0 - ue), (-1, x1 + ue)):
        ecken = [(xa, y1 + .15, zt), (xa, y0 - .2, zt), (xm, y0 - .2, zf), (xm, y1 + .15, zf)]
        if s < 0:
            ecken = [ecken[1], ecken[0], ecken[3], ecken[2]]
        welle(*ecken, M("#c4cdd2", rauh=.45), .15, .028)
        nrm = Vector((-s * (zf - zt), 0, xm - x0 + ue)).normalized() * .06
        for ya, yb in ((1.25, 1.75), (2.3, 2.8)):   # Lichtplatten
            w = [Vector((xa, y, zt)).lerp(Vector((xm, y, zf)), t) + nrm for t, y in ((.22, ya), (.22, yb), (.78, yb), (.78, ya))]
            flaechen(w, [(0, 1, 2, 3)], M("#9adbe8", rauh=.2, ao=.3))
            rohr(w, .035, dl, False, True)
            rohr([w[0].lerp(w[3], .5), w[1].lerp(w[2], .5)], .025, dl, False)
        rohr([(xa, y0 - .22, zt), (xm, y0 - .22, zf)], .065, M(orange), False)
    rohr([(xm, y0 - .22, zf + .02), (xm, y1 + .16, zf + .02)], .08, dl, False)
    for y in (1.5, 2.55):
        zyl(xm, y, zf, .17, .16, dl)
        ball(xm, y, zf + .26, .2, M("#d5dde0", metall=.4, rauh=.35), (1, 1, .8))
    # Tor
    th = 1.55
    box(xm, y0 - .05, .3, 1.7, .08, th, M("#2a2630"), .01)
    box(xm, y0 - .1, .3 + th, 3.7, .12, .1, M("#5a5560"), .02)
    dk = M("#c4562a")
    for s in (-1, 1):
        xx = xm + s * 1.32
        box(xx, y0 - .1, .32, .95, .07, th - .04, M(orange, "holz"), .02)
        for zz in (.34, 1.02, 1.74):
            box(xx, y0 - .14, zz, .95, .05, .09, dk, .012)
        for zz, q in ((.66, 1), (1.36, -1)):
            box(xx, y0 - .14, zz, 1.02, .04, .08, dk, .01, (0, q * s * .55, 0))
    holzkiste(xm - .5, y0 - .1, .32, .55, .3, .5)
    holzkiste(xm - .45, y0 - .08, .82, .45, .3, .42, "#b5763c")
    sack(xm + .1, y0 - .15, .32, 1.1)
    sack(xm + .12, y0 - .14, .5, 1.0)
    tonne(xm + .55, y0 - .13, .32, .2, .55, "#e8b83a")
    for x in (xm - .9, xm + .9):
        zyl(x, y0 - .28, 2.05, .14, .1, M("#3d3540"), .05)
        ball(x, y0 - .28, 2.04, .06, M("#fff0b0", leucht=1.1))
        rohr([(x, y0, 2.25), (x, y0 - .2, 2.28), (x, y0 - .28, 2.14)], .02, M("#3d3540"))
    n0 = gruppe()   # Zeichen: Kiste
    box(0, 0, -.27, .54, .08, .54, M("#fff0d2"), .06)
    box(0, -.04, -.17, .34, .06, .34, M("#c98a4b"), .02)
    box(0, -.075, -.03, .34, .03, .07, M("#8a5a32"), .005)
    box(0, -.075, -.17, .07, .03, .34, M("#8a5a32"), .005)
    setzen(n0, lage(xm, y0 - .1, 2.62))
    box(xm, .42, 0, 3.6, .55, .3, M("#b9aca4", "putz"), .03)    # Rampe
    for i in range(12):
        box(xm - 1.65 + i * .3, .135, .18, .3, .03, .11, M("#ffcf3a" if i % 2 else DUNKEL), .004)
    for x in (xm - 1.1, xm - .3, xm + .5, xm + 1.3):
        ring(x, .1, .12, .08, .04, M("#35313b"))
    koerper(1.4, 2.75, 1.0, 3.2, 1.85, "#f6e3bb", "#a89a92")    # Büro
    flachdach(1.4, 2.75, 1.0, 3.2, 1.85, "#f6e3bb", orange, "#b9aca4", .22)
    tuer(1.75, 1.0, .55, 1.3, "#2f6f7c", stufen=1)
    fenster(2.35, 1.0, .65, .5, .6, kasten=True)
    dachkasten(2.1, 2.5, 1.85, .9)
    schuessel(1.75, 1.6, 1.85, .22)
    palette(2.25, .42)
    holzkiste(2.05, .42, .1, .38, .4, .36, "#c98a4b")
    holzkiste(2.47, .42, .1, .4, .4, .42, "#b5763c")
    holzkiste(2.2, .42, .5, .4, .36, .34, "#d99a55")
    gruenzeug(-2.7, -2.4, y0 - .1, 3)



def strohflaeche(a, b, c, d, farben=("#8a6430", "#cfa04e", "#f2d48a"), dichte=26, reihen=None):
    """Palmstrohdach auf dem Viereck a-b (Traufe) c-d (First): überlappende Halmreihen."""
    a, b, c, d = map(Vector, (a, b, c, d))
    flaechen([a, b, c, d], [(0, 1, 2, 3)], M(farben[0]))
    nrm = (b - a).cross(d - a)
    if nrm.length < 1e-6:
        nrm = (b - a).cross(c - a)
    nrm.normalize()
    hang = ((c + d) / 2 - (a + b) / 2)
    reihen = reihen or max(3, round(hang.length / .2))
    bl = []
    for i in range(reihen):
        t = (i + .6) / reihen
        p, q = a.lerp(d, t), b.lerp(c, t)
        n = max(2, int((q - p).length * dichte))
        for k in range(n):
            s = (k + R.random()) / n
            o = p.lerp(q, s) + nrm * (.03 + R.uniform(0, .04)) + hang * R.uniform(-.02, .02)
            r = (-hang.normalized() + (b - a).normalized() * R.uniform(-.22, .22) + nrm * R.uniform(-.02, .1)).normalized()
            sr = nrm.cross(r).normalized()
            bl.append((o, r, sr, (nrm + sr * R.uniform(-.35, .35)).normalized(), hang.length / reihen * 1.9 * R.uniform(.85, 1.15), .075,
                       _mischen(farben, R.uniform(.25, .95))))
    blattnetz(bl)


def brett_wand(x0, x1, y, z0, z1, farben, b=.16, quer=False):
    n = max(1, round(((z1 - z0) if quer else (x1 - x0)) / b))
    for i in range(n):
        m = M(R.choice(farben), "holz", streu=.08)
        if quer:
            w = (z1 - z0) / n
            box((x0 + x1) / 2, y, z0 + i * w, x1 - x0, .05, w - .01, m, .01)
        else:
            w = (x1 - x0) / n
            box(x0 + (i + .5) * w, y, z0, w - .01, .05, z1 - z0 + R.uniform(-.03, .02), m, .01)


@sprite(6, 4)
def fabrik():
    """Fabrik: Backstein, Sägezahndach mit Glas, zwei gestreifte Schlote, Silo, Rohre."""
    x0, x1, y0, y1, h = -2.75, 1.6, .7, 3.3, 2.5
    koerper(x0, x1, y0 + .03, y1, h, "#a9503a", "#6b5a5e")
    aus = [(-2.45 + i * 1.02, -2.45 + i * 1.02 + .72, .75, 1.95) for i in range(4) if i != 1] + [(-1.52, -.6, 0, 1.75)]
    backstein(x0, x1, y0 + .02, .24, h - .1, "#c05a3c", aussparung=aus)
    for x in (x0 + .08, -1.6, -.52, .52, x1 - .08):
        box(x, y0 - .02, .1, .2, .16, h - .1, M("#a5472f", "putz"), .02)
    box((x0 + x1) / 2, y0 - .03, h - .14, x1 - x0 + .1, .16, .14, M(CREME))
    for i in (0, 2, 3):
        x = -2.09 + i * 1.02
        fenster(x, y0, .8, .66, 1.05, "#3f5a5a", sprossen=4, bogenform=False)
        for z in (1.05, 1.6):
            box(x, y0 - .03, z, .66, .05, .03, M("#3f5a5a"), .006)
    rolltor(-1.06, y0, .86, 1.45, "#e0a63a")
    n = 3
    b = (x1 - x0) / n
    for i in range(n):  # Sägezahn: Glas nach links zur Sonne, Blech nach rechts
        xa, xb = x0 + i * b, x0 + (i + 1) * b
        hh, xk = .85, xa + b * .3
        platte([(xa, 0), (xb, 0), (xk, hh)], y0, .1, M("#a9503a", "putz"), 0, 0, h - .02)
        platte([(xa, 0), (xb, 0), (xk, hh)], y1 - .1, .1, M("#a9503a", "putz"), 0, 0, h - .02)
        welle((xb, y0 - .1, h), (xb, y1 + .1, h), (xk, y1 + .1, h + hh), (xk, y0 - .1, h + hh), M("#7d93a0", rauh=.5), .17, .025)
        flaechen([(xa, y1, h), (xa, y0, h), (xk, y0, h + hh), (xk, y1, h + hh)], [(0, 1, 2, 3)], M("#7fd0e6", rauh=.2, ao=.3))
        for k in range(6):
            y = y0 + (y1 - y0) * k / 5
            rohr([(xa, y, h + .02), (xk, y, h + hh + .02)], .028, M(WEISS), False)
        rohr([((xa + xk) / 2, y0, h + hh / 2 + .02), ((xa + xk) / 2, y1, h + hh / 2 + .02)], .022, M(WEISS), False)
        rohr([(xk, y0 - .12, h + hh + .03), (xk, y1 + .12, h + hh + .03)], .055, M("#5a6b78"), False)
        rohr([(xb, y0 - .12, h + .02), (xk, y0 - .12, h + hh + .03), (xa, y0 - .12, h + .02)], .045, M(CREME), False)
    for x, y, hh in ((2.05, 2.75, 5.0), (2.62, 3.0, 4.3)):  # Schlote
        zyl(x, y, 0, .3, hh, M("#c0573d", "putz"), .2, .02)
        for z in (hh - .95, hh - .5):
            q = .3 - .1 * (z + .1) / hh
            zyl(x, y, z, q + .012, .22, M(WEISS), q + .002, .01)
        zyl(x, y, hh - .05, .24, .1, M("#6b4a44"))
        zyl(x, y, hh + .045, .15, .02, M("#2a2228"), k=0)
    sx, sy = 2.2, 1.35     # Silo
    st = M("#c9d2d6", metall=.35, rauh=.4)
    for q in (-1, 1):
        for w in (-1, 1):
            box(sx + q * .3, sy + w * .28, 0, .07, .07, .7, M("#5a5560"))
    drehkoerper([(.08, .35), (.46, .75), (.46, 1.9), (.4, 2.05), (.12, 2.2), (.1, 2.28)], st, sx, sy, 0, 28)
    for z in (.95, 1.3, 1.65):
        ring(sx, sy, z, .46, .02, st, "z")
    rohr([(sx, sy, 2.2), (sx, sy, 2.55), (1.9, sy, 2.75), (1.4, sy, 2.75), (1.4, sy, 2.4)], .07, M("#e0a63a"), False)
    rohr([(1.6, y0 - .1, .5), (2.0, y0 - .1, .5), (2.0, y0 + .2, .5), (2.0, sy, .5)], .06, M("#4f9a8a"), False)
    ring(1.8, y0 - .22, .5, .1, .025, M("#e23f37"))
    tonne(2.6, .5, 0, .2, .56, "#4f9a8a")
    tonne(2.15, .4, 0, .2, .56, "#e0a63a")
    holzkiste(-2.3, .35, 0, .5, .42, .42)
    palette(.4, .36)
    for i in range(3):
        sack(.2 + i * .22, .36, .1 + (i == 1) * .0, .85, "#efe2c4")
    sack(.42, .36, .24, .85, "#efe2c4")


@sprite(6, 4)
def hangar():
    """Hangar: Wellblechtonne, offenes Tor mit Flugzeugnase, Windsack."""
    y0, y1, r, rz = .75, 3.35, 2.55, 2.75
    xm = -.2
    n = 160
    ev = []
    for i in range(n + 1):     # Tonne, Wellen laufen quer zur Achse
        y = y0 - .1 + (y1 - y0 + .2) * i / n
        q = 1 + math.sin(i * 2 * PI / 9) * .011
        for k in range(33):
            a = PI * k / 32
            ev.append((xm + math.cos(a) * r * q, y, math.sin(a) ** .8 * rz * q))
    m = 33
    flaechen(ev, [(i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k) for i in range(n) for k in range(m - 1)], M("#b9c9cf", "putz", rauh=.45))
    rand = [(math.cos(PI * k / 32) * r, math.sin(PI * k / 32) ** .8 * rz) for k in range(33)]
    platte(rand, y0 + .02, .08, M("#2f7f9a", "putz"), 0, xm)
    rohr([(xm + a * 1.01, y0 - .08, b * 1.01) for a, b in rand], .08, M("#f2a03a"), False)
    for x in np.arange(-2.3, 2.31, .16):   # senkrechte Bleche der Stirnwand
        hh = math.sin(math.acos(max(-1, min(1, x / r)))) ** .8 * rz - .1
        if hh > .2:
            box(xm + x, y0 + .0, 0, .145, .06, hh, M("#3a90ad", "putz", streu=.03), .015)
    tb, th = 2.9, 1.75
    box(xm, y0 - .02, 0, tb, .1, th, M("#26303c"), .01)
    box(xm, y0 - .06, th, 4.4, .14, .13, M("#f2a03a"), .02)
    for s in (-1, 1):
        for k in range(2):
            box(xm + s * (1.52 + k * .36 - .1), y0 - .1 - .05 * (1 - k), .02, .5, .06, th - .03, M("#e8dcc0" if k == 0 else "#d5c7a6", "holz"), .02)
        for i in range(4):
            box(xm + s * 1.42, y0 - .19, .1 + i * .42, .46, .03, .12, M("#e23f37" if i % 2 else WEISS), .008)
    # Flugzeugnase im Tor
    ro, we = M("#e4483c", rauh=.35), M(WEISS, rauh=.35)
    ball(xm, y0 + .15, .85, .48, we, (1, 1.4, 1))
    ball(xm, y0 - .25, .82, .3, ro, (1, 1.1, 1))
    box(xm, y0 + .0, 1.02, 2.5, .34, .09, ro, .04)
    ball(xm, y0 - .02, 1.12, .3, glas(True), (1, .9, .7))
    ball(xm, y0 - .6, .82, .1, M(GOLD, metall=.3, rauh=.3), (1, 1.3, 1))
    for w in (.5, .5 + PI):
        n0 = gruppe()
        box(.3, 0, -.04, .6, .03, .09, M("#3d3540"), .02)
        setzen(n0, lage(xm, y0 - .6, .82, (0, w, 0)))
    for s in (-1, 1):
        reifen(xm + s * .5, y0 - .12, 0, .15, .055, True)
        rohr([(xm + s * .5, y0 - .1, .15), (xm + s * .3, y0, .6)], .035, M("#8a8690"), False)
    n0 = gruppe()   # Zeichen: Flügel
    for s in (-1, 1):
        for i in range(3):
            platte([(0, 0), (s * (.62 - i * .14), .1 - i * .02), (s * (.55 - i * .14), -.02), (0, -.1)], -.01 * i, .05, gold(), .01, 0, .06 - i * .09)
    zyl(0, -.05, -.18, .16, .07, M("#e4483c"), rot=(PI / 2, 0, 0))
    stern(0, -.1, -.0, .11, M(WEISS), .04)
    setzen(n0, lage(xm, y0 - .06, 2.2))
    for y in (1.5, 2.5):
        zyl(xm, y, rz, .2, .1, M("#8fa4ac"))
        ball(xm, y, rz + .16, .2, M("#dfe8ea", metall=.3, rauh=.35), (1, 1, .7))
    # Windsack
    rohr([(2.55, .8, 0), (2.55, .8, 2.7)], .035, M(WEISS), False)
    for i in range(5):
        t = i * .17
        zyl(2.55 - .16 - t, .8, 2.45 - t * .25 - .08, .13 - i * .012, .17, M("#f2703a" if i % 2 == 0 else WEISS), .145 - i * .012, rot=(0, PI / 2 - .25, 0), k=.005)
    tonne(2.55, .35, 0, .2, .56, "#e23f37")
    tonne(2.1, .42, 0, .2, .56, "#f2a03a")
    holzkiste(-2.6, .4, 0, .42, .42, .4)
    gruenzeug(-2.8, -2.4, .1, 4)


@sprite(5, 3)
def labor():
    """Dschungelwerkstatt: offenes Blechdach mit Laubtarnung, Fässer, Kisten, Generator."""
    h = M("#8a5a34", "holz", streu=.1)
    box(0, 1.55, 0, 4.7, 2.2, .1, M("#a8794a", "putz"), .04)
    for i in range(15):
        box(-2.2 + i * .314, 1.5, .08, .3, 2.1, .05, M("#b98a54", "holz", streu=.1), .01)
    for x in (-2.15, -.72, .72, 2.15):
        for y in (.55, 2.4):
            zyl(x, y, 0, .07, 1.95 + (.35 if y > 1 else 0), h, .06, ecken=10)
    brett_wand(-2.15, 2.15, 2.35, .12, 1.6, ("#8a5a34", "#9b6a3c"), .2)
    # Tische mit neutralem Zeug: Eimer, Säcke, Pakete
    for x in (-1.3, .55):
        box(x, 1.15, .72, 1.4, .6, .07, M("#c98a4b", "holz"), .02)
        for sx in (-1, 1):
            for sy in (-1, 1):
                box(x + sx * .6, 1.15 + sy * .22, .12, .07, .07, .62, h, .01)
    for i, c in enumerate(("#3f8fb5", "#e8e0d0", "#e4573d")):
        zyl(-1.75 + i * .4, 1.12, .79, .13, .26, M(c), .16)
        ring(-1.75 + i * .4, 1.12, 1.04, .16, .015, M(WEISS), "z")
    for i in range(3):
        for j in range(2 - (i == 2)):
            box(.2 + i * .34, 1.12, .79 + j * .14, .3, .24, .13, M("#f3ead6"), .03)
            box(.2 + i * .34, .995, .79 + j * .14, .05, .01, .13, M("#c9a26a"), .002)
    for x, c in ((1.65, "#3f8fb5"), (2.05, "#e0a63a"), (1.85, "#3f8fb5")):
        tonne(x, .75 if x != 1.85 else 1.15, .12, .2, .58, c)
    sack(-2.0, .55, .1, 1.05)
    sack(-1.62, .52, .1, 1.05)
    sack(-1.8, .54, .28, 1.0)
    # Dach: Pultdach, vorn niedriger
    for i in range(6):
        c = ("#9fa8a0", "#8f9a92", "#b3744a", "#9fa8a0", "#7f8f86", "#a8b0a6")[i]
        xa = -2.45 + i * .82
        welle((xa, .3, 1.95 + R.uniform(-.02, .02)), (xa + .86, .3, 1.95), (xa + .86, 2.75, 2.42), (xa, 2.75, 2.42 + (i % 2) * .03), M(c, "putz", rauh=.55), .14, .028)
    k = []
    for x, y in ((-2.1, .7), (-1.65, .5), (-1.9, 1.3), (-2.25, 1.9), (-1.3, 2.2), (.2, 2.4), (.7, 2.2), (2.1, 2.3), (2.25, 1.6), (1.9, .55), (2.2, .85), (1.45, .45), (-.3, .45)):
        k.append((x, y, 2.02 + y * .18, R.uniform(.16, .27)))
    laub(k, TIEF, .13, 240)
    for x, y in ((-1.0, 1.4), (1.1, 1.5), (.1, .9)):
        palmwedel(x, y, 2.1 + y * .18, .75, 7, haengen=.45)
    box(-.35, .42, .0, .62, .4, .1, M("#3d3540"))    # Generator
    box(-.35, .42, .1, .56, .36, .34, M("#e4573d"), .04)
    zyl(-.2, .42, .44, .05, .16, M("#3d3540"))
    for i in range(3):
        box(-.45, .235, .17 + i * .07, .22, .01, .035, M("#3d3540"), .003)
    strauch(-2.3, .15, .24, TIEF)
    strauch(2.3, .2, .26, TIEF)
    gruenzeug(-2, 2, .2, 9)


@sprite(3, 2)
def huette_a():
    """Pfahlhütte mit Palmstrohdach und Hängematte-Veranda."""
    h = M("#9a6a3c", "holz", streu=.08)
    for x in (-1.1, -.0, 1.1):
        for y in (.45, 1.7):
            zyl(x, y, 0, .06, .5, h, ecken=10)
    for i in range(16):
        box(-1.2 + i * .16, 1.05, .42, .15, 1.6, .07, M("#b98a54", "holz", streu=.1), .01)
    brett_wand(-.95, .95, .75, .49, 2.15, ("#c9955a", "#b98048", "#d6a86c"), .13)
    box(-.35, .71, .49, .62, .05, 1.3, M("#4a3326"), .01)
    platte([(-.64, 1.79), (-.06, 1.79), (-.05, .6), (-.4, .55), (-.6, .7)], .67, .02, M("#e4573d"), .0)
    box(.5, .71, 1.0, .5, .05, .5, M("#4a3326"), .01)
    box(.5, .62, 1.48, .58, .3, .03, M("#8a5a34", "holz"), .01, (.55, 0, 0))
    box(.5, .7, .9, .6, .1, .05, h)
    z, zf = 2.02, 2.72
    P, Q = (-.55, 1.2, zf), (.55, 1.2, zf)
    e = [(-1.35, .5, z), (1.35, .5, z), (1.35, 1.95, z), (-1.35, 1.95, z)]
    strohflaeche(e[2], e[3], P, Q)
    strohflaeche(e[1], e[2], Q, Q)
    strohflaeche(e[3], e[0], P, P)
    strohflaeche(e[0], e[1], Q, P)
    for p, q in ((e[0], P), (e[1], Q)):     # Grate abdecken
        p, q = Vector(p), Vector(q)
        s_ = Vector((.16 if p.x < 0 else -.16, 0, 0))
        a, b, c, d = p - s_ * .6, p + s_, q + s_ * .5, q - s_ * .6
        strohflaeche(*((a, b, c, d) if p.x < 0 else (b, a, d, c)), dichte=22)
    rohr([(-.65, 1.2, zf + .04), (.65, 1.2, zf + .04)], .09, M("#b98a44", "holz"), False)
    for x in (-.4, 0, .4):
        ring(x, 1.2, zf + .04, .095, .02, h, "x")
    for x in (-1.15, 1.15):
        zyl(x, .62, .45, .05, 1.6, h, ecken=10)
    for i in range(4):
        box(-.35, .28 - i * .07, .33 - i * .1, .5, .06, .04, h, .01)
    for s in (-1, 1):
        rohr([(-.35 + s * .24, .32, .45), (-.35 + s * .24, .0, 0)], .03, h, False)
    topf(.95, .1, "agave", .8)
    drehkoerper([(.1, 0), (.17, .1), (.16, .25), (.08, .34), (.11, .4)], M("#c9713f"), .5, .1, 0, 18)
    gruenzeug(-1.3, 1.3, .3, 6)


@sprite(3, 2)
def huette_b():
    """Bunte Bretterhütte mit geflicktem Blechdach."""
    brett_wand(-1.15, 1.15, .5, .06, 1.68, ("#58b0b8", "#4fa3ad", "#69bfc4", "#7cc9c4"), .15)
    box(0, 1.2, .0, 2.3, 1.3, 1.7, M("#4a8f98", "putz"))
    box(0, 1.1, 0, 2.45, 1.45, .08, M("#a8794a", "putz"))
    tuer(-.5, .47, .56, 1.25, "#f2a03a", "#fff0d2", 1, glasteil=False)
    fenster(.5, .47, .65, .5, .55, "#fff0d2", laden="#e4573d", kasten=True, vorhang="#ffd23f")
    for i, c in enumerate(("#d0683c", "#b9c0b8", "#c2553a", "#d98a4a", "#a9b5b0")):
        xa = -1.4 + i * .56
        welle((xa, .22, 1.8 + (i % 2) * .03), (xa + .6, .22, 1.8 + (i % 2) * .03), (xa + .6, 1.9, 2.25), (xa, 1.9, 2.25), M(c, "putz", rauh=.55), .13, .028)
    box(-.55, 1.0, 2.07, .55, .45, .03, M("#8fa4ac"), .01, (.24, 0, .2))
    reifen(.75, 1.35, 2.12, .24, .08)
    for x, y in ((-.05, .7), (.25, 1.6)):
        box(x, y, 1.94 + y * .18, .2, .14, .1, M("#c9826a"), .02)
    rohr([(1.0, 1.6, 2.0), (1.0, 1.6, 2.65)], .05, M("#7a7078"), False)
    zyl(1.0, 1.6, 2.65, .1, .07, M("#7a7078"), .02)
    ranke([(1.12, .42, .3), (1.15, .42, .6), (1.1, .42, .95), (1.12, .42, 1.25), (1.0, .4, 1.5)], r=.13, blueten=("#ffd23f", "#ffb03a", "#fff0a0"))
    tonne(1.35, .4, 0, .18, .5, "#3f8fb5")
    topf(-1.15, .15, "blumen", .8)
    gruenzeug(-.2, 1.0, .35, 5)


@sprite(4, 4)
def kirche():
    """Weiße Missionskirche: Glockengiebel, Rosette, blaue Kuppel."""
    f = "#fdf4e4"
    koerper(-1.5, 1.5, .8, 3.4, 2.5, f, "#e0b08a", None)
    giebeldach(-1.5, 1.5, .8, 3.4, 2.5, .75, "#d4643c", .16)
    # Kuppel
    zyl(0, 2.7, 2.5, .78, 1.0, M(f, "putz"), ecken=8, k=.03)
    zyl(0, 2.7, 3.45, .86, .1, M("#e0b08a"), ecken=32)
    drehkoerper([(.76, 0), (.77, .1), (.7, .38), (.52, .64), (.27, .8), (.1, .85), (.1, 1.0), (.02, 1.08)], M("#2f7fc4", rauh=.35), 0, 2.7, 3.55, 32)
    for i in range(8):
        a = i * PI / 4 + .2
        rohr([(math.cos(a) * r, 2.7 + math.sin(a) * r, 3.55 + z) for r, z in ((.78, .1), (.72, .38), (.54, .65), (.28, .81))], .025, M("#ffe9b0"), False)
    # Schaufassade
    w = M(f, "putz")
    form = [(-1.75, 0), (1.75, 0), (1.75, 2.75)] + bogen(1.35, 2.75, .4, 0, PI / 2, 5)[1:] + bogen(1.35, 3.55, .4, -PI / 2, -PI, 5)[1:] + \
           [(.95, 4.3)] + bogen(0, 4.3, .95, 0, PI, 16, .55)[1:] + bogen(-1.35, 3.55, .4, 0, -PI / 2, 5) + bogen(-1.35, 2.75, .4, PI / 2, PI, 5)[1:]
    platte(form, .4, .4, w, .03)
    rohr([(a, .38, b) for a, b in form[2:]], .055, M("#e8a65a"), False)
    for z in (2.45, 3.35):
        box(0, .36, z, 3.6 if z < 3 else 1.95, .16, .1, M("#e8a65a"), .02)
    for x, z in ((-.48, 3.5), (.48, 3.5), (0, 4.18)):
        b, hh = .24, .3
        platte([(x - b, z), (x - b, z + hh)] + bogen(x, z + hh, b, PI, 0, 10)[1:] + [(x + b, z)], .37, .06, M("#3a4a6a"), 0)
        if z < 4:
            drehkoerper([(.17, 0), (.15, .05), (.1, .22), (.03, .27)], gold(), x, .33, z + .1, 18)
    drehkoerper([(.15, 0), (.13, .05), (.09, .2), (.03, .24)], gold(), 0, .33, 4.24, 18)
    # Rosette
    zyl(0, .36, 2.86, .36, .1, M("#e8a65a"), rot=(PI / 2, 0, 0), ecken=36)
    zyl(0, .32, 2.86, .28, .1, M("#2f6fb0"), rot=(PI / 2, 0, 0), ecken=36)
    for i in range(8):
        a = i * PI / 4
        ball(math.cos(a) * .17, .265, 2.91 + math.sin(a) * .17, .055, M(("#e8493f", "#ffd23f")[i % 2]), (1, .4, 1))
    ball(0, .26, 2.91, .07, M(WEISS), (1, .4, 1))
    # Portal
    for i in range(3):
        box(0, .22 - .0 + i * .04, i * .09, 2.0 - i * .25, .62 - i * .12, .09, M("#e3cba6", "putz"), .015)
    p = [(-.55, .27), (-.55, 1.35)] + bogen(0, 1.35, .55, PI, 0, 12)[1:] + [(.55, .27)]
    platte(p, .34, .1, M("#e8a65a"), .02)
    p = [(-.43, .27), (-.43, 1.35)] + bogen(0, 1.35, .43, PI, 0, 12)[1:] + [(.43, .27)]
    platte(p, .31, .08, M("#8a4f2c", "holz"), .01)
    box(0, .29, .27, .03, .03, 1.45, M("#5a3018"), .005)
    for s in (-1, 1):
        for z in (.5, .85, 1.2):
            box(s * .21, .29, z, .28, .03, .05, M("#5a3018"), .008)
        ball(s * .08, .27, .98, .035, gold())
        fenster(s * 1.15, .4, .95, .34, .75, "#e8a65a", bogenform=True, sprossen=1)
        box(s * 1.62, .34, 0, .3, .3, 2.35, w, .04)
        topf(s * 1.25, .1, "kugel", 1.0)
        strauch(s * 1.75, .1, .18, blueten=("#ffffff",))
    m = gold()
    box(0, .55, 4.83, .1, .1, .62, m)
    box(0, .55, 5.12, .4, .1, .1, m)


@sprite(4, 3)
def versteck():
    """Unterschlupf: rissige Werkstatt mit Rolltor, vernageltem Fenster, geflicktem Blechdach."""
    f = "#c9a98a"
    x0, x1, y0, y1, h = -1.8, 1.8, .5, 2.6, 2.7
    koerper(x0, x1, y0, y1, h, f, "#7a6a68")
    ziegelflecken(-.32, y0, .35, .5, .5)
    ziegelflecken(1.45, y0, 1.7, .55, .45)
    ziegelflecken(-1.55, y0, 1.75, .45, .4)
    rolltor(-.98, y0, 1.25, 1.35, "#b0643c")
    for i in range(5):  # Rost- und Farbspuren auf dem Tor
        platte([(math.cos(a) * R.uniform(.1, .2), math.sin(a) * R.uniform(.06, .12)) for a in np.linspace(0, 5.6, 8)], y0 - .045, .006,
               M(("#7a3a28", "#d08a5a")[i % 2]), 0, -1.35 + i * .2, .35 + (i * .37) % .8)
    tuer(.22, y0, .62, 1.35, "#4a5a52", "#5a4a44", 1, glasteil=False)
    fenster(1.12, y0, .7, .66, .62, "#5a4a44", sims=True)
    for z, w in ((.78, .12), (1.0, -.16), (1.2, .07)):
        box(1.12, y0 - .1, z, .95, .04, .13, M("#b5814a", "holz", streu=.15), .01, (0, w, 0))
    for i, c in enumerate(("#8b8f8a", "#a5563a", "#9ba39e", "#8b8f8a", "#b06a42", "#7f8884")):
        xa = -2.0 + i * .67
        dz = R.uniform(0, .04)
        welle((xa, y0 - .25, h - .02 + dz), (xa + .7, y0 - .25, h - .02 + dz), (xa + .7, y1 + .12, h + .55), (xa, y1 + .12, h + .55), M(c, "putz", rauh=.6), .14, .028)
    n0 = gruppe()    # Plane auf dem Dach
    ev, fl, nn = [], [], 12
    for i in range(nn + 1):
        for j in range(nn + 1):
            ev.append(((i / nn - .5) * 1.25, (j / nn - .5) * 1.05, .05 + .03 * math.sin(i * 1.1) * math.sin(j * 1.3)))
    fl = [(i * 13 + j, i * 13 + 13 + j, i * 13 + 14 + j, i * 13 + 1 + j) for i in range(nn) for j in range(nn)]
    flaechen(ev, fl, M("#2f74b8", rauh=.6))
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(sx * .5, sy * .4, .06, .24, .14, .1, M("#b0644a"), .015)
    setzen(n0, lage(.75, 1.6, h + .3, (.22, 0, .12)))
    reifen(-.9, 1.3, h + .22, .27, .09)
    reifen(-.84, 1.34, h + .38, .25, .09)
    rohr([(-1.5, 2.2, h + .3), (-1.5, 2.2, h + 1.05)], .06, M("#6b6068"), False)
    zyl(-1.5, 2.2, h + 1.02, .12, .1, M("#6b6068"), .02)
    antenne(1.5, 2.3, h + .4, .8)
    rohr([(.62, y0 - .02, 1.75), (.62, y0 - .22, 1.85), (.62, y0 - .3, 1.72)], .018, M(DUNKEL))
    ball(.62, y0 - .3, 1.67, .06, M("#ffd98a", leucht=1.3))
    klimageraet(-.1, y0, 1.82, s=.75)
    reifen(-1.72, .2, 0, .26, .09)
    reifen(-1.7, .22, .17, .25, .09)
    tonne(1.62, .22, 0, .2, .56, "#8a4a32")
    holzkiste(1.15, .22, 0, .4, .34, .34)
    box(-.3, .2, 0, .34, .3, .03, M("#7a6a68"))
    gruenzeug(.5, 1.7, .4, 5)
    gruenzeug(-1.0, -.2, .42, 4)


@sprite(5, 4, glut=True)
def hotel():
    """Strandhotel: hoher Art-Deco-Turm in Rosa und Aqua, Balkone, Neonkanten, Markise."""
    f, aq = "#fbc9c6", "#58c2c4"
    y0, h = .7, 5.2
    koerper(-2.25, 2.25, y0, 3.3, h, f, aq)
    flachdach(-2.25, 2.25, y0, 3.3, h, f, WEISS, "#e6b59c")
    for x, s in ((-2.25, 1), (2.25, -1)):   # runde Ecken
        zyl(x + s * .22, y0 + .16, 0, .34, h + .2, M(f, "putz"), k=.02)
        for z in (1.62, 2.7, 3.78, 4.86):
            zyl(x + s * .22, y0 + .16, z, .38, .1, M(aq))
    for z in (1.62, 2.7, 3.78, 4.86):
        box(0, y0 - .02, z, 4.1, .14, .1, M(aq), .02)
    for z in (1.9, 2.98, 4.06):
        for s in (-1, 1):
            fenster(s * 1.38, y0, z - .05, .78, .78, WEISS, sims=False, vorhang="#fff0d2" if (s + z) % 2 > .95 else "#bfe8e6", licht=(s > 0 and z == 2.98))
            balkon(s * 1.38, y0, z - .13, 1.35, .42, WEISS, "#2f9fa3")
        topf((-1.85 if z == 1.9 else 1.85), y0 - .2, "blumen", .55, z=z - .13)
    d = M(aq, "putz")
    box(0, y0 + .05, 0, 1.15, .5, 5.75, d, .06)    # Mittelturm
    box(0, y0 + .0, 0, .75, .56, 6.15, M(WEISS, "putz"), .06)
    for z in (2.0, 2.65, 3.3, 3.95):
        zyl(0, y0 - .27, z - .02, .21, .08, M(aq), rot=(PI / 2, 0, 0), ecken=32)
        zyl(0, y0 - .3, z - .02, .16, .08, glas(True), rot=(PI / 2, 0, 0), ecken=32)
    for s in (-1, 1):
        neon([(s * .5, y0 - .22, 1.95), (s * .5, y0 - .22, 5.7)], "#ff5fa8", .026)
    zyl(0, y0 - .24, 4.95, .46, .08, M("#1f4f6a"), rot=(PI / 2, 0, 0), ecken=40)
    ring(0, y0 - .3, 4.99, .46, .03, gold())
    n0 = gruppe()      # Zeichen: Sonne über Wellen
    neon([(a, 0, b) for a, b in bogen(0, 0, .2, 0, PI, 12)], "#ffc23d", .028)
    for i in range(5):
        a = PI * (i + .5) / 5
        neon([(math.cos(a) * .27, 0, math.sin(a) * .27), (math.cos(a) * .36, 0, math.sin(a) * .36)], "#ffc23d", .022)
    for z in (-.1, -.22):
        neon([(-.3 + i * .05, 0, z + .03 * math.sin(i * 1.05)) for i in range(13)], "#40d8ff", .022)
    setzen(n0, lage(0, y0 - .34, 4.95))
    ball(0, y0, 6.25, .12, gold())
    drehkoerper([(1.0, 0), (1.0, .06)], M("#f0ddc8", "putz"), 0, .6, 0, 40)
    tuer(0, y0 - .28, .62, 1.3, aq, WEISS, 1, doppelt=True)
    markise(0, y0 - .28, 1.5, 1.9, .42, (aq, WEISS), .3, 9)
    for s in (-1, 1):
        fenster(s * 1.38, y0, .45, .95, .85, WEISS, sprossen=3, vorhang="#fff0d2")
        markise(s * 1.38, y0, 1.28, 1.15, .32, ("#ff8fa8", WEISS), .24, 6)
        topf(s * .85, .12, "palme", 1.15, WEISS)
        for i in range(4):
            strauch(s * (1.3 + i * .27), .42, .16, blueten=("#ff5d9a", "#ffffff"))
    sonnenschirm(-1.35, 1.5, h, .45, ("#ff8fa8", WEISS))
    sonnenschirm(1.45, 1.45, h, .45, (aq, WEISS))
    box(.2, 2.55, h, 1.9, .95, .14, M(WEISS), .04)      # Dachpool
    box(.2, 2.55, h + .1, 1.66, .72, .06, M("#4fd0ec", rauh=.1, ao=.2), .02)
    for i in range(3):
        rohr([(-.4 + i * .5 + k * .05, 2.4 + (i % 2) * .25 + .02 * math.sin(k * 1.4), h + .165) for k in range(7)], .012, M(WEISS))
    dachkasten(-1.65, 2.8, h, .85)
    wassertank(1.75, 2.85, h, .26, .4, WEISS)


@sprite(5, 4)
def schule():
    """Schule: Backstein und Creme, blaues Dach, Glockenturm mit Uhr, Fahne, bunte Fenster."""
    f, bl = "#f7e2b0", "#3f86c0"
    y0 = .8
    koerper(-2.3, 2.3, y0, 3.2, 2.35, f, "#b9553c", None, .7)
    for x in np.arange(-2.2, 2.25, .22):
        box(x, y0 - .04, .1, .2, .04, .58, M("#c9603f", streu=.12), .012)
    walmdach(-2.3, 2.3, y0, 3.2, 2.35, .85, bl, .2, holz=WEISS)
    farben = ("#e8493f", "#ffc23d", "#4fae6a", "#e87fb0")
    for i, x in enumerate((-1.95, -1.3, 1.3, 1.95)):
        fenster(x, y0, .82, .5, 1.05, WEISS, sprossen=2)
        c = M(farben[i])    # Bastelbilder an den Scheiben
        if i % 2:
            stern(x + .1, y0 - .05, 1.12, .1, c, .02)
            zyl(x - .12, y0 - .045, 1.52, .07, .02, M(farben[(i + 1) % 4]), rot=(PI / 2, 0, 0))
        else:
            herz(x - .11, y0 - .05, 1.12, .09, c, .02)
            stern(x + .12, y0 - .05, 1.55, .08, M(farben[(i + 1) % 4]), .02)
    koerper(-.8, .8, .45, 2.2, 2.75, "#cf6a45", "#8a4632", WEISS)
    backstein(-.78, .78, .44, .25, 2.7, "#cf6a45", .13, .27, [(-.52, .52, 0, 1.95), (-.4, .4, 1.95, 2.75)])
    tuer(0, .43, .9, 1.4, "#ffc23d", WEISS, 2, doppelt=True)
    platte(bogen(0, 1.72, .5, PI, 0), .37, .1, M(WEISS))
    platte(bogen(0, 1.76, .38, PI, 0), .35, .06, glas(True))
    giebeldach(-.8, .8, .45, 2.4, 2.75, .6, bl, .14, M("#cf6a45", "putz"), WEISS)
    # Turm
    box(0, 1.35, 2.7, .95, .85, 1.35, M(f, "putz"), .03)
    uhr(0, .9, 3.62, .27, WEISS)
    box(0, 1.35, 4.02, 1.12, 1.0, .1, M(WEISS))
    for s in (-1, 1):
        for y in (.98, 1.72):
            box(s * .4, y, 4.1, .11, .11, .55, M(WEISS))
    drehkoerper([(.24, 0), (.2, .06), (.15, .28), (.05, .36)], gold(), 0, 1.3, 4.2, 20)
    z = 4.62
    box(0, 1.35, z, 1.1, 1.0, .08, M(WEISS))
    e = [(-.6, .8, z + .06), (.6, .8, z + .06), (.6, 1.9, z + .06), (-.6, 1.9, z + .06)]
    sp = (0, 1.35, z + .8)
    for a, b in ((2, 3), (1, 2), (3, 0), (0, 1)):
        ziegelfeld(e[a], e[b], sp, sp, bl, .16, .22)
    for q in e:
        firstziegel(q, sp, bl, .06)
    ball(0, 1.35, z + .85, .07, gold())
    fahne(1.15, .5, 0, 3.0, ("#4fae6a", WEISS, "#ffc23d"), .65)
    zyl(1.15, .5, 0, .1, .1, M("#b9aca4"))
    for i, c in enumerate(farben):  # Buntstiftzaun
        for s in (-1, 1):
            x = s * (1.45 + i * .24)
            zyl(x, .18, 0, .055, .42, M(c), ecken=12)
            zyl(x, .18, .42, .055, .1, M("#f3d3a0"), .012, ecken=12, k=0)
            zyl(x, .18, .49, .02, .035, M(c), .004, ecken=12, k=0)
    for s in (-1, 1):
        box(s * 1.8, .19, .16, .85, .03, .06, M(WEISS), .01)
        for i in range(3):
            strauch(s * (1.55 + i * .3), .58, .15, blueten=("#ffd23f", "#ff5d73"))


@sprite(5, 4)
def bankhaus():
    """Bankhaus: heller Stein und Kupfergrün, Tresorrad als Zeichen, Pilaster, Münzen."""
    f, gr = "#ece0c6", "#2f7a68"
    y0, h = .75, 3.3
    koerper(-2.25, 2.25, y0, 3.3, h, f, "#8f8478", None, .4)
    flachdach(-2.25, 2.25, y0, 3.3, h, f, gr, "#c2b49a", .3)
    box(0, y0 - .08, h - .32, 4.7, .3, .16, M(gr), .03)
    for i in range(17):
        box(-2.16 + i * .27, y0 - .12, h - .46, .12, .2, .14, M(f), .015)
    for x in (-2.02, -.98, .98, 2.02):      # Pilaster
        box(x, y0 - .06, .4, .3, .16, h - .85, M("#f7eedb", "putz"), .03)
        for k in (-1, 0, 1):
            box(x + k * .08, y0 - .145, .55, .03, .02, h - 1.2, M("#cdbf9f"), .006)
        box(x, y0 - .09, .38, .4, .24, .16, M("#f7eedb"), .02)
        box(x, y0 - .09, h - .58, .4, .24, .16, gold(), .02)
    for x in (-1.5, 1.5):
        fenster(x, y0, .75, .46, .85, GOLD, gitter=True, sims=True)
        fenster(x, y0, 2.0, .46, .6, GOLD, sims=True)
    box(0, y0 - .02, .3, 1.5, .24, 1.9, M("#5f8f7f", "putz"), .04)
    tuer(0, y0 - .14, .95, 1.4, gr, GOLD, 3, doppelt=True)
    n0 = gruppe()   # Tresorrad
    st = M("#c3ccd0", metall=.45, rauh=.32)
    zyl(0, .02, -.1, .72, .2, gold(), rot=(PI / 2, 0, 0), ecken=48)
    zyl(0, -.07, -.1, .62, .2, st, rot=(PI / 2, 0, 0), ecken=48)
    for i in range(12):
        a = i * PI / 6
        ball(math.cos(a) * .53, -.18, math.sin(a) * .53, .04, M("#8a959c", metall=.4, rauh=.3))
    zyl(0, -.16, -.05, .4, .1, M("#93a1a8", metall=.4, rauh=.35), rot=(PI / 2, 0, 0), ecken=40)
    ring(0, -.3, 0, .27, .035, gold())
    for i in range(3):
        a = i * PI / 3 + .3
        rohr([(math.cos(a) * .36, -.3, math.sin(a) * .36), (-math.cos(a) * .36, -.3, -math.sin(a) * .36)], .03, gold(), False)
    ball(0, -.32, 0, .09, gold())
    setzen(n0, lage(0, y0 - .2, 2.92))
    for x, k in ((-1.5, 4), (-1.12, 6), (1.12, 6), (1.5, 4)):       # Münzstapel auf der Brüstung
        for i in range(k):
            zyl(x + R.uniform(-.015, .015), y0 + .1, h + .25 + i * .075, .17, .07, gold(), k=.015)
    for s in (-1, 1):
        rohr([(s * .95, .05, 0), (s * .95, .05, 1.0)], .035, M("#2f3f3a"), False)
        ball(s * .95, .05, 1.08, .11, M("#fff0c0", leucht=1.0))
        topf(s * 1.5, .25, "kugel", 1.2, gr)
        strauch(s * 2.05, .35, .2, TIEF)
    box(0, 2.35, h, 2.2, 1.1, .3, M("#c9bda4", "putz"), .03)
    for i in range(4):
        box(-.78 + i * .52, 2.35, h + .28, .46, .92, .06, M("#6fc3d8", rauh=.15, ao=.2), .015)
    dachkasten(1.75, 2.6, h, .85)
    dachkasten(-1.75, 2.6, h, .85)
    fahne(-1.9, 1.5, h, 1.2, (gr, GOLD), .6)


@sprite(4, 2)
def mautstelle():
    """Mautstelle: Dach über zwei Spuren, Kassenhäuschen, gestreifte Schranken, Ampelscheiben."""
    for x in (-1.75, 0, 1.75):
        box(x, .95, 0, .5, 1.7, .14, M("#c9c2ba", "putz"), .05)
        for i in range(3):
            box(x, .1, .02 + i * .04, .42 - i * .01, .02, .04, M(("#ffcf3a", DUNKEL)[i % 2]), .003)
    box(0, .95, .14, .46, .8, .5, M("#e8743d", "putz"), .03)
    box(0, .95, .62, .4, .72, .62, glas(True), .02)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(sx * .2, .95 + sy * .36, .6, .06, .06, .7, M(WEISS))
    box(0, .95, 1.24, .56, .92, .1, M(WEISS))
    for x in (-1.75, 1.75):
        zyl(x, .95, .1, .09, 2.1, M(WEISS))
        tonne(x, .3, .14, .15, .42, "#ffcf3a")
        for z in (.26, .42):
            zyl(x, .3, z, .155, .07, M(DUNKEL))
    zyl(0, 1.1, 1.3, .09, .9, M(WEISS))
    box(0, 1.0, 2.15, 4.0, 1.5, .26, M("#e8743d"), .06)
    box(0, 1.0, 2.38, 3.8, 1.3, .06, M(CREME), .02)
    for i in range(3):
        box(-1.2 + i * 1.2, 1.05, 2.42, .8, .8, .05, M("#6fb7cf", rauh=.2), .02)
    for x, c, art in ((-.88, "#38c86a", 0), (.88, "#e8352f", 1)):
        box(x, .22, 2.08, .46, .08, .4, M("#2f2a35"), .04)
        if art:
            for w in (.785, -.785):
                box(x, .165, 2.25, .32, .03, .06, M(c, leucht=1.1), .01, (0, w, 0))
        else:
            platte([(-.05, .14), (.05, .14), (.05, 0), (.14, 0), (0, -.15), (-.14, 0), (-.05, 0)], .15, .03, M(c, leucht=1.1), 0, x, 2.29)
    for x0, w in ((-.32, -.0), (.32, .85)):
        s = -1 if x0 < 0 else 1
        box(x0 * .9, .35, .1, .16, .16, .55, M("#ffcf3a"), .03)
        n0 = gruppe()
        for i in range(7):
            box(s * (.1 + i * .17), 0, 0, .17, .05, .08, M("#e23f37" if i % 2 == 0 else WEISS), .006)
        setzen(n0, lage(x0 * .9, .25, .55, (0, -s * w, 0)))


@sprite(4, 3, glut=True)
def radio():
    """Radiosender: 50er-Jahre-Bau mit Mikrofon, hohem Sendemast und roter Sendelampe."""
    f, tk = "#f6e0b8", "#2f9c95"
    y0, h = .55, 2.5
    koerper(-1.8, 1.8, y0, 2.65, h, f, "#a84a34")
    zyl(-1.15, y0 + .55, 0, .68, h + .5, M(tk, "putz"), k=.05, ecken=40)     # runder Eckturm
    flachdach(-.6, 1.8, y0, 2.65, h, f, "#e4573d", "#cf9a72")
    box(-1.3, 2.1, h - .02, 1.0, 1.1, .2, M("#cf9a72", "putz"))
    for z in (.95, 1.5, 2.05, 2.75):
        zyl(-1.15, y0 + .55, z, .71, .07, M(WEISS), ecken=40)
    zyl(-1.15, y0 + .55, h + .48, .76, .1, M("#e4573d"), ecken=40)
    for a in (-.75, -.25, .25, .75):
        n0 = gruppe()
        box(0, -.69, 1.62, .24, .04, .38, glas(True), .01)
        setzen(n0, lage(-1.15, y0 + .55, 0, (0, 0, a)))
        n0 = gruppe()
        box(0, -.69, 1.06, .24, .04, .4, M("#ffd27a", leucht=.95), .01)
        setzen(n0, lage(-1.15, y0 + .55, 0, (0, 0, a)))
    # Mikrofon auf dem Turm
    n0 = gruppe()
    si = M("#d5dde0", metall=.45, rauh=.3)
    ball(0, 0, .72, .3, si, (.85, .7, 1.15))
    for z in (.5, .62, .74, .86, .98):
        q = math.sqrt(max(0, 1 - ((z - .72) / .345) ** 2))
        ring(0, 0, z, .27 * q + .005, .018, M("#5a6b78"), "z")
    box(0, -.02, .7, .56, .08, .07, gold(), .02)
    rohr([(-.33, 0, .75), (-.33, 0, .45), (0, 0, .3), (.33, 0, .45), (.33, 0, .75)], .035, gold())
    zyl(0, 0, 0, .05, .32, gold())
    zyl(0, 0, 0, .22, .06, gold())
    setzen(n0, lage(-1.15, y0 + .45, h + .56) @ Matrix.Scale(1.15, 4))
    tuer(-.08, y0, .66, 1.4, "#e4573d", WEISS, 1)
    schaufenster(1.05, y0, .65, 1.15, .75, WEISS, 2)
    box(.55, y0 - .22, 1.6, 2.1, .5, .1, M(tk), .04)
    neon([(-.5, y0 - .48, 1.65), (1.6, y0 - .48, 1.65)], "#ff5fa8", .02)
    n0 = gruppe()       # Sendelampe "auf Sendung" als Funkwellen
    box(0, 0, -.2, .95, .16, .4, M("#5a1c22"), .06)
    box(0, -.05, -.14, .8, .12, .28, M("#ff3b30", leucht=1.0), .05)
    ball(0, -.13, 0, .045, M(WEISS, leucht=1.2))
    for s in (-1, 1):
        for r in (.13, .23):
            neon([(s * r * math.cos(a), -.13, r * math.sin(a) * .5) for a in np.linspace(-.9, .9, 7)], "#fff6f0", .014)
    setzen(n0, lage(1.0, y0 - .06, 2.08))
    fenster(.2, y0, 1.88, .4, .34, WEISS, sims=False)
    gittermast(1.15, 1.95, h, 3.3, .32, "#e4573d", 8)
    for z, r in ((2.6, .28), (2.95, .2)):
        ring(1.15, 1.95, h + z, r, .02, M(WEISS), "z")
    for x, y in ((.0, 2.5), (1.75, 2.55), (1.7, .75)):
        rohr([(1.15, 1.95, h + 2.3), (x, y, h + .1)], .008, M("#5a5560"), False)
    schuessel(.35, 1.4, h, .32)
    dachkasten(.2, 2.25, h, .7)
    topf(-1.75, .2, "agave", .8)
    topf(1.7, .2, "kugel", .9, tk)
    for i in range(3):
        strauch(.75 + i * .28, .35, .14, blueten=("#ff5d73", "#ffd23f"))


@sprite(3, 2)
def piratensender():
    """Schwarzsender: schiefer Schuppen mit Antennenwald, Kabeln und Lautsprecher."""
    brett_wand(-1.15, .95, .5, .04, 1.42, ("#8a6a52", "#7a5c48", "#9b7a5c", "#6f7a78"), .16)
    box(-.1, 1.15, 0, 2.05, 1.25, 1.45, M("#6f5646", "putz"))
    tuer(-.62, .47, .56, 1.2, "#5a7a72", "#4a3a34", 0, glasteil=False, z=.03)
    box(.35, .47, .68, .62, .05, .45, M("#ffb03a", leucht=.9), .01)
    for z, w in ((.72, .1), (1.0, -.12)):
        box(.35, .42, z, .85, .04, .11, M("#a5764a", "holz", streu=.15), .01, (0, w, 0))
    for i, c in enumerate(("#a5563a", "#8b8f8a", "#5f8f9c", "#b06a42")):
        xa = -1.35 + i * .62
        welle((xa, .22, 1.52 + (i % 2) * .04), (xa + .66, .22, 1.52), (xa + .66, 1.92, 1.95), (xa, 1.92, 1.95 + (i % 2) * .03), M(c, "putz", rauh=.6), .13, .028)
    antenne(-.95, 1.5, 1.8, 1.35)
    n0 = gruppe()
    antenne(0, 0, 0, 1.1)
    setzen(n0, lage(-.35, 1.65, 1.85, (0, .15, .3)))
    schuessel(.05, 1.0, 1.72, .33)
    schuessel(.7, 1.45, 1.82, .24)
    gittermast(.45, 1.7, 1.85, 1.9, .16, "#8a8f94", 6)
    s = M("#5a5560", metall=.3)
    n0 = gruppe()   # Trichterlautsprecher
    drehkoerper([(.05, 0), (.07, .12), (.13, .24), (.24, .34), (.22, .34), (.06, .14)], M("#c9c2b4"), ecken=20, rot=(PI / 2, 0, 0))
    setzen(n0, lage(-1.05, .5, 1.95))
    rohr([(-1.05, .6, 1.5), (-1.05, .6, 1.95)], .03, s, False)
    kab = M("#2f2a33")
    for p in (((-.95, 1.5, 2.9), (-.2, 1.3, 2.35), (.45, 1.7, 3.3)), ((.45, 1.7, 2.6), (.9, .9, 1.95), (.98, .46, 1.3), (1.0, .4, .3), (1.2, .3, .05)),
              ((.05, 1.0, 1.95), (-.3, .6, 1.6), (-.25, .4, 1.4), (-.22, .42, .2)), ((-1.05, .6, 1.7), (-.7, .7, 1.72), (.05, 1.0, 1.85))):
        rohr(p, .018, kab)
    box(1.22, .4, 0, .42, .4, .1, M("#3d3540"))       # Generator
    box(1.22, .4, .1, .38, .36, .28, M("#e0a63a"), .04)
    zyl(1.32, .4, .38, .04, .14, M("#3d3540"))
    reifen(-1.32, .3, 0, .2, .07)
    for i in range(2):
        box(.3 + i * .32, .3, 0, .28, .22, .3, M("#4a4450"), .02)
        zyl(.3 + i * .32, .19, .08, .09, .03, M("#8a8690"), rot=(PI / 2, 0, 0))
    gruenzeug(-1.1, 1.1, .35, 7)



def erdboden(b, t, farbe="#c4935c", y=None, h=.06, n=40, welligkeit=.06):
    """Unregelmäßige Erdfläche mit weichem Rand."""
    y = t / 2 if y is None else y
    p = []
    for i in range(n):
        a = 2 * PI * i / n
        q = 1 / max(abs(math.cos(a)), abs(math.sin(a))) ** .82 * (1 + math.sin(i * 2.3) * welligkeit * .5 + R.uniform(-welligkeit, 0))
        p.append((math.cos(a) * b / 2 * min(q, 1.32), y + math.sin(a) * t / 2 * min(q, 1.32)))
    m = M(farbe, "putz")
    return flaechen([(a, c, 0) for a, c in p] + [(a * .985, y + (c - y) * .98, h) for a, c in p],
                    [tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m)


def steinchen(x0, x1, y0, y1, n, z=.05, farben=("#a8988a", "#8f8078", "#c4b4a0")):
    for _ in range(n):
        r = R.uniform(.02, .06)
        ball(R.uniform(x0, x1), R.uniform(y0, y1), z, r, M(R.choice(farben)), (1.2, 1, .7), (0, 0, R.uniform(0, 3)))


@sprite(5, 3)
def spielplatz():
    """Spielplatz: Turm mit Rutsche, Schaukel, Sandkasten, Wippe, Bäumchen."""
    erdboden(4.8, 2.8, "#e8c98a")
    ro, ge, bl, gr = "#e8493f", "#ffc83a", "#3f8fd0", "#4fae6a"
    h = M("#c98a4b", "holz", streu=.06)
    tx, ty = -1.45, 1.95     # Turm
    for sx in (-1, 1):
        for sy in (-1, 1):
            zyl(tx + sx * .42, ty + sy * .42, 0, .055, 2.0, M(bl), ecken=14)
    box(tx, ty, 1.05, .95, .95, .08, h)
    for i in range(5):
        box(tx - .36 + i * .18, ty - .43, 1.13, .12, .04, .32, M((ro, ge, gr, bl, ro)[i]), .015)
        box(tx - .43, ty - .3 + i * .15, 1.13, .04, .1, .32, M((ge, gr, bl, ro, ge)[i]), .015)
    e = [(tx - .6, ty - .6, 2.0), (tx + .6, ty - .6, 2.0), (tx + .6, ty + .6, 2.0), (tx - .6, ty + .6, 2.0)]
    sp = (tx, ty, 2.6)
    for i, c in enumerate((ro, "#ff8a4a", ro, "#ff8a4a")):
        flaechen([e[i], e[(i + 1) % 4], sp], [(0, 1, 2)], M(c))
        rohr([e[i], e[(i + 1) % 4]], .035, M(ge), False)
    ball(*sp, .09, M(ge))
    pr = [(tx + .5 + t * 1.55, 1.13 - 1.02 * (t * t * (3 - 2 * t)) + .02) for t in [i / 14 for i in range(15)]]   # Rutsche
    ev = [(x, ty + a, z + b) for x, z in pr for a, b in ((-.24, .13), (-.21, .0), (.21, .0), (.24, .13))]
    flaechen(ev, [(i * 4 + k, i * 4 + 4 + k, i * 4 + 5 + k, i * 4 + 1 + k) for i in range(14) for k in range(3)], M(ge, rauh=.35))
    for s in (-1, 1):
        rohr([(x, ty + s * .24, z + .14) for x, z in pr], .035, M(ro), False)
    zyl(tx + 1.3, ty, 0, .04, .5, M(bl))
    for i in range(5):      # Leiter vorn
        rohr([(tx - .16, ty - .5 - .06 * (5 - i), .15 + i * .2), (tx + .2, ty - .5 - .06 * (5 - i), .15 + i * .2)], .025, M(ge), False)
    for s in (-.18, .22):
        rohr([(tx + s, ty - .85, 0), (tx + s, ty - .47, 1.15)], .03, M(ro), False)
    sx0, sx1, sy_ = .75, 2.15, 2.05     # Schaukel
    for x in (sx0, sx1):
        for s in (-1, 1):
            rohr([(x, sy_ + s * .42, 0), (x, sy_, 1.75)], .05, M(ro), False)
    rohr([(sx0 - .08, sy_, 1.75), (sx1 + .08, sy_, 1.75)], .055, M(bl), False)
    for x, dy in ((1.12, -.18), (1.75, .12)):
        for s in (-1, 1):
            rohr([(x + s * .15, sy_, 1.72), (x + s * .15, sy_ + dy, .48)], .012, M("#6b6670"), False)
        box(x, sy_ + dy, .44, .4, .18, .05, M(gr if x < 1.5 else ge), .02)
    sx, sy, sr = 1.45, .72, .62     # Sandkasten
    zyl(sx, sy, .02, sr, .12, M("#f7dfa0", "putz"), ecken=6)
    for i in range(6):
        a, b = i * PI / 3, (i + 1) * PI / 3
        rohr([(sx + math.cos(a) * sr, sy + math.sin(a) * sr, .13), (sx + math.cos(b) * sr, sy + math.sin(b) * sr, .13)], .075, M((ro, ge, bl)[i % 3]), False)
    drehkoerper([(.2, 0), (.12, .12), (.04, .17)], M("#f2d48f", "putz"), sx - .15, sy + .1, .13, 16)
    drehkoerper([(.07, 0), (.1, .16), (.085, .16), (.06, .03)], M(bl), sx + .22, sy + .02, .14, 16)
    rohr([(sx + .13, sy + .02, .3), (sx + .22, sy, .4), (sx + .31, sy + .02, .3)], .01, M(WEISS))
    rohr([(sx - .05, sy - .25, .17), (sx + .18, sy - .2, .17)], .018, M(ro), False)
    box(sx - .1, sy - .26, .145, .12, .1, .03, M(ro), .01)
    n0 = gruppe()       # Wippe
    box(0, 0, 0, 1.5, .17, .06, M(gr), .025)
    for s in (-1, 1):
        box(s * .62, 0, .06, .22, .22, .04, M(ge), .02)
        rohr([(s * .46, -.09, .05), (s * .46, -.09, .22), (s * .46, .09, .22), (s * .46, .09, .05)], .018, M(ro), False)
    setzen(n0, lage(-.45, .62, .33, (0, .22, 0)))
    platte([(-.18, 0), (.18, 0), (.05, .34), (-.05, .34)], .5, .24, M(bl), .02, -.45)
    fx = -1.85      # Federtier
    rohr([(fx + .07 * math.cos(k * .9), .6 + .07 * math.sin(k * .9), .05 + k * .012) for k in range(24)], .016, M("#6b6670"))
    ball(fx, .6, .48, .2, M(ge), (1.35, .75, .85))
    ball(fx + .27, .6, .68, .13, M(ge))
    ball(fx + .31, .48, .72, .025, M(DUNKEL))
    platte([(0, 0), (.12, .03), (.0, .09)], .57, .07, M("#ff8a2d"), .01, fx + .37, .62)
    box(fx - .05, .6, .62, .24, .2, .05, M(ro), .02)
    for x, y in ((-2.25, 2.6), (2.35, 2.65)):
        zyl(x, y, 0, .06, .6, M("#8a5a34", "holz"))
        laub([(x, y, .95, .3), (x - .2, y, .8, .2), (x + .2, y, .82, .2), (x, y, 1.2, .2)], GRUEN, .11)
    strauch(-2.3, .25, .17, blueten=("#ff5d73", "#ffd23f"))
    strauch(2.3, .2, .17, blueten=("#ff5d73", "#ffffff"))
    gruenzeug(-2.0, 2.2, .12, 10)
    gruenzeug(-1.0, .4, 2.7, 5)


@sprite(5, 4)
def baustelle():
    """Baustelle: halbhohe Backsteinmauern, Gerüst, Mischer, Sand, Bretter."""
    erdboden(4.85, 3.8, "#bf8f5c")
    box(-.1, 2.35, .03, 3.9, 2.3, .16, M("#b9b2aa", "putz"), .03)
    st = M("#d0673f", streu=.13)
    fug = M("#cdb9a4", "putz")

    def mauer(xa, ya, xb, yb, hoehe):
        l = math.hypot(xb - xa, yb - ya)
        w = math.atan2(yb - ya, xb - xa)
        n0 = gruppe()
        box(l / 2, .0, 0, l, .15, max(.1, min(hoehe(0), hoehe(1)) - .02), fug, .01)
        n = max(1, round(l / .27))
        for r_ in range(20):
            z = r_ * .12
            for i in range(n + (r_ % 2)):
                xm = (i + .5 - (.5 if r_ % 2 else 0)) * l / n
                a, b = max(0, xm - l / n / 2), min(l, xm + l / n / 2)
                if b - a > .05 and z + .06 < hoehe((a + b) / 2 / l):
                    box((a + b) / 2, 0, z, b - a - .02, .22, .105, st, .015)
        setzen(n0, lage(xa, ya, .19, (0, 0, w)))
    mauer(-1.95, 3.35, 1.75, 3.35, lambda t: 1.9 - .7 * abs(t - .3))
    mauer(-1.95, 3.3, -1.95, 1.3, lambda t: 1.75 - .6 * t)
    mauer(1.75, 1.3, 1.75, 3.3, lambda t: .75 + .6 * t)
    mauer(-1.95, 1.3, -1.1, 1.3, lambda t: 1.15 - .35 * t)
    mauer(-.35, 1.3, .55, 1.3, lambda t: .8 if t < .7 else .55)
    mauer(1.2, 1.3, 1.75, 1.3, lambda t: .55 + .2 * t)
    mauer(-.1, 1.4, -.1, 3.3, lambda t: .7 + .5 * t)
    h = M("#d6a25c", "holz", streu=.08)
    for x in (.35, .8, 1.25):       # Stützen und Deckenbalken
        rohr([(x, 2.3, .2), (x, 2.3, 1.75)], .035, M("#e8493f"), False)
        box(x, 2.6, 1.75, .12, 1.7, .14, h, .015)
    for i in range(5):
        box(.8, 3.2 - i * .19, 1.89, 1.3, .17, .05, h, .012)
    e = M("#8fa4b0", metall=.4, rauh=.4)    # Gerüst
    for x in (-2.05, -1.05, -.05):
        for y in (.72, 1.12):
            rohr([(x, y, .03), (x, y, 2.45)], .03, e, False)
        for z in (1.2, 2.05):
            rohr([(x, .66, z), (x, 1.18, z)], .025, e, False)
    for z in (1.2, 2.05):
        for i in range(3):
            box(-1.05, .78 + i * .14, z + .03, 2.2, .13, .045, h, .01)
        rohr([(-2.05, .72, z + .38), (-.05, .72, z + .38)], .024, e, False)
    for p, q in (((-2.05, .7, .1), (-1.05, .7, 1.2)), ((-.05, .7, 1.2), (-1.05, .7, 2.05)), ((-1.05, .7, .1), (-.05, .7, 1.2))):
        rohr([p, q], .02, e, False)
    for s in (-.12, .12):
        rohr([(-.32 + s, .45, .05), (-.32 + s, .7, 1.3)], .025, M("#ffc23d"), False)
    for i in range(6):
        rohr([(-.44, .47 + i * .04, .18 + i * .19), (-.2, .47 + i * .04, .18 + i * .19)], .018, M("#ffc23d"), False)
    zyl(-1.6, .92, 2.1, .11, .18, M("#3f8fd0"), .13)
    for i in range(3):
        box(-.75 + i * .02, .92, 2.1 + i * .1, .24, .13, .09, st, .012)
    n0 = gruppe()       # Betonmischer
    drehkoerper([(.1, 0), (.26, .1), (.34, .3), (.32, .48), (.2, .68), (.22, .72), (.18, .72), (.15, .6)], M("#ff9a2d", rauh=.45), ecken=28)
    ring(0, 0, .38, .345, .025, M("#3d3540"), "z")
    zyl(0, 0, .6, .15, .05, M("#8d8a86"))
    setzen(n0, lage(1.35, .58, .5, (.55, .75, 0)))
    for s in (-1, 1):
        rohr([(1.4 + s * .32, .75, .1), (1.4, .7, .62)], .03, M("#3d3540"), False)
        reifen(1.4 + s * .35, .55, .03, .14, .05, True)
    box(1.05, .8, .25, .3, .28, .3, M("#3f6f9c"), .04)
    drehkoerper([(.52, 0), (.42, .12), (.2, .33), (.04, .42)], M("#ecca86", "putz"), .5, .45, .03, 24)
    rohr([(.6, .35, .3), (.9, .15, .95)], .022, h, False)
    platte([(-.09, 0), (.09, 0), (.08, -.2), (0, -.27), (-.08, -.2)], .4, .02, M("#8d9aa4", metall=.3), .005, .58, .32)
    for i in range(4):      # Bretterstapel
        for j in range(3 - i // 2):
            box(-1.35, .2 + j * .14, .05 + i * .06, 1.35, .13, .055, h, .01, (0, 0, .03 * (i - 1)))
    for i in range(3):
        sack(2.05, .95 + i * .02, .04 + i * .15, 1.05, "#d9d3c4")
    for r_ in range(3):
        for i in range(4 - r_):
            box(2.02 - .24 + i * .16 + r_ * .08, 1.75, .05 + r_ * .1, .15, .3, .09, st, .012)
    for x in (-2.2, 2.2):   # Hütchen
        huetchen(x, .22)
    steinchen(-2.2, 2.2, .1, .6, 14)
    gruenzeug(-2.3, 2.3, .12, 5)


def huetchen(x, y, s=1.0):
    zyl(x, y, .0, .15 * s, .03, M("#ff7a2d"))
    zyl(x, y, .03, .1 * s, .34 * s, M("#ff7a2d"), .025 * s)
    zyl(x, y, .03 + .11 * s, .083 * s, .09 * s, M(WEISS), .062 * s, k=0)


@sprite(5, 4)
def bauplatz():
    """Leerer Bauplatz: Erde, niedriger Zaun, Schild mit Haus und Münze."""
    erdboden(4.8, 3.8, "#cf9c62")
    m = M("#b9834f", "putz")
    for _ in range(9):
        ball(R.uniform(-1.8, 1.8), R.uniform(.8, 3.2), .04, R.uniform(.2, .42), m, (1.5, 1, .16))
    for i in range(2):      # Reifenspuren
        for k in range(16):
            box(-.6 + i * .5 + math.sin(k * .3) * .1, .45 + k * .15, .055, .17, .05, .012, M("#a8743f"), .004, (0, 0, .15 * (-1) ** k))
    steinchen(-2.1, 2.1, .4, 3.4, 34, .07)
    h = M("#f3e4c4", "holz", streu=.06)

    def zaunstueck(xa, ya, xb, yb):
        n = max(1, round(math.hypot(xb - xa, yb - ya) / .62))
        for i in range(n + 1):
            box(xa + (xb - xa) * i / n, ya + (yb - ya) * i / n, 0, .1, .1, .52 + R.uniform(-.03, .03), h, .02, (0, R.uniform(-.05, .05), 0))
        for z in (.2, .38):
            rohr([(xa, ya, z), ((xa + xb) / 2, (ya + yb) / 2, z - .02), (xb, yb, z)], .03, h)
    zaunstueck(-2.3, .2, -.65, .2)
    zaunstueck(.65, .2, 2.3, .2)
    zaunstueck(-2.3, 3.7, 2.3, 3.7)
    zaunstueck(-2.3, .2, -2.3, 3.7)
    zaunstueck(2.3, .2, 2.3, 3.7)
    for s in (-1, 1):       # Schild
        box(s * .5, 1.5, 0, .1, .1, 1.7, M("#94582f", "holz"), .02)
    schildtafel(0, 1.42, 1.3, 1.5, 1.0, "#3a9a6a", WEISS)
    n0 = gruppe()
    platte([(-.24, -.26), (.24, -.26), (.24, .06), (.36, .06), (0, .38), (-.36, .06), (-.24, .06)], 0, .05, M(WEISS), .01)
    box(.0, -.02, -.26, .13, .05, .22, M("#3a9a6a"), .005)
    setzen(n0, lage(-.28, 1.31, 1.28))
    zyl(.42, 1.31, 1.18, .2, .05, gold(), rot=(PI / 2, 0, 0))
    stern(.42, 1.29, 1.2, .1, M("#fff0b8"), .03)
    for x, y in ((-1.7, .6), (1.6, .8), (-1.4, 2.9), (1.3, 3.1), (-2.0, 2.0), (2.0, 2.3), (.9, .5)):
        for k in range(3):
            gras(x + k * .1, y + k * .05, 8, .2, .05)
    strauch(1.85, 3.2, .22, z=.02)
    strauch(-1.95, 3.25, .18, z=.02, blueten=("#ffd23f",))
    stein(-1.2, 1.4, .2, "#a39a94", (1.3, 1, .8), 1)
    stein(-.95, 1.3, .12, "#b9afa6", (1.2, 1, .8), 2)
    stein(1.4, 2.0, .16, "#a39a94", (1.2, 1, .8), 3)


def windsack(x, y, h, s=1):
    rohr([(x, y, 0), (x, y, h)], .035, M(WEISS), False)
    for i in range(5):
        t = i * .17
        zyl(x + s * (.16 + t), y, h - .25 - t * .25 - .08, .145 - i * .012, .17, M("#f2703a" if i % 2 == 0 else WEISS), .13 - i * .012,
            rot=(0, s * (PI / 2 + .25), 0), k=.005)


@sprite(14, 5)
def landebahn():
    """Private Landebahn: Piste mit Lichtern, Windsack, Schuppen und Treibstoff."""
    erdboden(13.8, 4.8, "#a9b562", h=.03, n=90, welligkeit=.02)
    box(0, 1.65, .0, 13.2, 2.1, .07, M("#c9a878", "putz"), .03)
    box(0, 1.65, .02, 12.9, 1.8, .08, M("#6f7078", "putz"), .03)
    for i in range(24):      # Flicken im Belag
        box(R.uniform(-6, 6), 1.65 + R.uniform(-.65, .65), .088, R.uniform(.3, .9), R.uniform(.15, .4), .016,
            M(R.choice(["#64656d", "#7a7b82", "#6a6b74"]), "putz"), .005)
    w = M("#f7f3e6")
    for i in range(9):
        box(-4.4 + i * 1.1, 1.65, .09, .62, .1, .018, w, .004)
    for s in (-1, 1):
        for k in range(6):
            box(s * 5.75, .95 + k * .28, .09, .8, .14, .018, w, .004)
        box(s * 6.3, 1.65, .09, .1, 1.7, .018, w, .004)
        box(0, 1.65 + s * .86, .09, 12.7, .05, .018, w, .004)
        for i in range(13):
            x = -6.3 + i * 1.05
            zyl(x, 1.65 + s * 1.12, .02, .07, .12, M(DUNKEL), .05)
            ball(x, 1.65 + s * 1.12, .17, .065, M("#ffd45a" if 0 < i < 12 else "#4fe08a", leucht=1.3))
    x0, x1, y0, y1, h = -6.2, -4.1, 3.0, 4.5, 1.7       # Schuppen
    xm = (x0 + x1) / 2
    box(xm, (y0 + y1) / 2, 0, x1 - x0, y1 - y0, h, M("#4f9aa8", "putz"))
    brett_wand(x0, x1, y0 - .01, .05, h - .1, ("#e8743d", "#dc683a"), .17)
    box(xm, y0 - .05, .03, 1.2, .06, 1.4, M("#2a2630"))
    for s in (-1, 1):
        box(xm + s * .72, y0 - .08, .03, .55, .05, 1.38, M("#f3e4c4", "holz"), .02)
        box(xm + s * .72, y0 - .11, .6, .6, .03, .08, M("#c9a878"), .01, (0, s * .9, 0))
    holzkiste(xm - .2, y0 - .05, .04, .45, .2, .4)
    holzkiste(xm + .25, y0 - .05, .04, .35, .2, .3, "#b5763c")
    blechdach(x0 - .15, x1 + .15, y0 - .2, y1 + .1, h, .5, "#b9c9cf", .15, .028)
    antenne(x1 - .2, y1 - .3, h + .2, 1.0)
    n0 = gruppe()       # Tank
    zyl(0, 0, -.7, .42, 1.4, M("#f3efe4", rauh=.45), rot=(0, PI / 2, 0))
    for x in (-.45, .45):
        ring(x, 0, 0, .425, .02, M("#e8493f"), "x")
        box(x, 0, -.62, .12, .6, .3, M("#8d8a86"))
    setzen(n0, lage(-3.0, 3.7, .62))
    zyl(-3.0, 3.7, 1.02, .08, .1, M("#e8493f"))
    tonne(-1.9, 3.4, 0, .2, .56, "#e8493f")
    tonne(-1.55, 3.55, 0, .2, .56, "#3f8fb5")
    tonne(-1.75, 3.8, 0, .2, .56, "#e8493f")
    cx = .3     # Kontrollhäuschen
    box(cx, 3.85, 0, 1.0, .9, 1.5, M("#fbe6bd", "putz"))
    tuer(cx - .1, 3.4, .5, 1.1, "#2f6f7c", stufen=1)
    box(cx, 3.85, 1.5, 1.2, 1.1, .1, M("#e8743d"))
    box(cx, 3.85, 1.6, .95, .85, .5, glas(True), .02)
    for sx in (-1, 0, 1):
        box(cx + sx * .46, 3.42, 1.6, .06, .06, .5, M(WEISS))
    box(cx, 3.85, 2.1, 1.25, 1.15, .12, M("#e8743d"), .04)
    antenne(cx + .3, 4.0, 2.2, .7)
    windsack(2.2, 3.6, 2.3)
    for x, y in ((3.6, 4.0), (4.6, 4.2), (5.6, 3.8), (6.3, 4.3), (-6.6, 4.3), (1.6, 4.4), (-.9, 4.4)):
        strauch(x, y, R.uniform(.22, .34), R.choice((GRUEN, TIEF)))
    zyl(5.1, 3.9, 0, .09, 1.5, M("#9b7043", "holz"), .06)
    palmwedel(5.1, 3.9, 1.5, 1.0, 13)
    holzkiste(3.7, 3.35, 0, .45, .42, .4)
    holzkiste(4.15, 3.4, 0, .4, .4, .36, "#b5763c")
    for i in range(26):
        gras(R.uniform(-6.7, 6.7), R.choice((R.uniform(.12, .38), R.uniform(2.95, 3.3))), 7, .15, .03)


@sprite(2, 1)
def strassensperre():
    """Straßensperre: gestreifte Böcke mit Warnlampen und Hütchen."""
    for s in (-1, 1):
        for d in (-1, 1):
            rohr([(s * .62, .45 + d * .22, 0), (s * .62, .45, .78)], .035, M("#5a5560"), False)
    for z in (.32, .6):
        for i in range(9):
            platte([(-.1, 0), (.06, 0), (.1, .17), (-.06, .17)], .36, .06, M("#e8352f" if i % 2 == 0 else WEISS), .01, -.72 + i * .18, z)
    for s in (-1, 1):
        zyl(s * .62, .42, .8, .07, .06, M(DUNKEL))
        ball(s * .62, .42, .92, .08, M("#ffb02d", leucht=1.2))
        huetchen(s * .86, .15, .85)


# ================================================================ Natur


def stamm(x, y, h, r, farbe="#8f5c38", neig=0):
    """Knorriger Stamm mit Wurzeln."""
    m = M(farbe, "holz")
    rohr([(x, y, -.05), (x + neig * .3, y, h * .4), (x + neig, y, h)], [r * 1.25, r * .9, r * .7], m)
    for i in range(6):
        c, s = math.cos(i * PI / 3 + .3), math.sin(i * PI / 3 + .3)
        rohr([(x, y, r * 1.3), (x + c * r * 1.3, y + s * r, r * .5), (x + c * r * 2.4, y + s * r * 1.8, -.02)], [r * .7, r * .45, r * .12], m)


@sprite(2, 1)
def baum_a():
    """Großer Laubbaum mit geschichteter Krone."""
    stamm(0, .45, 1.3, .17)
    for a, b in ((-.5, 1.7), (.5, 1.75), (0, 1.9)):
        rohr([(0, .45, 1.0), (a * .5, .45, 1.4), (a, .45, b)], [.1, .08, .05], M("#8f5c38", "holz"))
    laub([(0, .55, 2.35, .62), (-.55, .5, 1.95, .5), (.56, .5, 1.98, .5), (0, .2, 1.8, .5), (-.3, .3, 2.55, .42), (.36, .35, 2.5, .42), (0, .5, 2.9, .4),
          (-.85, .55, 1.7, .32), (.86, .5, 1.72, .32), (-.45, .1, 1.62, .32), (.42, .1, 1.6, .33), (.05, .9, 2.2, .5)], GRUEN, .15, 270)
    gruenzeug(-.35, .35, .15, 5)


@sprite(2, 1)
def baum_b():
    """Flammenbaum: breite Schirmkrone mit roten Blüten."""
    stamm(0, .45, 1.2, .15, "#7d5a48", .1)
    for a, b in ((-.75, 1.75), (.8, 1.8), (.1, 1.9), (-.3, 1.9)):
        rohr([(.05, .45, .9), (a * .5, .45, 1.45), (a, .45, b)], [.09, .07, .04], M("#7d5a48", "holz"))
    k = [(0, .5, 2.2, .5), (-.62, .5, 2.02, .44), (.66, .5, 2.05, .44), (-.3, .15, 1.95, .4), (.34, .15, 1.93, .4), (-1.0, .5, 1.85, .28),
         (1.03, .5, 1.88, .28), (.05, .85, 2.15, .45), (-.33, .55, 2.42, .33), (.36, .5, 2.42, .33)]
    laub(k, ("#24603a", "#4a9440", "#8fbf45"), .13, 230)
    laub([(x, y - .03, z + .1, r * .93) for x, y, z, r in k], ("#c22a1f", "#ff5a2a", "#ffa23d"), .13, 150)
    for i in range(12):
        a = R.uniform(0, 2 * PI)
        ball(math.cos(a) * R.uniform(.3, .8), .35 + math.sin(a) * .3, .01, .035, M("#ff5a2a"), (1, 1, .3))


def palmenstamm(p, r0, r1, n=15):
    """Geringelter Stamm entlang der Punkte."""
    p = [Vector(q) for q in p]
    m = [M("#b98a58", "holz"), M("#a07247", "holz")]
    l = sum((p[k + 1] - p[k]).length for k in range(len(p) - 1)) / n
    for i in range(n):
        t = i / n
        q = t * (len(p) - 1)
        j = min(len(p) - 2, int(q))
        c = p[j].lerp(p[j + 1], q - j)
        d = (p[j + 1] - p[j]).normalized()
        r = r0 + (r1 - r0) * t
        o = zyl(0, 0, 0, r, l * 1.25, m[i % 2], r * 1.18, .012, ecken=16)
        o.matrix_world = Matrix.Translation(c + d * l / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()


def kurve(p0, p1, p2, n=9):
    p0, p1, p2 = map(Vector, (p0, p1, p2))
    return [p0 * (1 - t) ** 2 + p1 * 2 * t * (1 - t) + p2 * t * t for t in [i / (n - 1) for i in range(n)]]


@sprite(1, 1)
def palme_a():
    """Hohe Kokospalme, leicht geneigt."""
    p = kurve((0, .4, 0), (.05, .4, 1.3), (.42, .4, 2.7))
    palmenstamm(p, .13, .085, 17)
    x, y, z = p[-1]
    palmwedel(x, y, z + .05, 1.35, 16, fein=True)
    for i in range(5):
        a = i * 1.25 + .4
        ball(x + math.cos(a) * .14, y - .06 + math.sin(a) * .1, z - .06, .095, M("#9a6234" if i % 2 else "#7fae3f"))
    gruenzeug(-.3, .3, .25, 5)


@sprite(1, 1)
def palme_b():
    """Doppelpalme, eine kurz, eine länger."""
    p = kurve((.05, .5, 0), (-.05, .5, 1.0), (-.42, .5, 1.95))
    palmenstamm(p, .12, .08, 12)
    q = kurve((.12, .4, 0), (.35, .4, .5), (.62, .4, 1.15))
    palmenstamm(q, .11, .08, 8)
    palmwedel(*(p[-1] + Vector((0, 0, .04))), 1.15, 14, fein=True)
    palmwedel(*(q[-1] + Vector((0, 0, .04))), .85, 12, farben=("#26774a", "#4fae4a", "#b9dc5a"), fein=True)
    for i in range(4):
        ball(p[-1].x + math.cos(i * 1.5 + .4) * .12, .45, p[-1].z - .06, .085, M("#ffb03a"))
    strauch(-.25, .3, .2, TIEF)
    gruenzeug(-.3, .5, .2, 5)


@sprite(1, 1)
def busch_a():
    """Runder Hibiskusbusch."""
    laub([(0, .4, .38, .33), (-.27, .35, .27, .24), (.28, .35, .28, .24), (0, .15, .24, .23), (-.1, .45, .6, .2), (.17, .4, .55, .19)], GRUEN, .12, 260)
    for x, y, z in ((-.25, .1, .42), (.2, .05, .4), (.0, .1, .62), (.36, .1, .33), (-.4, .15, .25), (.15, .2, .76), (-.18, .15, .75), (-.05, -.08, .3)):
        bluete(x, y - .04, z, R.choice(("#ff3f6e", "#ff6f9c")), .075)


@sprite(1, 1)
def busch_b():
    """Großblättrige Dschungelstaude."""
    bl = []
    for i in range(30):
        a = i * 2.4
        st = .25 + 1.15 * i / 30
        r = Vector((math.cos(a) * math.cos(st), math.sin(a) * math.cos(st) * .8, math.sin(st)))
        s = Vector((-math.sin(a), math.cos(a), 0))
        nn = r.cross(s).normalized()
        nn = nn if nn.z > 0 else -nn
        l = R.uniform(.5, .72)
        c = _mischen(TIEF, .25 + .5 * i / 30 + R.uniform(0, .3))
        for k in range(3):   # Blatt aus drei überlappenden Segmenten, zur Spitze hängend
            rr = (r - Vector((0, 0, .35 * k))).normalized()
            bl.append((Vector((0, .4, .1)) + r * l * .42 * k - Vector((0, 0, .05 * k * k)), rr, s, nn, l * .62, .3 - .05 * k, c * (1 + .08 * k)))
    blattnetz(bl)
    for x in (-.15, .12):
        rohr([(x * .5, .4, .2), (x, .3, .75)], .02, M("#7cbf55"))
        for k in range(4):
            ball(x + (k % 2 - .5) * .06, .27, .7 + k * .055, .05 - k * .006, M("#ff6a3a" if k % 2 else "#ffb03a"))
    gruenzeug(-.35, .35, .15, 5)


@sprite(1, 1)
def blumen_():
    """Blumenbeet."""
    laub([(-.28 + i * .19, .35 + .1 * (i % 2), .1, .15) for i in range(4)] + [(0, .15, .08, .13), (.25, .12, .08, .12), (-.25, .13, .08, .12)], GRUEN, .1, 260)
    farben = ("#ff4f6d", "#ffcf3a", "#ff8fd0", "#ffffff", "#a86ff0", "#ff8a3a")
    for i in range(17):
        x, y, h = R.uniform(-.4, .4), R.uniform(.05, .5), R.uniform(.22, .4)
        rohr([(x, y, .05), (x + .02, y, h)], .012, M("#4f9a3f"), False)
        bluete(x + .02, y - .03, h, farben[i % 6], .06)


SPRITES["blumen"] = SPRITES.pop("blumen_")


def stein(x, y, r, farbe, skala, saat):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
    zz = random.Random(saat)
    for v in bm.verts:
        v.co *= zz.uniform(.86, 1.08)
        v.co.x = max(-.86, min(.86, v.co.x))
        v.co.z = min(.82, v.co.z)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=.05, segments=1, affect="EDGES")
    return _objekt(_aus_bm(bm), M(farbe, "putz"), lage(x, y, r * skala[2] * .55) @ Matrix.Diagonal((r * skala[0], r * skala[1], r * skala[2], 1)))


@sprite(1, 1)
def fels():
    """Felsgruppe mit Moos."""
    stein(-.08, .5, .42, "#b3a59a", (1.05, .8, .95), 3)
    stein(.36, .32, .25, "#a3958c", (1, .8, .8), 5)
    stein(-.42, .22, .18, "#c2b4a6", (1.1, .8, .8), 8)
    laub([(-.22, .42, .5, .13), (-.05, .5, .56, .13), (.4, .28, .27, .08)], ("#3f7a34", "#6aa83f", "#a9d154"), .07, 420)
    gruenzeug(-.5, .5, .1, 6)


@sprite(1, 1)
def kaktus():
    """Säulenkaktus mit Blüten."""
    m, d = M("#4fa35a"), M("#3a8548")

    def arm(p, r):
        rohr(p, r, m)
        ball(*p[-1], r * .99, m)
        for k in range(7):
            a = PI + PI * k / 6
            rohr([(q[0] + math.cos(a) * r, q[1] + math.sin(a) * r, q[2]) for q in p], .014, d)
    arm([(0, .4, 0), (0, .4, .6), (0, .4, 1.25)], .17)
    arm([(.1, .4, .45), (.36, .4, .5), (.38, .4, .7), (.38, .4, .98)], .1)
    arm([(-.1, .4, .62), (-.33, .4, .66), (-.35, .4, .85), (-.35, .4, 1.05)], .09)
    for _ in range(26):
        a = PI + R.uniform(.2, PI - .2)
        ball(math.cos(a) * .175, .4 + math.sin(a) * .175, R.uniform(.1, 1.3), .014, M("#fff6d8"))
    for x, z in ((0, 1.46), (.38, 1.1), (-.35, 1.16), (.12, 1.4)):
        bluete(x, .3, z, "#ff4f8f", .06)
    stein(.3, .2, .1, "#c2b4a6", (1.2, .8, .7), 4)
    stein(-.25, .22, .08, "#b3a59a", (1.2, .8, .7), 6)
    gruenzeug(-.35, .35, .2, 4)



# ================================================================ Requisiten


@sprite(1, 1)
def laterne():
    """Geschwungene Straßenlaterne."""
    m = M("#2f4a4a", metall=.3, rauh=.45)
    drehkoerper([(.16, 0), (.16, .06), (.11, .1), (.09, .3), (.05, .36), (.045, 1.95), (.07, 1.98), (.07, 2.03), (.03, 2.06), (.03, 2.4), (.0, 2.46)], m, 0, .3, 0, 20)
    rohr([(-.42, .3, 2.12), (0, .3, 2.2), (.42, .3, 2.12)], .028, m)
    for s in (-1, 1):
        rohr([(s * .05, .3, 1.75), (s * .25, .3, 1.85), (s * .36, .3, 2.1)], .018, m)
        zyl(s * .42, .3, 2.03, .07, .06, m, .03)
        ball(s * .42, .3, 1.93, .13, M("#fff0b8", leucht=1.0))
        zyl(s * .42, .3, 1.78, .035, .05, m)
    ball(0, .3, 2.46, .05, gold())


@sprite(2, 1)
def bank():
    """Parkbank."""
    m = M("#2f4a4a", metall=.3, rauh=.45)
    h = M("#c9793f", "holz", streu=.08)
    for s in (-1, 1):
        rohr([(s * .55, .22, 0), (s * .55, .26, .38), (s * .55, .6, .4), (s * .55, .72, .85)], .035, m, False)
        rohr([(s * .55, .62, .4), (s * .55, .7, 0)], .035, m, False)
        rohr([(s * .55, .24, .38), (s * .55, .22, .56), (s * .55, .42, .6), (s * .55, .63, .58)], .028, m)
    for i in range(4):
        box(0, .27 + i * .1, .4, 1.35, .085, .05, h, .015)
    for i in range(3):
        box(0, .63 + i * .035, .5 + i * .13, 1.35, .045, .11, h, .015, (-.26, 0, 0))


@sprite(1, 1)
def muell():
    """Mülltonne mit Sack."""
    m = M("#5d8a80", metall=.2, rauh=.45)
    drehkoerper([(.2, 0), (.24, .52), (.25, .54)], m, -.08, .35, 0, 28)
    for i in range(14):
        c, s = math.cos(i * PI / 7), math.sin(i * PI / 7)
        rohr([(-.08 + c * .205, .35 + s * .205, .04), (-.08 + c * .245, .35 + s * .245, .5)], .013, m, False)
    drehkoerper([(.28, 0), (.28, .05), (.2, .12), (.05, .15)], M("#7aa89c", metall=.2, rauh=.4), -.1, .35, .54, 28, (0, .12, 0))
    rohr([(-.18, .35, .69), (-.1, .35, .76), (-.02, .35, .68)], .02, m)
    ball(.28, .28, .16, .2, M("#4a4458", rauh=.35), (1, .85, .85))
    drehkoerper([(.05, 0), (.03, .06), (.08, .13), (.02, .12)], M("#4a4458", rauh=.35), .28, .28, .31, 10)
    box(-.32, .1, 0, .13, .1, .02, M("#efe6d2"), .004, (0, 0, .4))
    rohr([(.05, .06, .035), (.2, .1, .035)], .035, M("#7fb04a", rauh=.3), False)


@sprite(1, 1)
def hydrant():
    """Roter Hydrant."""
    m, k = M("#e4362e", rauh=.4), M("#ffc83a", rauh=.4)
    drehkoerper([(.2, 0), (.2, .06), (.13, .08), (.13, .42), (.17, .44), (.17, .5), (.14, .52), (.12, .62), (.06, .68)], m, 0, .3, 0, 24)
    zyl(0, .3, .66, .05, .07, k, ecken=6)
    for s in (-1, 1):
        zyl(s * .16, .3, .3, .06, .12, m, rot=(0, PI / 2, 0))
        zyl(s * .21, .3, .32, .07, .05, k, rot=(0, PI / 2, 0), ecken=8)
    zyl(0, .15, .24, .085, .1, k, rot=(PI / 2, 0, 0))
    ring(0, .3, .44, .175, .018, k, "z")


@sprite(1, 1)
def zaun_h():
    """Lattenzaun quer, ein Feld, nahtlos: Riegel laufen durch, Latten symmetrisch."""
    for z in (.2, .46):
        box(0, .13, z, 6.25, .05, .09, M("#eadbbd", ao=.3), .015)
    for i in range(-10, 14):
        platte([(-.085, 0), (.085, 0), (.085, .58), (0, .7), (-.085, .58)], .06, .05, M("#fbf1dc", ao=.3), .015, -.375 + i * .25)


@sprite(1, 1)
def zaun_v():
    """Lattenzaun längs, ein Feld, nahtlos in y. Die Nachbarfelder werfen nur Schatten und bleiben unsichtbar."""
    for feld in range(-2, 3):
        n0 = gruppe()
        for z in (.2, .46):
            box(0, feld + .5, z, .05, 1.0, .09, M("#eadbbd", ao=.3), 0)
        for i in range(4):
            y = feld + .125 + i * .25
            flaechen([(x, y + a, z) for x in (-.05, .05) for a, z in ((-.085, 0), (.085, 0), (.085, .58), (0, .7), (-.085, .58))],
                     [(4, 3, 2, 1, 0), (5, 6, 7, 8, 9)] + [(k, (k + 1) % 5, 5 + (k + 1) % 5, 5 + k) for k in range(5)], M("#fbf1dc", ao=.3), k=.012)
        if feld:
            for o in list(bpy.context.scene.collection.objects)[n0:]:
                o.visible_camera = False


@sprite(1, 1)
def kiste():
    """Holzkiste."""
    holzkiste(0, .42, 0, .74, .66, .62)


@sprite(2, 1)
def kisten():
    """Kistenstapel."""
    holzkiste(-.38, .5, 0, .72, .66, .6)
    holzkiste(.4, .48, 0, .66, .62, .52, "#b5763c")
    holzkiste(-.05, .5, .6, .6, .54, .5, "#d99a55", .1)
    holzkiste(.62, .1, 0, .34, .3, .28, "#b5763c", -.2)
    sack(-.62, .06, 0, 1.0)


@sprite(1, 1)
def fass():
    """Blaues Fass."""
    tonne(0, .35, 0, .28, .74, "#3f8fb5")


def marktstand(farben, waren):
    h = M("#b5763c", "holz", streu=.06)
    for sx in (-1, 1):
        zyl(sx * .82, .18, 0, .04, 1.62, h, ecken=10)
        zyl(sx * .82, .95, 0, .04, 1.95, h, ecken=10)
    box(0, .5, 0, 1.6, .75, .62, M("#a5683a", "holz"))
    for i in range(9):
        box(-.72 + i * .18, .12, .02, .165, .04, .6, M("#c98a4b", "holz", streu=.1), .01)
    box(0, .08, .58, 1.72, .08, .08, h)
    n = 8
    w = 1.9 / n
    for i in range(n):
        xa = -.95 + i * w
        m = M(farben[i % 2], rauh=.85)
        ev = [(xa + d, y, z) for y, z in ((1.15, 2.05), (.9, 2.05), (.6, 1.95), (.3, 1.7)) for d in (0, w)]
        flaechen(ev, [(2 * j + 2, 2 * j + 3, 2 * j + 1, 2 * j) for j in range(3)], m)
        platte([(xa + w, 1.7), (xa, 1.7)] + bogen(xa + w / 2, 1.62, w / 2, PI, 2 * PI, 6), .28, .02, m, 0)
    for i, (c, f) in enumerate(waren):
        obstkiste(-.52 + (i % 3) * .52, .22 + .32 * (i // 3), .66 + .16 * (i // 3), c, .48, form=f)


@sprite(2, 1)
def stand_a():
    """Obststand."""
    marktstand(("#e8493f", WEISS), (("#ff8a2d", ""), ("#8fcf3f", ""), ("#ffd52f", "banane"), ("#e8352f", ""), ("#ffd23f", ""), ("#b8437a", "")))
    drehkoerper([(.14, 0), (.17, .1), (.16, .24), (.1, .34)], M("#d99a3a"), 1.02, .15, 0, 14)   # Ananas
    bl = []
    for i in range(10):
        a = i * 2.4
        r = Vector((math.cos(a) * .5, math.sin(a) * .5, .9)).normalized()
        bl.append((Vector((1.02, .15, .32)), r, Vector((-math.sin(a), math.cos(a), 0)), Vector((0, -.6, .8)), .24, .07, _mischen(GRUEN, .7)))
    blattnetz(bl)


@sprite(2, 1)
def stand_b():
    """Stoff- und Topfstand."""
    marktstand(("#2f9c95", "#ffd98a"), ())
    oben = ("#ffc23d", "#a86ff0", "#fff0d2", "#2f9c95", "#ff8a3a")
    for i, c in enumerate(("#e8493f", "#ffc23d", "#3f8fd0", "#e87fb0", "#69b578")):
        rohr([(-.68 + i * .17, .14, .72), (-.68 + i * .17, .62, .72)], .078, M(c), False)
        rohr([(-.62 + i * .17, .2, .85), (-.62 + i * .17, .62, .85)], .07, M(oben[i]), False)
    for x, y, s, c in ((.36, .2, 1.0, "#c9562f"), (.64, .22, .85, "#3f7fb5"), (.48, .48, .9, "#e8c26a")):
        drehkoerper([(.06 * s, 0), (.13 * s, .1 * s), (.12 * s, .2 * s), (.06 * s, .28 * s), (.085 * s, .33 * s)], M(c), x, y, .64, 18)
    for i, c in enumerate(("#e8493f", "#fff0d2", "#a86ff0")):
        platte([(-.09, 0), (.09, 0), (.09, -.36), (-.09, -.36)], .06, .015, M(c), 0, -.5 + i * .22, .56)
    drehkoerper([(.1, 0), (.18, .14), (.16, .28), (.08, .38), (.11, .44)], M("#c9562f"), 1.0, .15, 0, 18)


@sprite(3, 3)
def brunnen():
    """Platzbrunnen mit drei Schalen."""
    st = M("#eadcc4", "putz")
    drehkoerper([(1.38, 0), (1.38, .12), (1.28, .14), (1.28, .4), (1.38, .44), (1.38, .54), (1.14, .54), (1.12, .3), (.2, .3)], st, 0, 1.45, 0, 48)
    w = M("#46b9dc", rauh=.12, ao=.35)
    for i in range(16):     # Kachelband
        n0 = gruppe()
        box(0, -1.285, .18, .2, .03, .18, M(("#2f7fb5", "#ffc23d", "#fbf6ea")[i % 3]), .01)
        setzen(n0, lage(0, 1.45, 0, (0, 0, PI * (i + .5) / 16 - PI / 2)))
    zyl(0, 1.45, .3, 1.13, .14, w, k=.005, ecken=48)
    drehkoerper([(.34, .3), (.3, .5), (.16, .6), (.13, .95), (.3, 1.02), (.7, 1.1), (.74, 1.18), (.66, 1.18), (.12, 1.1), (.09, 1.6), (.2, 1.66),
                 (.4, 1.72), (.43, 1.79), (.37, 1.79), (.08, 1.74), (.06, 2.0), (.12, 2.08), (.03, 2.2)], st, 0, 1.45, 0, 40)
    zyl(0, 1.45, 1.12, .66, .035, w, k=.004, ecken=40)
    zyl(0, 1.45, 1.73, .37, .035, w, k=.004, ecken=32)
    s = M("#d8f4fb", rauh=.15, ao=0)

    def strahl(a, *rz, d=.018):
        rohr([(math.cos(a) * r, 1.45 + math.sin(a) * r, z) for r, z in rz], d, s)
    for i in range(14):
        a = i * PI / 7
        strahl(a, (.72, 1.17), (.82, 1.02), (.86, .44))
        ring(math.cos(a) * .86, 1.45 + math.sin(a) * .86, .445, .07, .01, s, "z", 12)
        if i % 2:
            strahl(a, (.41, 1.78), (.5, 1.66), (.52, 1.16), d=.015)
        if i < 6:
            strahl(i * PI / 3, (0, 2.2), (.15, 2.36), (.3, 1.78), d=.013)


@sprite(1, 1)
def schild():
    """Wegweiser mit Pfeilen, ohne Schrift."""
    zyl(0, .3, 0, .06, 1.5, M("#94582f", "holz"), .05, ecken=12)
    ball(0, .3, 1.53, .075, gold())
    for z, s, c in ((1.12, 1, "#e8693f"), (.78, -1, "#2f9c95")):
        platte([(-.32 * s, 0), (.3 * s, 0), (.48 * s, .13), (.3 * s, .26), (-.32 * s, .26)], .2, .06, M(c, "holz"), .015, 0, z)
        platte([(-.18 * s, .1), (.12 * s, .1), (.12 * s, .05), (.27 * s, .13), (.12 * s, .21), (.12 * s, .16), (-.18 * s, .16)], .185, .03, M(WEISS), .003, 0, z)
    stein(.12, .15, .1, "#b3a59a", (1.2, .8, .7), 2)
    gruenzeug(-.25, .25, .15, 5)


@sprite(2, 1)
def liegestuhl():
    """Liegestuhl mit Sonnenschirm."""
    sonnenschirm(.6, .75, 0, .62, ("#ffb53d", WEISS), 1.7, False)
    h = M("#c98a4b", "holz")
    zf = [Vector(q) for q in ((-.95, 0, .74), (-.62, 0, .32), (.18, 0, .3), (.45, 0, .26))]

    def pkt(t):
        j = min(2, int(t))
        return zf[j].lerp(zf[j + 1], t - j)
    for i in range(16):
        p, q = pkt(i / 16 * 3), pkt((i + 1) / 16 * 3)
        flaechen([(p.x, .12, p.z), (q.x, .12, q.z), (q.x, .58, q.z), (p.x, .58, p.z)], [(0, 1, 2, 3)], M(("#e8493f", WEISS)[i % 2], rauh=.9))
    for y in (.1, .6):
        rohr([(v.x, y, v.z) for v in zf], .03, h, False)
        for x in (-.55, .32):
            rohr([(x, y, .3), (x, y, 0)], .03, h, False)
    ball(-.78, .35, .62, .12, M("#2f9c95"), (.7, 1.5, .5), (0, .9, 0))
    zyl(-.35, 0, 0, .06, .14, M("#ff8a3a"), .07)
    rohr([(-.35, 0, .1), (-.31, 0, .24)], .01, M(WEISS), False)


@sprite(1, 1)
def telefonzelle():
    """Telefonzelle mit Hörersymbol."""
    r = M("#e23f37", rauh=.45)
    box(0, .42, 0, .8, .72, .1, M("#8f8a90"))
    box(0, .72, .1, .72, .06, 1.75, M("#5aa0b8"))
    box(0, .66, .75, .3, .12, .45, M("#4a4450"), .02)       # Apparat
    rohr([(-.1, .56, .82), (-.13, .52, .95), (-.1, .56, 1.1)], .03, M(DUNKEL))
    zyl(.05, .57, .98, .07, .03, M(WEISS), rot=(PI / 2, 0, 0))
    for sx in (-1, 1):
        for y in (.12, .72):
            box(sx * .34, y, .1, .07, .07, 1.78, r)
        for z in (.35, .85, 1.35):
            box(sx * .34, .42, z, .04, .58, .04, r, .01)
    for z in (.12, .42, 1.62):
        box(0, .1, z, .66, .04, .05, r, .01)
    box(0, .42, 1.85, .84, .76, .26, r, .05)
    box(0, .03, 1.89, .66, .04, .18, M(WEISS), .01)
    n0 = gruppe()
    rohr([(-.14, 0, .0), (-.08, 0, .07), (.08, 0, .07), (.14, 0, .0)], .022, M("#2f6f8a"))
    for s in (-1, 1):
        ball(s * .14, 0, -.01, .035, M("#2f6f8a"))
    setzen(n0, lage(0, 0, 1.95))
    box(0, .42, 2.11, .6, .52, .07, r, .03)


def container(farbe):
    m, d = M(farbe, "putz", rauh=.5), M(nachbarn(farbe)[1], rauh=.5)
    b, t, h, y = 2.75, 1.05, 1.15, .55
    x0, x1, v, r = -b / 2 + .1, b / 2 - .1, y - t / 2, y + t / 2
    box(0, y, .06, b - .1, t - .1, h - .1, m)
    welle((x0, v + .04, .12), (x1, v + .04, .12), (x1, v + .04, h - .08), (x0, v + .04, h - .08), m, .17, .035)
    welle((x0, v + .06, h - .02), (x1, v + .06, h - .02), (x1, r - .06, h - .02), (x0, r - .06, h - .02), m, .17, .018)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(sx * (b / 2 - .05), y + sy * (t / 2 - .05), 0, .12, .12, h, d, .02)
            for z in (0, h - .1):
                box(sx * (b / 2 - .05), y + sy * (t / 2 - .05), z, .15, .15, .11, d, .015)
        box(sx * (b / 2 - .05), y, h - .08, .1, t - .1, .09, d, .02)
        box(0, y + sx * (t / 2 - .05), h - .08, b - .1, .1, .09, d, .02)
        box(0, y + sx * (t / 2 - .05), 0, b - .1, .1, .12, d, .02)


@sprite(3, 1)
def container_a():
    """Roter Frachtcontainer."""
    container("#d8513a")
    platte([(-.16, -.16), (.16, -.16), (.16, .16), (-.16, .16)], -.03, .03, M(WEISS), .01, -.8, .62)
    platte([(0, .11), (-.1, -.09), (.1, -.09)], -.05, .03, M("#d8513a"), .005, -.8, .62)


@sprite(3, 1)
def container_b():
    """Blaugrüner Frachtcontainer mit Wellenzeichen."""
    container("#2f8fa8")
    for i in range(3):
        rohr([(-.95 + k * .06, -.03, .75 - i * .13 + .03 * math.sin(k * 1.05)) for k in range(13)], .02, M(WEISS))


@sprite(3, 2)
def kran():
    """Hafenkran: Portal, Kabine, Gitterausleger mit Haken und Kiste."""
    gb, d = M("#ffb52d", rauh=.45), M("#3d4a58")
    for sx in (-1, 1):
        for y in (.35, 1.55):
            box(sx * .85, y, 0, .3, .4, .2, d)
            rohr([(sx * .85, y, .15), (sx * .6, y, 1.9)], .075, gb, False)
        rohr([(sx * .82, .35, .5), (sx * .72, 1.55, 1.3)], .04, gb, False)
    for y in (.35, 1.55):
        rohr([(-.78, y, .75), (.78, y, .75)], .05, gb, False)
        rohr([(-.78, y, .75), (.62, y, 1.85)], .035, gb, False)
    box(0, .95, 1.85, 1.6, 1.5, .16, gb, .04)
    zyl(0, .95, 2.0, .5, .16, d)
    box(.1, .95, 2.15, 1.1, .85, .8, M("#e4573d"), .06)
    box(-.36, .85, 2.35, .36, .72, .52, glas(True), .03)
    box(.1, .95, 2.93, 1.2, .95, .09, M(WEISS), .03)
    box(.85, .95, 2.2, .45, .75, .5, d, .05)
    a, e = Vector((-.2, .95, 2.75)), Vector((-1.75, .55, 4.5))      # Ausleger
    q = [Vector((0, s * .16, u * .16)) for s, u in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for v in q:
        rohr([a + v, e + v * .4], .035, gb, False)
    for i in range(9):
        t0, t1 = i / 9, (i + 1) / 9
        for j in range(4):
            rohr([a.lerp(e, t0) + q[j] * (1 - .6 * t0), a.lerp(e, t1) + q[(j + 1) % 4] * (1 - .6 * t1)], .018, gb, False)
    rohr([(.75, .95, 2.9), (.3, .95, 3.6)], .05, gb, False)
    rohr([(.3, .95, 3.6), e], .016, d, False)
    rohr([(.3, .95, 3.6), (.95, .95, 2.7)], .02, d, False)
    zyl(e.x, e.y, e.z - .1, .1, .1, d, rot=(PI / 2, 0, 0))
    hx, hy = e.x - .08, e.y
    rohr([(hx, hy, e.z), (hx, hy, 2.2)], .014, d, False)
    zyl(hx, hy, 2.05, .07, .16, M("#e4573d"))
    for sx in (-1, 1):
        for sy in (-1, 1):
            rohr([(hx, hy, 2.05), (hx + sx * .24, hy + sy * .2, 1.6)], .01, d, False)
    holzkiste(hx, hy, 1.12, .55, .5, .48)


@sprite(1, 1)
def ampel():
    """Verkehrsampel."""
    m = M("#3a4048", metall=.2, rauh=.45)
    drehkoerper([(.13, 0), (.13, .08), (.06, .12), (.045, 1.35)], m, 0, .3, 0, 18)
    box(0, .3, 1.32, .34, .26, .92, m, .05)
    for z, c, an in ((2.03, "#ff3b30", True), (1.77, "#ffb52d", False), (1.51, "#3fcf6a", False)):
        zyl(0, .16, z - .02, .1, .04, M(c, leucht=1.2) if an else M(nachbarn(c)[1], rauh=.3), rot=(PI / 2, 0, 0))
        rohr([(math.cos(a) * .12, .08, z + math.sin(a) * .12) for a in np.linspace(.1, PI - .1, 9)], .02, m)
    box(0, .3, 2.24, .4, .32, .05, M("#ffc83a"), .02)


@sprite(1, 1)
def koffer():
    """Lederkoffer."""
    l, d = M("#a5612f", rauh=.5), M("#6e3c1c", rauh=.5)
    n0 = gruppe()
    box(0, 0, 0, .6, .18, .42, l, .05)
    for x in (-.17, .17):
        box(x, 0, -.005, .06, .195, .43, d, .02)
        box(x, -.1, .24, .07, .02, .08, gold(), .008)
    for sx in (-1, 1):
        for z in (.03, .39):
            ball(sx * .27, -.06, z, .05, gold(), (1, .8, .8))
    rohr([(-.1, 0, .41), (-.09, 0, .5), (.09, 0, .5), (.1, 0, .41)], .025, d)
    setzen(n0, lage(0, .2, .02, (-.25, 0, .12)))


@sprite(1, 1)
def paket():
    """Verschnürtes Packpapierpaket."""
    n0 = gruppe()
    box(0, 0, 0, .56, .4, .3, M("#d9a866", "holz"), .04)
    s = M("#fbf1dc")
    box(0, 0, -.004, .05, .412, .31, s, .015)
    box(0, 0, -.004, .572, .05, .31, s, .015)
    for a in (.5, 2.4):
        rohr([(0, 0, .31), (math.cos(a) * .12, -.05, .38), (math.cos(a) * .14, -.1, .32), (0, 0, .31)], .018, s)
    setzen(n0, lage(0, .25, 0, (0, 0, .22)))


@sprite(1, 1)
def geld():
    """Geldbündel mit Münzen."""
    gr, d = M("#5fae6a"), M("#3f8450")
    for x, y, z, w in ((-.08, .3, 0, .1), (.02, .28, .11, -.12), (-.06, .3, .22, .16)):
        n0 = gruppe()
        box(0, 0, 0, .46, .25, .1, gr, .015)
        for k in range(3):
            box(0, 0, .02 + k * .028, .468, .258, .008, M("#d8efc8"), .002)
        box(0, 0, -.002, .1, .262, .106, M("#fff0d2"), .01)
        for s in (-1, 1):
            zyl(s * .14, 0, .1, .055, .006, d, k=0)
        setzen(n0, lage(x, y, z, (0, 0, w)))
    for x, y, n in ((.24, .12, 3), (.3, .24, 2), (.14, .06, 1), (-.2, .05, 1)):
        for k in range(n):
            zyl(x, y, k * .045, .075, .04, gold(), k=.01)


@sprite(2, 1)
def buendel():
    """Zusammengerollte Plane mit Seil."""
    ev, n, k = [], 28, 20
    for i in range(n + 1):
        t = i / n
        r = .2 * (1 - max(0, abs(t - .5) * 2 - .82) / .18 * .55) * (1 + .05 * math.sin(i * 1.7))
        for s in (.22, .5, .78):
            r *= 1 - .22 * math.exp(-((t - s) / .025) ** 2)
        for j in range(k):
            a = 2 * PI * j / k
            rr = r * (1 + .07 * math.sin(a * 3 + i * .4) + .03 * math.sin(a * 7 + i * .9))
            ev.append((-.85 + 1.7 * t, .35 + math.cos(a) * rr * 1.1, .19 + math.sin(a) * rr * .9))
    flaechen(ev, [(i * k + j, i * k + (j + 1) % k, i * k + k + (j + 1) % k, i * k + k + j) for i in range(n) for j in range(k)]
             + [tuple(range(k)), tuple(n * k + j for j in range(k))], M("#5f86a8", rauh=.8))
    seil = M("#d9b26a")
    for t in (.22, .5, .78):
        for q in (-.02, .02):
            ring(-.85 + 1.7 * t + q, .35, .19, .175, .02, seil, "x")
    for s in (-1, 1):
        rohr([(0, .17, .3), (s * .08, .1, .22), (s * .11, .04, .05), (s * .2, .01, .02)], .018, seil)


# ================================================================ Dorf und Felder


def pflanze(stufe):
    """Allgemeine Strauchkultur in Wachstumsstufen."""
    drehkoerper([(.34, 0), (.3, .06), (.12, .1)], M("#8f5c38", "putz"), 0, .4, 0, 20)
    if stufe == 1:
        bl = []
        for i in range(6):
            a = i * 2.1 + .3
            r = Vector((math.cos(a) * .7, math.sin(a) * .5, .7)).normalized()
            s = Vector((-math.sin(a), math.cos(a), 0))
            bl.append((Vector((0, .38, .12)), r, s, Vector((0, -.5, .85)), .2, .12, _mischen(("#5fae4a", "#a5dc5a"), R.random())))
        blattnetz(bl)
        rohr([(0, .38, .05), (0, .38, .2)], .015, M("#7fb04a"), False)
    elif stufe == 2:
        rohr([(0, .4, 0), (0, .4, .3)], .025, M("#8a6a3c"), False)
        laub([(0, .38, .33, .17), (-.1, .36, .22, .11), (.11, .36, .24, .11)], ("#2f7a3c", "#5fb04a", "#a9dc5c"), .11, 300)
    else:
        h = .1 if stufe == 3 else .2
        for x in (-.1, 0, .1):
            rohr([(0, .4, 0), (x, .4, .3)], .025, M("#8a6a3c"), False)
        k = [(0, .4, .42 + h, .24), (-.17, .38, .32, .19), (.18, .38, .33, .19), (0, .24, .28, .18)]
        if stufe == 4:
            k += [(-.24, .4, .5, .18), (.25, .4, .52, .18), (0, .42, .84, .17), (-.12, .25, .58, .16), (.14, .25, .56, .16)]
        laub(k, ("#1f6b34", "#3f9c42", "#8fd04e"), .115, 300)
        if stufe == 4:
            for x, y, z in ((-.2, .15, .6), (.2, .14, .62), (0, .1, .42), (-.05, .25, .92), (.32, .3, .42), (-.34, .3, .4)):
                ball(x, y, z, .035, M("#fff6e0"))


for _st in (1, 2, 3, 4):
    SPRITES[f"pflanze_{_st}"] = ((lambda s: lambda: pflanze(s))(_st), (1, 1), {})


@sprite(1, 1)
def pflanze_verbrannt():
    """Verbrannter Strauch mit Asche."""
    drehkoerper([(.38, 0), (.32, .05), (.12, .07)], M("#5a4a48", "putz"), 0, .4, 0, 20)
    m = M("#3a3032")
    for a, l in ((-.9, .3), (-.45, .42), (0, .5), (.4, .4), (.85, .32)):
        e = Vector((math.sin(a) * l, .38, .08 + math.cos(a) * l))
        rohr([(0, .4, .02), (math.sin(a) * l * .4, .4, .05 + math.cos(a) * l * .55), e], [.03, .022, .008], m)
        rohr([Vector((0, .4, .05)).lerp(e, .6), e + Vector((.1 if a < 0 else -.1, 0, -.02))], .009, m, False)
    for _ in range(9):
        ball(R.uniform(-.32, .32), R.uniform(.12, .55), .05, R.uniform(.025, .05), M(R.choice(("#8a8280", "#6a6062", "#a39a96"))), (1.3, 1, .6))
    for x, y in ((-.12, .2), (.15, .25)):
        ball(x, y, .06, .025, M("#ff7a2d", leucht=1.0))


@sprite(2, 2)
def brunnen_dorf():
    """Dorfbrunnen: Feldsteinring, Strohdach, Winde mit Eimer."""
    y = .85
    zyl(0, y, 0, .6, .5, M("#7a6e68", "putz"), ecken=32)
    zyl(0, y, .44, .48, .08, M("#26343c"), ecken=32)
    zyl(0, y, .47, .46, .06, M("#2f7f9c", rauh=.1, ao=.2), k=0, ecken=32)
    for r_ in range(3):
        for i in range(13):
            a = 2 * PI * (i + .5 * (r_ % 2)) / 13
            n0 = gruppe()
            box(0, 0, 0, .29, .2, .19, M(R.choice(("#b3a59a", "#a3958c", "#c2b4a6", "#9a8c82")), "putz", streu=.06), .05)
            setzen(n0, lage(math.sin(a) * .62, y - math.cos(a) * .62, r_ * .19, (0, 0, a)))
    h = M("#9a6a3c", "holz")
    for s in (-1, 1):
        zyl(s * .68, y, 0, .06, 1.75, h, ecken=10)
        rohr([(s * .68, y, 1.35), (s * .4, y, 1.7)], .035, h, False)
    zyl(0, y, 1.18, .08, 1.5, h, rot=(0, PI / 2, 0), ecken=14).matrix_world = lage(0, y, 1.2, (0, PI / 2, 0))
    for i in range(6):
        ring(-.12 + i * .045, y, 1.2, .09, .02, M("#d9b26a"), "x")
    rohr([(.78, y, 1.2), (.9, y, 1.2), (.9, y - .1, 1.02), (1.0, y - .1, 1.02)], .025, M("#5a5560"), False)
    rohr([(0, y - .09, 1.2), (0, y - .09, .92)], .014, M("#d9b26a"), False)
    drehkoerper([(.1, 0), (.14, .2), (.12, .2), (.09, .04)], M("#b5763c", "holz"), 0, y - .09, .66, 18)
    ring(0, y - .09, .76, .125, .012, M("#5a5560"), "z")
    rohr([(-.13, y - .09, .86), (0, y - .09, .95), (.13, y - .09, .86)], .01, M("#5a5560"))
    z, f = 1.72, 2.2
    strohflaeche((.95, y + .5, z), (-.95, y + .5, z), (-.8, y, f), (.8, y, f))
    strohflaeche((-.95, y - .42, z), (.95, y - .42, z), (.8, y, f), (-.8, y, f))
    rohr([(-.88, y, f + .03), (.88, y, f + .03)], .07, M("#b98a44", "holz"), False)
    drehkoerper([(.1, 0), (.17, .12), (.15, .26), (.07, .34), (.1, .4)], M("#c9713f"), .85, .2, 0, 18)
    gruenzeug(-.8, .6, .1, 7)


@sprite(4, 3)
def krankenstation():
    """Dorfkrankenstation: weißes Häuschen, türkiser Sockel, Kreuz, Veranda."""
    f, tk = "#fbf6ea", "#3fa89c"
    x0, x1, y0, y1, h = -1.8, 1.8, .75, 2.6, 2.3
    koerper(x0, x1, y0, y1, h, f, tk, None, .6)
    blechdach(x0 - .2, x1 + .2, y0 - .1, y1 + .2, h + .05, .75, "#e0705a", .17, .03, wand=f)
    tuer(0, y0, .85, 1.4, tk, WEISS, 1, doppelt=True)
    for x in (-1.2, 1.2):
        fenster(x, y0, .8, .62, .75, WEISS, laden=tk, vorhang="#ffffff", kasten=x > 0)
    welle((-1.0, .18, 1.62), (1.0, .18, 1.62), (1.0, y0, 1.95), (-1.0, y0, 1.95), M("#e0705a", rauh=.5), .17, .03)
    for s in (-1, 1):
        zyl(s * .9, .24, 0, .05, 1.62, M(WEISS), ecken=12)
        topf(s * .68, .2, "blumen", .75)
    box(0, .42, 0, 2.1, .6, .07, M("#d8c3a5", "putz"), .02)
    n0 = gruppe()       # Kreuz auf dem Dach
    box(0, 0, -.42, .84, .1, .84, M(WEISS), .06)
    for b, hh in ((.2, .6), (.6, .2)):
        box(0, -.05, -hh / 2, b, .1, hh, M("#e23f37"), .015)
    setzen(n0, lage(0, 1.0, h + .55, (-.25, 0, 0)))
    bx = -1.45      # Bank und Trage
    box(bx, .3, .28, .6, .24, .05, M("#c98a4b", "holz"), .015)
    for s in (-1, 1):
        box(bx + s * .24, .3, 0, .05, .2, .28, M("#94582f", "holz"), .01)
    for i in range(2):
        rohr([(1.1, .22 + i * .3, .18), (1.95, .22 + i * .3, .18)], .025, M("#94582f", "holz"), False)
    box(1.52, .37, .16, .66, .28, .04, M("#e8e0cc"), .015)
    ball(1.75, .37, .22, .1, M(WEISS), (.8, 1.2, .5))
    for x in (1.25, 1.8):
        box(x, .37, 0, .05, .3, .16, M("#5a5560"), .01)
    wassertank(1.35, 2.25, h + .3, .28, .42, "#3f8fb5", .15)
    antenne(-1.4, 2.2, h + .4, .8)
    gruenzeug(-1.8, -1.0, .6, 4)


@sprite(2, 2)
def wachturm():
    """Hölzerner Wachturm mit Palmdach und Leiter."""
    h, y = M("#9a6a3c", "holz", streu=.08), .95
    for sx in (-1, 1):
        for sy in (-1, 1):
            rohr([(sx * .72, y + sy * .62, 0), (sx * .52, y + sy * .46, 2.35)], .065, h, False)
            zyl(sx * .52, y + sy * .46, 2.3, .05, 1.1, h, ecken=10)
    for z0, z1 in ((.12, 1.15), (1.15, 2.2)):
        q0, q1 = .72 - z0 * .085, .72 - z1 * .085
        for s in (-1, 1):
            rohr([(-s * q0, y - q0 * .86, z0), (s * q1, y - q1 * .86, z1)], .035, h, False)
            rohr([(s * q0, y - q0 * .86, z0), (s * q1, y + q1 * .86, z1)], .03, h, False)
        rohr([(-q1, y - q1 * .86, z1), (q1, y - q1 * .86, z1)], .035, h, False)
    for i in range(8):
        box(-.62 + i * .177, y, 2.25, .165, 1.2, .07, M("#b98a54", "holz", streu=.1), .01)
    for i in range(8):
        box(-.6 + i * .171, y - .57, 2.32, .15, .04, .48, M("#c9955a", "holz", streu=.1), .01)
    for s in (-1, 1):
        for i in range(7):
            box(s * .66, y - .48 + i * .16, 2.32, .04, .14, .48, M("#c9955a", "holz", streu=.1), .01)
    box(0, y - .6, 2.8, 1.4, .1, .06, h)
    box(0, y + .3, 2.35, .95, .05, .95, M("#4a3326"))
    e = [(-.95, y - .7, 3.3), (.95, y - .7, 3.3), (.95, y + .75, 3.3), (-.95, y + .75, 3.3)]
    sp = (0, y, 3.95)
    for i in (2, 1, 3, 0):
        strohflaeche(e[i], e[(i + 1) % 4], sp, sp, dichte=30)
    laubk = Vector(sp)
    for i in range(14):
        a = i * PI / 7
        rohr([laubk, laubk + Vector((math.cos(a) * .2, math.sin(a) * .16, -.12))], .03, M("#cfa04e", "holz"), False)
    ball(*sp, .08, h)
    for s in (-.17, .17):
        rohr([(s, y - .98, 0), (s, y - .56, 2.4)], .032, h, False)
    for i in range(9):
        t = (i + .6) / 9.4
        rohr([(-.17, y - .98 + .42 * t, 2.4 * t), (.17, y - .98 + .42 * t, 2.4 * t)], .024, h, False)
    zyl(.4, y - .62, 2.86, .09, .14, M("#ffcf6a", leucht=1.0))
    zyl(.4, y - .62, 2.99, .11, .05, M("#3d3540"), .03)
    holzkiste(-.55, .16, 0, .36, .32, .32)
    gruenzeug(-.8, .9, .12, 6)

# ================================================================ Rendern und Packen


def szene_rendern(name, samples):
    global R
    _netze.clear()
    R = random.Random(name)
    s = g.neue_szene(samples)
    s.render.threads_mode = "FIXED"
    s.render.threads = int(os.environ.get("KUNST_THREADS", 2))
    sonne = bpy.data.objects["Sonne"]  # etwas steiler von links als bei den Figuren: hohe Häuser werfen sonst zwei Felder Schatten
    sonne.rotation_euler.y = math.radians(-17)
    sonne.data.angle = math.radians(9)
    SPRITES[name][0]()
    bpy.context.view_layer.update()
    xm, oben, unten = 0.5, 0.5, 0
    for o in s.objects:
        if o.type in ("LIGHT", "CAMERA"):
            continue
        for e in o.bound_box:
            p = o.matrix_world @ Vector(e)
            schirm = p.y + p.z * 0.7071
            xm = max(xm, -p.x, p.x + max(0, p.z) * 0.36)
            oben, unten = max(oben, schirm), min(unten, schirm)
    breite, hoehe = 2 * xm + 0.5, oben - unten + 0.6
    datei = CACHE / f"{name}.png"
    roh = CACHE / f"_{name}.png"  # getrennt, damit ein gleichzeitiges Packen nie halbfertige Bilder liest
    a = g.rendern(roh, breite, hoehe, unten=0.3 - unten)
    nachbearbeiten(roh, datei, a, name)
    roh.unlink()


def nachbearbeiten(roh, datei, a, name):
    """Schatten einfärben, Farben auffrischen, leicht schärfen, auf den Inhalt zuschneiden."""
    from PIL import Image, ImageFilter
    bild = Image.open(roh).convert("RGBA")
    d = np.asarray(bild).astype(np.float32) / 255
    rgb, al = d[..., :3], d[..., 3:]
    grau = rgb @ np.array([.3, .59, .11])[:, None]
    rgb = np.clip(grau + (rgb - grau) * 1.16, 0, 1)
    rgb = np.clip(rgb + (rgb - .5) * .06 * (1 - np.abs(2 * rgb - 1)) * 2, 0, 1)
    schatten = (al < .97) & (d[..., :3].max(-1, keepdims=True) < .06)
    al = np.where(schatten, np.clip((al - .05) * .8, 0, .52), al)
    rgb = np.where(schatten, np.array([.10, .07, .20]), rgb)
    al[al < .02] = 0
    if SPRITES[name][2].get("glut"):  # Leuchtreklame überstrahlt ihre Umgebung
        satt = (rgb.max(-1) > .96) & (rgb.min(-1) < .7) & (al[..., 0] > .9)
        quelle = Image.fromarray((np.where(satt[..., None], rgb, 0) * 255).astype(np.uint8))
        for radius, staerke in ((5, .7), (18, .7)):
            schein = np.asarray(quelle.filter(ImageFilter.GaussianBlur(radius))).astype(np.float32) / 255 * staerke
            rgb = 1 - (1 - rgb) * (1 - schein)
    if name == "zaun_v":
        zeile = np.arange(al.shape[0])[:, None, None]
        al = np.where(schatten & ((zeile < a["ay"] - 96) | (zeile >= a["ay"])), 0, al)
    aus = Image.fromarray((np.concatenate([rgb, al], -1) * 255 + .5).astype(np.uint8), "RGBA")
    farbe = aus.convert("RGB").filter(ImageFilter.UnsharpMask(1.2, 70, 2))
    farbe.putalpha(aus.getchannel("A"))
    kasten = farbe.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    x0, y0 = max(0, kasten[0] - 2), max(0, kasten[1] - 2)
    x1, y1 = min(farbe.width, kasten[2] + 2), min(farbe.height, kasten[3] + 2)
    if name == "zaun_h":  # muss nahtlos sein: exakt ein Feld
        x0, x1 = a["ax"] - 48, a["ax"] + 48
    farbe.crop((x0, y0, x1, y1)).save(datei)
    (CACHE / f"{name}.json").write_text(json.dumps({"ax": a["ax"] - x0, "ay": a["ay"] - y0}))


def packen(breite=4096, hoehe=4096, rand=2):
    """Regalweise in den Atlas; ein zweiter Atlas nur, wenn es nicht passt (Feld `datei`)."""
    from PIL import Image
    teile = [(n, Image.open(CACHE / f"{n}.png"), json.loads((CACHE / f"{n}.json").read_text())) for n in SPRITES if (CACHE / f"{n}.json").exists()]
    fehlt = [n for n in SPRITES if n not in {t[0] for t in teile}]
    if fehlt:
        print("FEHLT:", *fehlt)
    teile.sort(key=lambda t: (-t[1].height, -t[1].width))
    blaetter, eintraege = [], {}
    for n, b, a in teile:
        for nr, bl in enumerate(blaetter + [None]):
            if bl is None:
                bl = {"linie": [(0, 0, breite)]}
                blaetter.append(bl)
            platz = _platz(bl["linie"], b.width + rand, b.height + rand, breite, hoehe)
            if platz:
                break
        x, y = platz
        _belegen(bl["linie"], x, y + b.height + rand, b.width + rand)
        eintraege[n] = (nr, x, y, b, a)
    aus = {"massstab": 2, "bilder": {}}
    for nr in range(len(blaetter)):
        meine = [e for e in eintraege.values() if e[0] == nr]
        atlas = Image.new("RGBA", (max(e[1] + e[3].width for e in meine), max(e[2] + e[3].height for e in meine)))
        for _, x, y, b, _a in meine:
            atlas.paste(b, (x, y))
        datei = "bauten.webp" if nr == 0 else f"bauten{nr + 1}.webp"
        atlas.save(WURZEL / "bilder" / datei, quality=88, method=6, alpha_quality=90)
        print(datei, atlas.size, round((WURZEL / "bilder" / datei).stat().st_size / 1e6, 2), "MB")
    for n in SPRITES:
        if n in eintraege:
            nr, x, y, b, a = eintraege[n]
            aus["bilder"][n] = {"x": x, "y": y, "w": b.width, "h": b.height, "ax": a["ax"], "ay": a["ay"], "felder": list(SPRITES[n][1]),
                                **({"datei": f"bauten{nr + 1}.webp"} if nr else {})}
    zeilen = ",\n".join(f'    {json.dumps(n)}: {json.dumps(e)}' for n, e in aus["bilder"].items())
    (WURZEL / "bilder" / "bauten.json").write_text('{\n  "massstab": 2,\n  "bilder": {\n' + zeilen + "\n  }\n}\n")


def _platz(linie, b, h, breite, hoehe):
    """Skyline-Packer: tiefste (dann linkeste) Stelle für b x h."""
    beste = None
    for x, _, _ in linie:
        if x + b > breite:
            continue
        y = max(sy for sx, sy, sb in linie if sx < x + b and sx + sb > x)
        if y + h <= hoehe and (beste is None or (y, x) < (beste[1], beste[0])):
            beste = (x, y)
    return beste


def _belegen(linie, x, y, b):
    neu = [(x, y, b)]
    for sx, sy, sb in linie:
        if sx < x:
            neu.append((sx, sy, min(sb, x - sx)))
        if sx + sb > x + b:
            s = max(sx, x + b)
            neu.append((s, sy, sx + sb - s))
    linie[:] = sorted(neu)


def main():
    args = sys.argv[1:]
    schalter = {a for a in args if a.startswith("--")}
    namen = [a for a in args if not a.startswith("--")]
    unbekannt = [n for n in namen if n not in SPRITES]
    if unbekannt:
        sys.exit(f"Unbekannt: {unbekannt}. Möglich: {', '.join(SPRITES)}")
    CACHE.mkdir(parents=True, exist_ok=True)
    if "--packen" not in schalter:
        for n in namen or [n for n in SPRITES if not (CACHE / f"{n}.json").exists()]:
            t = time.time()
            szene_rendern(n, int(os.environ.get("KUNST_SAMPLES", 40)))
            print(n, round(time.time() - t, 1), "s", flush=True)
    if "--nur-rendern" not in schalter:
        packen()


if __name__ == "__main__":
    main()
