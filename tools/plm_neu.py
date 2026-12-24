"""PLM-13: Nummernvergabe. Vergibt die nächste freie Teilenummer und legt die Notiz aus der Vorlage an.

  python plm_neu.py --projekt KI --art DS --name "Deckel rund" [--revision v1] [--blend <datei>] [--objekt <name>]
  python plm_neu.py --projekt KI --name "Pumpe" --revision Serie --felder '{"art": "Kaufteil", "preis": "9,99"}'   weitere Felder der Notiz
  python plm_neu.py --projekt KI --art DS --naechste        nur die nächste freie Nummer zeigen
  python plm_neu.py --projekt KI --name "Deckel" --baugruppe KI-CI-0001   Teil gleich in die Baugruppe einhängen (LO)
  python plm_neu.py --projekte                              eingetragene Projekte als JSON
  python plm_neu.py --baugruppen                            alle Baugruppen als JSON {Nummer: Name}
  python plm_neu.py --neues-projekt XY --projektname "Regal" --ordner "G:\\...\\Regal" [--tag regal]

Ausgabe immer als eine JSON-Zeile (für das Blender-Add-on). Überschreibt nie eine bestehende Notiz.
"""
import argparse, json, os, re, sys, datetime
import plm_lo
from plm_name import dateiname
from plm_sprache import tr

HERE = os.path.dirname(os.path.abspath(__file__))
CFG = os.path.join(HERE, "plm_config.json")
cfg = json.load(open(CFG, encoding="utf-8"))
vault = cfg["vault"]
scan_root = os.path.join(vault, cfg["note_dir"])
teile = os.path.join(vault, cfg.get("teile_dir", cfg["note_dir"]))


def out(obj, code=0):
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(obj, ensure_ascii=False)); sys.exit(code)


def vergeben():
    """Alle Teilenummern im PLM-Ordner, auch in Vorlagen und Verknüpfungen nicht doppelt."""
    nums = set()
    for dp, _, fs in os.walk(scan_root):
        for f in fs:
            if f.endswith(".md"):
                head = open(os.path.join(dp, f), encoding="utf-8").read().split("\n---", 1)[0]
                nums.update(re.findall(r"^teilenummer:\s*(\S+)\s*$", head, re.M))
    return nums


def baugruppen():
    """{Teilenummer: Name der Notiz} aller Baugruppen, eingefrorene Stände zählen nicht mit."""
    aus = {}
    for dp, ds, fs in os.walk(scan_root):
        ds[:] = [d for d in ds if d not in ("Backlog", "Baselines", "Stücklisten", "Export", "templates", "Zeichnungen", "Vorschau")]
        for f in fs:
            fm = plm_lo.kopf(os.path.join(dp, f)) if f.endswith(".md") else {}; tags = fm.get("tags") or []
            if fm.get("teilenummer") and "plm-ci" in (tags if isinstance(tags, list) else [tags]):
                aus[str(fm["teilenummer"])] = f[:-3]
    return dict(sorted(aus.items()))


def naechste(projekt, art):
    pat = re.compile(r"^%s-%s-(\d{4})$" % (re.escape(projekt), re.escape(art)))
    hoch = max([int(m.group(1)) for n in vergeben() for m in [pat.match(n)] if m] or [0])
    return "%s-%s-%04d" % (projekt, art, hoch + 1)


def setze(fm, key, value):
    if re.search(r"^%s:.*$" % key, fm, re.M):
        return re.sub(r"^%s:.*$" % key, lambda m: "%s: %s" % (key, value), fm, count=1, flags=re.M)
    return fm.rstrip("\n") + "\n%s: %s\n" % (key, value)


ap = argparse.ArgumentParser()
ap.add_argument("--projekt"); ap.add_argument("--art", default="DS", choices=["DS", "CI"])
ap.add_argument("--name"); ap.add_argument("--revision", default="v1")
ap.add_argument("--blend", default=""); ap.add_argument("--objekt", default="")
ap.add_argument("--felder", default="", help="JSON mit weiteren Feldern fürs Frontmatter")
ap.add_argument("--naechste", action="store_true"); ap.add_argument("--projekte", action="store_true")
ap.add_argument("--baugruppe", default=""); ap.add_argument("--baugruppen", action="store_true")
ap.add_argument("--neues-projekt"); ap.add_argument("--projektname"); ap.add_argument("--ordner"); ap.add_argument("--tag")
a = ap.parse_args()
projekte = cfg.get("projekte", {})

if a.projekte:
    out(projekte)
if a.baugruppen:
    out(baugruppen())

if a.neues_projekt:
    k = a.neues_projekt.upper()
    if not re.fullmatch(r"[A-Z]{2,4}", k):
        out({"fehler": tr("Kürzel: 2 bis 4 Buchstaben")}, 1)
    if k in projekte or k == "NK":
        out({"fehler": tr("Kürzel %s ist schon vergeben") % k}, 1)
    projekte[k] = {"name": a.projektname or k, "tag": a.tag or (a.projektname or k).lower(), "ordner": a.ordner or ""}
    cfg["projekte"] = projekte
    json.dump(cfg, open(CFG, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    out({"projekt": k, **projekte[k]})

if not a.projekt or a.projekt not in projekte:
    out({"fehler": tr("Unbekanntes Projekt %r, eingetragen: %s") % (a.projekt, ", ".join(projekte))}, 1)
try:
    felder = json.loads(a.felder) if a.felder else {}
except ValueError:
    out({"fehler": tr("--felder ist kein gültiges JSON")}, 1)
nummer = naechste(a.projekt, a.art)
if a.naechste:
    out({"teilenummer": nummer})
if not a.name:
    out({"fehler": tr("--name fehlt")}, 1)

ziel = baugruppen().get(a.baugruppe) if a.baugruppe else None
if a.baugruppe and not ziel:
    out({"fehler": tr("Baugruppe %s nicht gefunden") % a.baugruppe}, 1)
if a.art == "CI":  # Baugruppen liegen in einem eigenen Ordner
    teile = os.path.join(vault, cfg.get("baugruppen_dir", cfg.get("teile_dir", cfg["note_dir"])))
pfad = os.path.join(teile, dateiname(a.name) + ".md")
for dp, _, fs in os.walk(scan_root):  # Verknüpfungen nennen den Namen, er muss über alle Projekte eindeutig sein
    for f in fs:
        if f.lower() == os.path.basename(pfad).lower():
            nr = re.search(r"^teilenummer:\s*(\S+)\s*$", open(os.path.join(dp, f), encoding="utf-8").read().split("\n---", 1)[0], re.M)
            out({"fehler": tr("Den Namen „%s“ gibt es schon (%s). Bitte einen anderen wählen, zum Beispiel mit dem Namen der Baugruppe davor.")
                 % (f[:-3], nr.group(1) if nr else os.path.relpath(os.path.join(dp, f), scan_root))}, 1)
vorlage = os.path.join(vault, cfg.get("vorlagen", {}).get(a.art, ""))
text = open(vorlage, encoding="utf-8").read() if os.path.isfile(vorlage) else "---\ntags: [plm-%s]\n---\n\n# Name (%s)\n" % (a.art.lower(), a.art)
_, fm, body = text.split("---", 2)
p = projekte[a.projekt]
fm = setze(fm, "tags", "[plm-%s, %s]" % (a.art.lower(), p["tag"]))
fm = setze(fm, "teilenummer", nummer)
fm = setze(fm, "revision", a.revision)
fm = setze(fm, "projekt", p["name"])
if a.blend:
    fm = setze(fm, "blender", os.path.basename(a.blend) + (tr(", Objekt %s") % a.objekt if a.objekt else ""))
for k, v in felder.items():
    if re.fullmatch(r"[a-z_]+", k) and k not in ("tags", "teilenummer", "revision", "projekt"):
        v = str(v).replace("\n", " ").strip()
        fm = setze(fm, k, v if re.fullmatch(r"[A-Za-zÄÖÜäöüß][\w ()/.-]*|\d+,\d+", v) else json.dumps(v, ensure_ascii=False))
fm = setze(fm, "angelegt", datetime.date.today().isoformat())
body = re.sub(r"^# .*$", "# %s (%s)" % (a.name, a.art), body, count=1, flags=re.M)
if a.blend:
    url = "file:///" + a.blend.replace("\\", "/").replace(" ", "%20")
    body = re.sub(r"^(Quelle|Source): .*$", lambda m: m.group(1) + ": [%s](%s)" % (os.path.basename(a.blend), url), body, count=1, flags=re.M)
if not a.blend:  # kein Modell, also auch keine Quelle
    body = re.sub(r"^(Quelle|Source): .*\n\n?", "", body, count=1, flags=re.M)
os.makedirs(teile, exist_ok=True)
with open(pfad, "w", encoding="utf-8", newline="") as fh:
    fh.write("---" + fm.rstrip("\n") + "\n---" + body)
res = {"teilenummer": nummer, "notiz": pfad, "revision": a.revision, "benennung": a.name}
if ziel:
    los = plm_lo.alle_los(scan_root)
    ordner = os.path.dirname(los[0]["_pfad"]) if los else os.path.join(scan_root, "Verknüpfungen")
    try:
        res["lo"] = plm_lo.anlegen(los, ordner, ziel, dateiname(a.name), a.revision, plm_lo.kuerzel(a.baugruppe))["lo_nummer"]; res["baugruppe"] = ziel
    except OSError as ex:  # das Teil ist trotzdem angelegt
        res["hinweis"] = tr("Nicht eingehängt: %s") % ex
if p.get("archiviert"):  # wer hier noch Teile anlegt, ist mit dem Projekt nicht fertig
    neu = json.load(open(CFG, encoding="utf-8")); neu["projekte"][a.projekt].pop("archiviert", None)
    with open(CFG + ".neu", "w", encoding="utf-8") as fh:
        json.dump(neu, fh, ensure_ascii=False, indent=2)
    os.replace(CFG + ".neu", CFG); res["wieder_aktiv"] = p["name"]
out(res)
