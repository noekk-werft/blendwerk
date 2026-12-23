"""PLM-Abgleich, Teil 1 (läuft in Blender, speichert die .blend NIE).

Aufruf:
  blender.exe -b <datei.blend> --factory-startup -P blender_probe.py -- <auftrag.json>

auftrag.json: {"out": "<ergebnis.json>", "thumbdir": "<ordner>", "items": [
    {"key": "KI-DS-0001", "object": "Kiste_Deckel"}  oder  {"key": "...", "collection": "Name"} ]}
Maße in mm, wenn die Szene mit unit_scale 0.001 arbeitet (Kiste), sonst Blender-Einheiten * unit_scale * 1000.
"""
import sys, json, os, datetime, math
import bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blender_einbau
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
job = json.load(open(argv[0], encoding="utf-8"))
blender_einbau.BEKANNT = job.get("bekannt", {})
sc = bpy.context.scene
to_mm = sc.unit_settings.scale_length * 1000.0
blend_path = bpy.data.filepath
result = {
    "blend": blend_path,
    "blend_mtime": datetime.datetime.fromtimestamp(os.path.getmtime(blend_path)).isoformat(timespec="seconds"),
    "blender": bpy.app.version_string,
    "items": {},
}


def objects_of(item):
    if "object" in item:
        o = bpy.data.objects.get(item["object"])
        return [o] if o else []
    c = bpy.data.collections.get(item["collection"])
    # ganz abgeschaltete Objekte (Ansicht und Rendern) gehören nicht zum Teil
    return [o for o in c.all_objects if not (o.hide_viewport and o.hide_render)] if c else []


def custom_props(idb):
    return {k: idb[k] for k in idb.keys() if not k.startswith("_") and isinstance(idb[k], (str, int, float, bool))}


def benennungen(key, props):
    """Alle Benennungen zu einer Teilenummer: Bei mehreren Einbaustellen reicht es, den Namen an einem Objekt zu ändern."""
    ids = [i for i in list(bpy.data.objects) + list(bpy.data.collections) if not i.library and str(i.get("teilenummer", "")).strip() == key]
    return sorted({str(n).strip() for n in [props.get("benennung")] + [i.get("benennung") for i in ids] if str(n or "").strip()})


def probe(item):
    objs = objects_of(item)
    if not objs:
        return {"gefunden": False}
    mn = Vector((1e18,) * 3); mx = Vector((-1e18,) * 3)
    tris = 0; mats = set()
    for o in objs:
        if o.type == "MESH":
            o.data.calc_loop_triangles()
            tris += len(o.data.loop_triangles)
            for m in o.data.materials:
                if m: mats.add(m.name)
        for corner in o.bound_box:
            w = o.matrix_world @ Vector(corner)
            mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
    dim = [round((mx[i] - mn[i]) * to_mm, 2) for i in range(3)]
    # PLM-14: Volumen des ausgewerteten Meshs (Modifikatoren angewandt) in Weltkoordinaten
    import bmesh
    vol, offen = 0.0, 0
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        if o.type != "MESH":
            continue
        bm = bmesh.new()
        try:
            bm.from_object(o, dg)
        except ValueError:  # in der Ansicht abgeschaltet: Blender wertet es nicht aus, Netz ohne Modifikatoren nehmen
            bm.from_mesh(o.data)
        bm.transform(o.matrix_world)
        vol += bm.calc_volume(signed=False)
        offen += sum(1 for e in bm.edges if not e.is_manifold)
        bm.free()
    props = custom_props(objs[0]) if "object" in item else custom_props(bpy.data.collections[item["collection"]])
    return {"gefunden": True, "objekte": len(objs), "dreiecke": tris, "masse_mm": dim,
            "volumen_cm3": round(vol * to_mm ** 3 / 1000.0, 3), "offene_kanten": offen,
            "materialien": sorted(mats), "eigenschaften": props, "benennungen": benennungen(item["key"], props)}


def render_thumb(item, path):
    objs = objects_of(item)
    if not objs:
        return False
    keep = set(objs)
    saved = {}
    for o in bpy.data.objects:
        saved[o.name] = o.hide_render
        o.hide_render = o not in keep
    mn = Vector((1e18,) * 3); mx = Vector((-1e18,) * 3)
    for o in objs:
        for corner in o.bound_box:
            w = o.matrix_world @ Vector(corner)
            mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
    center = (mn + mx) / 2
    size = max((mx - mn).length, 1e-6)
    cam_data = bpy.data.cameras.new("plm_cam"); cam = bpy.data.objects.new("plm_cam", cam_data)
    sc.collection.objects.link(cam)
    cam_data.type = "ORTHO"; cam_data.ortho_scale = size * 1.05
    cam.location = center + Vector((1, -1.2, 0.8)).normalized() * size * 3
    cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam_data.clip_end = size * 20
    sc.camera = cam
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"; sc.display.shading.color_type = "SINGLE"
    sc.display.shading.single_color = (0.75, 0.78, 0.82)
    sc.render.film_transparent = False
    sc.render.resolution_x, sc.render.resolution_y = 640, 480
    sc.render.image_settings.file_format = "PNG"
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for o in bpy.data.objects:
        if o.name in saved:
            o.hide_render = saved[o.name]
    bpy.data.objects.remove(cam)
    return True


os.makedirs(job["thumbdir"], exist_ok=True)
if job.get("discover"):  # Teile auch an ihrer Teilenummer erkennen, ohne Eintrag in plm_config.json
    known = {i["key"] for i in job["items"]}
    for kind, coll in (("object", bpy.data.objects), ("collection", bpy.data.collections)):
        for ids in coll:
            if ids.library:  # verlinkte Vorlage, das Teil gehört zu der anderen Datei
                continue
            key = ids.get("teilenummer")
            if isinstance(key, str) and key.strip() and key.strip() not in known:
                o = blender_einbau.bezug({"key": key.strip()})[0]
                job["items"].append({"key": key.strip(), kind: o.name if o and kind == "object" else ids.name}); known.add(key.strip())


def einbau(item):
    """PLM-31: Lage jeder Einbaustelle in mm und Grad, wie im Reiter Element."""
    aus = []
    for s in blender_einbau.stellen(item)[1]:
        ort, dreh = s["matrix"].to_translation(), s["matrix"].to_euler("XYZ")
        lage = {"lage_" + a: round(ort[i] * to_mm, 3) + 0.0 for i, a in enumerate("xyz")}
        lage.update({"dreh_" + a: round(math.degrees(dreh[i]), 4) + 0.0 for i, a in enumerate("xyz")})
        aus.append({"objekt": s["objekt"], "lage": lage, "fehler": s["fehler"]})
    return aus


for item in job["items"]:
    info = probe(item)
    if info.get("gefunden"):
        info["einbau"] = einbau(item)
    if info.get("gefunden") and job.get("thumbs", True):
        tp = os.path.join(job["thumbdir"], "%s_%s.png" % (item["key"], job.get("tag", "stand")))
        info["vorschau"] = tp if render_thumb(item, tp) else None
    result["items"][item["key"]] = info
json.dump(result, open(job["out"], "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("PLM|FERTIG|%s" % job["out"])
