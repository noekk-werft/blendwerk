"""PLM-51: frühere Stände eines Teils aus der Git-Sicherung der Projekte holen. Ausgabe ist immer eine JSON-Zeile.

  python plm_version.py --teil KI-DS-0001                    alle Stände, in denen sich die Form geändert hat, der älteste zuerst
  python plm_version.py --holen <id> KI-DS-0001 [...]        diese Stände als STL (mm) bereitlegen, je Stand id und Teilenummer

Jedes Speichern in Blender liegt als Commit im Git des Projekts. Das Skript sieht in jeder dort gesicherten Blender-Datei nach,
welche Teile sie enthält und welche Form sie haben, und merkt sich das in versionen/index.json. Beim nächsten Mal liest es nur Neues.
So findet es ein Teil auch dann, wenn es in eine andere Datei gewandert ist. Hat das Teil früher anders geheißen (Feld alte_nummer
in der Notiz), geht es dort weiter, wo die alte Nummer zuletzt vor der neuen vorkam, auch in einem anderen Projekt oder in einem
Archiv ("git_archive" in plm_config.json, Liste von Git-Verzeichnissen).
Es ändert weder Blender-Dateien noch Notizen.
"""
import argparse, datetime, hashlib, json, os, re, shutil, subprocess, sys, tempfile
from plm_sprache import tr
import plm_lo

HERE = os.path.dirname(os.path.abspath(__file__))
ABLAGE = os.path.join(HERE, "versionen")
INDEX = os.path.join(ABLAGE, "index.json")
FASSUNG = 1  # hochzählen, wenn blender_version.py die Form anders beschreibt
OHNE_FENSTER = getattr(subprocess, "CREATE_NO_WINDOW", 0)
cfg = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))


def git(gd, *args, roh=False):
    r = subprocess.run(["git", "--git-dir=" + gd, "-c", "core.quotePath=false", *args], capture_output=True, creationflags=OHNE_FENSTER)
    return r.stdout if roh else r.stdout.decode("utf-8", "replace") if r.returncode == 0 else ""


def notizen():
    """{Teilenummer: Eigenschaften} aller Teil-Notizen."""
    aus = {}
    for dp, ds, fs in os.walk(os.path.join(cfg["vault"], cfg["note_dir"])):
        ds[:] = [d for d in ds if d not in ("Backlog", "Baselines", "Stücklisten", "Export", "templates", "Zeichnungen", "Vorschau", "Verknüpfungen", "Archiv")]
        for f in fs:
            if f.endswith(".md"):
                fm = plm_lo.kopf(os.path.join(dp, f))
                if fm.get("teilenummer"):
                    aus[str(fm["teilenummer"])] = fm
    return aus


def gits():
    """[(Git-Verzeichnis, Kürzel oder "")] aller Projekte und Archive, die es auf diesem Rechner gibt."""
    alle = [(p.get("git_dir"), kz) for kz, p in cfg.get("projekte", {}).items()] + [(g, "") for g in cfg.get("git_archive", [])]
    return [(g, kz) for g, kz in alle if g and os.path.isdir(g)]


def staende(gd):
    """Jede gesicherte Fassung einer Blender-Datei, die älteste zuerst: [{"zeit", "datei", "id"}]"""
    aus, zeit = [], ""
    for z in git(gd, "log", "--reverse", "--date-order", "--format=%x01%aI", "--raw", "--no-abbrev", "--no-renames", "--diff-filter=AM", "--", "*.blend").splitlines():
        if z.startswith("\x01"):
            zeit = z[1:]
        elif z.startswith(":"):
            kopf, datei = z.split("\t", 1); aus.append({"zeit": zeit, "datei": datei, "id": kopf.split()[3], "git": gd})
    return aus


def arbeitsdatei(nr, fm, letzte):
    """Die Blender-Datei des Teils auf der Festplatte, falls sie noch nicht so in Git liegt."""
    kz = plm_lo.kuerzel(nr); p = cfg.get("projekte", {}).get(kz) or {}; ordner = p.get("ordner") or ""
    try:
        with open(os.path.join(HERE, "plm_stand.json"), encoding="utf-8") as fh:
            pfad = (json.load(fh).get(nr) or {}).get("blend")
    except (OSError, ValueError):
        pfad = None
    if not (pfad and os.path.exists(pfad)):
        name = os.path.basename(str(fm.get("blender") or "").split(",")[0].strip().replace("\\", "/"))
        pfad = next((os.path.join(dp, name) for dp, _, fs in os.walk(ordner) if name in fs), None) if name.lower().endswith(".blend") and ordner else None
    if not pfad:
        return None
    gd = p.get("git_dir")
    if gd and os.path.isdir(gd) and ordner and os.path.normcase(os.path.abspath(pfad)).startswith(os.path.normcase(os.path.abspath(ordner)) + os.sep):
        rel = os.path.relpath(pfad, ordner).replace("\\", "/")
        if not git(gd, "--work-tree=" + ordner, "status", "--porcelain", "--", rel).strip() and any(s["datei"] == rel for s in letzte):
            return None
    st = os.stat(pfad)
    return {"zeit": datetime.datetime.fromtimestamp(st.st_mtime).astimezone().isoformat(timespec="seconds"), "datei": os.path.basename(pfad), "pfad": pfad,
            "id": "arbeit-" + hashlib.sha1(("%s|%d|%d" % (os.path.normcase(pfad), st.st_mtime_ns, st.st_size)).encode()).hexdigest()}


# --- Ablage ---
def lade_index():
    try:
        with open(INDEX, encoding="utf-8") as fh:
            d = json.load(fh)
        return d["dateien"] if d.get("fassung") == FASSUNG else {}
    except (OSError, ValueError, KeyError):
        return {}


def schreibe_index(idx):
    os.makedirs(ABLAGE, exist_ok=True); neu = "%s.%d" % (INDEX, os.getpid())
    with open(neu, "w", encoding="utf-8") as fh:
        json.dump({"fassung": FASSUNG, "dateien": idx}, fh, ensure_ascii=False)
    os.replace(neu, INDEX)


def auspacken(s, ziel):
    """Gesicherte Fassung als Datei ablegen. Große Dateien liegen in Git LFS, im Commit steht dann nur ein Verweis."""
    if s.get("pfad"):
        shutil.copyfile(s["pfad"], ziel); return
    daten = git(s["git"], "cat-file", "blob", s["id"], roh=True)
    m = re.match(rb"version https://git-lfs.*?oid sha256:([0-9a-f]{64})", daten[:300], re.S)
    if m:
        oid = m.group(1).decode(); hier = os.path.join(s["git"], "lfs", "objects", oid[:2], oid[2:4], oid)
        if os.path.exists(hier):
            shutil.copyfile(hier, ziel); return
        r = subprocess.run(["git", "lfs", "smudge"], input=daten, capture_output=True, env=dict(os.environ, GIT_DIR=s["git"]), creationflags=OHNE_FENSTER)
        daten = r.stdout if r.returncode == 0 else b""
    with open(ziel, "wb") as fh:
        fh.write(daten)


def items(s):
    """Teile, die nur in plm_config.json stehen und in Blender keine Teilenummer tragen."""
    name = os.path.basename(s["datei"]).lower()
    return [{k: i[k] for k in ("key", "object", "collection") if i.get(k)} for j in cfg.get("jobs", []) if os.path.basename(j["blend"]).lower() == name for i in j["items"] if i.get("key")]


def blender(auftraege):
    """auftraege: [(Stand, {Nummer: STL-Pfad} oder None)]. Liefert je Datei eine Antwort."""
    with tempfile.TemporaryDirectory(prefix="blendwerk_") as td:
        dateien = []
        for n, (s, ziele) in enumerate(auftraege):
            p = os.path.join(td, "%d.blend" % n); auspacken(s, p)
            dateien.append(dict({"id": s["id"], "pfad": p, "items": items(s)}, **({"stl": ziele} if ziele else {})))
        jp, out = os.path.join(td, "job.json"), os.path.join(td, "out.jsonl")
        with open(jp, "w", encoding="utf-8") as fh:
            json.dump({"out": out, "dateien": dateien}, fh, ensure_ascii=False)
        r = subprocess.run([cfg["blender"], "-b", "--factory-startup", "-P", os.path.join(HERE, "blender_version.py"), "--", jp],
                           capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=1800, creationflags=OHNE_FENSTER)
        if not os.path.exists(out):
            raise RuntimeError((r.stdout + r.stderr)[-300:])
        with open(out, encoding="utf-8") as fh:
            return [json.loads(z) for z in fh if z.strip()]


def lies_neue(idx, alle):
    offen = list({s["id"]: s for s in alle if s["id"] not in idx}.values())
    for i in range(0, len(offen), 12):  # in kleinen Schritten, damit ein Abbruch nicht alles kostet
        teil = offen[i:i + 12]
        for a in blender([(s, None) for s in teil]):
            idx[a["id"]] = {k: a[k] for k in ("teile", "fehler") if k in a}
        for s in teil:
            if s.get("pfad") and s["id"] in idx:
                idx[s["id"]]["pfad"] = s["pfad"]
        schreibe_index(idx)


# --- Verlauf ---
def gleiche_form(a, b):
    """Dieselbe Form, auch wenn sie woanders liegt oder nur anders in Dreiecke zerlegt ist."""
    tol = max(5e-4, 2e-6 * a["e"][3]); nah = lambda x, y: all(abs(p - q) <= tol for p, q in zip(x, y))
    return a["h"] * b["h"] >= 0 and nah(a["f"], b["f"]) and nah(a["e"][3:], b["e"][3:]) and (a["n"] != b["n"] or nah(a["e"], b["e"]))


def verlauf(idx, nr, alle):
    """Stände des Teils nr, jeweils der erste mit einer neuen Form."""
    aus = []
    for s in alle:
        t = (idx.get(s["id"], {}).get("teile") or {}).get(nr)
        if t and not (aus and gleiche_form(aus[-1]["form"], t["form"])):
            aus.append(dict(s, nummer=nr, **t))
    return aus


def versionen(nr):
    alle_teile = notizen(); fm = alle_teile.get(nr, {}); alte = [x for x in re.split(r"[,;\s]+", str(fm.get("alte_nummer") or "").strip("[]")) if x]
    idx = lade_index(); repos = gits(); eigen = next((g for g, kz in repos if kz == plm_lo.kuerzel(nr)), None)
    alle = {g: staende(g) for g, _ in repos if g == eigen or alte}
    hier = list(alle.get(eigen, [])); jetzt = arbeitsdatei(nr, fm, hier)
    hier += [jetzt] if jetzt else []
    lies_neue(idx, hier + [s for g, l in alle.items() if g != eigen for s in l])
    aus = verlauf(idx, nr, hier)
    beginn = next((s["zeit"] for s in hier if nr in (idx.get(s["id"], {}).get("teile") or {})), None)
    for alt in alte:  # dort weiter, wo die alte Nummer zuletzt vor der neuen stand
        kandidaten = []
        for g, l in alle.items():
            if alt in alle_teile and dict(gits()).get(g) == plm_lo.kuerzel(alt):  # die Nummer gehört dort heute einem anderen Teil
                continue
            v = [s for s in l if (beginn is None or zeit(s) < zeit({"zeit": beginn})) and alt in (idx.get(s["id"], {}).get("teile") or {})]
            if v:
                passt = bool(aus) and gleiche_form(idx[v[-1]["id"]]["teile"][alt]["form"], aus[0]["form"]); kandidaten.append((passt, zeit(v[-1]), g, v))
        if not kandidaten:
            continue
        v = max(kandidaten, key=lambda k: k[:2])[3]; frueher = verlauf(idx, alt, v); beginn = v[0]["zeit"]
        if aus and gleiche_form(frueher[-1]["form"], aus[0]["form"]):  # nur umgezogen, nicht geändert
            aus = aus[1:]
        aus = frueher + aus
    namen = {g: cfg["projekte"][kz].get("name", kz) if kz else tr("Archiv") for g, kz in repos}
    return {"teil": nr, "sicherung": bool(eigen), "versionen": [{"id": s["id"], "nummer": s["nummer"], "revision": s["revision"], "zeit": s["zeit"], "datei": os.path.basename(s["datei"]),
                                       "projekt": namen.get(s.get("git"), "") if s.get("git") != eigen else "", "gesichert": not s.get("pfad")} for s in aus],
            "unlesbar": sorted({os.path.basename(s["datei"]) for s in hier if idx.get(s["id"], {}).get("fehler")})}


zeit = lambda s: datetime.datetime.fromisoformat(s["zeit"])


def holen(paare):
    """STL-Dateien der Stände [(id, Nummer)], fehlende holt Blender aus der Sicherung."""
    os.makedirs(ABLAGE, exist_ok=True); idx = lade_index()
    ziel = {(i, nr): os.path.join(ABLAGE, "%s_%s.stl" % (re.sub(r"[^A-Za-z0-9-]", "", i)[:24], re.sub(r"[^A-Za-z0-9-]", "_", nr))) for i, nr in paare}
    auftraege = {}
    for (i, nr), p in ziel.items():
        if not os.path.exists(p):
            auftraege.setdefault(i, {})[nr] = p
    if auftraege:
        woher = {s["id"]: s for g, _ in gits() for s in staende(g) if s["id"] in auftraege}
        for i in auftraege:
            pfad = idx.get(i, {}).get("pfad")
            if i not in woher and pfad and os.path.exists(pfad):
                woher[i] = {"id": i, "datei": pfad, "pfad": pfad}
        if set(auftraege) - set(woher):
            return {"fehler": tr("Dieser Stand ist nicht mehr da. Bitte das Teil noch einmal wählen.")}
        antwort = blender([(woher[i], z) for i, z in auftraege.items()])
        if any(not os.path.exists(p) for p in ziel.values()):
            return {"fehler": tr("Blender konnte den Stand nicht lesen: %s") % "; ".join(a["fehler"] for a in antwort if a.get("fehler"))}
    aufraeumen(set(ziel.values()))
    return {"stl": [ziel[i, nr] for i, nr in paare]}


def aufraeumen(behalten, grenze=500 * 1024 * 1024):
    """Die STL-Dateien sind nur ein Zwischenspeicher: Werden es zu viele, fliegen die ältesten raus."""
    da = sorted((os.path.getmtime(p), os.path.getsize(p), p) for p in (os.path.join(ABLAGE, f) for f in os.listdir(ABLAGE)) if p.endswith(".stl"))
    summe = sum(g for _, g, _ in da)
    for _, g, p in da:
        if summe <= grenze:
            break
        if p not in behalten:
            os.remove(p); summe -= g


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--teil"); ap.add_argument("--holen", nargs="+")
    a = ap.parse_args(); sys.stdout.reconfigure(encoding="utf-8")
    try:
        aus = versionen(a.teil) if a.teil else holen(list(zip(a.holen[::2], a.holen[1::2]))) if a.holen else {"fehler": "--teil, --holen"}
    except (RuntimeError, OSError, subprocess.TimeoutExpired) as e:
        aus = {"fehler": str(e)[-300:]}
    print(json.dumps(aus, ensure_ascii=False))
