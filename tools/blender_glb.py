"""PLM-07, Teil Blender: exportiert einzelne Teile als GLB (läuft in Blender, speichert die .blend NIE).

  blender.exe -b <datei.blend> --factory-startup -P blender_glb.py -- <auftrag.json>

auftrag.json: {"out": "<ergebnis.json>", "dir": "<zielordner>", "items": [{"key": "KI-DS-0001", "object": "..."} | {"key": ..., "collection": ...} | {"key": ...}]}
Ohne object/collection wird das Teil an seiner Eigenschaft "teilenummer" gesucht.
Jedes Teil wird mit angewandten Modifikatoren in Weltlage exportiert, in Metern (glTF-Standard),
damit Teile aus verschiedenen Dateien in einer Szene zusammenpassen.
"""
import sys, json, os
import bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blender_einbau
from mathutils import Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
job = json.load(open(argv[0], encoding="utf-8"))
blender_einbau.BEKANNT = job.get("bekannt", {})
scale = Matrix.Scale(bpy.context.scene.unit_settings.scale_length, 4)
dg = bpy.context.evaluated_depsgraph_get()


def sichtbare(c):
    # ganz abgeschaltete Objekte (Ansicht und Rendern) gehören nicht zum Teil
    return [o for o in c.all_objects if not (o.hide_viewport and o.hide_render)]


def finde(item):
    if item.get("object"):
        o = bpy.data.objects.get(item["object"]); return [o] if o else []
    if item.get("collection"):
        c = bpy.data.collections.get(item["collection"]); return sichtbare(c) if c else []
    o, c = blender_einbau.bezug(item)
    if o:
        return [o] + [k for k in o.children_recursive if "teilenummer" not in k]
    return sichtbare(c) if c else []


ergebnis = {}
for item in job["items"]:
    ref, stellen = blender_einbau.stellen(item)  # vor dem Export lesen, er ändert die Szene im Speicher
    m1 = bpy.context.scene.unit_settings.scale_length
    objs = [o for o in finde(item) if o.type in {"MESH", "CURVE", "SURFACE", "META", "FONT"}]
    if not objs:
        ergebnis[item["key"]] = {"gefunden": False}; continue
    sc = bpy.context.scene; vl = bpy.context.view_layer; neue = []
    coll = bpy.data.collections.new("plm_glb_export"); sc.collection.children.link(coll)
    for o in objs:
        try:
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=False, depsgraph=dg)
        except RuntimeError:
            continue
        me.transform(scale @ o.matrix_world)
        if o.matrix_world.determinant() < 0:
            me.flip_normals()
        neu = bpy.data.objects.new(o.name, me)
        coll.objects.link(neu); neue.append(neu)
    ziel = os.path.join(job["dir"], item["key"] + ".glb")
    vl.active_layer_collection = vl.layer_collection.children[coll.name]
    for o in bpy.data.objects:  # nur im Speicher, die Datei wird nie gespeichert
        o.hide_render = o not in neue
    if True:
        bpy.ops.export_scene.gltf(filepath=ziel, export_format="GLB", use_selection=False, use_active_collection=True, use_active_collection_with_nested=False, use_renderable=True, use_visible=False,
                                  export_apply=True, export_yup=True, export_cameras=False, export_lights=False)
    ergebnis[item["key"]] = {"gefunden": True, "glb": ziel, "objekte": len(objs), "bezug": blender_einbau.zeilen(ref, m1),
                             "stellen": {s["objekt"]: blender_einbau.zeilen(s["matrix"], m1) for s in stellen if not s["fehler"]}}
    for n in neue:
        me = n.data; bpy.data.objects.remove(n); bpy.data.meshes.remove(me)
    bpy.data.collections.remove(coll)
    dg = bpy.context.evaluated_depsgraph_get()
json.dump({"blend": bpy.data.filepath, "items": ergebnis}, open(job["out"], "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("PLM|FERTIG|%s" % job["out"])
