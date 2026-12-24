"""PLM-51, Teil Blender: liest aus früheren Ständen von Blender-Dateien, welche Teile darin stecken und welche Form sie haben.
Läuft in Blender, speichert die .blend NIE.

  blender.exe -b --factory-startup -P blender_version.py -- <auftrag.json>

auftrag.json: {"out": "<ergebnis.jsonl>", "dateien": [{"id": "...", "pfad": "...", "items": [...], "stl": {"KI-DS-0001": "<ziel.stl>"}}]}
items sind Teile ohne Eigenschaft "teilenummer", wie in plm_config.json. Je Datei eine Zeile {"id", "teile": {Nummer: {"form", "revision"}}}.
Ein Teil wird in seiner eigenen Lage gelesen, in mm: ohne Ort und Drehung des Objekts, aber mit dessen Skalierung und allen Modifikatoren.
"""
import json, os, sys
import bpy
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blender_einbau
from mathutils import Matrix

blender_einbau.UMGEZOGEN.clear()  # hier zählt, was damals in der Datei stand
KOERPER = {"MESH", "CURVE", "SURFACE", "META", "FONT"}


def teile(items):
    """{Teilenummer: (Lage, [Objekte])} aller Teile, die in dieser Datei selbst liegen."""
    wahl = {i["key"]: i for i in items}
    for ids in list(bpy.data.objects) + list(bpy.data.collections):
        nr = blender_einbau.nummer(ids)
        if nr and not ids.library:
            wahl.setdefault(nr, {"key": nr})
    aus = {}
    for nr, item in wahl.items():
        o, c = blender_einbau.bezug(item)
        if o and not o.library:
            aus[nr] = (blender_einbau.starr(o.matrix_world)[0], [o] + [k for k in o.children_recursive if "teilenummer" not in k])
        elif c and not c.library:
            aus[nr] = (Matrix.Identity(4), [x for x in c.all_objects if not blender_einbau.aus(x)])
    return {nr: (m, [o for o in objs if o.type in KOERPER]) for nr, (m, objs) in aus.items()}


def netz(lage, objs, dg):
    """Ecken in mm und Dreiecke aller Objekte des Teils, in seiner eigenen Lage."""
    mm = bpy.context.scene.unit_settings.scale_length * 1000.0; ecken, drei, n = [], [], 0
    for o in objs:
        e = o.evaluated_get(dg)
        try:
            me = e.to_mesh()
        except RuntimeError:
            continue
        if me and len(me.vertices):
            me.calc_loop_triangles()
            v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", v)
            t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get("vertices", t)
            m = np.array(lage.inverted() @ o.matrix_world); v = v.reshape(-1, 3).astype(np.float64) @ m[:3, :3].T + m[:3, 3]; t = t.reshape(-1, 3)
            if np.linalg.det(m[:3, :3]) < 0:  # gespiegelt skaliert, Flächen wieder nach außen drehen
                t = t[:, ::-1]
            ecken.append(v * mm); drei.append(t + n); n += len(v)
        e.to_mesh_clear()
    return (np.concatenate(ecken), np.concatenate(drei)) if ecken else (np.zeros((0, 3)), np.zeros((0, 3), np.int32))


def form(v, t):
    """Kennwerte der Form in mm, unabhängig von Ort und Drehung. Damit fällt ein verschobener Ursprung nicht als Änderung auf.
    n = Zahl der Ecken und Dreiecke, e = Abstände der Ecken vom Schwerpunkt, f = Fläche, Volumen und Verteilung der Fläche, h = Händigkeit."""
    if not len(t):
        return None
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; k = np.cross(b - a, c - a); fl = np.linalg.norm(k, axis=1) / 2; A = fl.sum()
    if A <= 0:
        return None
    mitte = ((a + b + c) / 3 * fl[:, None]).sum(0) / A; a, b, c = a - mitte, b - mitte, c - mitte; s = a + b + c
    kov = sum((x * fl[:, None]).T @ x for x in (a, b, c, s)) / 12 / A
    vol = abs(np.einsum("ij,ij->i", a, np.cross(b, c)).sum()) / 6
    d = v[np.unique(t)] - mitte; r = np.linalg.norm(d, axis=1); hoch = max(r.max(), 1e-9)
    q = s / 3 / hoch; w = np.linalg.norm(q, axis=1); p = [(q * (fl * w ** i)[:, None]).sum(0) / A for i in (1, 2, 4)]
    h = float(np.linalg.det(np.array([x / max(np.linalg.norm(x), 1e-12) for x in p]))) if min(np.linalg.norm(x) for x in p) > 1e-3 else 0.0
    return {"n": [int(len(d)), int(len(t))], "e": [float(r.mean()), float((r ** 2).mean() ** .5), float((r ** 3).mean() ** (1 / 3)), float(hoch)],
            "f": [float(A ** .5), float(vol ** (1 / 3))] + [float(max(x, 0) ** .5) for x in np.linalg.eigvalsh(kov)], "h": int(np.sign(h)) if abs(h) > 1e-3 else 0}


def stl(pfad, v, t):
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    z = np.zeros(len(t), dtype=[("w", "<f4", (4, 3)), ("x", "<u2")]); z["w"][:, 0] = n
    for i in range(3):
        z["w"][:, i + 1] = v[t[:, i]]
    with open(pfad + ".neu", "wb") as fh:
        fh.write(b"Blendwerk".ljust(80, b" ") + np.uint32(len(t)).tobytes() + z.tobytes())
    os.replace(pfad + ".neu", pfad)


job = json.load(open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8"))
with open(job["out"], "a", encoding="utf-8") as raus:
    for d in job["dateien"]:
        zeile = {"id": d["id"], "teile": {}}
        try:
            bpy.ops.wm.open_mainfile(filepath=d["pfad"], load_ui=False)
            alle = teile(d.get("items", [])); szene = bpy.context.scene
            for _, objs in alle.values():  # nur im Speicher: Ausgeblendetes rechnet Blender sonst ohne Modifikatoren
                for o in objs:
                    o.hide_viewport = False
                    if o.name not in szene.collection.objects:
                        szene.collection.objects.link(o)
            bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
            for nr, (lage, objs) in alle.items():
                if d.get("stl") and nr not in d["stl"]:
                    continue
                v, t = netz(lage, objs, dg); f = form(v, t)
                if not f:
                    continue
                if d.get("stl"):
                    stl(d["stl"][nr], v, t)
                traeger = [i for i in list(bpy.data.objects) + list(bpy.data.collections) if blender_einbau.nummer(i) == nr and i.get("revision")]
                zeile["teile"][nr] = {"form": f, "revision": str(traeger[0]["revision"]) if traeger else ""}
        except Exception as e:  # ein unlesbarer Stand darf die übrigen nicht aufhalten
            zeile["fehler"] = str(e)[-300:]
        raus.write(json.dumps(zeile, ensure_ascii=False) + "\n"); raus.flush()
print("PLM|FERTIG|%s" % job["out"])
