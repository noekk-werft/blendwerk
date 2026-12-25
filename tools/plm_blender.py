"""PLM-33/34: Verbindung von Obsidian zu Blender. Ausgabe ist immer eine JSON-Zeile.

  python plm_blender.py --oeffnen KI-DS-0001 [--objekt Griff.001]   Blender-Datei des Teils öffnen und das Teil auswählen
  python plm_blender.py --oeffnen KI-CI-0001 [--datei <Pfad>]         ebenso für eine Baugruppe. Besteht sie aus mehreren Dateien, geht sie als Ganzes auf (PLM-63)
  python plm_blender.py --dateien KI-CI-0001                          nur nachsehen: Blender-Dateien einer Baugruppe
  python plm_blender.py --ganz KI-CI-0001                             die Datei mit der ganzen Baugruppe neu bauen
  python plm_blender.py --melden KI-DS-0001                           offenem Blender sagen, dass eine neue Lage wartet
  python plm_blender.py --wuensche <datei.blend>                      wartende Lagen, Namen und Nummern für diese Datei (fragt die Erweiterung ab)
  python plm_blender.py --verwerfen AQ-LO-0009                        wartende Lage aus der LO-Notiz entfernen

Die Blender-Erweiterung meldet in ~/Blendwerk/offen/<pid>.json, welche Datei offen ist, und holt sich dort Aufträge ab
(<pid>.auftrag.json). So wird eine offene Datei nie ein zweites Mal geöffnet. Dieses Skript ändert keine Blender-Datei.
"""
import argparse, glob, json, os, re, subprocess, sys, time
from plm_sprache import tr
import plm_lo

HERE = os.path.dirname(os.path.abspath(__file__))
OFFEN = os.path.join(os.path.expanduser("~"), "Blendwerk", "offen")
gleich = lambda a, b: os.path.normcase(os.path.abspath(a)) == os.path.normcase(os.path.abspath(b))


def lies(p):
    try:
        with open(p, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {}


cfg = lies(os.path.join(HERE, "plm_config.json"))


def notizen():
    """[(Pfad, Eigenschaften)] aller Teile und Baugruppen, ohne eingefrorene Stände."""
    for dp, ds, fs in os.walk(os.path.join(cfg["vault"], cfg["note_dir"])):
        ds[:] = [d for d in ds if d not in ("Backlog", "Baselines", "Stücklisten", "Export", "templates", "Zeichnungen", "Vorschau")]
        for f in fs:
            if f.endswith(".md"):
                yield os.path.join(dp, f), plm_lo.kopf(os.path.join(dp, f))


def blend_von(nr, feld=""):
    """Blender-Datei eines Teils: letzter Abgleich, dann plm_config.json, dann der Name im Feld blender im Projektordner."""
    p = (lies(os.path.join(HERE, "plm_stand.json")).get(nr) or {}).get("blend")
    if p and os.path.exists(p):
        return p
    for j in cfg.get("jobs", []):
        if any(i.get("key") == nr for i in j["items"]) and os.path.exists(j["blend"]):
            return j["blend"]
    name = plm_lo.blend_name(feld); eigen = plm_lo.kuerzel(nr)
    if name:  # das eigene Projekt zuerst, ein umgezogenes Teil liegt noch im früheren
        for _, p in sorted(cfg.get("projekte", {}).items(), key=lambda kp: kp[0] != eigen):
            for dp, ds, fs in os.walk(p.get("ordner") or ""):
                ds[:] = [d for d in ds if not d.startswith(".")]
                if name in fs:
                    return os.path.join(dp, name)
    return None


def zuletzt_in(nr, name):
    """Datei aus dem letzten Abgleich, wenn sie noch so heißt wie in der Notiz. Gleiche Namen gibt es in mehreren Projekten."""
    p = (lies(os.path.join(HERE, "plm_stand.json")).get(nr) or {}).get("blend")
    return p if p and os.path.basename(p) == name and os.path.exists(p) else None


def weg(p):
    try:
        os.remove(p); return True
    except OSError:  # Blender hat den Auftrag gerade selbst abgeholt
        return False


def lebt(pid):
    if os.name != "nt":
        try:
            os.kill(pid, 0); return True
        except OSError:
            return False
    r = subprocess.run(["tasklist", "/FI", "PID eq %d" % pid, "/FO", "CSV", "/NH"], capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW)
    return b"blender" in r.stdout.lower()


def offene(blend):
    """Prozessnummern der Blender-Fenster, in denen diese Datei offen ist, das zuletzt gemeldete zuerst."""
    aus = []
    for p in glob.glob(os.path.join(OFFEN, "*.json")):
        name = os.path.basename(p)[:-5]
        if name.isdigit() and lies(p).get("blend") and gleich(lies(p)["blend"], blend):
            if lebt(int(name)):
                aus.append((os.path.getmtime(p), int(name)))
            else:  # Blender ist abgestürzt oder der Rechner war aus
                weg(p)
    return [pid for _, pid in sorted(aus, reverse=True)]


def auftrag(pid, blend, **was):
    os.makedirs(OFFEN, exist_ok=True)
    p = os.path.join(OFFEN, "%d.auftrag.json" % pid)
    with open(p + ".neu", "w", encoding="utf-8") as fh:
        json.dump(dict(was, blend=os.path.abspath(blend)), fh, ensure_ascii=False)
    os.replace(p + ".neu", p)
    return p


def melde(blend):
    """Offene Fenster dieser Datei lesen die wartenden Lagen neu."""
    pids = offene(blend)
    for pid in pids:
        if not os.path.exists(os.path.join(OFFEN, "%d.auftrag.json" % pid)):  # sonst liest es sie nach dem anderen Auftrag ohnehin
            auftrag(pid, blend, art="wuensche")
    return len(pids)


def fenster():
    """[(Fenster, Prozessnummer, Titel)] aller sichtbaren Fenster (nur Windows)."""
    if os.name != "nt":
        return []
    import ctypes
    from ctypes import wintypes
    u, aus = ctypes.windll.user32, []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def je(h, _):
        n = u.GetWindowTextLengthW(h)
        if n and u.IsWindowVisible(h):
            p, t = wintypes.DWORD(), ctypes.create_unicode_buffer(n + 1)
            u.GetWindowThreadProcessId(h, ctypes.byref(p)); u.GetWindowTextW(h, t, n + 1)
            aus.append((h, p.value, t.value))
        return True
    u.EnumWindows(je, 0)
    return aus


def nach_vorn(pid):
    """Fenster des laufenden Blender nach vorn holen."""
    h = next((h for h, p, _ in fenster() if p == pid), None)
    if h:
        import ctypes
        u = ctypes.windll.user32
        if u.IsIconic(h):
            u.ShowWindow(h, 9)
        u.SetForegroundWindow(h)


def ohne_erweiterung(blend):
    """Prozessnummer eines Blender, das die Datei offen hat, ohne es zu melden (Erweiterung alt oder aus). Titel: „Name [Pfad] - Blender 5.3.0“"""
    pfad = "[%s]" % os.path.normcase(os.path.abspath(blend))
    return next((p for _, p, t in fenster() if " - Blender" in t and pfad in os.path.normcase(t)), None)


def starten(blend):
    los = getattr(subprocess, "CREATE_NO_WINDOW", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
    weg = getattr(subprocess, "CREATE_BREAKAWAY_FROM_JOB", 0)
    leer = dict(stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd=os.path.dirname(blend))
    try:
        return subprocess.Popen([cfg["blender"], blend], creationflags=los | weg, **leer).pid
    except OSError:  # Ausbrechen aus dem Job nicht erlaubt
        return subprocess.Popen([cfg["blender"], blend], creationflags=los, **leer).pid


def namen_von(nr):
    return [i.get("object") or i.get("collection") for j in cfg.get("jobs", []) for i in j["items"] if i.get("key") == nr]


def ist_baugruppe(fm):
    t = fm.get("tags") or []
    return "plm-ci" in (t if isinstance(t, list) else [t])


def dateien(nr):
    """Blender-Dateien einer Baugruppe, das eigene Projekt zuerst: [{"blend", "teile": [Benennungen], "namen": [Objekte in Blender]}]
    Hängt noch kein Teil mit Modell darin, sind es die Dateien im Projektordner."""
    alle = {os.path.basename(p)[:-3]: fm for p, fm in notizen() if fm.get("teilenummer")}
    los = [l for l in plm_lo.alle_los(os.path.join(cfg["vault"], cfg["note_dir"])) if not plm_lo.entfallen(l)]
    aus, rang = {}, {}

    def rek(name, ebene, pfad, war_offen=False):
        for l in los:
            ds = plm_lo.link(l.get("ds"))
            if plm_lo.link(l.get("ci")) != name or ds in pfad:
                continue
            offen = war_offen or str(l.get("status") or "").strip().lower() == "offen"  # noch nicht entschiedene Teile ans Ende
            fm = alle.get(ds) or {}; n = str(fm.get("teilenummer") or ""); feld = str(fm.get("blender") or "")
            b = None if not n or ist_baugruppe(fm) else blend_von(n, feld)
            if not b:
                rek(ds, ebene + 1, pfad | {ds}, offen); continue
            k = os.path.normcase(os.path.abspath(b))
            d = aus.setdefault(k, {"blend": b, "teile": [], "namen": []})
            rang[k] = min(rang.get(k, (True, True, 99)), (plm_lo.kuerzel(n) != plm_lo.kuerzel(nr), offen, ebene))
            objekt = re.search(r", (?:Objekt|object|objet) (.+)$", feld)
            for liste, werte in ((d["teile"], [ds]), (d["namen"], [l.get("objekt"), objekt and objekt.group(1).strip()] + namen_von(n))):
                liste.extend(w for w in dict.fromkeys(werte) if w and w not in liste)
    start = next((name for name, fm in alle.items() if str(fm["teilenummer"]) == nr), None)
    rek(start, 0, {start})
    if aus:
        return [aus[k] for k in sorted(aus, key=lambda k: (rang[k], -len(aus[k]["teile"]), k))]
    ordner = (cfg.get("projekte", {}).get(plm_lo.kuerzel(nr)) or {}).get("ordner")
    gefunden = [p for p in glob.glob(os.path.join(glob.escape(ordner), "**", "*.blend"), recursive=True) if "archiv" not in p.lower()] if ordner else []
    return [{"blend": p, "teile": [], "namen": []} for p in sorted(gefunden, key=lambda p: (p.count(os.sep), p.lower()))]


def ganz(nr, neu=False):
    """PLM-63: Eine Datei, in der alle Teile der Baugruppe zusammen stehen. Baut plm_glb.py, weil es Struktur und Lagen schon kennt."""
    r = subprocess.run([sys.executable, "-X", "utf8", os.path.join(HERE, "plm_glb.py"), nr, "--ganz"] + (["--neu"] if neu else []), cwd=HERE, capture_output=True, text=True,
                       encoding="utf-8", errors="replace", stdin=subprocess.DEVNULL, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    try:
        return json.loads(r.stdout.strip().splitlines()[-1])
    except (ValueError, IndexError):
        return {"fehler": (r.stderr or r.stdout).strip()[-300:]}


def oeffnen(nr, objekt, datei=None):
    fm = next((fm for _, fm in notizen() if str(fm.get("teilenummer")) == nr), {}); alles = {}
    if ist_baugruppe(fm):
        wahl = [d for d in dateien(nr) if not datei or gleich(d["blend"], datei)]
        if len(wahl) > 1:
            alles = ganz(nr)
            if alles.get("fehler"):
                return alles
            wahl = [{"blend": alles["blend"], "namen": []}]
        blend, namen = (wahl[0]["blend"], wahl[0]["namen"]) if wahl else (None, [])
    else:
        blend, namen = blend_von(nr, str(fm.get("blender") or "")), namen_von(nr)
    if not blend:
        return {"fehler": tr("Zu %s ist keine Blender-Datei bekannt oder sie ist nicht erreichbar.") % nr}
    # Baugruppe ohne bekannte Objekte: nur öffnen, nichts auswählen
    was = dict(art="ganz" if alles else "waehle" if namen or not ist_baugruppe(fm) else "wuensche", nummer=nr, objekt=objekt or "", namen=namen, neu=bool(alles.get("neu")))
    mehr = {k: alles[k] for k in ("fehlt", "aufgehoben") if alles.get(k)}
    pids = offene(blend)
    if not pids:
        pid = ohne_erweiterung(blend)
        if pid:
            nach_vorn(pid)
            return {"fehler": tr("%s ist schon offen, aber die Blender-Erweiterung meldet sich nicht. Bitte speichern und Blender einmal neu starten.") % os.path.basename(blend)}
        if not os.path.exists(cfg.get("blender") or ""):
            return {"fehler": tr("Blender nicht gefunden: %s") % cfg.get("blender")}
        auftrag(starten(blend), blend, **dict(was, neu=False))
        return dict(mehr, ergebnis="neu", datei=os.path.basename(blend))
    p = auftrag(pids[0], blend, **was); nach_vorn(pids[0])
    for _ in range(60):
        if not os.path.exists(p):
            return dict(mehr, ergebnis="offen", datei=os.path.basename(blend))
        time.sleep(0.1)
    if not weg(p):
        return dict(mehr, ergebnis="offen", datei=os.path.basename(blend))
    return {"fehler": tr("%s ist in Blender offen, Blender antwortet aber gerade nicht. Rechnet es noch?") % os.path.basename(blend)}


def wuensche(blend):
    """Was in Obsidian geändert ist und in Blender noch nicht: Lagen (PLM-34), Namen der Einbaustellen (PLM-52), Nummern umgezogener Teile (PLM-56)
    und Revisionen (PLM-64, {Nummer: [in Blender beim letzten Abgleich, neu]})."""
    root = os.path.join(cfg["vault"], cfg["note_dir"]); aus = {"wuensche": [], "namen": [], "nummern": cfg.get("umgezogen", {}), "revisionen": {}}; teile = None
    hier = {nr: s.get("rev") for nr, s in lies(os.path.join(HERE, "plm_stand.json")).items() if s.get("blend") and gleich(s["blend"], blend)}
    for _, fm in notizen() if hier else ():
        nr, rev = str(fm.get("teilenummer") or ""), str(fm.get("revision") or "").strip()
        if rev and nr in hier and rev != str(hier[nr] or ""):
            aus["revisionen"][nr] = [hier[nr], rev]
    for lo in plm_lo.alle_los(root):
        w = plm_lo.wunsch(lo); name = str(lo.get("name") or "").strip()
        if plm_lo.sauber(name) == plm_lo.sauber(lo.get("objekt")):
            name = ""
        if not (w or name) or plm_lo.entfallen(lo) or not lo.get("objekt"):
            continue
        teile = teile if teile is not None else {os.path.basename(p)[:-3]: fm for p, fm in notizen()}
        fm = teile.get(plm_lo.link(lo.get("ds"))) or {}; nr = str(fm.get("teilenummer") or "")
        b = blend_von(nr, str(fm.get("blender") or "")) if nr else None
        if b and gleich(b, blend):
            wer = {"lo": str(lo.get("lo_nummer") or ""), "objekt": str(lo["objekt"])}
            if w:
                aus["wuensche"].append(dict(wer, lage=w))
            if name:
                aus["namen"].append(dict(wer, name=name))
    return aus


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    for a in ("--oeffnen", "--objekt", "--datei", "--dateien", "--ganz", "--melden", "--wuensche", "--verwerfen"):
        ap.add_argument(a)
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    if a.oeffnen:
        aus = oeffnen(a.oeffnen, a.objekt, a.datei)
    elif a.dateien:
        aus = {"dateien": dateien(a.dateien)}
    elif a.ganz:
        aus = ganz(a.ganz, True)
    elif a.melden:
        b = blend_von(a.melden); aus = {"offen": melde(b) if b else 0}
    elif a.wuensche:
        aus = wuensche(a.wuensche)
    elif a.verwerfen:
        n = 0
        for lo in plm_lo.alle_los(os.path.join(cfg["vault"], cfg["note_dir"])):
            if str(lo.get("lo_nummer")) == a.verwerfen:
                n += plm_lo.loesche(lo, plm_lo.WUNSCH)
        aus = {"verworfen": n}
    else:
        aus = {"fehler": "--oeffnen, --dateien, --ganz, --melden, --wuensche oder --verwerfen"}
    print(json.dumps(aus, ensure_ascii=False))
