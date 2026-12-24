"""PLM-56: Teile und Baugruppen in ein anderes Projekt umziehen. Ausgabe ist immer eine JSON-Zeile.

  python plm_umzug.py --teil KI-DS-0001 [--teil KI-DS-0002] --nach RE --probe    nur zeigen, was sich ändert
  python plm_umzug.py --teil KI-CI-0001 --nach RE --mit                          umziehen, mit den eigenen Teilen der Baugruppe

Das Teil bekommt im anderen Projekt die nächste freie Nummer. Die alte steht danach als alte_nummer in der Notiz und in
plm_config.json unter "umgezogen" ({alt: neu}). So wird sie nie neu vergeben, und alles, was sie noch nennt, findet das Teil:
Blender-Dateien, eingefrorene Stände, das Git-Log. Geht das Teil später zurück, bekommt es seine frühere Nummer wieder.
Name, Verknüpfungen (LO) und Blender-Datei bleiben, wo und wie sie sind. In Blender ist die neue Nummer ein Knopf.
Erst wird alles geprüft, dann geschrieben. Klappt ein Schreiben nicht, stellt das Skript den Stand davor wieder her.
"""
import argparse, glob, json, os, re, shutil, sys
from plm_sprache import tr
import plm_blender, plm_lo

HERE = os.path.dirname(os.path.abspath(__file__))
CFG, STAND = os.path.join(HERE, "plm_config.json"), os.path.join(HERE, "plm_stand.json")
cfg = plm_blender.cfg
root = os.path.join(cfg["vault"], cfg["note_dir"])
kz = plm_lo.kuerzel


class Fehler(Exception):
    pass


def plan(nummern, nach, mit):
    """[{"alt", "neu", "name", "pfad", "blend", "ort"}] und die Teile, die nicht mitkommen: [{"nummer", "name", "in": [Baugruppen]}]"""
    ziel = cfg.get("projekte", {}).get(nach)
    if not ziel:
        raise Fehler(tr("Projekt %s nicht gefunden.") % nach)
    if ziel.get("archiviert"):
        raise Fehler(tr("%s ist archiviert. Bitte erst zurückholen.") % ziel.get("name", nach))
    alle = {}
    for p, fm in plm_blender.notizen():
        t = fm.get("tags") or []
        if fm.get("teilenummer") and {"plm-ds", "plm-ci"} & set(map(str, t if isinstance(t, list) else [t])):
            alle[os.path.basename(p)[:-3]] = dict(fm, _pfad=p, _nr=str(fm["teilenummer"]))
    von = {fm["_nr"]: name for name, fm in alle.items()}
    fehlt = [n for n in nummern if n not in von]
    if fehlt:
        raise Fehler(tr("Teil nicht gefunden: %s") % ", ".join(fehlt))
    wahl, dazu, bleiben = [von[n] for n in nummern], {}, {}
    if mit:
        eltern, kinder = {}, {}
        for lo in plm_lo.alle_los(root):
            ci, ds = plm_lo.link(lo.get("ci")), plm_lo.link(lo.get("ds"))
            if not plm_lo.entfallen(lo) and ci in alle and ds in alle:
                kinder.setdefault(ci, []).append(ds); eltern.setdefault(ds, []).append(ci)

        def sammle(name, projekt):
            for d in kinder.get(name, []):
                if d not in dazu and d not in wahl and kz(alle[d]["_nr"]) == projekt:
                    dazu[d] = 1; sammle(d, projekt)
        for w in wahl:
            sammle(w, kz(alle[w]["_nr"]))
        while True:  # was auch in einer anderen Baugruppe steckt, bleibt. Damit bleiben auch dessen eigene Teile.
            raus = {d: sorted({c for c in eltern[d] if c not in wahl and c not in dazu}) for d in dazu}
            raus = {d: c for d, c in raus.items() if c}
            if not raus:
                break
            for d in raus:
                del dazu[d]
            bleiben.update(raus)
    namen = sorted((n for n in dict.fromkeys(wahl + list(dazu)) if kz(alle[n]["_nr"]) != nach), key=lambda n: alle[n]["_nr"])
    if not namen:
        raise Fehler(tr("Das gehört schon zu %s.") % ziel.get("name", nach))
    weiter, belegt, aus = cfg.get("umgezogen", {}), plm_lo.vergeben(root, cfg), []
    for n in namen:
        alt = alle[n]["_nr"]; m = re.fullmatch(r"[A-Z]{2,4}-(DS|CI)-\d{4}", alt)
        if not m:
            raise Fehler(tr("Mit dieser Teilenummer geht das nicht: %s") % alt)
        neu = next((a for a, b in weiter.items() if b == alt and kz(a) == nach), None) or plm_lo.naechste_nummer(belegt, nach, m.group(1))
        belegt.add(neu)
        blend = plm_blender.blend_von(alt, str(alle[n].get("blender") or "")); ort = plm_lo.heimat(cfg, blend)
        aus.append({"alt": alt, "neu": neu, "name": n, "pfad": alle[n]["_pfad"], "blend": blend or "", "ort": cfg["projekte"][ort].get("name", ort) if ort else ""})
    return aus, [{"nummer": alle[d]["_nr"], "name": d, "in": c} for d, c in sorted(bleiben.items())]


def notiz(t, alt, neu, von, nach):
    """Neuer Text der Teil-Notiz: Nummer, alte_nummer, Projekt, Schlagwort und Vorschaubild. Alles andere bleibt."""
    m = re.match(r"(---\r?\n)(.*?)(\r?\n---)", t, re.S); fm = m.group(2); nl = "\r\n" if "\r\n" in m.group(0) else "\n"
    feld = lambda k: re.search(r"^%s:[^\r\n]*(?:\r?\n[ \t]*- [^\r\n]*)*" % k, fm, re.M)

    def setze(k, wert, hinter="teilenummer"):
        f = feld(k) or feld(hinter); zeile = "%s: %s" % (k, wert)
        return fm[:f.start()] + zeile + fm[f.end():] if feld(k) else fm[:f.end()] + nl + zeile + fm[f.end():]
    f = feld("alte_nummer"); frueher = re.split(r"[,;\s\[\]\"']+", f.group(0).split(":", 1)[1]) if f else []
    fm = setze("teilenummer", neu)
    fm = setze("alte_nummer", ", ".join([x for x in frueher if x not in ("", "-", alt, neu)] + [alt]))
    fm = setze("projekt", nach.get("name", ""))
    f = feld("tags")
    if f and nach.get("tag"):
        z, wort = f.group(0), lambda s: r"(?<![\w/-])%s(?![\w/-])" % re.escape(s)
        if von.get("tag") and re.search(wort(von["tag"]), z[5:]):
            z = z[:5] + re.sub(wort(von["tag"]), lambda _: nach["tag"], z[5:], count=1)
        elif not re.search(wort(nach["tag"]), z[5:]):
            z = z.rstrip()[:-1] + ", %s]" % nach["tag"] if z.rstrip().endswith("]") else z + nl + "  - " + nach["tag"] if nl in z else "tags: [%s, %s]" % (z[5:].strip(), nach["tag"])
        fm = fm[:f.start()] + z + fm[f.end():]
    return t[:m.start(2)] + fm + t[m.end(2):].replace("![[%s_" % alt, "![[%s_" % neu)


def lies(p):
    with open(p, encoding="utf-8", newline="") as fh:
        return fh.read()


def schreibe(texte):
    """{Pfad: neuer Text}. Alles oder nichts: Bei einem Fehler kommt der Stand davor zurück."""
    fertig = []
    try:
        for p, t in texte.items():
            vorher = None
            if os.path.exists(p):
                with open(p, "rb") as fh:
                    vorher = fh.read()
            with open(p + ".neu", "w", encoding="utf-8", newline="") as fh:
                fh.write(t)
            fertig.append((p, vorher)); os.replace(p + ".neu", p)
    except OSError as e:
        for q, vorher in reversed(fertig):
            if vorher is not None:
                with open(q, "wb") as fh:
                    fh.write(vorher)
            elif os.path.exists(q):
                os.remove(q)
        if os.path.exists(p + ".neu"):
            os.remove(p + ".neu")
        raise Fehler(tr("Es wurde nichts geändert, denn eine Datei ließ sich nicht schreiben: %s") % e)


def tausche(wert, um):
    """Nummern in den Feldern einer JSON-Datei ersetzen, nur wenn das ganze Feld die Nummer ist."""
    if isinstance(wert, dict):
        return {k: tausche(v, um) for k, v in wert.items()}
    if isinstance(wert, list):
        return [tausche(v, um) for v in wert]
    return um.get(wert, wert) if isinstance(wert, str) else wert


def umziehen(teile, nach):
    um = {t["alt"]: t["neu"] for t in teile}; texte, alt_weg = {}, []
    # Einstellungen und letzter Abgleich, frisch gelesen
    c = json.loads(lies(CFG)); weiter = {a: um.get(n, n) for a, n in c.get("umgezogen", {}).items()}
    for a, n in um.items():
        weiter.pop(n, None); weiter[a] = n
    c["umgezogen"] = weiter
    for j in c.get("jobs", []):
        for i in j["items"]:
            i["key"] = um.get(i.get("key"), i.get("key"))
    texte[CFG] = json.dumps(c, ensure_ascii=False, indent=2)
    if os.path.exists(STAND):
        texte[STAND] = json.dumps({um.get(k, k): v for k, v in json.loads(lies(STAND)).items()}, ensure_ascii=False, indent=1)
    for t in teile:
        texte[t["pfad"]] = notiz(lies(t["pfad"]), t["alt"], t["neu"], c["projekte"].get(kz(t["alt"]), {}), c["projekte"][nach])
    # Maße liegen je Nummer in einer Datei, Maße zwischen zwei Teilen nennen beide
    for p in glob.glob(os.path.join(root, "Zeichnungen", "Masse", "*.json")):
        nr = os.path.basename(p)[:-5]; roh = lies(p)
        if nr in um or any('"%s"' % a in roh for a in um):
            texte[os.path.join(os.path.dirname(p), um.get(nr, nr) + ".json")] = json.dumps(tausche(json.loads(roh), um), ensure_ascii=False, indent=1)
            if nr in um:
                alt_weg.append(p)
    neu_da, bilder = [], os.path.join(cfg["vault"], cfg.get("image_dir") or "")
    for a, n in um.items():
        for p in glob.glob(os.path.join(bilder, a + "_*.png")) if cfg.get("image_dir") else []:
            neu_da.append(os.path.join(bilder, n + os.path.basename(p)[len(a):])); shutil.copyfile(p, neu_da[-1]); alt_weg.append(p)
    try:
        schreibe(texte)
    except Fehler:
        for p in neu_da:
            os.remove(p)
        raise
    # Ab hier ist der Umzug fertig. Der Rest entsteht notfalls beim nächsten Erzeugen neu.
    for p in alt_weg:
        try:
            os.remove(p)
        except OSError:
            pass
    for p in glob.glob(os.path.join(root, "Export", "*", "baugruppe.json")):
        try:
            roh = lies(p)
            if any('"%s"' % a in roh for a in um):
                schreibe({p: json.dumps(tausche(json.loads(roh), um), ensure_ascii=False, indent=2)})
            o = os.path.dirname(p); neu = os.path.join(os.path.dirname(o), um.get(os.path.basename(o), os.path.basename(o)))
            if neu != o and not os.path.exists(neu):
                os.rename(o, neu)
        except (OSError, ValueError, Fehler):
            pass
    for b in {t["blend"] for t in teile if t["blend"]}:  # offenes Blender bietet die neuen Nummern gleich an
        try:
            plm_blender.melde(b)
        except Exception:
            pass


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--teil", action="append", required=True); ap.add_argument("--nach", required=True)
    ap.add_argument("--mit", action="store_true"); ap.add_argument("--probe", action="store_true")
    a = ap.parse_args(); sys.stdout.reconfigure(encoding="utf-8")
    try:
        teile, bleiben = plan(a.teil, a.nach.strip().upper(), a.mit)
        if not a.probe:
            umziehen(teile, a.nach.strip().upper())
        aus = {"projekt": cfg["projekte"][a.nach.strip().upper()].get("name", a.nach), "bleiben": bleiben,
               "teile": [dict({k: t[k] for k in ("alt", "neu", "name", "ort")}, blend=os.path.basename(t["blend"])) for t in teile]}
    except (Fehler, OSError, ValueError) as e:
        aus = {"fehler": str(e)[-300:]}
    print(json.dumps(aus, ensure_ascii=False)); sys.exit("fehler" in aus)
