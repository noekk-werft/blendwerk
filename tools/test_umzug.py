"""Prüft das Umziehen von Teilen und Baugruppen in ein anderes Projekt (Issue 3). Wegwerf-Vault mit eigenen Git-Speichern.

  python test_umzug.py
"""
import glob, json, os, shutil, stat, subprocess, sys, tempfile
os.environ["BLENDWERK_SPRACHE"] = "de"

HERE = os.path.dirname(os.path.abspath(__file__))
echt = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))
D = tempfile.mkdtemp(prefix="plmum_")
TOOLS, ROOT = os.path.join(D, "tools"), os.path.join(D, "vault", "Projekte", "PLM")
shutil.copytree(HERE, TOOLS, ignore=shutil.ignore_patterns(".git", "out", "__pycache__", "plm_stand.json", "versionen"))
for o in ("Teile", "Baugruppen", "Verknüpfungen", "Vorschau", os.path.join("Zeichnungen", "Masse")):
    os.makedirs(os.path.join(ROOT, o))
P = {k: {"name": n, "tag": n.lower(), "ordner": os.path.join(D, n), "git_dir": os.path.join(D, n + ".git")} for k, n in (("GRO", "Gross"), ("KL", "Klein"))}
json.dump(dict(echt, vault=os.path.join(D, "vault"), jobs=[], projekte=P, umgezogen={}, git_archive=[], image_dir="Projekte/PLM/Vorschau", name_check={"folders": [], "extensions": []}), open(os.path.join(TOOLS, "plm_config.json"), "w", encoding="utf-8"))
fehler = 0


def ok(was, bed, info=""):
    global fehler
    fehler += not bed
    print("%s %s %s" % ("OK    " if bed else "FEHLER", was, "" if bed else info))


def notiz(p, *z):
    with open(os.path.join(ROOT, p + ".md"), "w", encoding="utf-8", newline="") as fh:
        fh.write("---\n" + "\n".join(z) + "\n---\n\nText bleibt.\n")


def lies(*p):
    return open(os.path.join(ROOT, *p), encoding="utf-8").read()


def lo(nr, ci, ds, *mehr):
    notiz("Verknüpfungen/LO %s - %s" % (ci, ds), "tags: [plm-lo]", "lo_nummer: " + nr, 'ci: "[[%s]]"' % ci, 'ds: "[[%s]]"' % ds, "menge: 1", "einheit: Stück", "revision: v1", "status: aktiv", *mehr)


def ruf(*a):
    r = subprocess.run(a, capture_output=True, text=True, encoding="utf-8", errors="replace", env=dict(os.environ, PYTHONIOENCODING="utf-8"))
    if r.returncode:
        sys.exit("%s: %s" % (a, r.stdout + r.stderr))
    return r.stdout


tool = lambda skript, *a: ruf(sys.executable, "-X", "utf8", os.path.join(TOOLS, skript), *a)
git = lambda k, *a: ruf("git", "--git-dir=" + P[k]["git_dir"], "--work-tree=" + P[k]["ordner"], "-c", "user.name=T", "-c", "user.email=t@localhost", *a).strip()
cfg = lambda: json.load(open(os.path.join(TOOLS, "plm_config.json"), encoding="utf-8"))
stand = lambda: json.load(open(os.path.join(TOOLS, "plm_stand.json"), encoding="utf-8"))
knoten = lambda ci: {k["name"]: k for k in json.load(open(os.path.join(ROOT, "Export", ci, "baugruppe.json"), encoding="utf-8"))["knoten"]}


def umzug(*a):
    p = subprocess.run([sys.executable, "-X", "utf8", os.path.join(TOOLS, "plm_umzug.py"), *a], capture_output=True, text=True, encoding="utf-8")
    try:
        return json.loads(p.stdout.splitlines()[-1])
    except (ValueError, IndexError):
        return {"fehler": p.stdout + p.stderr}


def alles():
    return {os.path.join(dp, f): open(os.path.join(dp, f), "rb").read() for w in (ROOT, TOOLS) for dp, _, fs in os.walk(w) if "__pycache__" not in dp for f in fs}


def modell(k, teile):
    """Blender-Datei mit einem Quader je Teil {Nummer: Kante}"""
    s = os.path.join(D, "s.py")
    open(s, "w", encoding="utf-8").write("""import bpy
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.context.scene.unit_settings.scale_length = 0.001
for i, (nr, a) in enumerate(%r.items()):
    me = bpy.data.meshes.new("W"); me.from_pydata([(x, y, z) for x in (0, a) for y in (0, a) for z in (0, a)], [], [(0,1,3,2), (4,6,7,5), (0,4,5,1), (2,3,7,6), (0,2,6,4), (1,5,7,3)])
    o = bpy.data.objects.new("O_" + nr, me); bpy.context.collection.objects.link(o); o["teilenummer"] = nr; o["revision"] = "v1"
bpy.ops.wm.save_as_mainfile(filepath=%r)""" % (teile, os.path.join(P[k]["ordner"], "Modell.blend")))
    ruf(echt["blender"], "-b", "--factory-startup", "--python-exit-code", "3", "-P", s)


def abgleich(k):
    return tool("plm_sync.py", "--blend", os.path.join(P[k]["ordner"], "Modell.blend"), "--commit")


for k in P:
    os.makedirs(P[k]["ordner"]); ruf("git", "init", "-q", "-b", "main", "--separate-git-dir", P[k]["git_dir"], P[k]["ordner"])
    git(k, "config", "user.name", "T"); git(k, "config", "user.email", "t@localhost")
for name, nr in (("Tisch", 1), ("Gestell", 2), ("Regal", 3)):
    notiz("Baugruppen/" + name, "tags: [plm-ci, gross]", "teilenummer: GRO-CI-%04d" % nr, "revision: v1", "projekt: Gross")
notiz("Teile/Bein", "tags: [plm-ds, gross]", "teilenummer: GRO-DS-0001", "revision: v1", "projekt: Gross", "blender: Modell.blend, Objekt O_GRO-DS-0001")
notiz("Teile/Schraube", "tags: [plm-ds, gross]", "teilenummer: GRO-DS-0002", "revision: v1", "projekt: Gross", "blender: Modell.blend")
notiz("Teile/Platte", "tags:", "  - plm-ds", "  - gross", "teilenummer: GRO-DS-0003", "alte_nummer: X-7", "revision: v1", "projekt: Gross", "blender: Modell.blend")
notiz("Teile/Schirm", "tags: [plm-ds, klein]", "teilenummer: KL-DS-0001", "revision: v1", "projekt: Klein", "blender: Modell.blend")
lo("GRO-LO-0001", "Tisch", "Platte"); lo("GRO-LO-0002", "Tisch", "Gestell", "lage_x: 50", "lage_y: 0", "lage_z: 0"); lo("GRO-LO-0003", "Gestell", "Bein"); lo("GRO-LO-0004", "Gestell", "Schraube"); lo("GRO-LO-0005", "Regal", "Schraube")
modell("GRO", {"GRO-DS-0001": 20, "GRO-DS-0002": 5, "GRO-DS-0003": 100}); modell("KL", {"KL-DS-0001": 10}); abgleich("GRO"); abgleich("KL")
modell("GRO", {"GRO-DS-0001": 20, "GRO-DS-0002": 5, "GRO-DS-0003": 110}); abgleich("GRO")
tool("plm_glb.py", "Tisch"); tool("plm_baseline.py", "einfrieren", "Tisch", "--name", "Eins", "--ohne-push"); tool("plm_baseline.py", "einfrieren", "Gestell", "--name", "Eins", "--ohne-push")
json.dump({"teilenummer": "GRO-DS-0003", "masse": [{"art": "durchmesser", "ta": "GRO-DS-0003"}]}, open(os.path.join(ROOT, "Zeichnungen", "Masse", "GRO-DS-0003.json"), "w"))
json.dump({"teilenummer": "GRO-CI-0001", "masse": [{"art": "abstand", "ta": "GRO-DS-0003", "tb": "GRO-DS-0001"}]}, open(os.path.join(ROOT, "Zeichnungen", "Masse", "GRO-CI-0001.json"), "w"))

vorher = alles(); los = {f: lies("Verknüpfungen", f) for f in os.listdir(os.path.join(ROOT, "Verknüpfungen"))}; eins = lies("Baselines", "GRO-CI-0001 Eins.md")
r = umzug("--teil", "GRO-DS-0003", "--nach", "KL", "--probe")
ok("Vorschau nennt alte und neue Nummer und die Blender-Datei", [(t["alt"], t["neu"], t["name"], t["blend"], t["ort"]) for t in r.get("teile", [])] == [("GRO-DS-0003", "KL-DS-0002", "Platte", "Modell.blend", "Gross")], r)
ok("Vorschau ändert nichts", alles() == vorher)
ok("Unbekanntes Projekt wird abgelehnt", "XX" in umzug("--teil", "GRO-DS-0003", "--nach", "XX").get("fehler", ""))
ok("Teil im selben Projekt wird abgelehnt", "Gross" in umzug("--teil", "GRO-DS-0003", "--nach", "GRO").get("fehler", ""))
ok("Unbekanntes Teil wird abgelehnt", "GRO-DS-0099" in umzug("--teil", "GRO-DS-0099", "--nach", "KL").get("fehler", ""))
ok("Nach den Ablehnungen ist nichts geändert", alles() == vorher)

# Klappt mittendrin ein Schreiben nicht, ist alles wie vorher
s = os.path.join(D, "bruch.py")
open(s, "w", encoding="utf-8").write("""import os, sys
sys.path.insert(0, %r)
import plm_umzug as u
echt, n = os.replace, [0]
def bruch(a, b):
    n[0] += 1
    if n[0] == 4: raise PermissionError("gesperrt")
    echt(a, b)
u.os.replace = bruch
try:
    u.umziehen(u.plan(["GRO-DS-0003"], "KL", False)[0], "KL")
except u.Fehler as e:
    print("abgelehnt", e)
""" % TOOLS)
aus = ruf(sys.executable, "-X", "utf8", s); da = alles()
ok("Schreibfehler: alles wie vorher", "abgelehnt" in aus and "gesperrt" in aus and da == vorher, (aus, [p for p in da if da[p] != vorher.get(p)]))

# Ein Teil
r = umzug("--teil", "GRO-DS-0003", "--nach", "kl"); t = lies("Teile", "Platte.md")
ok("Notiz trägt neue Nummer, alte Nummern, Projekt und Schlagwort", all(z in t for z in ("teilenummer: KL-DS-0002\n", "alte_nummer: X-7, GRO-DS-0003\n", "projekt: Klein\n", "tags:\n  - plm-ds\n  - klein\n", "Text bleibt.")) and "gross" not in t.split("---")[1], (r, t))
ok("Verweis und letzter Abgleich ziehen mit", cfg()["umgezogen"] == {"GRO-DS-0003": "KL-DS-0002"} and "KL-DS-0002" in stand() and "GRO-DS-0003" not in stand(), cfg()["umgezogen"])
ok("Verknüpfungen und eingefrorener Stand bleiben unberührt", all(lies("Verknüpfungen", f) == x for f, x in los.items()) and lies("Baselines", "GRO-CI-0001 Eins.md") == eins)
m = os.path.join(ROOT, "Zeichnungen", "Masse"); a, b = (json.load(open(os.path.join(m, n + ".json"), encoding="utf-8")) for n in ("KL-DS-0002", "GRO-CI-0001"))
ok("Maße ziehen mit", a == {"teilenummer": "KL-DS-0002", "masse": [{"art": "durchmesser", "ta": "KL-DS-0002"}]} and b["masse"][0] == {"art": "abstand", "ta": "KL-DS-0002", "tb": "GRO-DS-0001"} and not os.path.exists(os.path.join(m, "GRO-DS-0003.json")), (a, b))
ok("Vorschaubild zieht mit", "![[KL-DS-0002_blend.png" in t and os.path.exists(os.path.join(ROOT, "Vorschau", "KL-DS-0002_blend.png")) and not os.path.exists(os.path.join(ROOT, "Vorschau", "GRO-DS-0003_blend.png")), t)
ok("Fertige 3D-Ansicht kennt die neue Nummer", knoten("GRO-CI-0001")["Platte"]["nummer"] == "KL-DS-0002" and knoten("GRO-CI-0001")["Platte"]["glb"])
ok("Alte Nummer wird nicht neu vergeben", json.loads(tool("plm_neu.py", "--projekt", "GRO", "--naechste"))["teilenummer"] == "GRO-DS-0004")
d = json.loads(tool("plm_blender.py", "--wuensche", os.path.join(P["GRO"]["ordner"], "Modell.blend")))
ok("Blender bekommt die neue Nummer angeboten", d["nummern"] == {"GRO-DS-0003": "KL-DS-0002"}, d)
s = os.path.join(D, "bl.py"); antwort = os.path.join(D, "bl.json")
open(s, "w", encoding="utf-8").write("""import bpy, json, sys
sys.path.insert(0, %r)
import blendwerk.verbindung as V
V.stand["nummern"] = %r; bpy.utils.register_class(V.PLM_OT_nummern_uebernehmen); o = bpy.data.objects["O_GRO-DS-0003"]; a = [V.treffer({"nummer": "KL-DS-0002"}) == [o]]
class L:
    texte = []
    def __getattr__(self, k): return lambda *x, **y: (L.texte.append(y.get("text", x[0] if x else "")), L())[1]
V.zeichne(L()); a.append([t for t in L.texte if "GRO" in t or "plm." in t]); a.append(str(bpy.ops.plm.nummern_uebernehmen()))
L.texte = []; V.zeichne(L()); a += [[o["teilenummer"] for o in sorted(bpy.data.objects, key=lambda o: o.name)], L.texte]
json.dump(a, open(%r, "w"))""" % (os.path.join(HERE, "..", "blender"), d["nummern"], antwort))
ruf(echt["blender"], "-b", os.path.join(P["GRO"]["ordner"], "Modell.blend"), "--factory-startup", "--python-exit-code", "3", "-P", s); a = json.load(open(antwort))
ok("Blender: Knopf übernimmt nur die umgezogene Nummer", a == [True, ["GRO-DS-0003 \u2192 KL-DS-0002", "plm.nummern_uebernehmen"], "{'FINISHED'}", ["GRO-DS-0001", "GRO-DS-0002", "KL-DS-0002"], []], a)
tool("plm_glb.py", "Tisch"); k = knoten("GRO-CI-0001")["Platte"]
ok("3D nimmt die richtige von zwei gleichnamigen Dateien", k["glb"] and os.path.getsize(os.path.join(ROOT, "Export", "GRO-CI-0001", k["glb"])) > 0 and json.load(open(os.path.join(ROOT, "Export", "GRO-CI-0001", "baugruppe.json"), encoding="utf-8"))["dateien"] == [os.path.join(P["GRO"]["ordner"], "Modell.blend")], k)
aus = abgleich("GRO"); t = lies("Teile", "Platte.md")
ok("Abgleich findet das Teil unter der alten Nummer in Blender", "110 × 110" in t.replace(".0", "") and "KL-DS-0002" in aus and "Neu erkannt" not in aus and "| GRO-DS-0003 |" in t, (aus, t))
ok("Änderungsprotokoll behält die Einträge von vor dem Umzug", "Maße 100 × 100 × 100 → 110 × 110 × 110 mm" in t, t)
aus = tool("plm_baseline.py", "vergleich", "GRO-CI-0001 Eins", "aktuell"); v = open(glob.glob(os.path.join(ROOT, "Baselines", "Vergleich GRO-CI-0001*.md"))[0], encoding="utf-8").read()
ok("Vergleich mit dem Stand davor: geändert, nicht entfallen und neu", "Neu 0, entfallen 0, geändert 1" in aus and "Teilenummer: GRO-DS-0003 → KL-DS-0002" in v, aus)
v = json.loads(tool("plm_version.py", "--teil", "KL-DS-0002"))
ok("3D-Stände gehen über den Umzug zurück", [x["nummer"] for x in v["versionen"]] == ["GRO-DS-0003", "GRO-DS-0003"] and v["sicherung"], v)
modell("GRO", {"GRO-DS-0001": 20, "GRO-DS-0002": 5, "KL-DS-0002": 120}); aus = abgleich("GRO")
v = json.loads(tool("plm_version.py", "--teil", "KL-DS-0002"))
ok("Nummer in Blender übernommen: Verlauf läuft weiter", [x["nummer"] for x in v["versionen"]] == ["GRO-DS-0003", "GRO-DS-0003", "KL-DS-0002"] and "Neu erkannt" not in aus, (v, aus))
aus = tool("plm_baseline.py", "einfrieren", "Tisch", "--name", "Zwei", "--ohne-push")
ok("Neuer Stand hält das Projekt der Blender-Datei fest", "baseline/GRO-CI-0001/zwei" in git("GRO", "tag"), aus)

# Baugruppe mit ihren eigenen Teilen
r = umzug("--teil", "GRO-CI-0002", "--nach", "KL", "--mit", "--probe")
ok("Baugruppe nimmt nur Teile mit, die sonst nirgends stecken", [(t["alt"], t["neu"]) for t in r.get("teile", [])] == [("GRO-CI-0002", "KL-CI-0001"), ("GRO-DS-0001", "KL-DS-0003")] and r["bleiben"] == [{"nummer": "GRO-DS-0002", "name": "Schraube", "in": ["Regal"]}], r)
tool("plm_glb.py", "Gestell"); r = umzug("--teil", "GRO-CI-0002", "--nach", "KL", "--mit")
ok("Baugruppe umgezogen, 3D-Ansicht liegt unter der neuen Nummer", "teilenummer: KL-CI-0001" in lies("Baugruppen", "Gestell.md") and knoten("KL-CI-0001")["Bein"]["nummer"] == "KL-DS-0003" and not os.path.exists(os.path.join(ROOT, "Export", "GRO-CI-0002")), r)
aus = tool("plm_baseline.py", "vergleich", "GRO-CI-0001 Eins", "aktuell")
ok("Vergleich der oberen Baugruppe findet alle Einbaustellen wieder", "Neu 0, entfallen 0, geändert 3" in aus, aus)
aus = tool("plm_baseline.py", "vergleich", "GRO-CI-0002 Eins", "aktuell")
ok("Stand der umgezogenen Baugruppe lässt sich weiter vergleichen", "Neu 0, entfallen 0, geändert 1" in aus, aus)
aus = tool("plm_baseline.py", "einfrieren", "Gestell", "--name", "Drei", "--ohne-push")
ok("Stand der umgezogenen Baugruppe hält auch das frühere Projekt fest", "baseline/KL-CI-0001/drei" in git("GRO", "tag") and "baseline/KL-CI-0001/drei" in git("KL", "tag"), (aus, git("GRO", "tag")))

# Zurück
r = umzug("--teil", "KL-DS-0002", "--nach", "GRO"); t = lies("Teile", "Platte.md")
ok("Zurück bekommt das Teil seine frühere Nummer", "teilenummer: GRO-DS-0003\n" in t and "alte_nummer: X-7, KL-DS-0002\n" in t and cfg()["umgezogen"].get("KL-DS-0002") == "GRO-DS-0003" and "GRO-DS-0003" not in cfg()["umgezogen"], (r, t, cfg()["umgezogen"]))
aus = abgleich("GRO"); v = json.loads(tool("plm_version.py", "--teil", "GRO-DS-0003"))
ok("Zurück: Abgleich und Stände passen weiter", "Neu erkannt" not in aus and len(v["versionen"]) == 3, (aus, v))
c = cfg(); c["projekte"]["KL"]["archiviert"] = "2026-01-01"; json.dump(c, open(os.path.join(TOOLS, "plm_config.json"), "w", encoding="utf-8"))
ok("In ein archiviertes Projekt geht es nicht", "archiviert" in umzug("--teil", "GRO-DS-0003", "--nach", "KL").get("fehler", ""))
print("%d Fehler" % fehler)


def weg(f, p, _):
    os.chmod(p, stat.S_IWRITE); f(p)


shutil.rmtree(D, onerror=weg)
sys.exit(bool(fehler))
