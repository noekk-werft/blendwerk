"""Prüft die Stände eines Teils aus der Sicherung (PLM-51). Wegwerf-Vault mit zwei Projekten und eigenen Git-Speichern.

  python test_version.py
"""
import json, os, shutil, stat, struct, subprocess, sys, tempfile
os.environ["BLENDWERK_SPRACHE"] = "de"

HERE = os.path.dirname(os.path.abspath(__file__))
echt = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))
D = tempfile.mkdtemp(prefix="plmver_")
TOOLS, ROOT, TEILE = os.path.join(D, "tools"), os.path.join(D, "vault", "Projekte", "PLM"), os.path.join(D, "vault", "Projekte", "PLM", "Teile")
shutil.copytree(HERE, TOOLS, ignore=shutil.ignore_patterns(".git", "out", "__pycache__", "plm_stand.json", "versionen"))
os.makedirs(TEILE)
P = {k: {"name": n, "ordner": os.path.join(D, n), "git_dir": os.path.join(D, n + ".git")} for k, n in (("ALT", "Alt"), ("NEU", "Neu"))}
json.dump(dict(echt, vault=os.path.join(D, "vault"), jobs=[], projekte=P, git_archive=[]), open(os.path.join(TOOLS, "plm_config.json"), "w", encoding="utf-8"))
fehler, uhr = 0, 0


def ok(was, bed, info=""):
    global fehler
    fehler += not bed
    print("%s %s %s" % ("OK    " if bed else "FEHLER", was, "" if bed else info))


def ruf(*a, **mehr):
    r = subprocess.run(a, capture_output=True, text=True, encoding="utf-8", errors="replace", env=dict(os.environ, PYTHONIOENCODING="utf-8", **mehr))
    if r.returncode:
        sys.exit("%s: %s" % (a, r.stdout + r.stderr))
    return r.stdout


def notiz(name, nr, blender, alt=""):
    with open(os.path.join(TEILE, name + ".md"), "w", encoding="utf-8") as fh:
        fh.write("---\ntags: [plm-ds]\nteilenummer: %s\nrevision: v1\nblender: %s\n%s---\n" % (nr, blender, "alte_nummer: %s\n" % alt if alt else ""))


def sichere(k, quelle, ziel, weg=""):
    """Fertige Datei in den Projektordner legen und einchecken, jeder Commit einen Tag später."""
    global uhr
    uhr += 1; p = P[k]; shutil.copyfile(os.path.join(D, quelle + ".blend"), os.path.join(p["ordner"], ziel))
    if weg:
        os.remove(os.path.join(p["ordner"], weg))
    g = ("git", "--git-dir=" + p["git_dir"], "--work-tree=" + p["ordner"], "-c", "user.name=T", "-c", "user.email=t@localhost"); t = "2026-01-%02dT12:00:00+01:00" % uhr
    ruf(*g, "add", "-A"); ruf(*g, "commit", "-q", "-m", ziel, GIT_AUTHOR_DATE=t, GIT_COMMITTER_DATE=t)


def version(*a):
    return json.loads(ruf(sys.executable, os.path.join(TOOLS, "plm_version.py"), *a).strip().splitlines()[-1])


def staende(nr):
    return ["%s %s %s%s" % (v["zeit"][8:10], v["nummer"], v["datei"], "" if v["gesichert"] else " offen") for v in version("--teil", nr)["versionen"]]


def masse(p):
    d = open(p, "rb").read(); e = [struct.unpack_from("<9f", d, 96 + 50 * i) for i in range(struct.unpack_from("<I", d, 80)[0])]
    return [round(max(f[k] for f in e for k in (i, i + 3, i + 6)) - min(f[k] for f in e for k in (i, i + 3, i + 6)), 2) for i in range(3)]


# Alle Blender-Dateien in einem Rutsch: [Dateiname, Nummer, Kanten, Ort, Ursprung verschoben, unterteilt, gespiegelt]
faelle = [("a10", "ALT-DS-0001", (10, 20, 30), 0, 0, 0, 0), ("a10ort", "ALT-DS-0001", (10, 20, 30), 50, 7, 0, 0), ("a10fein", "ALT-DS-0001", (10, 20, 30), 50, 7, 1, 0),
          ("a12", "ALT-DS-0001", (12, 20, 30), 50, 0, 0, 0), ("a12mod", "ALT-DS-0001", (12, 20, 30), 50, 0, 0, 1), ("n12", "NEU-DS-0001", (12, 20, 30), 0, 3, 0, 1), ("n14", "NEU-DS-0001", (14, 20, 30), 0, 0, 0, 1),
          ("n15", "NEU-DS-0001", (15, 20, 30), 0, 0, 0, 1), ("fremd", "ALT-DS-0001", (99, 99, 99), 0, 0, 0, 0), ("leer", "", (1, 1, 1), 0, 0, 0, 0)]
s = os.path.join(D, "bau.py")
open(s, "w", encoding="utf-8").write("""import bpy, os
for name, nr, (a, b, c), ort, ur, fein, keil in %r:
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    bpy.context.scene.unit_settings.scale_length = 0.001
    me = bpy.data.meshes.new("W"); me.from_pydata([(x + ur, y, z) for x in (0, a) for y in (0, b) for z in (0, c)], [], [(0,1,3,2), (4,6,7,5), (0,4,5,1), (2,3,7,6), (0,2,6,4), (1,5,7,3)])
    o = bpy.data.objects.new("Teil", me); bpy.context.collection.objects.link(o); o.location.x = ort; o.rotation_euler.z = ort
    if nr: o["teilenummer"] = nr
    if fein: m = o.modifiers.new("U", "SUBSURF"); m.subdivision_type = "SIMPLE"; m.levels = 1
    if keil: m = o.modifiers.new("B", "BEVEL"); m.width = 1; o.hide_viewport = True
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(%r, name + ".blend"))""" % (faelle, D))
ruf(echt["blender"], "-b", "--factory-startup", "--python-exit-code", "3", "-P", s)
for k in P:
    os.makedirs(P[k]["ordner"]); ruf("git", "init", "-q", "-b", "main", "--separate-git-dir", P[k]["git_dir"], P[k]["ordner"])

notiz("Klotz", "ALT-DS-0001", "Grund.blend, Objekt Teil")
sichere("ALT", "a10", "Grund.blend"); sichere("ALT", "a10ort", "Grund.blend"); sichere("ALT", "a10fein", "Grund.blend")
r = staende("ALT-DS-0001"); ok("Verschoben, gedreht oder feiner unterteilt ist kein neuer Stand", r == ["01 ALT-DS-0001 Grund.blend"], r)
sichere("ALT", "a12", "Grund.blend"); sichere("ALT", "a12", "Neue Datei ä.blend", "Grund.blend"); sichere("ALT", "a12mod", "Neue Datei ä.blend")
soll = ["01 ALT-DS-0001 Grund.blend", "04 ALT-DS-0001 Grund.blend", "06 ALT-DS-0001 Neue Datei ä.blend"]
notiz("Klotz", "ALT-DS-0001", '"Neue Datei ä.blend, Objekt Teil"')
r = staende("ALT-DS-0001"); ok("Umzug in eine andere Datei desselben Projekts: Verlauf bleibt zusammen, Fase am ausgeblendeten Objekt zählt", r == soll, r)

# Das Teil zieht in ein anderes Projekt und bekommt eine neue Nummer
os.remove(os.path.join(TEILE, "Klotz.md")); notiz("Klotz", "NEU-DS-0001", "Neu.blend, Objekt Teil", "ALT-DS-0001"); sichere("ALT", "leer", "Neue Datei ä.blend"); sichere("NEU", "n12", "Neu.blend")
r = staende("NEU-DS-0001"); ok("Umzug mit neuer Nummer allein ist kein neuer Stand", r == soll, r)
sichere("NEU", "n14", "Neu.blend"); soll.append("09 NEU-DS-0001 Neu.blend")
r = staende("NEU-DS-0001"); ok("Nach dem Umzug geändert", r == soll, r)
shutil.copyfile(os.path.join(D, "n15.blend"), os.path.join(P["NEU"]["ordner"], "Neu.blend"))
v = version("--teil", "NEU-DS-0001")["versionen"]; ok("Gespeichert, aber noch nicht gesichert", len(v) == 5 and not v[-1]["gesichert"] and v[-2]["gesichert"], v)
ok("Projekt steht nur dabei, wenn es ein anderes war", [x["projekt"] for x in v] == ["Alt"] * 3 + ["", ""], v)

# Modelle holen
h = version("--holen", *[x for y in (v[0], v[1], v[-1]) for x in (y["id"], y["nummer"])])
ok("Drei Stände als STL", [masse(p) for p in h.get("stl", [])] == [[10, 20, 30], [12, 20, 30], [15, 20, 30]], h)
ok("Unbekannter Stand wird gemeldet", "fehler" in version("--holen", "0" * 40, "NEU-DS-0001"))

# Die alte Nummer gehört inzwischen einem anderen Teil: lieber keine Geschichte als die falsche
notiz("Fremd", "ALT-DS-0001", "Fremd.blend, Objekt Teil"); sichere("ALT", "fremd", "Fremd.blend")
r = staende("NEU-DS-0001"); ok("Neu vergebene alte Nummer wird nicht verwechselt", len(r) == 3 and all(" NEU" in x for x in r), r)
ok("Sicherung wird gemeldet", version("--teil", "NEU-DS-0001")["sicherung"] and not version("--teil", "XX-DS-0001")["sicherung"])
r = version("--teil", "NEU-DS-0077"); ok("Teil ohne Modell", r["versionen"] == [], r)


def weg(f, p, e):
    os.chmod(p, stat.S_IWRITE); f(p)


shutil.rmtree(D, onerror=weg)
print("Fehler: %d" % fehler)
sys.exit(1 if fehler else 0)
