"""PLM-07: Baugruppe als 3D-Ansicht. Löst eine Baugruppe (CI) über ihre Verknüpfungen auf, exportiert jedes Teil
aus seiner Blender-Datei als GLB und schreibt eine baugruppe.json, die der Blendwerk anzeigt.

  python plm_glb.py Kiste          Name oder Teilenummer der Baugruppe
  python plm_glb.py KI-CI-0001
  python plm_glb.py KI-CI-0001 --ganz [--neu]   statt der GLB-Modelle eine Blender-Datei mit allen Teilen (PLM-63), Antwort als JSON-Zeile

Ziel: Projekte/PLM/Export/<Teilenummer der Baugruppe>/ im Vault (wird bei jedem Lauf neu erzeugt, nicht im Git,
weil es jederzeit aus den Blender-Dateien neu entsteht). Die Blender-Dateien werden nur gelesen.
Woher ein Teil kommt: Eintrag in plm_config.json (jobs), sonst das Feld "blender:" der Teil-Notiz
(Dateiname, gesucht in den Projektordnern), gefunden wird es in der Datei an seiner Eigenschaft "teilenummer".
"""
import datetime, glob, json, os, re, shutil, subprocess, sys, tempfile
from plm_sprache import tr
import yaml
import plm_blender, plm_lo

HERE = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))
root = os.path.join(cfg["vault"], cfg["note_dir"])


def lese(path):
    t = open(path, encoding="utf-8").read()
    m = re.match(r"---\r?\n(.*?)\r?\n---", t, re.S)
    try:
        return (yaml.safe_load(m.group(1)) if m else {}) or {}
    except yaml.YAMLError:
        return {}


def link(v):
    m = re.search(r"\[\[([^\]|#]+)", str(v or ""))
    return m.group(1).strip() if m else None


notes, los = {}, []
for dp, _, fs in os.walk(root):
    if any(x in dp for x in ("Backlog", "Baselines", "Stücklisten", "Export", "templates")):
        continue
    for f in fs:
        if f.endswith(".md"):
            fm = lese(os.path.join(dp, f))
            tags = fm.get("tags") or []
            tags = [str(t) for t in (tags if isinstance(tags, list) else [tags])]
            if "plm-lo" in tags:
                if not plm_lo.entfallen(fm):
                    los.append(fm)
            elif fm.get("teilenummer") and {"plm-ds", "plm-ci"} & set(tags):
                notes[f[:-3]] = dict(fm, _name=f[:-3], _pfad=os.path.join(dp, f))

if len(sys.argv) < 2:
    sys.exit(__doc__)
frage = sys.argv[1]
ci = notes.get(frage) or next((n for n in notes.values() if n.get("teilenummer") == frage), None)
if not ci:
    sys.exit(tr("Baugruppe nicht gefunden: %s") % frage)

# Baum: jede Position mit Pfad, damit die Ansicht ein- und ausklappen kann
knoten = []


def aufloesen(name, prefix, ebene, pfad, offen_erbe, eltern=plm_lo.EINS):
    kinder = [lo for lo in los if link(lo.get("ci")) == name]
    kinder.sort(key=lambda lo: (notes.get(link(lo.get("ds")), {}).get("teilenummer", "~"), link(lo.get("ds")) or "", str(lo.get("lo_nummer") or "")))
    mehrfach = [link(lo.get("ds")) for lo in kinder if (lo.get("einheit") or "Stück") == "Stück"]
    for i, lo in enumerate(kinder, 1):
        ds = link(lo.get("ds")); n = notes.get(ds, {"_name": ds or "?"})
        offen = offen_erbe or str(lo.get("status", "")).strip().lower() == "offen"
        p = "%s%d" % (prefix, i)
        unter = ds not in pfad and any(link(x.get("ci")) == ds for x in los)
        knoten.append({"pos": p, "ebene": ebene, "name": n["_name"], "nummer": n.get("teilenummer", ""),
                       "revision": lo.get("revision") or n.get("revision", ""), "menge": lo.get("menge"), "einheit": lo.get("einheit") or "Stück",
                       "offen": offen, "baugruppe": unter, "art": n.get("art", ""), "glb": None,
                       "lo": lo.get("lo_nummer") or "", "mehrfach": mehrfach.count(ds) > 1,
                       "lage": [plm_lo.zahl(lo.get(f)) or 0.0 for f in plm_lo.LAGE + plm_lo.DREH] if plm_lo.hat_lage(lo) else None, "_lo": lo, "_eltern": eltern})
        if unter:
            aufloesen(ds, p + ".", ebene + 1, pfad | {ds}, offen, plm_lo.mal(eltern, plm_lo.matrix(lo)))


aufloesen(ci["_name"], "", 1, {ci["_name"]}, False)

# Blender-Datei je Teil finden
ordner = {kz: p["ordner"] for kz, p in cfg.get("projekte", {}).items() if p.get("ordner")}
quelle = {}
for job in cfg.get("jobs", []):
    for it in job["items"]:
        quelle[it["key"]] = (job["blend"], it)
cache = {}


def suche(datei, eigen):
    """Datei in den Projektordnern. Gibt es den Namen mehrfach, gilt die Datei aus dem Projekt des Teils."""
    if (datei, eigen) not in cache:
        treffer = []
        for kz, o in ordner.items():
            treffer += [(kz != eigen, "archiv" in p.lower(), len(p), p) for p in glob.glob(os.path.join(glob.escape(o), "**", glob.escape(datei)), recursive=True)]
        cache[datei, eigen] = min(treffer)[3] if treffer else None
    return cache[datei, eigen]


auftraege = {}
for k in knoten:
    if k["baugruppe"] or not k["nummer"]:
        continue
    if k["nummer"] in quelle:
        blend, it = quelle[k["nummer"]]
    else:
        n = notes.get(k["name"], {})
        datei = plm_lo.blend_name(n.get("blender"))
        blend = (plm_blender.zuletzt_in(k["nummer"], datei) or suche(datei, plm_lo.kuerzel(k["nummer"]))) if datei else None
        it = {"key": k["nummer"]}
    if blend and os.path.exists(blend):
        auftraege.setdefault(blend, {})[k["nummer"]] = it



def ganz(neu):
    """PLM-63: Blender-Datei in ~/Blendwerk/baugruppen, in der alle Teile zusammen stehen, verknüpft aus ihren Dateien.
    Neu gebaut wird sie nur, wenn sich seit dem letzten Mal etwas geändert hat."""
    nr = str(ci.get("teilenummer") or ""); ordner = os.path.join(os.path.expanduser("~"), "Blendwerk", "baugruppen")
    datei = os.path.join(ordner, re.sub(r'[\\/:*?"<>|]', "-", "%s %s" % (nr, ci["_name"])).strip() + ".blend"); merk = datei[:-6] + ".json"
    os.makedirs(ordner, exist_ok=True)
    auftrag = {"nummer": nr, "name": ci["_name"], "bekannt": plm_lo.bekannt(los, lambda n: notes.get(n, {}).get("teilenummer")),
               "dateien": [{"blend": b, "items": list(i.values())} for b, i in sorted(auftraege.items(), key=lambda bi: (min(map(plm_lo.kuerzel, bi[1])) != plm_lo.kuerzel(nr), bi[0]))],
               "knoten": [dict({f: k[f] for f in ("ebene", "name", "nummer", "revision", "lo", "offen", "baugruppe")}, benennung=k["name"], objekt=str(k["_lo"].get("objekt") or ""),
                               stelle=plm_lo.stellenname(k["_lo"]), lage=plm_lo.matrix(k["_lo"]) if plm_lo.hat_lage(k["_lo"]) else None, eltern=k["_eltern"]) for k in knoten]}
    auftrag = json.loads(json.dumps(auftrag, default=str))  # so, wie es gleich in der Datei steht: Nur dann lässt es sich mit dem letzten Mal vergleichen
    zeiten = {b: os.path.getmtime(b) for b in auftraege}
    alt = plm_lo.lies_json(merk) if os.path.exists(datei) else {}
    if not neu and alt.get("auftrag") == auftrag and alt.get("zeiten") == zeiten:
        return {"blend": datei, "neu": False, "fehlt": alt.get("fehlt", [])}
    with tempfile.TemporaryDirectory() as td:
        jp, out, bau = (os.path.join(td, n) for n in ("job.json", "out.json", "ganz.blend"))
        with open(jp, "w", encoding="utf-8") as fh:
            json.dump(dict(auftrag, ziel=bau, out=out), fh)
        for _ in range(2):  # wie unten: Blender startet manchmal nicht
            r = subprocess.run([cfg["blender"], "-b", "--factory-startup", "-P", os.path.join(HERE, "blender_ganz.py"), "--", jp], capture_output=True, text=True, encoding="utf-8",
                               errors="replace", timeout=600, stdin=subprocess.DEVNULL, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            if os.path.exists(out):
                break
        else:
            return {"fehler": tr("Blender-Fehler bei %s:\n%s") % (os.path.basename(datei), (r.stdout + r.stderr)[-300:])}
        with open(out, encoding="utf-8") as fh:
            aus = json.load(fh)
        eigen = None
        if os.path.exists(datei) and alt.get("gebaut") != os.path.getmtime(datei):  # von Hand gespeichert: aufheben, nicht überschreiben
            eigen = "%s (%s).blend" % (datei[:-6], datetime.datetime.fromtimestamp(os.path.getmtime(datei)).strftime("%Y-%m-%d %H%M%S"))
            os.replace(datei, eigen)
        shutil.copyfile(bau, datei + ".neu"); os.replace(datei + ".neu", datei)
    plm_lo.schreibe_json(merk, {"auftrag": auftrag, "zeiten": zeiten, "gebaut": os.path.getmtime(datei), "fehlt": aus["fehler"]})
    return {"blend": datei, "neu": True, "fehlt": aus["fehler"], "aufgehoben": eigen and os.path.basename(eigen), "stellen": aus["stellen"], "ohne": aus["ohne"]}


if "--ganz" in sys.argv:
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(ganz("--neu" in sys.argv), ensure_ascii=False)); sys.exit()

ziel = os.path.join(root, "Export", ci.get("teilenummer", ci["_name"]))
os.makedirs(ziel, exist_ok=True)
for alt in glob.glob(os.path.join(ziel, "*.glb")):
    os.remove(alt)
gefunden, lagen, ungenau, fehler = {}, {}, [], []
for blend, items in auftraege.items():
    with tempfile.TemporaryDirectory() as td:
        jp, out = os.path.join(td, "job.json"), os.path.join(td, "out.json")
        json.dump({"out": out, "dir": ziel, "bekannt": plm_lo.bekannt(los, lambda n: notes.get(n, {}).get("teilenummer")), "items": list(items.values())}, open(jp, "w", encoding="utf-8"))
        for _ in range(2):  # Blender startet manchmal nicht, zum Beispiel während der Rechner gerade herunterfährt
            r = subprocess.run([cfg["blender"], "-b", blend, "--factory-startup", "-P", os.path.join(HERE, "blender_glb.py"), "--", jp],
                               capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=600)
            if os.path.exists(out):
                break
        else:
            fehler.append(os.path.basename(blend))
            print(tr("Blender-Fehler bei %s:\n%s") % (blend, (r.stdout + r.stderr)[-1500:]), file=sys.stderr); continue
        for key, info in json.load(open(out, encoding="utf-8"))["items"].items():
            if info.get("gefunden"):
                gefunden[key] = (os.path.basename(info["glb"]), os.path.basename(blend))
                lagen[key] = (info["bezug"], info["stellen"])
for k in knoten:
    if k["nummer"] in gefunden:
        k["glb"], k["blend"] = gefunden[k["nummer"]]
        # PLM-31: Einbaulage. Vorrang hat die aktuelle Lage in Blender, sonst die Felder im LO, sonst die Lage des Modells
        lo, (bezug, stellen) = k["_lo"], lagen[k["nummer"]]
        pose = stellen.get(str(lo.get("objekt") or "")) or (plm_lo.matrix(lo) if plm_lo.hat_lage(lo) else bezug)
        if pose is bezug and k["mehrfach"] and not lo.get("objekt"):
            ungenau.append(k["lo"] or k["name"])
        m = plm_lo.mal(k["_eltern"], plm_lo.mal(pose, plm_lo.invers(bezug)))
        if not plm_lo.fast_eins(m):
            k["matrix"] = [round(x, 9) for zeile in m for x in zeile]
for k in knoten:
    del k["_lo"], k["_eltern"]

plm_lo.schreibe_json(os.path.join(ziel, "baugruppe.json"), {"baugruppe": ci["_name"], "nummer": ci.get("teilenummer", ""), "revision": ci.get("revision", ""),
           "erzeugt": datetime.datetime.now().isoformat(timespec="seconds"), "einheit": "m", "dateien": sorted(auftraege), "fehler": fehler, "farben": 1, "knoten": knoten})
ohne = [k["name"] for k in knoten if not k["baugruppe"] and not k["glb"]]
print(tr("Teile mit 3D-Modell: %d, ohne: %d%s") % (len(gefunden), len(ohne), (" (" + ", ".join(ohne) + ")") if ohne else ""))
if fehler:
    print(tr("Blender konnte nicht lesen: %s. Bitte noch einmal neu erzeugen.") % ", ".join(fehler))
if ungenau:
    print(tr("Ohne Einbaulage, liegen am Ort des Modells: ") + ", ".join(ungenau))
print("JSON:", os.path.join(ziel, "baugruppe.json"))
