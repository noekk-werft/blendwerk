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


MITTE = {"MULTIPLY": lambda x, y, f: x * (1 - f + f * y), "ADD": lambda x, y, f: x + f * y}


def farbquelle(s, tiefe=0):
    """Bild oder Farbattribut, das die Farbe an diesem Eingang bestimmt. Gefolgt wird nur Farbeingängen, sonst käme eine Maske heraus."""
    n = s.links[0].from_node if s.is_linked else None
    if n is None or tiefe > 30:
        return None
    if n.type == "TEX_IMAGE":
        return s.links[0].from_socket if n.image and s.links[0].from_socket.name == "Color" else None
    if n.type in {"VERTEX_COLOR", "ATTRIBUTE"}:
        return s.links[0].from_socket if s.links[0].from_socket.name == "Color" else None
    return next((q for i in n.inputs if i.enabled and i.type == "RGBA" for q in [farbquelle(i, tiefe + 1)] if q), None)


def mittlere(s, sonst, tiefe=0):
    """Mittlere Farbe eines Eingangs, wenn weder Bild noch Attribut dahinter steckt, zum Beispiel ein Rauschen zwischen zwei Farben"""
    if not s.is_linked:
        return list(s.default_value)[:3] if s.type == "RGBA" else sonst
    n = s.links[0].from_node
    if tiefe > 30:
        return sonst
    if n.type == "RGB":
        return list(n.outputs[0].default_value)[:3]
    if n.type == "VALTORGB":
        return list(n.color_ramp.evaluate(0.5))[:3]
    farben = [mittlere(i, sonst, tiefe + 1) for i in n.inputs if i.enabled and i.type == "RGBA"]
    if n.type in {"MIX", "MIX_RGB"} and len(farben) == 2:
        f = next((i for i in n.inputs if i.enabled and i.type == "VALUE"), None)
        f = 0.5 if f is None or f.is_linked else min(max(f.default_value, 0), 1)
        return [MITTE.get(n.blend_type, lambda x, y, f: x * (1 - f) + y * f)(x, y, f) for x, y in zip(*farben)]
    return farben[0] if farben else sonst


def vereinfache(m):
    """PLM-54: glTF kennt Farbe, Bild und Farbattribut, aber keine gerechneten Muster. Was darüber hinausgeht, käme weiß an. Ändert die Knoten nur im Speicher."""
    baum = m.node_tree
    if not baum:
        return
    aus = next((n for n in baum.nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output), None)
    b = next((n for n in baum.nodes if n.type == "BSDF_PRINCIPLED" and n.outputs[0].is_linked), None)
    if not b:  # Glas, Diffus und andere einzelne Shader
        alt = next((n for n in baum.nodes if n.type.startswith("BSDF_") and n.outputs[0].is_linked and n.inputs.get("Color")), None)
        if not alt or not aus:
            return
        b = baum.nodes.new("ShaderNodeBsdfPrincipled"); q = farbquelle(alt.inputs["Color"]); f = mittlere(alt.inputs["Color"], m.diffuse_color[:3])
        b.inputs["Base Color"].default_value = (*f, 1)
        if q:
            baum.links.new(q, b.inputs["Base Color"])
        if alt.type in {"BSDF_GLASS", "BSDF_REFRACTION", "BSDF_TRANSPARENT"}:
            b.inputs["Alpha"].default_value = 0.25
        baum.links.new(b.outputs[0], aus.inputs["Surface"]); return
    s = b.inputs["Base Color"]
    if s.is_linked:
        q = farbquelle(s); f = mittlere(s, m.diffuse_color[:3])
        baum.links.remove(s.links[0]); s.default_value = (*f, 1)
        if q:
            baum.links.new(q, s)
    s = b.inputs["Alpha"]
    n = s.links[0].from_node if s.is_linked else None
    if n and n.type not in {"TEX_IMAGE", "VERTEX_COLOR", "ATTRIBUTE"}:
        baum.links.remove(s.links[0])
        s.default_value = (n.inputs["To Min"].default_value + n.inputs["To Max"].default_value) / 2 if n.type == "MAP_RANGE" else m.diffuse_color[3]


ergebnis, einfach = {}, set()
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
        for m in me.materials:
            if m and m not in einfach:
                einfach.add(m)
                try:
                    vereinfache(m)
                except Exception as ex:  # eine Farbe darf den Export nicht aufhalten
                    print("PLM|FARBE|%s: %s" % (m.name, ex))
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
