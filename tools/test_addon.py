"""Test der Blender-Erweiterung ohne Oberfläche: blender --background --factory-startup --python test_addon.py
„Eigenes Teil daraus machen“ muss Nummer UND gemeinsames Mesh lösen, das Original bleibt unverändert."""
import os, sys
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
print("OK" if ok else "FEHLER")
sys.exit(0 if ok else 1)
