"""Prüft Baugruppen über Projektgrenzen: Projekt GRO baut die Baugruppe aus Projekt KL ein. Wegwerf-Vault mit eigenen Git-Speichern.

  python test_projekte.py
"""
import csv, glob, json, os, shutil, stat, subprocess, sys, tempfile
os.environ["BLENDWERK_SPRACHE"] = "de"
import plm_lo

HERE = os.path.dirname(os.path.abspath(__file__))
echt = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))
D = tempfile.mkdtemp(prefix="plmpro_")
TOOLS, ROOT = os.path.join(D, "tools"), os.path.join(D, "vault", "Projekte", "PLM")
shutil.copytree(HERE, TOOLS, ignore=shutil.ignore_patterns(".git", "out", "__pycache__", "plm_stand.json", "versionen"))
for o in ("Teile", "Baugruppen", "Verknüpfungen"):
    os.makedirs(os.path.join(ROOT, o))
P = {k: {"name": n, "tag": n.lower(), "ordner": os.path.join(D, n), "git_dir": os.path.join(D, n + ".git")} for k, n in (("GRO", "Gross"), ("KL", "Klein mit langem Ordnernamen"))}
json.dump(dict(echt, vault=os.path.join(D, "vault"), jobs=[], projekte=P, name_check={"folders": [], "extensions": []}), open(os.path.join(TOOLS, "plm_config.json"), "w", encoding="utf-8"))
fehler = 0


def ok(was, bed, info=""):
    global fehler
    fehler += not bed
    print("%s %s %s" % ("OK    " if bed else "FEHLER", was, "" if bed else info))


def notiz(p, *z):
    with open(os.path.join(ROOT, p + ".md"), "w", encoding="utf-8") as fh:
        fh.write("---\n" + "\n".join(z) + "\n---\n\nText bleibt.\n")


def lo(ci, ds, *mehr):
    notiz("Verknüpfungen/LO %s - %s" % (ci, ds), "tags: [plm-lo]", 'ci: "[[%s]]"' % ci, 'ds: "[[%s]]"' % ds, "menge: 1", "einheit: Stück", "revision: v1", "status: aktiv", *mehr)


def ruf(*a):
    r = subprocess.run(a, capture_output=True, text=True, encoding="utf-8", errors="replace", env=dict(os.environ, PYTHONIOENCODING="utf-8"))
    if r.returncode:
        sys.exit("%s: %s" % (a, r.stdout + r.stderr))
    return r.stdout


tool = lambda skript, *a: ruf(sys.executable, os.path.join(TOOLS, skript), *a)
git = lambda k, *a: ruf("git", "--git-dir=" + P[k]["git_dir"], "--work-tree=" + P[k]["ordner"], "-c", "user.name=T", "-c", "user.email=t@localhost", *a).strip()


def wuerfel(k, datei, nr, kante):
    pfad = os.path.join(P[k]["ordner"], datei); s = os.path.join(D, "s.py")
    open(s, "w", encoding="utf-8").write("""import bpy
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.context.scene.unit_settings.scale_length = 0.001
a = %r
me = bpy.data.meshes.new("W"); me.from_pydata([(x, y, z) for x in (0, a) for y in (0, a) for z in (0, a)], [], [(0,1,3,2), (4,6,7,5), (0,4,5,1), (2,3,7,6), (0,2,6,4), (1,5,7,3)])
o = bpy.data.objects.new("Teil", me); bpy.context.collection.objects.link(o); o["teilenummer"] = %r
bpy.ops.wm.save_as_mainfile(filepath=%r)""" % (kante, nr, pfad))
    ruf(echt["blender"], "-b", "--factory-startup", "--python-exit-code", "3", "-P", s)


for k in P:
    os.makedirs(P[k]["ordner"]); ruf("git", "init", "-q", "-b", "main", "--separate-git-dir", P[k]["git_dir"], P[k]["ordner"])
# Beide Projekte haben eine Datei mit demselben Namen, wie nach dem Kopieren in einen neuen Projektordner
wuerfel("GRO", "Modell.blend", "GRO-DS-0001", 100); wuerfel("KL", "Modell.blend", "KL-DS-0001", 10)
for k in P:
    git(k, "add", "-A"); git(k, "commit", "-q", "-m", "Erster Stand")
notiz("Baugruppen/Tisch", "tags: [plm-ci]", "teilenummer: GRO-CI-0001", "revision: v1", "projekt: Gross")
notiz("Baugruppen/Lampe", "tags: [plm-ci]", "teilenummer: KL-CI-0001", "revision: v1", "projekt: Klein")
notiz("Teile/Platte", "tags: [plm-ds]", "teilenummer: GRO-DS-0001", "revision: v1", "blender: Modell.blend")
notiz("Teile/Schirm", "tags: [plm-ds]", "teilenummer: KL-DS-0001", "revision: v1", "blender: Modell.blend", "masse_g: 20")
lo("Tisch", "Platte"); lo("Lampe", "Schirm", "lage_x: 5", "lage_y: 0", "lage_z: 0")
lo("Tisch", "Lampe", "lage_x: 200", "lage_y: 30", "lage_z: 0", "dreh_x: 0", "dreh_y: 0", "dreh_z: 90")

tool("plm_glb.py", "GRO-CI-0001")
b = json.load(open(os.path.join(ROOT, "Export", "GRO-CI-0001", "baugruppe.json"), encoding="utf-8"))["knoten"]
schirm = next(k for k in b if k["name"] == "Schirm"); m = schirm.get("matrix") or [0] * 16
ok("3D: Teil aus dem anderen Projekt hat sein Modell", bool(schirm["glb"]), b)
ok("3D: Lage der fremden Baugruppe gilt für ihre Teile", [round(m[i] * 1000, 3) for i in (3, 7, 11)] == [200, 35, 0], m)
z = {x["Benennung"]: x for x in csv.DictReader(open((tool("plm_stueckliste.py", "Tisch", "--nur-csv"), glob.glob(os.path.join(ROOT, "Stücklisten", "*.csv"))[0])[1], encoding="utf-8-sig"), delimiter=";")}
ok("Stückliste löst die fremde Baugruppe auf", z.get("Schirm", {}).get("Teilenummer") == "KL-DS-0001" and z["Schirm"]["Pos"] == "2.1", z)

aus = tool("plm_baseline.py", "einfrieren", "Tisch", "--name", "Eins", "--ohne-push")
t = open(os.path.join(ROOT, "Baselines", "GRO-CI-0001 Eins.md"), encoding="utf-8").read()
ok("Stand: Kürzel mit drei Buchstaben findet seine Sicherung", git("GRO", "rev-parse", "HEAD")[:12] in t and "keine Git-Sicherung" not in t, aus)
ok("Stand: auch das eingebaute Projekt ist festgehalten", git("KL", "rev-parse", "HEAD")[:12] in t and git("KL", "tag") == "baseline/GRO-CI-0001/eins", (git("KL", "tag"), t[:600]))
wuerfel("KL", "Modell.blend", "KL-DS-0001", 12); git("KL", "commit", "-q", "-am", "Schirm größer")
plm_lo.setze(next(l for l in plm_lo.alle_los(ROOT) if plm_lo.link(l["ds"]) == "Lampe"), {"lage_x": 210})
aus = tool("plm_baseline.py", "vergleich", "GRO-CI-0001 Eins", "aktuell")
t = open(glob.glob(os.path.join(ROOT, "Baselines", "Vergleich*.md"))[0], encoding="utf-8").read()
ok("Vergleich nennt die neue Lage der fremden Baugruppe", "geändert 1" in aus and "Lage: 200 / 30 / 0" in t, aus)
ok("Vergleich nennt geänderte Dateien im eingebauten Projekt", "`M` `Modell.blend`" in t, t[-500:])
notiz("Teile/Platte", "tags: [plm-ds]", "teilenummer: KL-DS-0009", "alte_nummer: GRO-DS-0001", "revision: v1", "blender: Modell.blend")
aus = tool("plm_baseline.py", "vergleich", "GRO-CI-0001 Eins", "aktuell")
t = open(glob.glob(os.path.join(ROOT, "Baselines", "Vergleich*.md"))[0], encoding="utf-8").read()
ok("Neu nummeriertes Teil ist geändert, nicht entfallen und neu", "Neu 0, entfallen 0, geändert 2" in aus and "Teilenummer: GRO-DS-0001 → KL-DS-0009" in t, aus)
notiz("Teile/Platte", "tags: [plm-ds]", "teilenummer: GRO-DS-0001", "revision: v1", "blender: Modell.blend")
d = json.loads(tool("plm_blender.py", "--dateien", "GRO-CI-0001"))["dateien"]
ok("Baugruppe mit zwei Blender-Dateien: beide genannt, eigenes Projekt zuerst", [(os.path.basename(os.path.dirname(x["blend"])), x["teile"]) for x in d] == [("Gross", ["Platte"]), ("Klein mit langem Ordnernamen", ["Schirm"])], d)
notiz("Baugruppen/Leer", "tags: [plm-ci]", "teilenummer: KL-CI-0002", "revision: v1")
d = json.loads(tool("plm_blender.py", "--dateien", "KL-CI-0002"))["dateien"]
ok("Leere Baugruppe: Datei aus dem Projektordner", [x["blend"] for x in d] == [os.path.join(P["KL"]["ordner"], "Modell.blend")], d)
p = subprocess.run([sys.executable, os.path.join(TOOLS, "plm_neu.py"), "--projekt", "KL", "--name", "tisch"], capture_output=True, text=True, encoding="utf-8")
ok("Name aus einem anderen Projekt wird abgelehnt", "GRO-CI-0001" in json.loads(p.stdout).get("fehler", ""), p.stdout + p.stderr)

# Projektordner umziehen (Issue 2)
def umzug(ziel):
    p = subprocess.run([sys.executable, os.path.join(TOOLS, "plm_projekt.py"), "--umzug", "KL", "--ordner", ziel], capture_output=True, text=True, encoding="utf-8")
    try:
        return json.loads(p.stdout.splitlines()[-1])
    except (ValueError, IndexError):
        return {"fehler": p.stdout + p.stderr}


alt, ziel = P["KL"]["ordner"], os.path.join(D, "Neuer Ort", "Lämpchen")
json.dump({"KL-DS-0001": {"rev": "v1", "blend": os.path.join(alt, "Modell.blend")}}, open(os.path.join(TOOLS, "plm_stand.json"), "w", encoding="utf-8"))
u = alt.replace("\\", "/")
with open(os.path.join(ROOT, "Teile", "Links.md"), "w", encoding="utf-8", newline="") as fh:
    fh.write("[a](file:///%s/Modell.blend)\r\n`%s`\r\n%s2\\x\r\n%s" % (u.replace(" ", "%20"), alt, alt, alt))
os.makedirs(ziel); vorher = open(os.path.join(TOOLS, "plm_config.json"), encoding="utf-8").read()
ok("Umzug: fehlende Blender-Datei wird genannt", "Modell.blend" in umzug(ziel).get("fehler", ""))
ok("Umzug: Ordner eines anderen Projekts wird abgelehnt", "Gross" in umzug(P["GRO"]["ordner"]).get("fehler", ""))
ok("Umzug: nach einer Ablehnung ist nichts geändert", vorher == open(os.path.join(TOOLS, "plm_config.json"), encoding="utf-8").read())
os.rmdir(ziel); shutil.move(alt, ziel); r = umzug(ziel)
ok("Umzug: angenommen, eine Notiz angepasst", r.get("notizen") == 1 and not r.get("hinweise"), r)
t = open(os.path.join(ROOT, "Teile", "Links.md"), encoding="utf-8", newline="").read(); z = ziel.replace("\\", "/").replace(" ", "%20")
ok("Umzug: Verweise zeigen auf den neuen Ort, ähnliche Namen bleiben", t == "[a](file:///%s/Modell.blend)\r\n`%s`\r\n%s2\\x\r\n%s" % (z, ziel, alt, ziel), t)
kurz = os.path.join(D, "Kurz"); shutil.move(ziel, kurz); r = umzug(kurz); shutil.move(kurz, ziel); r2 = umzug(ziel)
ok("Umzug: Verweise stimmen auch nach Ordner ohne und wieder mit Leerzeichen", t == open(os.path.join(ROOT, "Teile", "Links.md"), encoding="utf-8", newline="").read(), (r, r2))
ok("Umzug: Sicherung läuft am neuen Ort weiter", not ruf("git", "-C", ziel, "status", "--porcelain", "--untracked-files=no").strip())
d = json.loads(tool("plm_blender.py", "--dateien", "KL-CI-0001"))["dateien"]
ok("Umzug: Blender-Datei wird am neuen Ort gefunden", [x["blend"] for x in d] == [os.path.join(ziel, "Modell.blend")], d)

# Projekte archivieren (Issue 1): nur ein Vermerk, alles andere läuft weiter
def archiv(*a):
    p = subprocess.run([sys.executable, os.path.join(TOOLS, "plm_projekt.py"), *a], capture_output=True, text=True, encoding="utf-8")
    try:
        return json.loads(p.stdout.splitlines()[-1])
    except (ValueError, IndexError):
        return {"fehler": p.stdout + p.stderr}


def alles():
    """Inhalt aller Notizen, Projektdateien und Tags"""
    return {os.path.join(dp, f): open(os.path.join(dp, f), "rb").read() for w in (ROOT, P["GRO"]["ordner"], ziel) for dp, _, fs in os.walk(w) for f in fs}, git("GRO", "tag"), ruf("git", "--git-dir=" + P["KL"]["git_dir"], "tag")


cfg = lambda: json.load(open(os.path.join(TOOLS, "plm_config.json"), encoding="utf-8"))
kl = lambda *a: ruf("git", "--git-dir=" + P["KL"]["git_dir"], "--work-tree=" + ziel, "-c", "user.name=T", "-c", "user.email=t@localhost", *a).strip()
kl("add", "-A"); kl("commit", "-q", "--allow-empty", "-m", "Alles gesichert")
open(os.path.join(ziel, "Skizze.txt"), "w").write("x"); davor = cfg()
r = archiv("--archivieren", "KL")
ok("Archiv: Ungesichertes wird vorher genannt, nichts geändert", len(r.get("offen", [])) == 1 and r["offen"][0].endswith(": Skizze.txt.") and cfg() == davor, r)
kl("add", "-A"); kl("commit", "-q", "-m", "Skizze")
fern = os.path.join(D, "fern.git"); ruf("git", "init", "-q", "--bare", fern); kl("remote", "add", "origin", fern)
r = archiv("--archivieren", "KL")
ok("Archiv: nicht Hochgeladenes wird genannt", len(r.get("offen", [])) == 1 and "GitHub" in r["offen"][0] and cfg() == davor, r)
kl("push", "-q", "-u", "origin", "main"); bestand = alles()
r = archiv("--archivieren", "kl"); c = cfg()
ok("Archiv: gesichertes Projekt kommt ohne Rückfrage ins Archiv", bool(r.get("archiviert")) and c["projekte"]["KL"].pop("archiviert", None) == r["archiviert"] and c == davor, r)
ok("Archiv: Notizen, Dateien und Stände bleiben, wie sie sind", alles() == bestand)
l = json.loads(tool("plm_neu.py", "--projekte"))
ok("Archiv: Kürzel bleibt vergeben, Liste nennt den Vermerk", bool(l["KL"].get("archiviert")) and not l["GRO"].get("archiviert"), l)
tool("plm_glb.py", "GRO-CI-0001")
b = json.load(open(os.path.join(ROOT, "Export", "GRO-CI-0001", "baugruppe.json"), encoding="utf-8"))["knoten"]
ok("Archiv: 3D der Baugruppe im anderen Projekt läuft weiter", all(k["glb"] for k in b if k["name"] in ("Schirm", "Platte")), b)
tool("plm_stueckliste.py", "Tisch", "--nur-csv")
z = {x["Benennung"]: x for x in csv.DictReader(open(glob.glob(os.path.join(ROOT, "Stücklisten", "*.csv"))[0], encoding="utf-8-sig"), delimiter=";")}
ok("Archiv: Stückliste nennt das Teil weiter", z.get("Schirm", {}).get("Teilenummer") == "KL-DS-0001", z)
aus = tool("plm_baseline.py", "einfrieren", "Tisch", "--name", "Zwei", "--ohne-push")
ok("Archiv: Stand mit archiviertem Projekt lässt sich einfrieren", "baseline/GRO-CI-0001/zwei" in kl("tag"), aus)
r = archiv("--zurueckholen", "KL")
ok("Archiv: Zurückholen stellt den alten Eintrag wieder her", "fehler" not in r and cfg() == davor, r)
archiv("--archivieren", "KL", "--trotzdem")
r = json.loads(tool("plm_neu.py", "--projekt", "KL", "--name", "Sockel"))
ok("Archiv: neues Teil zählt weiter und macht das Projekt wieder aktiv", r["teilenummer"] == "KL-DS-0002" and r.get("wieder_aktiv") == P["KL"]["name"] and cfg() == davor, r)
ok("Archiv: unbekanntes Kürzel wird abgelehnt", "XX" in archiv("--archivieren", "XX").get("fehler", ""))
print("%d Fehler" % fehler)


def weg(f, p, _):
    os.chmod(p, stat.S_IWRITE); f(p)


shutil.rmtree(D, onerror=weg)
sys.exit(bool(fehler))
