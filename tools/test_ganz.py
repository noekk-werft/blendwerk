"""Prüft die ganze Baugruppe in einer Blender-Datei (PLM-63) und den Weg einer Revision zwischen Obsidian und Blender (PLM-64).
Wegwerf-Vault und eigenes Benutzerverzeichnis, ohne Oberfläche.

  python test_ganz.py
"""
import json, os, shutil, subprocess, sys, tempfile, time
os.environ["BLENDWERK_SPRACHE"] = "de"
import plm_lo

HERE = os.path.dirname(os.path.abspath(__file__))
D = tempfile.mkdtemp(prefix="plmganz_")
TOOLS, ROOT, DATEI = os.path.join(D, "tools"), os.path.join(D, "vault", "Projekte", "PLM"), os.path.join(D, "Blendwerk", "baugruppen", "AA-CI-0001 Tisch.blend")
shutil.copytree(HERE, TOOLS, ignore=shutil.ignore_patterns(".git", "out", "__pycache__", "plm_stand.json", "versionen"))
shutil.copytree(os.path.join(HERE, "..", "blender", "blendwerk"), os.path.join(D, "erweiterung", "blendwerk"), ignore=shutil.ignore_patterns("__pycache__"))
P = {k: os.path.join(D, k) for k in ("AA", "BB")}
for o in [os.path.join(ROOT, o) for o in ("Teile", "Baugruppen", "Verknüpfungen", "Vorschau")] + list(P.values()):
    os.makedirs(o)
echt = plm_lo.lies_json(os.path.join(HERE, "plm_config.json"))
plm_lo.schreibe_json(os.path.join(TOOLS, "plm_config.json"), dict(echt, vault=os.path.join(D, "vault"), jobs=[], umgezogen={}, git_archive=[], image_dir="Projekte/PLM/Vorschau",
                     projekte={k: {"name": k, "tag": k.lower(), "ordner": o} for k, o in P.items()}, name_check={"folders": [], "extensions": []}))
UMG = dict(os.environ, PYTHONIOENCODING="utf-8", USERPROFILE=D, HOME=D)
fehler = 0


def ok(was, bed, info=""):
    global fehler
    fehler += not bed
    print("%s %s %s" % ("OK    " if bed else "FEHLER", was, "" if bed else info))


def ruf(*a):
    r = subprocess.run(a, capture_output=True, text=True, encoding="utf-8", errors="replace", env=UMG, stdin=subprocess.DEVNULL)
    if r.returncode or "Traceback" in r.stderr:
        sys.exit("%s: %s" % (a, r.stdout + r.stderr))
    return r.stdout


def notiz(ordner, name, *z):
    with open(os.path.join(ROOT, ordner, name + ".md"), "w", encoding="utf-8") as fh:
        fh.write("---\n" + "\n".join(z) + "\n---\n\n# %s\n" % name)


def lo(nr, ci, ds, *mehr):
    notiz("Verknüpfungen", "LO %s" % nr, "tags: [plm-lo]", "lo_nummer: " + nr, 'ci: "[[%s]]"' % ci, 'ds: "[[%s]]"' % ds, "menge: 1", "einheit: Stück", "revision: v1", *(mehr or ["status: aktiv"]))


def blender(code, *datei):
    """Schnipsel in Blender ausführen. Antwort ist die Zeile nach „ERG|“."""
    s = os.path.join(D, "s.py")
    with open(s, "w", encoding="utf-8") as fh:
        fh.write("import bpy, json, os, sys\nfrom mathutils import Matrix, Vector\nsys.path.insert(0, %r)\n" % os.path.join(D, "erweiterung") + code)
    aus = ruf(echt["blender"], "-b", *datei, "--factory-startup", "--python-exit-code", "3", "-P", s)
    return next((json.loads(z[4:]) for z in aus.splitlines() if z.startswith("ERG|")), None)


tool = lambda skript, *a: ruf(sys.executable, "-X", "utf8", os.path.join(TOOLS, skript), *a)
ganz = lambda *a: json.loads(tool("plm_glb.py", "AA-CI-0001", "--ganz", *a).splitlines()[-1])
sync = lambda k: tool("plm_sync.py", "--blend", os.path.join(P[k], "Modell %s.blend" % k), "--no-thumbs")
revision = lambda n: str(plm_lo.kopf(os.path.join(ROOT, "Teile", n + ".md")).get("revision"))
lo_rev = lambda nr: next(str(l["revision"]) for l in plm_lo.alle_los(ROOT) if l["lo_nummer"] == nr)

# Tisch (Projekt AA, in Millimetern) mit Platte und zwei Füßen, darin eine Lampe (Projekt BB, in Metern), 500 mm hoch gesetzt
BAU = """
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.context.scene.unit_settings.scale_length = %r
def teil(name, nr, ort, groesse, daten=None):
    if not daten:
        x, y, z = (g / 2 for g in groesse); daten = bpy.data.meshes.new(name)
        daten.from_pydata([(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)], [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    o = bpy.data.objects.new(name, daten); bpy.context.collection.objects.link(o); o.location = ort
    if nr: o["teilenummer"], o["revision"], o["benennung"] = nr, "v1", name.split(".")[0]
    return o
%s
bpy.ops.wm.save_as_mainfile(filepath=%r)
"""
blender(BAU % (0.001, """teil("Platte", "AA-DS-0001", (0, 0, 400), (800, 600, 20))
f = teil("Fuß", "AA-DS-0002", (-300, 0, 195), (40, 40, 390)); teil("Fuß.001", "AA-DS-0002", (300, 0, 195), None, f.data)
teil("Hilfskörper", None, (0, 0, 5000), (10, 10, 10))""", os.path.join(P["AA"], "Modell AA.blend")))
blender(BAU % (1.0, """s = teil("Schirm", "BB-DS-0001", (0, 0, 0.3), (0.2, 0.2, 0.1)); k = teil("Knopf", None, (0, 0, 0.1), (0.02, 0.02, 0.02)); k.parent = s""", os.path.join(P["BB"], "Modell BB.blend")))
notiz("Baugruppen", "Tisch", "tags: [plm-ci]", "teilenummer: AA-CI-0001", "revision: v1"); notiz("Baugruppen", "Lampe", "tags: [plm-ci]", "teilenummer: BB-CI-0001", "revision: v1")
for n, nr, b in (("Platte", "AA-DS-0001", "Modell AA.blend"), ("Fuß", "AA-DS-0002", "Modell AA.blend"), ("Schirm", "BB-DS-0001", "Modell BB.blend"), ("Kabel", "BB-DS-0002", "")):
    notiz("Teile", n, "tags: [plm-ds]", "teilenummer: " + nr, "revision: v1", *(["blender: " + b] if b else []))
lo("AA-LO-0001", "Tisch", "Platte"); lo("AA-LO-0002", "Tisch", "Fuß"); lo("AA-LO-0003", "Tisch", "Lampe", "status: aktiv", "lage_x: 100", "lage_y: 0", "lage_z: 500", "dreh_x: 0", "dreh_y: 0", "dreh_z: 90")
lo("BB-LO-0001", "Lampe", "Schirm"); lo("BB-LO-0002", "Lampe", "Kabel")
sync("AA"); sync("BB")

r = ganz()
ok("Datei gebaut, Teil ohne Modell genannt", r.get("neu") and os.path.isfile(DATEI) and r["ohne"] == ["Kabel"] and r["stellen"] == 4, r)
LESEN = """
dg = bpy.context.evaluated_depsgraph_get(); e = {}
for i in dg.object_instances:
    if i.is_instance and i.object.type == "MESH":
        p = i.parent.original; k = e.setdefault(p["lo"], [p["teilenummer"], [], []]); k[1] += [i.matrix_world @ Vector(c) for c in i.object.bound_box]
f = bpy.context.scene.unit_settings.scale_length * 1000
print("ERG|" + json.dumps({"boxen": {k: [n] + [[round(g(v[a] for v in p) * f, 1) for a in range(3)] for g in (min, max)] for k, (n, p, _) in e.items()},
      "sammlungen": [c.name for c in bpy.context.scene.collection.children_recursive], "verknuepft": all(o.library for o in bpy.data.objects if o.type == "MESH"), "ganz": bpy.context.scene.get("blendwerk_ganz")}))
"""
a = blender(LESEN, DATEI)
fuss = next((l["lo_nummer"] for l in plm_lo.alle_los(ROOT) if l.get("objekt") == "Fuß.001"), None)
soll = {"AA-LO-0001": ["AA-DS-0001", [-400, -300, 390], [400, 300, 410]], "AA-LO-0002": ["AA-DS-0002", [-320, -20, 0], [-280, 20, 390]], fuss: ["AA-DS-0002", [280, -20, 0], [320, 20, 390]],
        "BB-LO-0001": ["BB-DS-0001", [0, -100, 750], [200, 100, 910]]}
ok("jedes Teil an seinem Ort, auch aus einer Datei in Metern", a["boxen"] == soll, a["boxen"])
ok("Unterbaugruppe als Sammlung, Teile nur verknüpft", a["sammlungen"] == ["BB-CI-0001 Lampe"] and a["verknuepft"] and a["ganz"] == "AA-CI-0001", a)
r = ganz(); ok("ohne Änderung wird nicht neu gebaut", r["neu"] is False, r)
time.sleep(1.1)
blender("bpy.data.objects['Platte'].location.z = 450\nbpy.ops.wm.save_mainfile()", os.path.join(P["AA"], "Modell AA.blend"))
r = ganz(); ok("nach einer Änderung im Original wird neu gebaut", r["neu"] and not r["aufgehoben"] and blender(LESEN, DATEI)["boxen"]["AA-LO-0001"][1][2] == 440, r)
blender("bpy.ops.wm.save_mainfile()", DATEI)
r = ganz("--neu"); ok("selbst gespeicherte Fassung bleibt aufgehoben", r["neu"] and r["aufgehoben"] and os.path.isfile(os.path.join(os.path.dirname(DATEI), r["aufgehoben"])), r)

# Die Erweiterung in dieser Datei: kein Abgleich, eigener Reiter
a = blender("""
import blendwerk
for c in blendwerk.CLASSES:
    if c is not blendwerk.PlmPrefs: bpy.utils.register_class(c)
gestartet = []; blendwerk.start_sync = lambda b: gestartet.append(b)
blendwerk.on_save(bpy.data.filepath)
class L:
    def __init__(s): s.t = []
    def box(s): return s
    column = box
    def label(s, text="", icon=""): s.t.append(text)
    def operator(s, n, **k): s.t.append(n); return s
o = next(o for o in bpy.data.objects if o.get("lo") == "BB-LO-0001"); bpy.context.view_layer.objects.active = o
l = L(); blendwerk.zeichne_ganz(l, bpy.context); print("ERG|" + json.dumps([gestartet, l.t]))
""", DATEI)
ok("Reiter zeigt Baugruppe, Teil und „Original öffnen“, Speichern startet keinen Abgleich", a[0] == [] and a[1][:2] == ["Tisch", "AA-CI-0001"] and "Teilenummer: BB-DS-0001" in a[1] and "plm.original_oeffnen" in a[1] and "plm.ganz_neu" in a[1], a)

# Revision: von Obsidian nach Blender und umgekehrt
sync("AA")
tool("plm_revision.py", "--teil", "AA-DS-0002", "--neu", "v2", "--grund", "dicker"); datei = os.path.join(P["AA"], "Modell AA.blend")
w = json.loads(tool("plm_blender.py", "--wuensche", datei).splitlines()[-1])
ok("neue Revision wartet auf Blender", w["revisionen"] == {"AA-DS-0002": ["v1", "v2"]} and lo_rev(fuss) == "v2", w)
a = blender("""
from blendwerk import verbindung as v
for c in v.CLASSES: bpy.utils.register_class(c)
v.stand["revisionen"] = %r
n = len(v.neue_revisionen()); bpy.ops.plm.revision_uebernehmen(); bpy.ops.wm.save_mainfile()
print("ERG|" + json.dumps([n, len(v.neue_revisionen()), sorted((o.name, o.get("revision")) for o in bpy.data.objects if o.get("revision"))]))
""" % w["revisionen"], datei)
ok("Knopf trägt sie an beiden Füßen ein, sonst nirgends", a == [2, 0, [["Fuß", "v2"], ["Fuß.001", "v2"], ["Platte", "v1"]]], a)
aus = sync("AA"); w = json.loads(tool("plm_blender.py", "--wuensche", datei).splitlines()[-1])
ok("nach dem Speichern wartet nichts mehr", w["revisionen"] == {} and "Revision weicht ab" not in aus, (w, aus))
blender("bpy.data.objects['Platte']['revision'] = 'v2'\nbpy.ops.wm.save_mainfile()", datei); aus = sync("AA")
ok("in Blender hochgesetzt: Notiz und Einbaustelle ziehen nach", revision("Platte") == "v2" and lo_rev("AA-LO-0001") == "v2" and "aus Blender übernommen" in aus and "## Revisionen" in open(os.path.join(ROOT, "Teile", "Platte.md"), encoding="utf-8").read(), aus)
tool("plm_revision.py", "--teil", "AA-DS-0001", "--neu", "v3"); aus = sync("AA")
ok("nur in Obsidian hochgesetzt: Der Abgleich dreht nichts zurück", revision("Platte") == "v3" and "Revision weicht ab" in aus, aus)

shutil.rmtree(D, ignore_errors=True)
print("alles in Ordnung" if not fehler else "%d Fehler" % fehler)
sys.exit(1 if fehler else 0)
