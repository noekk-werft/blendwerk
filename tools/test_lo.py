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
shutil.copytree(HERE, TOOLS, ignore=shutil.ignore_patterns(".git", "out", "__pycache__", "plm_stand.json", "versionen"))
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
# PLM-52: Einbaustellen mit eigenem Namen
namen = lambda: json.loads(tool("plm_blender.py", "--wuensche", BLEND))["namen"]
stelle = lambda nr: next(x for x in los("Winkel") if x["lo_nummer"] == nr)
ok("ohne eigenen Namen gilt der des Objekts", plm_lo.stellenname(rechts()) == "Winkel rechts" and plm_lo.sauber("Glas_Links.001") == "Glas Links" and not namen(), rechts())
x = next(y for y in da("Winkel") if y["objekt"] == "Winkel.003"); hinten = x["lo_nummer"]
plm_lo.setze(rechts(), {"name": "Winkel vorn"}); plm_lo.setze(x, {"name": "Winkel_rechts"})
sync(); w = {z["objekt"]: z["name"] for z in namen()}
ok("neue Namen warten in Blender, der Abgleich ändert keinen", w == {"Winkel_rechts": "Winkel vorn", "Winkel.003": "Winkel_rechts"} and stelle(nr)["name"] == "Winkel vorn", (w, stelle(nr)))
# getauschte Namen und dabei auch noch verschoben: Die LOs müssen trotzdem ihr Objekt behalten
blender(ERW + "V.stand['namen'] = V.merke(%r); bpy.utils.register_class(V.PLM_OT_namen_uebernehmen); a, b = O['Winkel_rechts'], O['Winkel.003']; r = bpy.ops.plm.namen_uebernehmen(); json.dump([str(r), a.name, b.name, V.umzubenennen() == []], open(%r, 'w')); b.location.y += 3" % (namen(), antwort))
aus = sync(); a = json.load(open(antwort, encoding="utf-8"))
ok("in Blender übernommen, jede Einbaustelle behält ihr LO", a == ["{'FINISHED'}", "Winkel vorn", "Winkel_rechts", True] and stelle(nr)["objekt"] == "Winkel vorn" and stelle(hinten)["objekt"] == "Winkel_rechts" and not namen() and len(da("Winkel")) == 4, (a, los("Winkel")))
blender("O['Winkel vorn'].name = 'Ecke_vorn'"); aus = sync()
ok("danach in Blender umbenannt: der Name geht mit", stelle(nr)["name"] == "Ecke vorn" and "heißt jetzt" in aus and not namen(), (aus, stelle(nr)))
plm_lo.setze(stelle(nr), {"name": "Mein Name"}); blender("O['Ecke_vorn'].name = 'Ganz_anders'"); sync()
ok("hier und dort anders: nichts wird überschrieben", stelle(nr)["name"] == "Mein Name" and stelle(nr)["objekt"] == "Ganz_anders" and [z["name"] for z in namen()] == ["Mein Name"], (stelle(nr), namen()))
blender("O['Ganz_anders'].name = 'Winkel_rechts2'"); plm_lo.loesche(stelle(nr), ("name",)); sync()
j = json.load(open(glob.glob(os.path.join(ROOT, "Export", "*", "baugruppe.json"))[0], encoding="utf-8")) if tool("plm_glb.py", "Kiste") else {}
ok("3D-Export nennt die Lage aus dem LO und keine Fehler", j["fehler"] == [] and all(k["lage"] == [stelle(k["lo"])[f] for f in plm_lo.LAGE + plm_lo.DREH] for k in j["knoten"] if k["name"] == "Winkel"), j)
# PLM-48: gleiche Objekte in einem Schritt nummerieren. Alle Ursprünge liegen im Nullpunkt, wie nach „Transformation anwenden“
notiz("Teile/Scheibe", "tags: [plm-ds]", "teilenummer: XX-DS-0003", "revision: v1", "blender: Kiste.blend")
plm_lo.anlegen(plm_lo.alle_los(ROOT), os.path.join(ROOT, "Verknüpfungen"), "Kiste", "Scheibe", "v1", "XX")
blender('''
import sys, json; sys.path.insert(0, %r)
from mathutils import Matrix
import blendwerk as B
from blendwerk import gleich as G
bpy.context.view_layer.update()
def neu(name, me, m=Matrix(), reihe=None):
    me = me.copy(); me.transform(m)
    if reihe:  # Ecken in anderer Reihenfolge
        n = len(me.vertices); v = [me.vertices[n - 1 - i].co[:] for i in range(n)]; f = [[n - 1 - i for i in p.vertices] for p in me.polygons]
        me = bpy.data.meshes.new(name); me.from_pydata(v, [], f)
    o = O.new(name, me); bpy.context.collection.objects.link(o); return o
w = O["Winkel"].data.copy(); w.vertices[0].co.y -= 2; w.update(); T = Matrix.Translation; R = lambda g, a: Matrix.Rotation(math.radians(g), 4, a)
a = neu("Vorn", w, T((200, 0, 0))); b = neu("Hinten", w, T((300, 7, 0))); c = neu("Quer", w, T((400, 0, 0)) @ R(37, "Z") @ R(20, "X"))
d = neu("Sortiert", w, T((500, 0, 0)) @ R(90, "Y"), True); s = neu("Spiegel", w, T((600, 0, 0)) @ Matrix.Diagonal((-1, 1, 1, 1))); g = neu("Gross2", w, T((700, 0, 0)) @ Matrix.Scale(1.01, 4))
e = a.copy(); e.name = "Kopie"; bpy.context.collection.objects.link(e); e.location = (0, 50, 0); e.rotation_euler = (0, 0, 1)
m = neu("Modifiziert", w, T((800, 0, 0))); m.modifiers.new("x", "SOLIDIFY").thickness = 2
rot = bpy.data.materials.new("rot"); blau = bpy.data.materials.new("blau"); a.data.materials.append(rot); b.data.materials.append(blau)
kind = O.new("Kind", None); bpy.context.collection.objects.link(kind); kind.parent = b; kind.location = (1, 2, 3); bpy.context.view_layer.update()
alle = [a, b, c, d, s, g, e, m]; vor = {o.name: G._netz(o) for o in alle}; kw = kind.matrix_world.copy()
for x in O: x.select_set(x in alle)
bpy.context.view_layer.objects.active = a
aus = {"sortiert": [[o.name for o in l] for l in G.sortiere(a, alle)]}
B.run_neu = lambda *x: {"XX": {"name": "Test"}} if "--projekte" in x else {"XX-CI-0001": "Kiste"} if "--baugruppen" in x else {"teilenummer": "XX-DS-0003", "revision": "v1", "benennung": "Scheibe", "lo": "x", "baugruppe": "Kiste"}
for k in (B.PLM_OT_nummer_vergeben, G.PLM_OT_einbaustelle): bpy.utils.register_class(k)
e.select_set(False); B.lade_listen()
bpy.ops.plm.nummer_vergeben(projekt="XX", art="DS", benennung="Scheibe", baugruppe="XX-CI-0001")
aus["erst"] = sorted(o.name for o in alle if o.get("teilenummer")); e.select_set(True)
aus["zweit"] = [str(bpy.ops.plm.einbaustelle()), sorted(o.name for o in alle if o.get("teilenummer"))]
bpy.context.view_layer.update()
aus["bleibt"] = [o.name for o in alle if not G._deckt(G._netz(o), vor[o.name], 0.05)]
aus["ort"] = [[round(v, 2) for v in o.matrix_world.translation] for o in (a, b)]; aus["drehung"] = [round(v, 4) for v in b.matrix_world.to_euler()]
aus["netz"] = len({o.data.name for o in alle if o.get("teilenummer")}); aus["farbe"] = [o.material_slots[0].material.name for o in (a, b)]
aus["kind"] = max(abs(kind.matrix_world[i][j] - kw[i][j]) for i in range(4) for j in range(4)) < 1e-3
class L:  # Ersatz für die Oberfläche: das Zeichnen läuft durch, die Texte werden mitgelesen
    texte = []
    def __getattr__(self, k): return lambda *x, **y: (L.texte.append(y.get("text", "")), L())[1]
for x in O: x.select_set(x.name in ("Vorn", "Spiegel"))
bpy.context.view_layer.objects.active = a
B.verbindung.zeichne = lambda l: None; B.archiviert_hier = lambda: None; P = type("P", (), {"layout": L()}); B.PLM_PT_panel.draw(P(), bpy.context); aus["knopf"] = [t for t in L.texte if "0003" in t]
aus["abgelehnt"] = [str(bpy.ops.plm.einbaustelle()), "teilenummer" in O["Spiegel"]]
# schon nummerierte gleiche Form: Hinweis im Fenster, nach „Eigenes Teil daraus machen“ aber eine neue Nummer
bpy.utils.register_class(B.PLM_OT_nummer_loesen)
def allein(o):
    for x in O: x.select_set(x is o)
    bpy.context.view_layer.objects.active = o
n = neu("Nachzuegler", w, T((900, 0, 0))); bpy.context.view_layer.update(); allein(n); aus["bekannt"] = [G.bekannt(n)["teilenummer"], G.bekannt(O["Spiegel"]) is None]
W = type("W", (), {"invoke_props_dialog": lambda s, *x, **y: {"FINISHED"}})
def fenster():
    s = type("S", (), {"projekt": "XX", "art": "DS", "layout": L()})(); s.baugruppe = ""; c = type("C", (), {"active_object": bpy.context.active_object, "selected_objects": bpy.context.selected_objects, "mode": "OBJECT", "window_manager": W()})()
    B.PLM_OT_nummer_vergeben.invoke(s, c, None); L.texte.clear(); B.PLM_OT_nummer_vergeben.draw(s, c); return [s.vorhanden, any("XX-DS-0003" in t for t in L.texte)]
aus["fenster"] = fenster(); bpy.ops.plm.nummer_vergeben(projekt="XX", art="DS", benennung="egal", vorhanden=True); aus["nachz"] = [n["teilenummer"], n.data is a.data]
bpy.ops.plm.nummer_loesen(); aus["geloest"] = ["teilenummer" in n, n.data is a.data, fenster()]; O.remove(n)
json.dump(aus, open(%r, "w", encoding="utf-8"))
''' % (os.path.join(HERE, "..", "blender"), os.path.join(D, "g.json")))
g = json.load(open(os.path.join(D, "g.json"), encoding="utf-8"))
ok("gleiche und abweichende Objekte erkannt", g["sortiert"] == [["Hinten", "Quer", "Sortiert", "Kopie"], ["Spiegel", "Gross2", "Modifiziert"]], g)
ok("ein Schritt: eine Nummer für alle gleichen", g["erst"] == ["Hinten", "Quer", "Sortiert", "Vorn"], g)
ok("weitere Einbaustelle zum nummerierten Teil", g["zweit"] == ["{'FINISHED'}", ["Hinten", "Kopie", "Quer", "Sortiert", "Vorn"]], g)
ok("alles bleibt an seinem Ort, die Lage kommt aus der Form", not g["bleibt"] and g["ort"] == [[0, 0, 0], [100, 7, 0]] and not any(g["drehung"]) and g["kind"], g)
ok("ein gemeinsames Netz, eigene Farbe bleibt", g["netz"] == 1 and g["farbe"] == ["rot", "blau"], g)
ok("Knopf im Reiter, gespiegeltes Objekt wird abgelehnt", len(g["knopf"]) > 0 and g["abgelehnt"] == ["{'CANCELLED'}", False], g)
ok("gleiches Teil mit Nummer: Hinweis und weitere Einbaustelle", g["bekannt"] == ["XX-DS-0003", True] and g["fenster"] == [True, True] and g["nachz"] == ["XX-DS-0003", True], g)
ok("nach „Eigenes Teil daraus machen“ ist eine neue Nummer vorgewählt", g["geloest"] == [False, False, [False, True]], g)
aus = sync(); ok("Abgleich: fünf Einbaustellen, Stückliste zählt fünf", len(da("Scheibe")) == 5 and stueck()["Scheibe"] == "5" and len({(x["lage_x"], x["lage_y"]) for x in da("Scheibe")}) == 5, (aus, da("Scheibe")))

# PLM-49: Benennung in Blender geändert
tool("plm_baseline.py", "einfrieren", "Kiste", "--name", "Namen")
fest = {p: open(p, encoding="utf-8").read() for p in glob.glob(os.path.join(ROOT, "Baselines", "*.md"))}
p = os.path.join(ROOT, "Teile", "Winkel.md"); t = open(p, encoding="utf-8").read(); open(p, "w", encoding="utf-8").write(t.replace("Text bleibt.", "# Winkel (DS)\n\nText bleibt."))
notiz("Fremd", "tags: [x]"); open(os.path.join(ROOT, "Fremd.md"), "a", encoding="utf-8").write("[[Winkel]], [[Teile/Winkel|der]], [[Winkel#Kopf]], [[Winkelprofil]]\n| [[Winkel\\|W]] |\n")
fremd = lambda: open(os.path.join(ROOT, "Fremd.md"), encoding="utf-8").read()
teile = lambda: sorted(f[:-3] for f in os.listdir(os.path.join(ROOT, "Teile")))
n = len(los("Winkel")); m = stueck()["Winkel"]
blender('for o in O:\n    if o.get("teilenummer") == "XX-DS-0002": o["benennung"] = "Winkel"'); sync()
ok("gleiche Benennung ändert nichts", "Winkel" in teile() and "[[Winkel]]" in fremd(), teile())
blender('O["Winkel_rechts"]["benennung"] = "Halte/winkel (90°)"'); aus = sync(); H = "Halte-winkel (90°)"
ok("an einem Objekt geändert: Notiz heißt neu", H in teile() and "Winkel" not in teile() and "heißt jetzt" in aus and "# %s (DS)" % H in open(os.path.join(ROOT, "Teile", H + ".md"), encoding="utf-8").read(), (teile(), aus))
ok("alle Verknüpfungen und Verweise ziehen mit", len(los(H)) == n and not los("Winkel") and stueck().get(H) == m and all(" - " + H in x["_pfad"] for x in los(H)) and "[[%s]], [[Teile/%s|der]], [[%s#Kopf]], [[Winkelprofil]]\n| [[%s\\|W]] |" % (H, H, H, H) in fremd(), (los(H), fremd()))
ok("eingefrorene Stände bleiben, wie sie sind", fest == {p: open(p, encoding="utf-8").read() for p in fest})
sync(); ok("zweiter Abgleich benennt nicht zurück", H in teile(), teile())
blender('O["Winkel_rechts"]["benennung"] = "Scheibe"'); aus = sync(); ok("vergebener Name wird gemeldet", H in teile() and "gibt es schon" in aus, aus)
os.rename(os.path.join(ROOT, "Teile", H + ".md"), os.path.join(ROOT, "Teile", "Obsidianname.md"))
blender('O["Winkel_rechts"]["benennung"] = "Blendername"'); aus = sync()
ok("auf beiden Seiten geändert: gemeldet, nichts überschrieben", "Obsidianname" in teile() and "nichts überschrieben" in aus and "nichts überschrieben" in sync(), aus)
blender('for o in O:\n    if o.get("teilenummer") == "XX-DS-0002": o["benennung"] = "Obsidianname"'); aus = sync()
ok("wieder gleich: Meldung ist weg", "Obsidianname" in teile() and "Benennung" not in aus, aus)
os.rename(os.path.join(ROOT, "Teile", "Obsidianname.md"), os.path.join(ROOT, "Teile", H + ".md")); aus = sync()
ok("nur in Obsidian geändert: gemeldet, bleibt", H in teile() and "weicht ab" in aus, aus)
blender('for o in O:\n    if o.get("teilenummer") == "XX-DS-0002": o["benennung"] = %r' % H); sync()
blender('for o in O:\n    if o.get("teilenummer") == "XX-DS-0002": o["benennung"] = %r' % H.upper()); sync()
ok("nur Groß- und Kleinschreibung geändert", H.upper() in teile() and len(los(H.upper())) == n, teile())

tool("plm_glb.py", "Kiste")
print("%d Fehler" % fehler)
if "--behalten" not in sys.argv:
    shutil.rmtree(D, ignore_errors=True)
sys.exit(bool(fehler))
