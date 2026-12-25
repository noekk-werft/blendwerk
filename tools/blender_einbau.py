"""PLM-31: Einbaustellen eines Teils in der geöffneten Blender-Datei (läuft in Blender, ändert nichts).

Eine Einbaustelle ist jedes Objekt mit derselben Eigenschaft "teilenummer" (verknüpfte Kopie, Alt+D) oder, wenn das Teil
eine Sammlung ist, die Sammlung selbst und jede Sammlungsinstanz. Die Lage ist der Objektursprung in Weltkoordinaten.
"""
import json, os
import bpy
from mathutils import Matrix


BEKANNT = {}  # Teilenummer -> Objektnamen, die schon in LOs stehen (setzt der Auftrag)


try:  # PLM-56: In der Datei steht vielleicht noch die Nummer von vor dem Umzug in ein anderes Projekt
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "plm_config.json"), encoding="utf-8") as fh:
        UMGEZOGEN = json.load(fh).get("umgezogen", {})
except (OSError, ValueError):
    UMGEZOGEN = {}


def nummer(ids):
    n = str(ids.get("teilenummer", "") or "").strip()
    return UMGEZOGEN.get(n, n)


def aus(o):
    return o.hide_viewport and o.hide_render


def starr(m):
    """Matrix ohne Skalierung (Lage in Blender-Einheiten) und die Skalierung dazu."""
    ort, dreh, skal = m.decompose()
    return Matrix.LocRotScale(ort, dreh, None), skal


def bezug(item):
    """(Objekt oder None, Sammlung oder None), an dem die Geometrie des Teils hängt."""
    if item.get("object"):
        return bpy.data.objects.get(item["object"]), None
    if item.get("collection"):
        return None, bpy.data.collections.get(item["collection"])
    treffer = [o for o in bpy.data.objects if nummer(o) == item["key"]]
    if treffer:  # Original erkennen: schon in einem LO genannt, sonst die Form, die am häufigsten vorkommt
        form = lambda o: (o.data.name if o.data else "", tuple(round(s, 4) for s in o.matrix_world.to_scale()))
        formen = [form(o) for o in treffer]
        return min(treffer, key=lambda o: (aus(o), o.name not in BEKANNT.get(item["key"], ()), -formen.count(form(o)), len(o.name), o.name)), None
    return None, next((c for c in bpy.data.collections if nummer(c) == item["key"]), None)


def sichtbare(c):
    # ganz abgeschaltete Objekte (Ansicht und Rendern) gehören nicht zum Teil
    return [o for o in c.all_objects if not aus(o)]


def finde(item):
    """Alle Objekte mit Form, aus denen das Teil besteht."""
    if item.get("object"):
        o = bpy.data.objects.get(item["object"]); alle = [o] if o else []
    elif item.get("collection"):
        c = bpy.data.collections.get(item["collection"]); alle = sichtbare(c) if c else []
    else:
        o, c = bezug(item)
        alle = [o] + [k for k in o.children_recursive if "teilenummer" not in k] if o else sichtbare(c) if c else []
    return [o for o in alle if o.type in {"MESH", "CURVE", "SURFACE", "META", "FONT"}]


def stellen(item):
    """Liefert (Bezugsmatrix, [{"objekt", "matrix", "fehler"}]). fehler = Grund, warum es nicht dasselbe Teil sein kann."""
    o, c = bezug(item)
    if o:
        ref, skal = starr(o.matrix_world)
        liste = []
        for x in bpy.data.objects:
            if x is not o and nummer(x) != item["key"] or aus(x) and x is not o or not x.users_scene:
                continue
            m, s = starr(x.matrix_world)
            fehler = ""
            if (s - skal).length > 1e-4 * max(1.0, skal.length):
                fehler = "ist anders skaliert oder gespiegelt"
            elif x.data is not o.data and (x.type != o.type or x.type == "MESH" and len(x.data.vertices) != len(o.data.vertices)
                                           or (x.dimensions - o.dimensions).length > 1e-4 * max(o.dimensions.length, 1e-9)):
                fehler = "hat eine andere Form"
            liste.append({"objekt": x.name, "matrix": m, "fehler": fehler})
        liste.sort(key=lambda e: (e["objekt"] != o.name, e["objekt"]))
        return ref, liste
    if c:
        liste = [] if c.hide_viewport and c.hide_render else [{"objekt": c.name, "matrix": Matrix.Identity(4), "fehler": ""}]
        for x in bpy.data.objects:
            if x.instance_type == "COLLECTION" and x.instance_collection is c and not aus(x) and x.users_scene:
                m, s = starr(x.matrix_world @ Matrix.Translation(-c.instance_offset))
                liste.append({"objekt": x.name, "matrix": m, "fehler": "" if max(abs(v - 1) for v in s) < 1e-4 else "ist anders skaliert oder gespiegelt"})
        return Matrix.Identity(4), liste
    return Matrix.Identity(4), []


def zeilen(m, faktor):
    """4×4 als Liste, Verschiebung mit faktor umgerechnet (z. B. in Meter)."""
    r = [list(z) for z in m]
    for i in range(3):
        r[i][3] *= faktor
    return r
