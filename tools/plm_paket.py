"""PLM-30: Baut das Installationspaket Blendwerk.zip aus Skripten, gebautem Plugin, Blender-Erweiterung, Vorlagen und Handbuch.

  python plm_paket.py [--ziel <Ordner>]      ohne --ziel nach out/

Persönliches kommt nicht mit: keine plm_config.json, keine Notizen außer dem Handbuch. Findet sich im Paket doch der
Benutzername oder ein eingetragener Projektordner, bricht der Lauf ab.
"""
import glob, json, os, re, shutil, subprocess, sys

from plm_sprache import HANDBUCH

HERE = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))
AUS = os.path.abspath(sys.argv[sys.argv.index("--ziel") + 1] if "--ziel" in sys.argv else os.path.join(HERE, "..", "out"))
PLUGIN = os.path.join(HERE, "..")
SKRIPTE = ["blender_einbau.py", "blender_ganz.py", "blender_glb.py", "blender_probe.py", "blender_stamp.py", "blender_version.py", "outlook_entwurf.ps1", "plm_baseline.py", "plm_blender.py", "plm_blatt.py",
           "plm_dreitafel.py", "plm_einrichten.py", "plm_glb.py", "plm_handbuch.py", "plm_handbuch_bilder.py", "plm_lo.py", "plm_name.py", "plm_neu.py", "plm_projekt.py", "plm_protokoll.py", "plm_revision.py",
           "plm_sprache.py", "plm_stempeln.py", "plm_stueckliste.py", "plm_sync.py", "plm_umzug.py", "plm_version.py", "plm_zeichnung.py"]

ordner = os.path.join(AUS, "Blendwerk"); daten = os.path.join(ordner, "daten")
shutil.rmtree(ordner, ignore_errors=True)
for o in ("werkzeuge", "plugin", "blender"):
    os.makedirs(os.path.join(daten, o))
for s in SKRIPTE:
    shutil.copy(os.path.join(HERE, s), os.path.join(daten, "werkzeuge"))
shutil.copytree(os.path.join(HERE, "lang"), os.path.join(daten, "werkzeuge", "lang"))
for f in ("main.js", "manifest.json", "styles.css"):
    shutil.copy(os.path.join(PLUGIN, f), os.path.join(daten, "plugin"))
r = subprocess.run([cfg["blender"], "--command", "extension", "build", "--source-dir", os.path.join(HERE, "..", "blender", "blendwerk"),
                    "--output-dir", os.path.join(daten, "blender")], capture_output=True, text=True)
if not glob.glob(os.path.join(daten, "blender", "*.zip")):
    sys.exit("Blender-Erweiterung nicht gebaut: " + r.stdout + r.stderr)

# Vault-Inhalt: Vorlagen und Ansichten aus setup/vault, Handbuch samt Bildern aus dem eigenen Vault
notizen, ziel = os.path.join(cfg["vault"], cfg["note_dir"]), os.path.join(daten, "vault", "Projekte", "PLM")
muster = os.path.join(HERE, "..", "setup", "vault", "Projekte", "PLM")  # das deutsche Handbuch wird im eigenen Vault gepflegt und hier mitgeführt
os.makedirs(os.path.join(muster, "Vorschau"), exist_ok=True)
shutil.copyfile(os.path.join(notizen, "Blendwerk-Handbuch.md"), os.path.join(muster, "Blendwerk-Handbuch.md"))
for b in re.findall(r"!\[\[([^\]|]+\.(?:png|svg))", open(os.path.join(notizen, "Blendwerk-Handbuch.md"), encoding="utf-8").read()):
    shutil.copyfile(os.path.join(notizen, "Vorschau", b), os.path.join(muster, "Vorschau", b))
for v in ("vault", *("vault_" + s for s in HANDBUCH if s != "de")):
    shutil.copytree(os.path.join(HERE, "..", "setup", v), os.path.join(daten, v))

with open(os.path.join(HERE, "..", "setup", "Installieren.ps1"), encoding="utf-8-sig") as fh:
    ps = fh.read()
shutil.copytree(os.path.join(HERE, "..", "setup", "lang"), os.path.join(daten, "lang"))
with open(os.path.join(daten, "Installieren.ps1"), "w", encoding="utf-8-sig", newline="\r\n") as fh:  # PowerShell 5.1 braucht die BOM für Umlaute
    fh.write(ps)
with open(os.path.join(ordner, "Installieren.cmd"), "w", encoding="ascii", newline="\r\n") as fh:
    fh.write("""@echo off
if exist "%~dp0daten\\Installieren.ps1" goto start
echo.
echo  Bitte die ZIP-Datei zuerst entpacken (Rechtsklick, Alle extrahieren) und dann Installieren.cmd im neuen Ordner starten.
echo  Please extract the ZIP file first (right-click, Extract All), then start Installieren.cmd in the new folder.
echo  Merci d'extraire d'abord le fichier ZIP (clic droit, Extraire tout), puis de lancer Installieren.cmd dans le nouveau dossier.
echo  Pak eerst het ZIP-bestand uit (rechtsklik, Alles uitpakken) en start dan Installieren.cmd in de nieuwe map.
echo.
pause
exit /b 1
:start
start "" powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0daten\\Installieren.ps1"
""")
for sprache, name in HANDBUCH.items():
    quelle = next(o for o in (ziel.replace(os.sep + "vault" + os.sep, os.sep + "vault_" + sprache + os.sep), ziel) if os.path.exists(os.path.join(o, "Blendwerk-%s.md" % name)))
    if subprocess.run([sys.executable, os.path.join(HERE, "plm_handbuch.py"), "--ordner", quelle, "--ziel", os.path.join(ordner, name + ".pdf")], env=dict(os.environ, BLENDWERK_SPRACHE=sprache)).returncode:
        sys.exit("Handbuch nicht erzeugt: " + name)

verboten = [os.path.basename(os.path.expanduser("~")) + "\\", cfg["vault"]] + [p["ordner"] for p in cfg.get("projekte", {}).values()]
for dp, _, fs in os.walk(ordner):
    for f in fs:
        if f.lower().endswith((".zip", ".pdf", ".png")):
            continue
        t = open(os.path.join(dp, f), encoding="utf-8", errors="replace").read().lower().replace("\\\\", "\\").replace("/", "\\")
        for v in verboten:
            if v.lower().replace("/", "\\") in t:
                sys.exit("Persönlicher Pfad im Paket: %s in %s" % (v, f))
zip_ = shutil.make_archive(ordner, "zip", AUS, "Blendwerk")
print("Paket: %s (%.1f MB)" % (zip_, os.path.getsize(zip_) / 1e6))
