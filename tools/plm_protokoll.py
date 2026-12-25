"""PLM-20: Änderungsprotokoll je Teil aus dem Git-Log des Projekts.

  python plm_protokoll.py                 alle Teile mit Blender-Datei
  python plm_protokoll.py KI-DS-0001 ...  nur diese

Schreibt in jede Teil-Notiz einen Block <!-- plm-log:start --> ... <!-- plm-log:end --> unter „## Änderungsprotokoll“:
Datum | Revision | Was (automatisch) | Grund | Commit. Die Spalte „Grund“ füllst Du von Hand, sie bleibt bei jedem
Lauf erhalten (zugeordnet über den Commit). Commits mit der Zeile „PLM-Teil: <Nummer> <Revision>“ (schreibt plm_sync.py
beim Einchecken nach dem Speichern) gelten nur für die genannten Teile, ältere Commits an der Blender-Datei für alle
Teile darin. Liest nur Git, ändert nichts am Repository.
"""
import glob, json, os, re, subprocess, sys
from plm_sprache import tr, abschnitt
import plm_blender, plm_lo

HERE = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))
note_root = os.path.join(cfg["vault"], cfg["note_dir"])
S, E = "<!-- plm-log:start -->", "<!-- plm-log:end -->"
_suche = {}


def projekt_fuer(pfad):
    p = os.path.normcase(os.path.abspath(pfad))
    for pr in cfg.get("projekte", {}).values():
        o, gd = pr.get("ordner"), pr.get("git_dir")
        if o and gd and p.startswith(os.path.normcase(os.path.abspath(o)) + os.sep):
            return o, gd
    return None, None


def blend_fuer(key, feld):
    """Blender-Datei eines Teils. Gibt es den Namen in mehreren Projekten, gilt die Datei aus dem eigenen."""
    for job in cfg.get("jobs", []):
        if any(i["key"] == key for i in job["items"]):
            return job["blend"]
    name = plm_lo.blend_name(feld)
    if not name:
        return None
    if plm_blender.zuletzt_in(key, name):
        return plm_blender.zuletzt_in(key, name)
    eigen = plm_lo.kuerzel(key)
    if (name, eigen) not in _suche:
        treffer = []
        for kz, pr in cfg.get("projekte", {}).items():
            if pr.get("ordner"):
                treffer += [(kz != eigen, "archiv" in p.lower(), len(p), p) for p in glob.glob(os.path.join(glob.escape(pr["ordner"]), "**", glob.escape(name)), recursive=True)]
        _suche[name, eigen] = min(treffer)[3] if treffer else None
    return _suche[name, eigen]


def eintraege(key, blend):
    ordner, gd = projekt_fuer(blend)
    if not gd:
        return []
    rel = os.path.relpath(blend, ordner).replace("\\", "/")
    r = subprocess.run(["git", "--git-dir=" + gd, "--work-tree=" + ordner, "log", "--date=format:%d.%m.%Y %H:%M",
                        "--pretty=format:%x1e%h%x1f%ad%x1f%s%x1f%b", "--", rel], capture_output=True, text=True, encoding="utf-8", errors="replace")
    aus = []; nummern = plm_lo.nummern_von(cfg, key)  # vor einem Umzug trugen die Einträge die frühere Nummer
    for rec in r.stdout.split("\x1e")[1:]:
        h, d, s, b = (rec.split("\x1f", 3) + ["", "", "", ""])[:4]
        teile = dict(re.findall(r"^PLM-Teil:\s*(\S+)[ \t]*(\S*)[ \t]*$", b, re.M))
        if teile:
            nr = next((n for n in nummern if n in teile), None)
            if not nr:
                continue
            was = "; ".join(re.findall(r"^%s[^:\n]*:\s*(.+)$" % re.escape(nr), b, re.M)) or tr("geändert")
            aus.append({"hash": h, "datum": d, "rev": teile[nr], "was": was})
        else:
            aus.append({"hash": h, "datum": d, "rev": "", "was": tr("Datei geändert: ") + s})
    return aus


def zelle(t):
    return str(t).replace("|", "/").replace("\n", " ").strip()


def schreibe(note, key=None):
    with open(note, encoding="utf-8") as fh:
        t = fh.read()
    fm = plm_lo.kopf(note)
    key = key or str(fm.get("teilenummer") or "")
    blend = blend_fuer(key, str(fm.get("blender") or "")) if key else None
    if not blend:
        return False
    rows = eintraege(key, blend)
    alt = {}
    if S in t and E in t:
        for z in t[t.index(S):t.index(E)].splitlines():
            m = re.match(r"\|(.*)\|\s*`([0-9a-f]{6,})`\s*\|\s*$", z)
            if m:
                zellen = [c.strip() for c in m.group(1).split("|")]
                if len(zellen) >= 4 and zellen[3]:
                    alt[m.group(2)] = zellen[3]
    zeilen = [S, tr("Aus dem Git-Log von `%s`, neueste oben. Die Spalte **Grund** von Hand füllen, sie bleibt beim nächsten Abgleich erhalten.") % os.path.basename(blend), "",
              tr("| Datum | Revision | Was (automatisch) | Grund | Commit |"), "|---|---|---|---|---|"]
    for e in rows:
        zeilen.append("| %s | %s | %s | %s | `%s` |" % (e["datum"], zelle(e["rev"]) or "–", zelle(e["was"]), zelle(alt.get(e["hash"], "")), e["hash"]))
    if not rows:
        zeilen.append(tr("| – | – | Noch keine Commits zu dieser Datei. | | |"))
    zeilen.append(E)
    neu = "\n".join(zeilen)
    if S in t and E in t:
        t2 = t[:t.index(S)] + neu + t[t.index(E) + len(E):]
    else:
        sek = "\n## " + tr("Änderungsprotokoll") + "\n\n" + neu + "\n"
        marker = abschnitt(t, "Abgleich mit Blender", "Verwendet in")
        t2 = t.replace(marker, sek + marker, 1) if marker else t.rstrip() + "\n" + sek
    if t2 != t:
        with open(note, "w", encoding="utf-8", newline="") as fh:
            fh.write(t2)
    return t2 != t


def alle_notizen():
    for dp, _, fs in os.walk(note_root):
        if any(x in dp for x in ("Backlog", "Baselines", "Stücklisten", "Export", "templates")):
            continue
        for f in fs:
            if f.endswith(".md"):
                p = os.path.join(dp, f)
                fm = plm_lo.kopf(p); tags = fm.get("tags") or []
                if fm.get("teilenummer") and "plm-ds" in (tags if isinstance(tags, list) else [tags]):
                    yield str(fm["teilenummer"]), p


if __name__ == "__main__":
    nur = set(sys.argv[1:])
    for key, p in alle_notizen():
        if not nur or key in nur:
            print("%s %s: %s" % (key, os.path.basename(p)[:-3], tr("aktualisiert") if schreibe(p, key) else tr("unverändert")))
