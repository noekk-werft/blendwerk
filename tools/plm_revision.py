"""PLM-64: Neue Revision eines Teils oder einer Baugruppe. Ausgabe ist immer eine JSON-Zeile.

  python plm_revision.py --teil KI-DS-0001                                           nur nachsehen: jetzige Revision, Vorschlag, Baugruppen
  python plm_revision.py --teil KI-DS-0001 --neu v2 --grund "Wand dicker" [--ohne KI-CI-0001]

Setzt die Revision in der Notiz und an den Einbaustellen, trägt sie mit Datum und Grund unter „Revisionen“ ein. Eine Baugruppe hinter --ohne
behält die bisherige. Das Objekt in Blender bekommt sie erst, wenn sie dort im Reiter Blendwerk übernommen wird (plm_blender.py --wuensche).
Umgekehrt übernimmt der Abgleich eine in Blender geänderte Revision mit setze().
"""
import argparse, datetime, json, os, re, sys
from plm_sprache import tr, abschnitt, DATUM
import plm_blender, plm_lo

ROOT = os.path.join(plm_blender.cfg["vault"], plm_blender.cfg["note_dir"])


def vorschlag(rev):
    """v1 wird v2, 1.3 wird 1.4, B wird C. Leer, wenn sich nichts hochzählen lässt."""
    m = re.fullmatch(r"(.*?)(\d+)", rev)
    if m:
        return m.group(1) + str(int(m.group(2)) + 1).zfill(len(m.group(2)))
    return chr(ord(rev) + 1) if re.fullmatch(r"[A-Ya-y]", rev) else ""


def eingebaut(los, name):
    return [l for l in los if plm_lo.link(l.get("ds")) == name and not plm_lo.entfallen(l)]


def eintragen(t, rev, grund, datei):
    """Zeile in die Tabelle unter „## Revisionen“ (Rev | Änderung | Dateien, wie in der Vorlage). Eine Tabelle mit eigenen Spalten
    bleibt, wie sie ist, dann steht die Revision als Zeile darunter. Fehlt der Abschnitt, entsteht er."""
    wann = datetime.date.today().strftime(DATUM); was = wann + (": " + re.sub(r"\s+", " ", grund).replace("|", "/").strip() if grund.strip() else "")
    zeile = "| %s | %s | %s |" % (rev, was, "`%s`" % datei if datei else "")
    tabelle = [tr("| Rev | Änderung | Dateien |"), "|---|---|---|", zeile]; sek = abschnitt(t, "Revisionen")
    if not sek:
        neu, vor = "\n## %s\n\n%s\n" % (tr("Revisionen"), "\n".join(tabelle)), abschnitt(t, "Änderungsprotokoll", "Abgleich mit Blender", "Verwendet in")
        return t.replace(vor, neu + vor, 1) if vor else t.rstrip() + "\n" + neu
    a = t.index(sek) + 1; e = t.find("\n## ", a); e = len(t) if e < 0 else e
    z = t[a:e].split("\n"); strich = next((i for i, s in enumerate(z) if re.fullmatch(r"\|(\s*:?-+:?\s*\|)+\s*", s)), None)
    if strich is None:
        z[1:1] = [""] + tabelle
        return t[:a] + "\n".join(z) + t[e:]
    ende = strich + 1
    while ende < len(z) and z[ende].startswith("|"):
        ende += 1
    if z[strich].count("|") != 4:  # eigene Spalten
        z[ende:ende] = ["", "**%s**, %s" % (rev, was)]
    elif ende > strich + 1 and not z[ende - 1].strip("| \t"):  # leere Zeile aus der Vorlage
        z[ende - 1] = zeile
    else:
        z.insert(ende, zeile)
    return t[:a] + "\n".join(z) + t[e:]


def setze(pfad, rev, grund, los, datei=""):
    """Notiz und die genannten Einbaustellen auf die neue Revision setzen."""
    plm_lo.setze({"_pfad": pfad}, {"revision": rev})
    with open(pfad, encoding="utf-8", newline="") as fh:
        roh = fh.read()
    nl = "\r\n" if "\r\n" in roh else "\n"
    with open(pfad, "w", encoding="utf-8", newline="") as fh:
        fh.write(eintragen(roh.replace("\r\n", "\n"), rev, grund, datei).replace("\n", nl))
    for l in los:
        plm_lo.setze(l, {"revision": rev})


def neue(nr, rev=None, grund="", ohne=()):
    pfad, fm = next(((p, fm) for p, fm in plm_blender.notizen() if str(fm.get("teilenummer")) == nr), (None, None))
    if not pfad:
        return {"fehler": tr("Baugruppe oder Teil nicht gefunden: %s") % nr}
    name, alt = os.path.basename(pfad)[:-3], str(fm.get("revision") or "").strip()
    los = eingebaut(plm_lo.alle_los(ROOT), name)
    ci = {os.path.basename(p)[:-3]: str(f["teilenummer"]) for p, f in plm_blender.notizen() if f.get("teilenummer") and plm_blender.ist_baugruppe(f)}
    blend = None if plm_blender.ist_baugruppe(fm) else plm_blender.blend_von(nr, str(fm.get("blender") or ""))
    aus = {"name": name, "alt": alt, "vorschlag": vorschlag(alt), "blend": os.path.basename(blend or ""), "orte": []}
    for l in los:
        n = plm_lo.link(l.get("ci")); ort = next((o for o in aus["orte"] if o["name"] == n), None)
        if not ort:
            ort = {"nummer": ci.get(n, ""), "name": n, "stellen": 0, "revision": str(l.get("revision") or "")}; aus["orte"].append(ort)
        ort["stellen"] += 1
    if rev is None:
        return aus
    rev = re.sub(r"\s+", " ", rev).strip()
    if not re.fullmatch(r"\w[\w. \-]{0,19}", rev):
        return {"fehler": tr("Bitte eine kurze Revision eintragen, zum Beispiel v2.")}
    if rev == alt:
        return {"fehler": tr("%s hat schon die Revision %s.") % (name, rev)}
    setze(pfad, rev, grund, [l for l in los if ci.get(plm_lo.link(l.get("ci")), "") not in ohne], aus["blend"])
    if blend:
        plm_blender.melde(blend)
    return dict(aus, neu=rev)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--teil", required=True); ap.add_argument("--neu"); ap.add_argument("--grund", default=""); ap.add_argument("--ohne", action="append", default=[])
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(neue(a.teil, a.neu, a.grund, a.ohne), ensure_ascii=False))
