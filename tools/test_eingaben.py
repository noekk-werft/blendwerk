"""Prüft ungewöhnliche Eingaben und unterbrochene Läufe: Namen mit Sonderzeichen, leere Felder, Speichern während eines Abgleichs,
abgebrochene erste Sicherung, Projekte ohne GitHub. Braucht weder Blender noch die eigene Installation.

  python test_eingaben.py
"""
import glob, json, os, shutil, stat, subprocess, sys, tempfile, time
os.environ["BLENDWERK_SPRACHE"] = "de"
import yaml
import plm_lo

HERE = os.path.dirname(os.path.abspath(__file__))
D = tempfile.mkdtemp(prefix="plmein_")
TOOLS, ROOT = os.path.join(D, "tools"), os.path.join(D, "vault", "Projekte", "PLM")
shutil.copytree(HERE, TOOLS, ignore=shutil.ignore_patterns(".git", "out", "__pycache__", "plm_config.json", "plm_stand.json", "versionen"))
for o in ("Teile", "Baugruppen", "Verknüpfungen"):
    os.makedirs(os.path.join(ROOT, o))
CFG = os.path.join(TOOLS, "plm_config.json")
XX = os.path.join(D, "projekt")
os.makedirs(XX)
json.dump({"vault": os.path.join(D, "vault"), "note_dir": "Projekte/PLM", "teile_dir": "Projekte/PLM/Teile", "baugruppen_dir": "Projekte/PLM/Baugruppen",
           "image_dir": "Projekte/PLM/Vorschau", "blender": os.path.join(D, "gibt-es-nicht.exe"), "repos_dir": os.path.join(D, "repos"), "jobs": [],
           "projekte": {"XX": {"name": "Test: Eins", "tag": "test", "ordner": XX}}}, open(CFG, "w", encoding="utf-8"), ensure_ascii=False)
UMG = dict(os.environ, PYTHONIOENCODING="utf-8", GIT_AUTHOR_NAME="T", GIT_AUTHOR_EMAIL="t@localhost", GIT_COMMITTER_NAME="T", GIT_COMMITTER_EMAIL="t@localhost")
fehler = 0


def ok(was, bed, info=""):
    global fehler
    fehler += not bed
    print("%s %s %s" % ("OK    " if bed else "FEHLER", was, "" if bed else info))


def ruf(*a):
    return subprocess.run(a, capture_output=True, text=True, encoding="utf-8", errors="replace", env=UMG)


def tool(skript, *a):
    r = ruf(sys.executable, os.path.join(TOOLS, skript), *a)
    if "Traceback" in r.stderr:
        sys.exit("%s %s: %s" % (skript, a, r.stderr))
    return r


neu = lambda *a: json.loads(tool("plm_neu.py", "--projekt", "XX", *a).stdout.splitlines()[-1])
kopf = lambda p: plm_lo.kopf(p)


# --- Werte für das Frontmatter -------------------------------------------------------------------------------------------
schief = [w for w in ("v1", "2.0", "ja", "yes", "null", "~", "", "# rot", "a: b", "a # b", "- x", "[x]", "{x", "*a", "&b", "!c", "|", ">", "@d", "%e", "'f", '"g"',
                      "C:\\neu\\Teil", "9,99", "2026-12-25", "Größe 5", "a:", "0x1F", "1e3", "=", "Deckel, rund") if yaml.safe_load("k: " + plm_lo.yaml_wert(w))["k"] != w]
ok("Texte bleiben Text, auch mit : # und Zahlen", not schief, schief)
ok("Datei im Feld blender, auch mit Komma im Namen", [plm_lo.blend_name(x) for x in ("Kiste.blend", "Kiste, neu.blend, Objekt Deckel", "", None)] == ["Kiste.blend", "Kiste, neu.blend", "", ""],
   [plm_lo.blend_name(x) for x in ("Kiste.blend", "Kiste, neu.blend, Objekt Deckel", "", None)])

# --- Teile mit ungewöhnlichen Namen --------------------------------------------------------------------------------------
ci = neu("--art", "CI", "--name=Kiste, groß")
a = neu("--name=Deckel: rund, 40 \\ 50", "--revision=2.0", "--blend", os.path.join(XX, "Kiste (alt) #2.blend"), "--objekt=Deckel, oben", "--baugruppe", ci["teilenummer"])
k = kopf(a["notiz"])
ok("Teil mit : , und \\ im Namen angelegt", os.path.isfile(a["notiz"]) and k.get("teilenummer") == "XX-DS-0001", (a, k))
ok("Revision 2.0 bleibt Text, Projektname mit Doppelpunkt stimmt", k.get("revision") == "2.0" and k.get("projekt") == "Test: Eins", k)
ok("Datei und Objekt im Feld blender", plm_lo.blend_name(k.get("blender")) == "Kiste (alt) #2.blend", k.get("blender"))
ok("gleich in die Baugruppe eingehängt", a.get("lo") == "XX-LO-0001" and len(plm_lo.alle_los(ROOT)) == 1, a)
b = neu("--name=-7 Grad Keil", "--felder", json.dumps({"art": "Kaufteil", "lieferant": "Schrauben: Müller", "preis": "9,99"}), "--baugruppe", ci["teilenummer"])
ok("Name mit Minus am Anfang, Lieferant mit Doppelpunkt", kopf(b.get("notiz", "")).get("lieferant") == "Schrauben: Müller" if b.get("notiz") else False, b)
for n in ("", "   ", "???"):
    r = neu("--name=" + n)
    ok("Name „%s“ wird abgelehnt" % n, r.get("fehler") == "Bitte einen Namen eintragen.", r)

kaputt = os.path.join(ROOT, "Teile", "Kaputt.md")
with open(kaputt, "w", encoding="utf-8") as fh:
    fh.write("---\ntags: [plm-ds]\nteilenummer: XX-DS-0003\nhinweis: a: b: c\n---\n")
ok("Nummer einer Notiz mit kaputtem Kopf wird nicht noch einmal vergeben", neu("--naechste")["teilenummer"] == "XX-DS-0004", neu("--naechste"))
os.remove(kaputt)

# --- Stände ohne GitHub und mit Komma im Namen --------------------------------------------------------------------------
r = tool("plm_baseline.py", "einfrieren", "Kiste, groß", "--name=Erster: Stand")
bl = glob.glob(os.path.join(ROOT, "Baselines", "*.md"))
ok("Stand ohne Git-Sicherung eingefroren", r.returncode == 0 and len(bl) == 1 and "keine Git-Sicherung" in r.stdout, r.stdout + r.stderr)
r = tool("plm_baseline.py", "einfrieren", "Kiste, groß", "--name=Ohne Deckel", "--ohne", json.dumps([os.path.basename(a["notiz"])[:-3]], ensure_ascii=False))
v = tool("plm_baseline.py", "vergleich", os.path.basename(bl[0])[:-3], "XX-CI-0001 Ohne Deckel") if bl else r
ok("Variante ohne ein Teil mit Komma im Namen", "Ergebnis: Neu 0, entfallen 1, geändert 0" in v.stdout, v.stdout + v.stderr)
ruf("git", "init", "-q", "-b", "main", "--separate-git-dir", os.path.join(D, "xx.git"), XX)
c = plm_lo.lies_json(CFG); c["projekte"]["XX"]["git_dir"] = os.path.join(D, "xx.git"); plm_lo.schreibe_json(CFG, c)
r = tool("plm_baseline.py", "einfrieren", "Kiste, groß", "--name=Leerer Speicher")
ok("Git-Speicher ohne ersten Stand: Hinweis statt Fehler", r.returncode == 0 and "keine Git-Sicherung" in r.stdout, r.stdout + r.stderr)
open(os.path.join(XX, "a.txt"), "w").close()
ruf("git", "-C", XX, "add", "-A"); ruf("git", "-C", XX, "commit", "-q", "-m", "a")
r = tool("plm_baseline.py", "einfrieren", "Kiste, groß", "--name=Nur lokal")
ok("nur lokal gesichert: Tag gesetzt, keine Warnung", r.returncode == 0 and "Hinweis" not in r.stdout and ruf("git", "-C", XX, "tag").stdout.strip() == "baseline/XX-CI-0001/nur-lokal", r.stdout + r.stderr)
r = tool("plm_stueckliste.py", "Kiste, groß", "--nur-csv")
ok("Stückliste einer Baugruppe mit Komma im Namen", r.returncode == 0 and glob.glob(os.path.join(ROOT, "Stücklisten", "*.csv")), r.stdout + r.stderr)

# --- Neue Revision (PLM-64) ----------------------------------------------------------------------------------------------
rev = lambda *x: json.loads(tool("plm_revision.py", "--teil", *x).stdout.splitlines()[-1])
lo_rev = lambda: {l["lo_nummer"]: str(l["revision"]) for l in plm_lo.alle_los(ROOT)}
c2 = neu("--art", "CI", "--name=Regal"); nr = a["teilenummer"]; name = os.path.basename(a["notiz"])[:-3]
plm_lo.anlegen(plm_lo.alle_los(ROOT), os.path.join(ROOT, "Verknüpfungen"), "Regal", name, "2.0", "XX"); vorher = lo_rev()
r = rev(nr)
ok("Auskunft: Vorschlag und beide Baugruppen, nichts geändert", (r["alt"], r["vorschlag"], sorted(o["nummer"] for o in r["orte"])) == ("2.0", "2.1", ["XX-CI-0001", c2["teilenummer"]]) and lo_rev() == vorher, r)
r = rev(nr, "--neu=v3", "--grund=Wand | dicker", "--ohne", c2["teilenummer"]); t1 = open(a["notiz"], encoding="utf-8").read()
ok("Notiz und angehakte Baugruppe haben die neue Revision", kopf(a["notiz"])["revision"] == "v3" and lo_rev() == dict(vorher, **{"XX-LO-0001": "v3"}), (r, lo_rev()))
rev(nr, "--neu=v4"); t2 = open(a["notiz"], encoding="utf-8").read()
sek = lambda t: t[t.index("## Revisionen"):].split("\n## ")[0]
ok("Tabelle Revisionen: leere Zeile der Vorlage gefüllt, die nächste darunter", ": Wand / dicker | `" not in t1 and ": Wand / dicker |" in sek(t1) and t2.count("## Revisionen") == 1 and sek(t2).count("\n|") == 4 and 0 < sek(t2).find("| v3 |") < sek(t2).find("| v4 |"), sek(t2))
ok("gleiche, leere und unsinnige Revision abgelehnt", all("fehler" in rev(nr, "--neu=" + x) for x in ("v4", "", "a|b", "x" * 30)) and open(a["notiz"], encoding="utf-8").read() == t2)
sys.path.insert(0, TOOLS); import plm_revision
e = lambda t: plm_revision.eintragen(t, "v7", "neu", "K.blend"); heute = __import__("datetime").date.today().strftime("%d.%m.%Y")
fremd = "a\n\n## Revisionen\n\nOrdner: X\n\n| Rev | Datei | Stand | Größe |\n|---|---|---|---|\n| v6 | a | b | c |\n\nText\n\n## Verwendet in\n"
ok("Tabelle mit eigenen Spalten bleibt, die Revision steht darunter", e(fremd) == fremd.replace("| c |\n", "| c |\n\n**v7**, %s: neu\n" % heute), e(fremd))
ok("Notiz ohne den Abschnitt: vor „Verwendet in“, sonst ans Ende", e("x\n\n## Verwendet in\n\ny\n") == "x\n\n## Revisionen\n\n| Rev | Änderung | Dateien |\n|---|---|---|\n| v7 | %s: neu | `K.blend` |\n\n## Verwendet in\n\ny\n" % heute and e("x\n").endswith("| v7 | %s: neu | `K.blend` |\n" % heute), e("x\n\n## Verwendet in\n\ny\n"))
ok("Notiz auf Niederländisch", "| v7 | %s: neu | `K.blend` |" % heute in e("x\n\n## Revisies\n\n| Rev. | Wijziging | Bestanden |\n|---|---|---|\n|  |  |  |\n").split("## Revisies")[1] and "Revisionen" not in e("x\n\n## Revisies\n\n|a|b|c|\n|---|---|---|\n"))
ok("Vorschläge", [plm_revision.vorschlag(x) for x in ("v1", "v09", "1.9", "B", "Serie", "")] == ["v2", "v10", "1.10", "C", "", ""], [plm_revision.vorschlag(x) for x in ("v1", "v09", "1.9", "B", "Serie", "")])

# --- Abgebrochene erste Sicherung ----------------------------------------------------------------------------------------
if ruf("git", "lfs", "version").returncode:
    print("       Git LFS fehlt, erste Sicherung nicht geprüft")
else:
    ZW = os.path.join(D, "Zweites"); os.makedirs(ZW); open(os.path.join(ZW, "b.txt"), "w").close()
    pfad = os.path.join(D, "repos", "zweites.git"); os.makedirs(os.path.dirname(pfad), exist_ok=True)
    ruf("git", "init", "-q", "-b", "main", "--separate-git-dir", pfad, ZW)  # so weit kam der abgebrochene Versuch
    r = json.loads(tool("plm_projekt.py", "--kuerzel", "ZW", "--name=Zweites", "--ordner", ZW, "--sichern", "--baugruppe=Regal, klein").stdout.splitlines()[-1])
    ok("abgebrochene Sicherung wird zu Ende gebracht", not r.get("hinweise") and r.get("git_dir") and ruf("git", "-C", ZW, "log", "--oneline").stdout.count("\n") == 1, r)
    ok("Baugruppe mit Komma gleich dazu", (r.get("baugruppe") or {}).get("teilenummer") == "ZW-CI-0001", r)
    ok("beide Projekte eingetragen", set(plm_lo.lies_json(CFG)["projekte"]) == {"XX", "ZW"})
    DR = os.path.join(D, "Drittes"); os.makedirs(DR)
    shutil.copytree(pfad, os.path.join(D, "repos", "drittes.git"))
    r = json.loads(tool("plm_projekt.py", "--kuerzel", "DR", "--name=Drittes", "--ordner", DR, "--sichern").stdout.splitlines()[-1])
    ok("fremder Speicher mit Inhalt bleibt unberührt", "git_dir" not in r and r.get("hinweise"), r)

# --- Speichern, während ein Abgleich läuft ------------------------------------------------------------------------------
LOCK = os.path.join(D, "abgleich.lock"); dateien = [os.path.join(XX, "%s.blend" % n) for n in ("Eins", "Zwei", "Drei")]
for p in dateien:
    open(p, "wb").close()
open(LOCK, "w").close()
with open(LOCK + ".wartet", "w", encoding="utf-8") as fh:  # so trägt die Erweiterung ein, was dazwischen gespeichert wird
    fh.write("%s\n%s\n%s\n" % (dateien[1], dateien[2], dateien[1]))
tool("plm_sync.py", "--blend", dateien[0], "--no-thumbs", "--lock", LOCK)
ende = time.time() + 60
while (os.path.exists(LOCK) or os.path.exists(LOCK + ".wartet")) and time.time() < ende:
    time.sleep(0.2)
time.sleep(0.5)
log = open(LOCK + ".log", encoding="utf-8", errors="replace").read() if os.path.exists(LOCK + ".log") else ""
ok("wartende Dateien kommen danach dran, jede einmal", log.count("Speichern von `Zwei.blend`") == 1 and log.count("Speichern von `Drei.blend`") == 1, log)
ok("Sperre danach weg", not os.path.exists(LOCK) and not os.path.exists(LOCK + ".wartet"))
ok("fehlendes Blender steht im Bericht", "fehlgeschlagen" in open(os.path.join(ROOT, "Abgleich.md"), encoding="utf-8").read())

# --- Beschädigte Dateien ------------------------------------------------------------------------------------------------
with open(os.path.join(TOOLS, "plm_stand.json"), "w", encoding="utf-8") as fh:
    fh.write('{"XX-DS-0001": {"mas')
r = tool("plm_sync.py", "--blend", dateien[0], "--no-thumbs")
ok("abgeschnittene Stand-Datei hält den Abgleich nicht auf", r.returncode == 0, r.stderr)

def frei(f, p, *_):  # Git-Objekte sind schreibgeschützt
    os.chmod(p, stat.S_IWRITE); f(p)

shutil.rmtree(D, onerror=frei)
print("alles in Ordnung" if not fehler else "%d Fehler" % fehler)
sys.exit(1 if fehler else 0)
