"""Prüft, dass die Materialien aus Blender mit ihrer Farbe in der 3D-Ansicht ankommen (blender_glb.py). Wegwerf-Ordner, eigene Blender-Datei.

  python test_farben.py
"""
import json, os, shutil, struct, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
blender = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))["blender"]
D = tempfile.mkdtemp(prefix="plmfarbe_"); blend = os.path.join(D, "Farben.blend"); fehler = 0


def ok(was, bed, info=""):
    global fehler
    fehler += not bed
    print("%s %s %s" % ("OK    " if bed else "FEHLER", was, "" if bed else info))


BAU = """import bpy
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
N = 0
def teil(name, bau):
    global N; N += 1
    bpy.ops.mesh.primitive_cube_add(size=1, location=(N * 2, 0, 0)); o = bpy.context.object; o.name = name; o["teilenummer"] = "XX-DS-%%04d" %% N
    m = bpy.data.materials.new(name); m.use_nodes = True; m.diffuse_color = (0.1, 0.2, 0.3, 1); o.data.materials.append(m); t = m.node_tree
    bau(o, m, t, next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED"), t.nodes.new, t.links.new)
def mischen(neu, a, b):
    x = neu("ShaderNodeMix"); x.data_type = "RGBA"; e = [i for i in x.inputs if i.type == "RGBA"]
    for s, f in zip(e, (a, b)): s.default_value = (*f, 1)
    return x, e, next(i for i in x.inputs if i.enabled and i.type == "VALUE"), next(o for o in x.outputs if o.type == "RGBA")
def einfach(o, m, t, b, neu, zu): b.inputs["Base Color"].default_value = (0.8, 0.1, 0.05, 1)
def rauschen(o, m, t, b, neu, zu):
    x, e, f, r = mischen(neu, (1, 0, 0), (0, 0, 1)); zu(neu("ShaderNodeTexNoise").outputs[0], f); zu(r, b.inputs["Base Color"])
def verlauf(o, m, t, b, neu, zu):
    r = neu("ShaderNodeValToRGB"); r.color_ramp.elements[0].color = (0, 0.4, 0, 1); r.color_ramp.elements[1].color = (0, 0.8, 0, 1); zu(neu("ShaderNodeTexNoise").outputs[0], r.inputs[0]); zu(r.outputs[0], b.inputs["Base Color"])
def attribut(o, m, t, b, neu, zu):
    a = o.data.color_attributes.new("Farbe", "FLOAT_COLOR", "POINT")
    for d in a.data: d.color = (0.2, 0.6, 0.1, 0.3)
    n = neu("ShaderNodeAttribute"); n.attribute_name = "Farbe"; x, e, f, r = mischen(neu, (0, 0, 0), (0.1, 0.1, 0)); f.default_value = 0.1; zu(n.outputs["Color"], e[0]); zu(r, b.inputs["Base Color"])
def bild(o, m, t, b, neu, zu):
    i = bpy.data.images.new("Muster", 4, 4); i.pixels = [0.9, 0.5, 0.1, 1] * 16; i.pack(); n = neu("ShaderNodeTexImage"); n.image = i
    x, e, f, r = mischen(neu, (0, 0, 0), (1, 1, 1)); zu(n.outputs["Color"], e[0]); zu(neu("ShaderNodeLayerWeight").outputs[0], f); zu(r, b.inputs["Base Color"])
def glas(o, m, t, b, neu, zu):
    g = neu("ShaderNodeBsdfGlass"); g.inputs["Color"].default_value = (0.5, 0.9, 0.9, 1); aus = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL"); t.nodes.remove(b); zu(g.outputs[0], aus.inputs["Surface"])
def flosse(o, m, t, b, neu, zu):
    r = neu("ShaderNodeMapRange"); r.inputs["To Min"].default_value = 0.2; r.inputs["To Max"].default_value = 0.6; zu(neu("ShaderNodeTexNoise").outputs[0], r.inputs["Value"]); zu(r.outputs[0], b.inputs["Alpha"])
for f in (einfach, rauschen, verlauf, attribut, bild, glas, flosse): teil(f.__name__, f)
bpy.ops.mesh.primitive_cube_add(size=1); bpy.context.object["teilenummer"] = "XX-DS-0008"
bpy.ops.wm.save_as_mainfile(filepath=%r)
""" % blend
p = os.path.join(D, "bau.py"); open(p, "w", encoding="utf-8").write(BAU)
r = subprocess.run([blender, "-b", "--factory-startup", "--python-exit-code", "3", "-P", p], capture_output=True, text=True, encoding="utf-8", errors="replace")
if r.returncode:
    sys.exit(r.stdout + r.stderr)
vorher = open(blend, "rb").read()
job = os.path.join(D, "job.json"); json.dump({"out": os.path.join(D, "aus.json"), "dir": D, "items": [{"key": "XX-DS-%04d" % i} for i in range(1, 9)]}, open(job, "w"))
r = subprocess.run([blender, "-b", blend, "--factory-startup", "-P", os.path.join(HERE, "blender_glb.py"), "--", job], capture_output=True, text=True, encoding="utf-8", errors="replace")
ok("Export ohne Farbfehler", os.path.exists(os.path.join(D, "aus.json")) and "PLM|FARBE" not in r.stdout, (r.stdout + r.stderr)[-1500:])


def lies(nr):
    b = open(os.path.join(D, "XX-DS-%04d.glb" % nr), "rb").read(); n = struct.unpack_from("<I", b, 12)[0]; j = json.loads(b[20:20 + n])
    m = (j.get("materials") or [{}])[0]; pbr = m.get("pbrMetallicRoughness", {}); a = j["meshes"][0]["primitives"][0]["attributes"]; ecke = None
    if "COLOR_0" in a:
        c = j["accessors"][a["COLOR_0"]]; v = j["bufferViews"][c["bufferView"]]; art, g = {5121: ("B", 255), 5123: ("H", 65535), 5126: ("f", 1)}[c["componentType"]]
        ecke = [round(x / g, 2) for x in struct.unpack_from("<3" + art, b, 28 + n + v.get("byteOffset", 0) + c.get("byteOffset", 0))]
    return m, [round(x, 2) for x in pbr.get("baseColorFactor", [1, 1, 1, 1])], ecke, a, "baseColorTexture" in pbr


m, f, _, _, _ = lies(1); ok("feste Farbe", f[:3] == [0.8, 0.1, 0.05], m)
m, f, _, _, _ = lies(2); ok("Rauschen zwischen zwei Farben wird die Mitte", f[:3] == [0.5, 0, 0.5], m)
m, f, _, _, _ = lies(3); ok("Farbverlauf wird die Mitte", f[:3] == [0, 0.6, 0], m)
m, f, e, a, _ = lies(4); ok("Farbattribut kommt an, auch hinter einem Mischknoten", e == [0.2, 0.6, 0.1] and "COLOR_1" not in a, (e, a, m))
m, f, _, _, t = lies(5); ok("Bild kommt an, auch hinter einem Mischknoten", t, m)
m, f, _, _, _ = lies(6); ok("Glas ohne Principled ist durchsichtig und getönt", f == [0.5, 0.9, 0.9, 0.25] and m.get("alphaMode") == "BLEND", m)
m, f, _, _, _ = lies(7); ok("gerechnete Durchsichtigkeit wird die Mitte", f[3] == 0.4 and m.get("alphaMode") == "BLEND", m)
m, f, _, _, _ = lies(8); ok("ohne Material bleibt es ohne", not m, m)
ok("Blender-Datei unverändert", open(blend, "rb").read() == vorher)
print("%d Fehler" % fehler); shutil.rmtree(D, ignore_errors=True); sys.exit(bool(fehler))
