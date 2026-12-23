"""Gemeinsame Kamera, Licht, Materialien und Export für alle Sprites (Blender als Python-Modul, `pip install bpy`).

Einheiten: 1 Blender-Einheit = 1 Feld = 48 Spielpixel, gerendert in doppelter Auflösung (96 px).
Achsen: x nach rechts, y vom Betrachter weg (im Spiel nach oben), z in die Höhe. Vorderseiten zeigen nach -y.
Der Ursprung (0,0,0) ist der Ankerpunkt: die Bodenmitte der VORDERKANTE. Ein Gebäude mit 4x3 Feldern
steht also bei x -2..2 und y 0..3.
"""
import math
import bpy
from mathutils import Vector

FELD = 96
NEIGUNG = math.radians(45)  # Kamera über dem Horizont
_y = 1 / math.sin(NEIGUNG)  # gleicht die Verkürzung aus, damit die Grundfläche auf quadratische Felder passt


def neue_szene(samples=48):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.render.film_transparent = True
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("Himmel")
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.75, 1.0, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.5
    sonne = bpy.data.objects.new("Sonne", bpy.data.lights.new("Sonne", "SUN"))
    sonne.data.energy = 2.7
    sonne.data.angle = math.radians(4)
    sonne.data.color = (1.0, 0.92, 0.78)
    sonne.rotation_euler = (math.radians(30), math.radians(-26), 0)  # von links oben vorne
    s.collection.objects.link(sonne)
    return s


def material(name, farbe, rauheit=0.75, metall=0.0, leuchten=0.0, variation=0.04):
    """Farbe als '#rrggbb'. Leichte Farbvariation lässt Flächen handgemalt statt nach Plastik aussehen."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    rgb = [int(farbe[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Roughness"].default_value = rauheit
    b.inputs["Metallic"].default_value = metall
    b.inputs["Base Color"].default_value = (*lin, 1)
    if leuchten:
        b.inputs["Emission Color"].default_value = (*lin, 1)
        b.inputs["Emission Strength"].default_value = leuchten
    elif variation:
        rausch = n.new("ShaderNodeTexNoise")
        rausch.inputs["Scale"].default_value = 3.5
        rampe = n.new("ShaderNodeValToRGB")
        rampe.color_ramp.elements[0].position = 0.35
        rampe.color_ramp.elements[1].position = 0.65
        rampe.color_ramp.elements[0].color = (*[c * (1 - variation * 2.5) for c in lin], 1)
        rampe.color_ramp.elements[1].color = (*[min(1, c * (1 + variation * 2.5)) for c in lin], 1)
        l.new(rausch.outputs[0], rampe.inputs[0])
        l.new(rampe.outputs[0], b.inputs["Base Color"])
    return m


def _fertig(o, mat, kante):
    o.data.materials.append(mat)
    if kante:
        f = o.modifiers.new("Kante", "BEVEL")
        f.width = kante
        f.segments = 3
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def quader(mitte, groesse, mat, kante=0.03, drehung=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=mitte, rotation=drehung)
    o = bpy.context.object
    o.scale = groesse
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _fertig(o, mat, kante)


def zylinder(mitte, radius, hoehe, mat, kante=0.02, drehung=(0, 0, 0), ecken=32, radius_oben=None):
    bpy.ops.mesh.primitive_cone_add(vertices=ecken, radius1=radius, radius2=radius if radius_oben is None else radius_oben,
                                    depth=hoehe, location=mitte, rotation=drehung)
    return _fertig(bpy.context.object, mat, kante)


def kugel(mitte, radius, mat, skala=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=radius, location=mitte)
    bpy.context.object.scale = skala
    return _fertig(bpy.context.object, mat, 0)


def netz(name, ecken, flaechen, mat, kante=0.02):
    d = bpy.data.meshes.new(name)
    d.from_pydata(ecken, [], flaechen)
    d.update()
    o = bpy.data.objects.new(name, d)
    bpy.context.collection.objects.link(o)
    return _fertig(o, mat, kante)


def rendern(datei, breite, hoehe, unten=0.6, schatten=True):
    """Rendert die Szene. Bildgröße in Feldern; `unten` = Felder unterhalb des Ankers (Platz für Schatten).

    Gibt den Anker in Pixeln des fertigen Bildes zurück: {'w','h','ax','ay'}.
    """
    s = bpy.context.scene
    if schatten and "Boden" not in bpy.data.objects:
        bpy.ops.mesh.primitive_plane_add(size=200)
        bpy.context.object.name = "Boden"
        bpy.context.object.is_shadow_catcher = True
    # Alles in y strecken: Die geneigte Kamera staucht es wieder auf quadratische Felder zusammen.
    halter = bpy.data.objects.get("Halter")
    if not halter:
        halter = bpy.data.objects.new("Halter", None)
        s.collection.objects.link(halter)
        for o in list(s.objects):
            if o.parent is None and o.type != "LIGHT" and o.type != "CAMERA" and o is not halter:
                o.parent = halter
        halter.scale = (1, _y, 1)
    kam = bpy.data.objects.get("Kamera")
    if not kam:
        kam = bpy.data.objects.new("Kamera", bpy.data.cameras.new("Kamera"))
        s.collection.objects.link(kam)
        kam.data.type = "ORTHO"
        kam.rotation_euler = (math.pi / 2 - NEIGUNG, 0, 0)
        s.camera = kam
    s.render.resolution_x = round(breite * FELD)
    s.render.resolution_y = round(hoehe * FELD)
    kam.data.ortho_scale = max(breite, hoehe)
    kam.data.clip_end = 500
    hoch = Vector((0, math.sin(NEIGUNG), math.cos(NEIGUNG)))
    blick = Vector((0, math.cos(NEIGUNG), -math.sin(NEIGUNG)))
    kam.location = hoch * (hoehe / 2 - unten) - blick * 100
    s.render.filepath = str(datei)
    bpy.ops.render.render(write_still=True)
    return {"w": s.render.resolution_x, "h": s.render.resolution_y,
            "ax": s.render.resolution_x // 2, "ay": round((hoehe - unten) * FELD)}
