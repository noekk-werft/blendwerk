"""PLM-30: Spielt das Installationspaket (plm_paket.py) in einer leeren Umgebung durch, ohne die eigene Einrichtung zu berühren.

  python test_einrichten.py [--behalten <Ordner>] [--ohne-git] [--sprache en]

Eigener Benutzerordner, Blender-Einstellungen und Vault. Ablauf: einrichten, Projekt anlegen, Nummer in Blender
vergeben, speichern (Abgleich läuft über die Erweiterung), verknüpfen, 3D-Export, Stückliste, Handbuch, noch einmal einrichten.
"""
import glob, json, os, shutil, stat, subprocess, sys, tempfile, time

HERE = os.path.dirname(os.path.abspath(__file__))
D = sys.argv[sys.argv.index("--behalten") + 1] if "--behalten" in sys.argv else tempfile.mkdtemp(prefix="plm einrichten ")
weg = lambda: shutil.rmtree(D, onexc=lambda f, p, e: (os.path.exists(p) and (os.chmod(p, stat.S_IWRITE), f(p))))
if os.path.exists(D):
    weg()
BLENDER = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))["blender"]
PAKET, VAULT, PROJ = os.path.join(HERE, "..", "out", "Blendwerk", "daten"), os.path.join(D, "Mein Vault für Teile"), os.path.join(D, "Projekt Kiste")
APP = os.path.join(D, "AppData"); BASIS = os.path.join(APP, "Blendwerk"); PLM = os.path.join(VAULT, "Projekte", "PLM")
for o in (APP, VAULT, PROJ, os.path.join(D, "blender"), os.path.join(D, "tmp")):
    os.makedirs(o)
UMG = dict(os.environ, USERPROFILE=APP, GIT_CONFIG_GLOBAL=os.path.join(APP, "gitconfig"), BLENDER_USER_RESOURCES=os.path.join(D, "blender"), TEMP=os.path.join(D, "tmp"), TMP=os.path.join(D, "tmp"), PYTHONIOENCODING="utf-8", GH_CONFIG_DIR=os.path.join(D, "gh"))
SPRACHE = sys.argv[sys.argv.index("--sprache") + 1] if "--sprache" in sys.argv else "de"
GIT = "--ohne-git" not in sys.argv
if not GIT:  # ein Rechner ohne Git und GitHub-Programm
    UMG["PATH"] = os.pathsep.join(p for p in UMG["PATH"].split(os.pathsep) if p and not any(glob.glob(os.path.join(p, n + ".*")) for n in ("git", "gh")))
UMG.pop("BLENDWERK_SPRACHE", None)
WORT = {} if SPRACHE == "de" else json.load(open(os.path.join(HERE, "lang", SPRACHE + ".json"), encoding="utf-8"))
tr = lambda s: WORT.get(s, s)
fehler = 0


def ok(was, bed, info=""):
    global fehler
    fehler += not bed
    print("%s %s %s" % ("OK    " if bed else "FEHLER", was, "" if bed else info), flush=True)


def ruf(*a):
    r = subprocess.run(a, capture_output=True, text=True, encoding="utf-8", errors="replace", env=UMG)
    return r.returncode, r.stdout + r.stderr


def lies(p):
    return open(p, encoding="utf-8").read() if os.path.exists(p) else ""


def einrichten():
    return ruf(sys.executable, os.path.join(PAKET, "werkzeuge", "plm_einrichten.py"), "--paket", PAKET, "--vault", VAULT, "--blender", BLENDER, "--name", "Erika", "--sprache", SPRACHE)


rc, aus = einrichten()
ok("Einrichtung läuft durch", rc == 0, aus); print(aus)
ort = json.loads(lies(os.path.join(BASIS, "ort.json")) or "{}"); T, PY = ort.get("tools", ""), ort.get("python", "")
tool = lambda s, *a: ruf(PY, os.path.join(T, s), *a)
ok("Plugin eingetragen", "blendwerk" in lies(os.path.join(VAULT, ".obsidian", "community-plugins.json")) and os.path.exists(os.path.join(VAULT, ".obsidian", "plugins", "blendwerk", "main.js")))
rc, aus = tool("plm_einrichten.py", "--pruefen"); ok("Prüfung ohne Befund", rc == 0, aus)

rc, aus = tool("plm_projekt.py", "--kuerzel", "KI", "--name", "Kiste", "--ordner", PROJ, "--sichern", "--github", "--baugruppe", "Kiste")
if GIT:
    ok("Projekt mit Sicherung und Baugruppe", rc == 0 and '"baugruppe"' in aus and '"hinweise": []' in aus, aus)
    if shutil.which("gh"):
        ok("GitHub ohne Anmeldung: Hinweis statt Fehler", '"anmelden": true' in aus and tr("Für die Kopie bei GitHub fehlt noch die Anmeldung.") in aus, aus)
        rc, aus = tool("plm_projekt.py", "--github-nachholen", "KI"); ok("Nachholen ohne Anmeldung", rc == 0 and '"anmelden": true' in aus, aus)
else:
    ok("Projekt ohne Git: angelegt, mit Hinweis", rc == 0 and '"baugruppe"' in aus and tr("Sicherung nicht eingerichtet: Git oder Git LFS ist nicht installiert.") in aus, aus)
    ok("Wirklich kein Git", ruf("cmd", "/c", "git --version")[0] != 0)

# In Blender wie ein Anwender: Objekt, Nummer vergeben, speichern. Die Erweiterung kommt aus der Installation.
blend, skript = os.path.join(PROJ, "Kiste.blend"), os.path.join(D, "s.py")
open(skript, "w", encoding="utf-8").write("""import bpy, sys
bpy.ops.wm.save_as_mainfile(filepath=%r)
o = bpy.data.objects["Cube"]; o.name = "Deckel"; o.scale = (.05, .03, .002)
bpy.context.view_layer.objects.active = o
print("VERGEBEN", bpy.ops.plm.nummer_vergeben(projekt="KI", art="DS", benennung="Deckel", revision="v1"), o.get("teilenummer"))
bpy.ops.wm.save_mainfile()
""" % blend)
rc, aus = ruf(BLENDER, "-b", "-P", skript)
ok("Teilenummer in Blender vergeben", "KI-DS-0001" in aus, aus[-1500:])
notiz = os.path.join(PLM, "Teile", "Deckel.md")
for _ in range(120):
    if "plm-auto:start" in lies(notiz) and not glob.glob(os.path.join(D, "tmp", "plm_sync.lock")):
        break
    time.sleep(1)
ok("Abgleich nach dem Speichern", "100.0 × 60.0 × 4.0 mm" in lies(notiz), lies(notiz) + lies(os.path.join(D, "tmp", "plm_sync.lock.log")))
if GIT:
    ok("Stand gesichert", tr("Blender gespeichert: %s").split(":")[0] in ruf("git", "-C", PROJ, "log", "--oneline")[1], ruf("git", "-C", PROJ, "log", "--oneline")[1])

lo = lies(os.path.join(PLM, "Verknüpfungen", "LO Kiste - Deckel.md"))
ok("Beim Nummerieren gleich eingehängt", all(z in lo for z in ("lo_nummer: KI-LO-0001", 'ci: "[[Kiste]]"', 'ds: "[[Deckel]]"', "status: aktiv")), lo + aus)
ok("Lage kommt beim Speichern dazu", 'objekt: "Deckel"' in lo and "lage_x: " in lo, lo)
rc, aus = tool("plm_neu.py", "--projekt", "KI", "--name", "Lose", "--baugruppe", "KI-CI-0099"); ok("Unbekannte Baugruppe: kein halbes Teil", rc == 1 and not os.path.exists(os.path.join(PLM, "Teile", "Lose.md")), aus)
rc, aus = tool("plm_sync.py"); ok("Abgleich ohne Datei", rc == 0, aus)
rc, aus = tool("plm_glb.py", "Kiste"); ok("3D-Export", tr("Teile mit 3D-Modell: %d, ohne: %d%s").split("%")[0] + "1" in aus, aus)
rc, aus = tool("plm_stueckliste.py", "KI-CI-0001"); ok("Stückliste als PDF", "PDF:" in aus, aus)
rc, aus = tool("plm_baseline.py", "einfrieren", "Kiste", "--name", "Erster"); ok("Stand einfrieren", rc == 0, aus)
rc, aus = tool("plm_handbuch.py"); ok("Handbuch als PDF", rc == 0, aus)

# Aktualisieren: Projekte und Eigenes bleiben, eine unveränderte Vorlage wird erneuert
open(os.path.join(PLM, "PLM.md"), "a", encoding="utf-8").write("\nMeine Zeile\n")
rc, aus = einrichten()
ok("Zweite Einrichtung", rc == 0 and tr("Von Dir geändert und deshalb nicht ersetzt: %s") % "PLM.md" in aus, aus)
ok("Eigene Zeile und Projekt bleiben", "Meine Zeile" in lies(os.path.join(PLM, "PLM.md")) and '"KI"' in lies(os.path.join(T, "plm_config.json")))
alle = "".join(lies(p) for o in ("Teile", "Baselines") for p in glob.glob(os.path.join(PLM, o, "*.md")))
ok("Notizen in der gewählten Sprache", ("## Sync with Blender" in alle and "## Used in" in alle and "Abgleich mit" not in alle and "Verwendet in" not in alle) if SPRACHE == "en" else "## Abgleich mit Blender" in alle, alle)
ok("Abschnitt nur einmal", lies(notiz).count("plm-auto:start") == 1)
json.dump({"tools": HERE, "python": sys.executable}, open(os.path.join(BASIS, "ort.json"), "w", encoding="utf-8"))
rc, aus = einrichten(); ok("Fremde Einrichtung wird nicht überschrieben", rc == 1 and "FEHLER|" in aus and HERE in aus, aus)
print("%d Fehler" % fehler)
if "--behalten" not in sys.argv:
    weg()
sys.exit(1 if fehler else 0)
