"""PLM-31: Prüft LO mit Einbaulage von Blender bis zur Baseline, in einem Wegwerf-Vault.

  python test_lo.py [--behalten <Ordner>]     --behalten: Export und Notizen für eine Sichtprüfung liegen lassen
"""
import csv, glob, json, math, os, shutil, subprocess, sys, tempfile
os.environ["BLENDWERK_SPRACHE"] = "de"
import plm_lo

HERE = os.path.dirname(os.path.abspath(__file__))
echt = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))
D = sys.argv[sys.argv.index("--behalten") + 1] if "--behalten" in sys.argv else tempfile.mkdtemp(prefix="plmlo_")
shutil.rmtree(D, ignore_errors=True)
TOOLS, ROOT, PROJ = os.path.join(D, "tools"), os.path.join(D, "vault", "Projekte", "PLM"), os.path.join(D, "projekt")
shutil.copytree(HERE, TOOLS, ignore=shutil.ignore_patterns(".git", "out", "__pycache__", "plm_stand.json"))
for o in ("Teile", "Baugruppen", "Verknüpfungen"):
    os.makedirs(os.path.join(ROOT, o))
os.makedirs(PROJ)
BLEND = os.path.join(PROJ, "Kiste.blend")
json.dump(dict(echt, vault=os.path.join(D, "vault"), jobs=[], projekte={"XX": {"name": "Test", "tag": "test", "ordner": PROJ}},
               name_check={"root": PROJ, "folders": [PROJ], "extensions": []}), open(os.path.join(TOOLS, "plm_config.json"), "w", encoding="utf-8"))
fehler = 0


def ok(was, bed, info=""):
    global fehler
    fehler += not bed
    print("%s %s %s" % ("OK    " if bed else "FEHLER", was, "" if bed else info))


def notiz(p, *z):
    with open(os.path.join(ROOT, p + ".md"), "w", encoding="utf-8") as fh:
        fh.write("---\n" + "\n".join(z) + "\n---\n\nText bleibt.\n")


def blender(code, neu=False):
    s = os.path.join(D, "s.py")
    open(s, "w", encoding="utf-8").write("import bpy, math\nO = bpy.data.objects\n" + code + "\nbpy.ops.wm.save_as_mainfile(filepath=%r)\n" % BLEND)
    r = subprocess.run([echt["blender"], "-b", "--factory-startup"] + ([] if neu else [BLEND]) + ["-P", s], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if "Traceback" in r.stdout + r.stderr:
        sys.exit(r.stdout + r.stderr)


def tool(skript, *a):
    r = subprocess.run([sys.executable, os.path.join(TOOLS, skript), *a], capture_output=True, text=True, encoding="utf-8", env=dict(os.environ, PYTHONIOENCODING="utf-8", BLENDWERK_SPRACHE="de"))
    if r.returncode:
        sys.exit("%s: %s" % (skript, r.stderr))
    return r.stdout


sync = lambda: tool("plm_sync.py", "--blend", BLEND, "--no-thumbs")
los = lambda ds: [l for l in plm_lo.alle_los(ROOT) if plm_lo.link(l["ds"]) == ds]
da = lambda ds: [l for l in los(ds) if not plm_lo.entfallen(l)]
stueck = lambda: {z["Benennung"]: z["Gesamtmenge"] for z in csv.DictReader(open((tool("plm_stueckliste.py", "Kiste", "--nur-csv"), glob.glob(os.path.join(ROOT, "Stücklisten", "*.csv"))[0])[1], encoding="utf-8-sig"), delimiter=";")}

notiz("Baugruppen/Kiste", "tags: [plm-ci]", "teilenummer: XX-CI-0001", "revision: v1")
for i, n in enumerate(("Platte", "Winkel"), 1):
    notiz("Teile/" + n, "tags: [plm-ds]", "teilenummer: XX-DS-000%d" % i, "revision: v1", "blender: Kiste.blend")
    notiz("Verknüpfungen/LO Kiste - " + n, "tags:", "  - plm-lo", 'ci: "[[Kiste]]"', 'ds: "[[%s]]"' % n, "menge: 1", "einheit: Stück", "revision: v1", "status: aktiv", "hinweis: von Hand")
blender('''
for o in list(O): bpy.data.objects.remove(o)
bpy.context.scene.unit_settings.scale_length = 0.001
def netz(name, v, f, nr):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); o = O.new(name, me); bpy.context.collection.objects.link(o); o["teilenummer"] = nr; return o
q = lambda x, y, z: ([(a, b, c) for a in (0, x) for b in (0, y) for c in (0, z)], [(0,1,3,2), (4,6,7,5), (0,4,5,1), (2,3,7,6), (0,2,6,4), (1,5,7,3)])
p = netz("Platte", *q(100, 60, 5), "XX-DS-0001")
P = [(0,0), (20,0), (20,3), (3,3), (3,12), (0,12)]; n = 6  # Winkel, 10 breit, absichtlich unsymmetrisch
w = netz("Winkel", [(x, y, z) for y in (0, 10) for x, z in P], [tuple(range(n)), tuple(range(2*n-1, n-1, -1))] + [(i, i+n, (i+1)%n+n, (i+1)%n) for i in range(n)], "XX-DS-0002")
w.location = (5, 5, 5); w.scale = (1, 1, 1)
''', neu=True)
aus = sync()
l = los("Winkel")
ok("ein Objekt: vorhandenes LO bekommt Nummer und Lage", len(l) == 1 and l[0]["objekt"] == "Winkel" and l[0]["lage_x"] == 5.0 and str(l[0]["lo_nummer"]).startswith("XX-LO-"), l)
ok("Handgeschriebenes bleibt", l[0]["hinweis"] == "von Hand" and "Text bleibt." in open(l[0]["_pfad"], encoding="utf-8").read())

blender('''
w = O["Winkel"]
def kopie(x, y, z, r=(0, 0, 0)):
    k = w.copy(); bpy.context.collection.objects.link(k); k.location = (x, y, z); k.rotation_euler = [math.radians(a) for a in r]; return k
kopie(95, 15, 5, (0, 0, 180)); kopie(95, 55, 5, (0, 0, 180)); kopie(5, 45, 5)
s = kopie(50, 20, 5); s.name = "Gross"; s.scale = (2, 2, 2)
f = kopie(50, 40, 5); f.name = "A"; f.data = O["Platte"].data  # kürzester Name, darf trotzdem nicht als Original gelten
''')
aus = sync(); l = los("Winkel")
ok("vier Kopien: vier LOs mit eigener Nummer", len(l) == 4 and len({x["lo_nummer"] for x in l}) == 4, aus)
ok("Lage und Drehung je LO", sorted((x["lage_x"], x["lage_y"], abs(x["dreh_z"])) for x in l) == [(5.0, 5.0, 0.0), (5.0, 45.0, 0.0), (95.0, 15.0, 180.0), (95.0, 55.0, 180.0)], l)
ok("skalierte und andersförmige Kopie werden gemeldet, nicht angelegt", "`Gross`" in aus and "`A`" in aus, aus)
vorher = {p: os.path.getmtime(p) for p in glob.glob(os.path.join(ROOT, "Verknüpfungen", "*.md"))}
sync()
ok("zweiter Lauf ändert nichts", vorher == {p: os.path.getmtime(p) for p in glob.glob(os.path.join(ROOT, "Verknüpfungen", "*.md"))})
ok("Stückliste fasst zusammen", stueck() == {"Platte": "1", "Winkel": "4"}, stueck())
tool("plm_baseline.py", "einfrieren", "Kiste", "--name", "Vier")

tool("plm_glb.py", "Kiste")
k = [x for x in json.load(open(glob.glob(os.path.join(ROOT, "Export", "*", "baugruppe.json"))[0], encoding="utf-8"))["knoten"] if x["name"] == "Winkel"]
ziel = {(5, 5): (25, 5, 5), (5, 45): (25, 45, 5), (95, 15): (75, 15, 5), (95, 55): (75, 55, 5)}  # wohin die Ecke (20, 0, 0) des Winkels kommen muss
def bild(m):  # Modell liegt im Export in der Lage des Bezugsobjekts (5, 5, 5)
    p = [0.025, 0.005, 0.005, 1]; m = m or [v for z in plm_lo.EINS for v in z]
    return tuple(round(sum(m[4 * i + j] * p[j] for j in range(4)) * 1000, 3) for i in range(3))
ok("3D-Export: jede Einbaustelle an ihrem Ort", sorted(bild(x.get("matrix")) for x in k) == sorted(tuple(map(float, v)) for v in ziel.values()), [bild(x.get("matrix")) for x in k])

blender('bpy.data.objects.remove(O["Winkel.002"]); O["Winkel.003"].location.x = 7; O["Winkel.001"].name = "Winkel_rechts"')
aus = sync(); l = los("Winkel")
ok("gelöschte Kopie: LO entfallen, umbenannte und verschobene behalten ihr LO", len(l) == 4 and len(da("Winkel")) == 3 and sorted(x["objekt"] for x in da("Winkel")) == ["Winkel", "Winkel.003", "Winkel_rechts"], (aus, l))
ok("Stückliste zählt entfallene nicht", stueck()["Winkel"] == "3", stueck())
v = tool("plm_baseline.py", "vergleich", "XX-CI-0001 Vier", "aktuell")
ok("Vergleich: eine entfallen, eine verschoben", "Neu 0, entfallen 1, geändert 1" in v, v)
ok("Vergleich nennt die Lage", "Lage: 5 / 45 / 5 → 7 / 45 / 5" in open(glob.glob(os.path.join(ROOT, "Baselines", "Vergleich*.md"))[0], encoding="utf-8").read())
blender('k = O["Winkel"].copy(); bpy.context.collection.objects.link(k); k.name = "Winkel.002"; k.location = (95, 55, 5); k.rotation_euler = (0, 0, math.pi)')
sync(); ok("wieder da: dasselbe LO lebt auf", len(los("Winkel")) == 4 and len(da("Winkel")) == 4, los("Winkel"))

# In Obsidian mit Absicht entfernt, das Objekt bleibt in Blender
x = next(y for y in da("Winkel") if y["objekt"] == "Winkel.002"); plm_lo.loesche(x, ("status_vorher",)); plm_lo.setze(x, {"status": "entfallen"})
sync(); sync(); ok("entfernte Einbaustelle bleibt entfernt, kein neues LO", len(los("Winkel")) == 4 and len(da("Winkel")) == 3 and stueck()["Winkel"] == "3", los("Winkel"))
n = plm_lo.anlegen(plm_lo.alle_los(ROOT), os.path.join(D, "neu"), "Kiste", "Winkel", "v1", "XX"); shutil.move(n["_pfad"], os.path.join(ROOT, "Verknüpfungen", "LO Kiste - Winkel 9.md"))
sync(); ok("wieder hinzugefügt: das neue LO bekommt das freie Objekt", len(los("Winkel")) == 5 and sorted(y["objekt"] for y in da("Winkel")) == ["Winkel", "Winkel.002", "Winkel.003", "Winkel_rechts"], los("Winkel"))

plm_lo.setze(da("Platte")[0], {"menge": 3})
blender('p = O["Platte"]\nfor i in (1, 2):\n    k = p.copy(); bpy.context.collection.objects.link(k); k.location.z = 30 * i')
sync(); ok("Menge 3 und drei Kopien: aufgeteilt, Summe bleibt", len(da("Platte")) == 3 and stueck()["Platte"] == "3", los("Platte"))

# Drehreihenfolge gegen Blender prüfen
blender('k = O["Winkel_rechts"]; k.rotation_euler = (0.3, -0.7, 1.9); k.location = (12.5, -3, 40)\nbpy.context.view_layer.update()\nimport json; json.dump([list(r) for r in k.matrix_world], open(%r, "w"))' % os.path.join(D, "m.json"))
sync(); m = json.load(open(os.path.join(D, "m.json"))); e = plm_lo.matrix(next(x for x in da("Winkel") if x["objekt"] == "Winkel_rechts"))
ok("Drehung wie in Blender", all(abs(m[i][j] / (1000 if j == 3 else 1) - e[i][j]) < 1e-5 for i in range(3) for j in range(4)), (m, e))
# PLM-34: neue Lage aus Obsidian, in Blender übernehmen
ERW = "import sys, json; sys.path.insert(0, %r); from blendwerk import verbindung as V\n" % os.path.join(HERE, "..", "blender")
rechts = lambda: next(x for x in da("Winkel") if x["objekt"] == "Winkel_rechts")
wuensche = lambda: json.loads(tool("plm_blender.py", "--wuensche", BLEND))["wuensche"]
vorher = {k: rechts()[k] for k in plm_lo.LAGE + plm_lo.DREH}
plm_lo.setze(rechts(), dict(zip(plm_lo.WUNSCH, (-20.5, 7, 33, 10, 95, -120))))
sync(); w = wuensche()
ok("neue Lage wartet, der Abgleich ändert die gemessene nicht", len(w) == 1 and w[0]["objekt"] == "Winkel_rechts" and w[0]["lage"]["lage_x"] == -20.5 and all(rechts()[k] == vorher[k] for k in vorher), (w, rechts()))
UEB = ERW + "o = O['Winkel_rechts']; g = V.verschieben(o, %r); open(%r, 'w', encoding='utf-8').write(str(g))\n"
antwort = os.path.join(D, "a.txt"); lage = w[0]["lage"]
blender(ERW + "o = O['Winkel_rechts']; c = o.constraints.new('COPY_LOCATION'); c.target = O['Platte']; bpy.context.view_layer.update(); b = o.matrix_basis.copy()\ng = V.verschieben(o, %r); assert o.matrix_basis == b; open(%r, 'w', encoding='utf-8').write(str(g)); o.constraints.remove(c)" % (lage, antwort))
ok("Bedingung wird gemeldet, nichts verschoben", "Constraint" in open(antwort, encoding="utf-8").read())
blender("p = O.new('Halter', None); bpy.context.collection.objects.link(p); p.location = (4, 5, 6); p.rotation_euler = (0.2, 0.4, 0.6); p.scale = (2, 2, 2)\nbpy.context.view_layer.update(); O['Winkel_rechts'].parent = p; O['Winkel_rechts'].matrix_parent_inverse = p.matrix_world.inverted()\n" + UEB % (lage, antwort))
aus = sync(); l = rechts()
ok("übernommen, auch an einem Elternobjekt", open(antwort).read() == "None" and plm_lo.gleiche_lage(l, lage) and not plm_lo.wunsch(l) and "wunsch" not in open(l["_pfad"], encoding="utf-8").read() and "übernommen" in aus and not wuensche(), (open(antwort).read(), l))
plm_lo.setze(rechts(), dict(zip(plm_lo.WUNSCH, (1, 2, 3, 0, 0, 0)))); nr = rechts()["lo_nummer"]
ok("verwerfen", json.loads(tool("plm_blender.py", "--verwerfen", nr))["verworfen"] == 1 and not wuensche() and plm_lo.gleiche_lage(rechts(), lage) and "# LO" in open(rechts()["_pfad"], encoding="utf-8").read(), rechts())
ok("unbekannte Nummer: verständliche Meldung", "XX-DS-0099" in json.loads(tool("plm_blender.py", "--oeffnen", "XX-DS-0099"))["fehler"])
tool("plm_glb.py", "Kiste")
print("%d Fehler" % fehler)
if "--behalten" not in sys.argv:
    shutil.rmtree(D, ignore_errors=True)
sys.exit(bool(fehler))
