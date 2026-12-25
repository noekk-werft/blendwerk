"""Test der Blender-Erweiterung ohne Oberfläche: blender --background --factory-startup --python test_addon.py
„Eigenes Teil daraus machen“ muss Nummer UND gemeinsames Mesh lösen, das Original bleibt unverändert.
Dazu: Speichern während eines Abgleichs, fehlendes Python und eine lange Antwort der Skripte."""
import json, os, sys, tempfile, time, types
import bpy
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "blender"))
import blendwerk
for c in blendwerk.CLASSES:
    if c is not blendwerk.PlmPrefs:
        bpy.utils.register_class(c)
o = bpy.data.objects["Cube"]
o["teilenummer"], o["revision"], o["benennung"] = "XX-DS-0001", "v1", "Original"
k = o.copy(); bpy.context.collection.objects.link(k)  # wie Alt+D: gemeinsames Mesh, gleiche Nummer
gemeinsam = k.data is o.data
bpy.context.view_layer.objects.active = k
bpy.ops.plm.nummer_loesen()
vorher = o.data.vertices[0].co.copy()
k.data.vertices[0].co.x += 5
ok = gemeinsam and k.data is not o.data and o.data.vertices[0].co == vorher and "teilenummer" not in k and o["teilenummer"] == "XX-DS-0001"
print("Material gemeinsam:", bool(o.active_material) and o.active_material is k.active_material)
print("PANEL:", blendwerk.PLM_OT_nummer_loesen.bl_label, "|", blendwerk.PLM_OT_nummer_loesen.bl_description)
print("OK" if ok else "FEHLER", "eigenes Teil")
fehler = not ok


def pruefe(was, bed, info=""):
    global fehler
    fehler = fehler or not bed
    print("%s %s %s" % ("OK    " if bed else "FEHLER", was, "" if bed else info))


with tempfile.TemporaryDirectory() as d:
    from blendwerk import verbindung as v
    blendwerk.LOCK = os.path.join(d, "abgleich.lock")
    blendwerk.prefs = lambda: types.SimpleNamespace(tools=d, python=sys.executable, thumbs=False, commit=False)
    for n in ("plm_sync.py", "plm_blender.py"):
        open(os.path.join(d, n), "w").close()
    blendwerk.werkzeuge = lambda: (d, os.path.join(d, "kein-python.exe"))
    pruefe("Python fehlt: Meldung, keine Sperre", blendwerk.start_sync("a.blend") and not os.path.exists(blendwerk.LOCK))
    open(blendwerk.LOCK, "w").close()
    meldung = [blendwerk.start_sync(x) for x in ("a.blend", "b.blend")]
    with open(blendwerk.LOCK + ".wartet", encoding="utf-8") as fh:
        pruefe("Speichern während eines Abgleichs wird vorgemerkt", all(meldung) and fh.read().split() == ["a.blend", "b.blend"], meldung)
    # 5000 umgezogene Nummern sind rund 150 KB, durch eine Leitung passen nur wenige KB auf einmal
    with open(os.path.join(d, "plm_blender.py"), "w", encoding="utf-8") as fh:
        fh.write("import json\nprint(json.dumps({'nummern': {'XX-DS-%04d' % i: 'YY-DS-%04d' % i for i in range(5000)}}))\n")
    v.werkzeuge = lambda: (d, os.environ.get("PLM_PYTHON") or "python")
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(d, "t.blend"))
    v.OFFEN, v.MELDUNG, v.AUFTRAG = d, os.path.join(d, "m.json"), os.path.join(d, "auftrag.json")
    ende = time.time() + 20
    while not v.stand["nummern"] and time.time() < ende:
        v.takt(); time.sleep(0.1)
    pruefe("lange Antwort kommt ganz an", len(v.stand["nummern"]) == 5000, len(v.stand["nummern"]))
sys.exit(1 if fehler else 0)
