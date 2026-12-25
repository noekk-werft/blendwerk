"""PLM-63, Teil Blender: baut eine Datei, in der eine Baugruppe aus mehreren Blender-Dateien zusammen steht.

  blender.exe -b --factory-startup -P blender_ganz.py -- <auftrag.json>

Die Teile sind aus ihren Dateien verknüpft (Link), nicht kopiert. Jede Einbaustelle ist eine Sammlungsinstanz an der Lage, die auch
die 3D-Ansicht zeigt, jede Unterbaugruppe eine Sammlung. Die Dateien der Teile werden nur gelesen. Auftrag von plm_glb.py --ganz.
"""
import json, os, sys
import bpy
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blender_einbau

job = json.load(open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8"))
blender_einbau.BEKANNT = job["bekannt"]
teile, einheiten, fehler = {}, [], []
for d in job["dateien"]:  # erst nachsehen, aus welchen Objekten jedes Teil besteht: Beim Verknüpfen sind nur Namen bekannt
    try:
        bpy.ops.wm.open_mainfile(filepath=d["blend"], load_ui=False)
    except RuntimeError as ex:
        fehler.append(os.path.basename(d["blend"])); print("PLM|LESEN|%s: %s" % (d["blend"], ex)); continue
    e = bpy.context.scene.unit_settings
    einheiten.append((e.system, e.scale_length, e.length_unit))
    for item in d["items"]:
        ref, stellen = blender_einbau.stellen(item)
        objekte = [(bpy.path.abspath(o.library.filepath) if o.library else d["blend"], o.name) for o in blender_einbau.finde(item)]
        if objekte:
            teile[item["key"]] = {"objekte": objekte, "bezug": Matrix(blender_einbau.zeilen(ref, e.scale_length)), "faktor": e.scale_length,
                                  "stellen": {s["objekt"]: Matrix(blender_einbau.zeilen(s["matrix"], e.scale_length)) for s in stellen if not s["fehler"]}}

bpy.ops.wm.read_factory_settings()
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
for c in list(bpy.data.collections):
    bpy.data.collections.remove(c)
sc = bpy.context.scene
sc.name = job["name"]; sc["blendwerk_ganz"] = job["nummer"]; sc["blendwerk_name"] = job["name"]
e = sc.unit_settings
if einheiten:  # gemessen wird wie in der ersten Datei
    e.system, e.scale_length = einheiten[0][:2]
    if e.system != "NONE":
        e.length_unit = einheiten[0][2]

namen = {}
for t in teile.values():
    for datei, name in t["objekte"]:
        namen.setdefault(datei, {})[name] = None
for datei, je in namen.items():
    with bpy.data.libraries.load(datei, link=True) as (_, ziel):
        ziel.objects = list(je)
    je.update(zip(list(je), ziel.objects))
for nr, t in teile.items():
    t["vorlage"] = bpy.data.collections.new(nr)
    for datei, name in t["objekte"]:
        o = namen[datei][name]
        if o:
            t["vorlage"].objects.link(o)

ebene, ohne = {0: sc.collection}, []
for k in job["knoten"]:
    oben = ebene[k["ebene"] - 1]
    if k["baugruppe"]:
        ebene[k["ebene"]] = c = bpy.data.collections.new("%s %s" % (k["nummer"], k["name"]))
        oben.children.link(c); continue
    t = teile.get(k["nummer"])
    if not t:
        ohne.append(k["name"]); continue
    # Lage wie in plm_glb.py: aktuell in Blender, sonst aus dem LO, sonst die des Modells
    lage = t["stellen"].get(k["objekt"]) or (Matrix(k["lage"]) if k["lage"] else t["bezug"])
    o = bpy.data.objects.new(k["stelle"] or k["name"], None)
    o.instance_type, o.instance_collection, o.empty_display_size = "COLLECTION", t["vorlage"], 0.001
    o.matrix_world = Matrix.Scale(1 / e.scale_length, 4) @ Matrix(k["eltern"]) @ lage @ t["bezug"].inverted() @ Matrix.Scale(t["faktor"], 4)
    o["teilenummer"] = k["nummer"]
    for f in ("revision", "benennung", "lo", "objekt"):
        if k.get(f):
            o[f] = k[f]
    oben.objects.link(o)
    if k["offen"]:  # noch nicht entschieden: wie in der 3D-Ansicht erst einmal aus
        o.hide_render = True; o.hide_set(True)

# Bildausschnitt: alles im Blick, mit den Farben der Teile
ecken = [i.matrix_world @ Vector(p) for i in bpy.context.evaluated_depsgraph_get().object_instances if i.is_instance and i.object.type != "EMPTY" for p in i.object.bound_box]
if ecken:
    klein, gross = (Vector(f(p[a] for p in ecken) for a in range(3)) for f in (min, max))
    groesse = (gross - klein).length
    for screen in bpy.data.screens:
        for area in screen.areas:
            for s in area.spaces:
                if s.type == "VIEW_3D":
                    s.shading.type, s.show_region_ui = "MATERIAL", True
                    s.clip_start, s.clip_end = groesse / 1000, groesse * 100
                    s.region_3d.view_location, s.region_3d.view_distance = (klein + gross) / 2, groesse * 1.4
bpy.ops.wm.save_as_mainfile(filepath=job["ziel"], relative_remap=False, compress=True)
json.dump({"fehler": fehler, "ohne": ohne, "stellen": sum(o.instance_type == "COLLECTION" for o in sc.objects)}, open(job["out"], "w", encoding="utf-8"), ensure_ascii=False)
