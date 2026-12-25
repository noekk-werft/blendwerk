"""PLM-30: Richtet Blendwerk auf einem Rechner ein oder aktualisiert es. Wird vom Fenster in setup/Installieren.ps1 gerufen.

  python plm_einrichten.py --paket <Ordner> --vault <Vault> --blender <blender.exe> [--name "Vorname"] [--ziel <Ordner>]
  python plm_einrichten.py --pruefen        prüft eine bestehende Einrichtung

Je Schritt eine Zeile „OK|…“, „HINWEIS|…“ oder „FEHLER|…“. Mehrfach ausführbar: Einstellungen, Projekte und eigene
Notizen bleiben erhalten, nur unveränderte mitgelieferte Dateien werden durch die neue Fassung ersetzt.
"""
import argparse, glob, hashlib, json, os, re, shutil, subprocess, sys
if "--sprache" in sys.argv[:-1]:  # Auswahl im Einrichtungsfenster, gilt ab hier und wird in ort.json eingetragen
    os.environ["BLENDWERK_SPRACHE"] = sys.argv[sys.argv.index("--sprache") + 1]
from plm_sprache import GRUND, SPRACHE, tr

HERE = os.path.dirname(os.path.abspath(__file__))
BASIS = os.path.join(os.path.expanduser("~"), "Blendwerk")
ORT = os.path.join(BASIS, "ort.json")  # hier schlagen Obsidian-Plugin und Blender-Erweiterung nach, wo die Skripte liegen
PAKETE = {"yaml": "PyYAML", "openpyxl": "openpyxl", "PIL": "pillow", "markdown": "markdown", "pypdf": "pypdf"}
EDGE = [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"]
PLUGIN = "blendwerk"
fehler = 0


def sag(art, text):
    global fehler
    fehler += art == "FEHLER"
    print("%s|%s" % (art, text), flush=True)


def lies(p, sonst=None):
    try:
        with open(p, encoding="utf-8-sig") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return sonst


def schreib(p, daten):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p + ".neu", "w", encoding="utf-8") as fh:
        json.dump(daten, fh, ensure_ascii=False, indent=2)
    os.replace(p + ".neu", p)


def ruf(*args, timeout=900):
    try:
        r = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        return r.returncode, (r.stdout + r.stderr).strip()
    except (OSError, subprocess.TimeoutExpired) as ex:
        return 1, str(ex)


def summe(p):
    with open(p, "rb") as fh:
        return hashlib.sha1(fh.read()).hexdigest()


def grundeinstellung(vault, blender, name):
    p = "Projekte\\PLM"
    return {"vault": vault, "note_dir": p, "image_dir": p + "\\Vorschau", "blender": blender, "jobs": [],
            "teile_dir": p + "\\Teile", "baugruppen_dir": p + "\\Baugruppen",
            "vorlagen": {"DS": "templates\\PLM-DS.md", "CI": "templates\\PLM-CI.md"}, "projekte": {},
            "dichten": {"PETG": 1.27, "PLA": 1.24, "ABS": 1.04, "ASA": 1.07, "TPU": 1.21, "PC": 1.2, "Nylon": 1.14},
            "schriftfeld": {"eigentuemer": name, "ersteller": name}}


def einrichten(a):
    vault, ziel = os.path.abspath(a.vault), os.path.abspath(a.ziel)
    tools, ort = os.path.join(ziel, "werkzeuge"), lies(ORT, {})
    fremd = ort.get("tools")
    if fremd and os.path.normcase(os.path.abspath(fremd)) != os.path.normcase(tools) and os.path.exists(os.path.join(fremd, "plm_config.json")):
        return sag("FEHLER", tr("Blendwerk läuft auf diesem Rechner schon aus %s. Es wurde nichts geändert.") % fremd)
    if not os.path.isfile(a.blender):
        return sag("FEHLER", tr("Blender nicht gefunden: %s") % a.blender)

    # Skripte: Einstellungen (plm_config.json, plm_stand.json) sind nicht im Paket und bleiben deshalb stehen
    shutil.copytree(os.path.join(a.paket, "werkzeuge"), tools, dirs_exist_ok=True)
    sag("OK", tr("Skripte liegen in %s") % tools)

    # Eigene Python-Umgebung, damit nichts mit anderen Programmen kollidiert
    umgebung = os.path.join(ziel, "python"); py = os.path.join(umgebung, "Scripts", "python.exe")
    if ruf(py, "-c", "import sys")[0]:
        rc, aus = ruf(sys.executable, "-m", "venv", "--clear", umgebung)
        if rc:
            return sag("FEHLER", tr("Python-Umgebung nicht angelegt: %s") % aus[-300:])
    if ruf(py, "-c", "import " + ", ".join(PAKETE))[0]:
        rc, aus = ruf(py, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", *PAKETE.values())
        if rc:
            return sag("FEHLER", tr("Zusatzpakete nicht geladen, besteht eine Internetverbindung? %s") % aus[-300:])
    sag("OK", tr("Python-Umgebung ist bereit"))

    # Einstellungen
    cfgp = os.path.join(tools, "plm_config.json"); cfg = lies(cfgp)
    if cfg is None and os.path.exists(cfgp):
        return sag("FEHLER", tr("%s ist beschädigt. Bitte reparieren oder umbenennen, dann noch einmal starten.") % cfgp)
    cfg = cfg or grundeinstellung(vault, a.blender, a.name)
    cfg.update(vault=vault, blender=a.blender)
    if a.name:
        cfg["schriftfeld"] = dict(cfg.get("schriftfeld", {}), ersteller=a.name)
        cfg["schriftfeld"].setdefault("eigentuemer", a.name)

    # Notizen, Vorlagen und Handbuch: vorhandene Dateien nur ersetzen, wenn sie noch so sind, wie sie geliefert wurden
    geliefert, eigene = cfg.setdefault("geliefert", {}), []
    dateien = {}  # Vorlagen der gewählten Sprache gehen vor, was es dort nicht gibt, kommt deutsch
    for quelle in (os.path.join(a.paket, "vault"), os.path.join(a.paket, "vault_" + GRUND)):
        for dp, _, fs in os.walk(quelle):
            dateien.update({os.path.relpath(os.path.join(dp, f), quelle): os.path.join(dp, f) for f in fs})
    for rel, von in dateien.items():
        nach = os.path.join(vault, rel)
        if os.path.exists(nach) and summe(nach) not in (geliefert.get(rel), summe(von)):
            eigene.append(os.path.basename(rel)); continue
        os.makedirs(os.path.dirname(nach), exist_ok=True)
        shutil.copyfile(von, nach); geliefert[rel] = summe(von)
    for o in ("Teile", "Baugruppen", "Verknüpfungen"):
        os.makedirs(os.path.join(vault, cfg["note_dir"], o), exist_ok=True)
    schreib(cfgp, cfg)
    sag("OK", tr("Notizen und Vorlagen liegen im Vault unter Projekte/PLM"))
    if eigene:
        sag("HINWEIS", tr("Von Dir geändert und deshalb nicht ersetzt: %s") % ", ".join(sorted(eigene)))
    schreib(ORT, {**ort, "tools": tools, "python": py, "sprache": SPRACHE})

    # Obsidian
    od = os.path.join(vault, ".obsidian")
    ziel_p, stufe = os.path.join(od, "plugins", PLUGIN), lambda o: [int(x) for x in re.findall(r"\d+", lies(os.path.join(o, "manifest.json"), {}).get("version", "0"))]
    if stufe(ziel_p) <= stufe(os.path.join(a.paket, "plugin")):  # aus Obsidian kann schon eine neuere Fassung da sein
        shutil.copytree(os.path.join(a.paket, "plugin"), ziel_p, dirs_exist_ok=True)
    lp = os.path.join(od, "community-plugins.json"); liste = lies(lp)
    if liste is None and os.path.exists(lp):  # sonst wären danach alle anderen Plugins ausgeschaltet
        return sag("FEHLER", tr("%s ist beschädigt. Bitte reparieren oder umbenennen, dann noch einmal starten.") % lp)
    if PLUGIN not in (liste or []):
        schreib(lp, (liste or []) + [PLUGIN])
    sag("OK", tr("Plugin „Blendwerk“ ist in Obsidian eingetragen"))

    # Blender
    pakete = sorted(glob.glob(os.path.join(a.paket, "blender", "*.zip")))
    rc, aus = ruf(a.blender, "--command", "extension", "install-file", "-r", "user_default", "-e", pakete[-1], timeout=300)
    if rc or "rror" in aus:
        sag("FEHLER", tr("Blender-Erweiterung nicht installiert: %s") % aus[-300:])
    else:
        sag("OK", tr("Erweiterung „Blendwerk“ ist in Blender eingeschaltet"))
    pruefen(cfgp, nur_sicherung=True)


def pruefen(cfgp, nur_sicherung=False):
    cfg = lies(cfgp)
    if cfg is None:
        return sag("FEHLER", tr("Einstellungen fehlen oder sind beschädigt: %s") % cfgp)
    if not nur_sicherung:
        fehlt = [p for m, p in PAKETE.items() if ruf(sys.executable, "-c", "import " + m)[0]]
        sag("FEHLER" if fehlt else "OK", tr("In Python fehlt: %s") % ", ".join(fehlt) if fehlt else tr("Python %s mit allen Zusatzpaketen") % sys.version.split()[0])
        rc, aus = ruf(cfg.get("blender", ""), "--version")
        sag("FEHLER" if rc else "OK", tr("Blender nicht gefunden: %s") % cfg.get("blender") if rc else aus.splitlines()[0])
        if not rc:
            da = re.search(r"^\s*blendwerk \[installed\]", ruf(cfg["blender"], "--command", "extension", "list")[1], re.M)
            sag("OK" if da else "FEHLER", tr("Erweiterung „Blendwerk“ ist in Blender ") + (tr("installiert") if da else tr("nicht installiert")))
        ordner = os.path.join(cfg.get("vault", ""), cfg.get("note_dir", ""))
        da = os.path.isdir(ordner)
        sag("OK" if da else "FEHLER", (tr("PLM-Notizen in %s") if da else tr("Ordner mit den PLM-Notizen fehlt: %s")) % ordner)
        for k, p in cfg.get("projekte", {}).items():
            if not os.path.isdir(p.get("ordner", "")):
                sag("HINWEIS" if p.get("archiviert") else "FEHLER", tr("Projekt %s: Ordner nicht erreichbar: %s") % (k, p.get("ordner")))
    da = any(os.path.exists(e) for e in EDGE)
    sag("OK" if da else "FEHLER", tr("Microsoft Edge für die PDFs ") + (tr("gefunden") if da else tr("fehlt")))
    da = ruf("git", "lfs", "version")[0] == 0
    sag("OK" if da else "HINWEIS", tr("Git für die Sicherung gefunden") if da else tr("Git fehlt. Alles läuft, nur die Sicherung der Blender-Stände nicht."))
    if da:
        hub = ruf("gh", "api", "user")[0] not in (4, 127)  # 4 heißt bei gh: nicht angemeldet
        sag("OK" if hub else "HINWEIS", tr("GitHub ist angemeldet") if hub else tr("GitHub ist nicht angemeldet. Die Sicherung bleibt damit auf diesem Rechner."))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--paket"); ap.add_argument("--vault"); ap.add_argument("--blender"); ap.add_argument("--name", default="")
    ap.add_argument("--sprache", default=""); ap.add_argument("--ziel", default=BASIS); ap.add_argument("--pruefen", action="store_true")
    a = ap.parse_args()
    if a.pruefen:
        pruefen(os.path.join(HERE, "plm_config.json"))
    elif a.paket and a.vault and a.blender:
        try:
            einrichten(a)
        except Exception as ex:
            sag("FEHLER", tr("Abgebrochen: %s") % ex)
    else:
        ap.error("--paket, --vault und --blender gehören zusammen")
    sys.exit(1 if fehler else 0)
