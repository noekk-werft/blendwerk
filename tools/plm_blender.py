"""PLM-33/34: Verbindung von Obsidian zu Blender. Ausgabe ist immer eine JSON-Zeile.

  python plm_blender.py --oeffnen AQ-DS-0001 [--objekt Fisch_6.001]   Blender-Datei des Teils öffnen und das Teil auswählen
  python plm_blender.py --melden AQ-DS-0001                           offenem Blender sagen, dass eine neue Lage wartet
  python plm_blender.py --wuensche <datei.blend>                      wartende Lagen für diese Datei (fragt die Erweiterung ab)
  python plm_blender.py --verwerfen AQ-LO-0009                        wartende Lage aus der LO-Notiz entfernen

Die Blender-Erweiterung meldet in ~/Blendwerk/offen/<pid>.json, welche Datei offen ist, und holt sich dort Aufträge ab
(<pid>.auftrag.json). So wird eine offene Datei nie ein zweites Mal geöffnet. Dieses Skript ändert keine Blender-Datei.
"""
import argparse, glob, json, os, subprocess, sys, time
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
    name = os.path.basename(feld.split(",")[0].strip().replace("\\", "/"))
    ordner = (cfg.get("projekte", {}).get(nr.split("-")[0]) or {}).get("ordner")
    if name.lower().endswith(".blend") and ordner:
        for dp, ds, fs in os.walk(ordner):
            ds[:] = [d for d in ds if not d.startswith(".")]
            if name in fs:
                return os.path.join(dp, name)
    return None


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
                os.remove(p)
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


def oeffnen(nr, objekt):
    feld = next((str(fm.get("blender") or "") for _, fm in notizen() if str(fm.get("teilenummer")) == nr), "")
    blend = blend_von(nr, feld)
    if not blend:
        return {"fehler": tr("Zu %s ist keine Blender-Datei bekannt oder sie ist nicht erreichbar.") % nr}
    namen = [i.get("object") or i.get("collection") for j in cfg.get("jobs", []) for i in j["items"] if i.get("key") == nr]
    was = dict(art="waehle", nummer=nr, objekt=objekt or "", namen=namen)
    pids = offene(blend)
    if not pids:
        pid = ohne_erweiterung(blend)
        if pid:
            nach_vorn(pid)
            return {"fehler": tr("%s ist schon offen, aber die Blender-Erweiterung meldet sich nicht. Bitte speichern und Blender einmal neu starten.") % os.path.basename(blend)}
        if not os.path.exists(cfg.get("blender") or ""):
            return {"fehler": tr("Blender nicht gefunden: %s") % cfg.get("blender")}
        auftrag(starten(blend), blend, **was)
        return {"ergebnis": "neu", "datei": os.path.basename(blend)}
    p = auftrag(pids[0], blend, **was); nach_vorn(pids[0])
    for _ in range(60):
        if not os.path.exists(p):
            return {"ergebnis": "offen", "datei": os.path.basename(blend)}
        time.sleep(0.1)
    os.remove(p)
    return {"fehler": tr("%s ist in Blender offen, Blender antwortet aber gerade nicht. Rechnet es noch?") % os.path.basename(blend)}


def wuensche(blend):
    root = os.path.join(cfg["vault"], cfg["note_dir"]); aus = []; teile = None
    for lo in plm_lo.alle_los(root):
        w = plm_lo.wunsch(lo)
        if not w or plm_lo.entfallen(lo) or not lo.get("objekt"):
            continue
        teile = teile if teile is not None else {os.path.basename(p)[:-3]: fm for p, fm in notizen()}
        fm = teile.get(plm_lo.link(lo.get("ds"))) or {}; nr = str(fm.get("teilenummer") or "")
        b = blend_von(nr, str(fm.get("blender") or "")) if nr else None
        if b and gleich(b, blend):
            aus.append({"lo": str(lo.get("lo_nummer") or ""), "objekt": str(lo["objekt"]), "lage": w})
    return aus


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    for a in ("--oeffnen", "--objekt", "--melden", "--wuensche", "--verwerfen"):
        ap.add_argument(a)
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    if a.oeffnen:
        aus = oeffnen(a.oeffnen, a.objekt)
    elif a.melden:
        b = blend_von(a.melden); aus = {"offen": melde(b) if b else 0}
    elif a.wuensche:
        aus = {"wuensche": wuensche(a.wuensche)}
    elif a.verwerfen:
        n = 0
        for lo in plm_lo.alle_los(os.path.join(cfg["vault"], cfg["note_dir"])):
            if str(lo.get("lo_nummer")) == a.verwerfen:
                n += plm_lo.loesche(lo, plm_lo.WUNSCH)
        aus = {"verworfen": n}
    else:
        aus = {"fehler": "--oeffnen, --melden, --wuensche oder --verwerfen"}
    print(json.dumps(aus, ensure_ascii=False))
