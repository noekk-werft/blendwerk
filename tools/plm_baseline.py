"""PLM-12: Stand einer Baugruppe einfrieren (Baseline) und zwei Stände vergleichen.

  python plm_baseline.py einfrieren Kiste --name "Erster Druck"
  python plm_baseline.py einfrieren Kiste --name "Variante rund" --mit "Deckel rund,Boden rund" --ohne "Kiste Deckel,Kiste Boden"
  python plm_baseline.py vergleich "KI-CI-0001 Erster Druck" "KI-CI-0001 Variante rund"
  python plm_baseline.py vergleich "KI-CI-0001 Erster Druck" aktuell

einfrieren: schreibt Projekte/PLM/Baselines/<Nummer> <Name>.md mit jeder Position (Teilenummer, Revision, Menge)
und setzt im Git des Projekts das Tag baseline/<Nummer>/<name> auf den aktuellen Commit (und pusht es).
Stecken Baugruppen oder Teile aus anderen Projekten darin, bekommt auch deren Git dasselbe Tag.
--mit nimmt offene Zuordnungen auf, --ohne lässt Positionen weg: so entstehen Varianten derselben Baugruppe.
vergleich: schreibt "Vergleich <A> zu <B>.md" daneben, mit neuen, entfallenen und geänderten Positionen
und den Dateien, die sich in Git zwischen den beiden Ständen geändert haben.
Überschreibt keine bestehende Baseline.
"""
import argparse, datetime, json, os, re, subprocess, sys
from plm_sprache import tr, KOMMA, anzeige
import yaml
import plm_blender, plm_lo

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))
root = os.path.join(cfg["vault"], cfg["note_dir"])
ziel = os.path.join(root, "Baselines")


def lese(path):
    t = open(path, encoding="utf-8").read()
    m = re.match(r"---\r?\n(.*?)\r?\n---\r?\n?(.*)", t, re.S)
    try:
        return (yaml.safe_load(m.group(1)) or {}, m.group(2)) if m else ({}, t)
    except yaml.YAMLError:
        return {}, t


def link(v):
    m = re.search(r"\[\[([^\]|#]+)", str(v or ""))
    return m.group(1).strip() if m else None


def liste(s):
    """Namen mit Komma getrennt, oder als JSON-Liste: So schickt sie Obsidian, denn auch Namen dürfen ein Komma enthalten."""
    if (s or "").startswith("["):
        return set(json.loads(s))
    return {x.strip() for x in (s or "").split(",") if x.strip()}


notes, los = {}, []
for dp, _, fs in os.walk(root):
    if "Backlog" in dp or "Baselines" in dp:
        continue
    for f in fs:
        if f.endswith(".md"):
            fm, _ = lese(os.path.join(dp, f))
            tags = fm.get("tags") or []
            tags = tags if isinstance(tags, list) else [tags]
            if "plm-lo" in tags:
                if not plm_lo.entfallen(fm):
                    los.append(fm)
            elif fm.get("teilenummer") and "templates" not in dp:
                notes[f[:-3]] = dict(fm, _name=f[:-3])


heutige = lambda nr: cfg.get("umgezogen", {}).get(nr, nr)  # PLM-56: das Teil ist in ein anderes Projekt umgezogen


def finde_ci(frage):
    ci = notes.get(frage) or next((n for n in notes.values() if n.get("teilenummer") in (frage, heutige(frage))), None)
    if not ci:
        sys.exit(tr("Baugruppe nicht gefunden: %s") % frage)
    return ci


def positionen(ci, mit=(), ohne=()):
    """Mehrstufig aufgelöste Positionen als {pfad: {...}}; pfad = Kette der Teilenummern, damit Vergleiche stabil sind."""
    out = {}

    def rek(name, kette, faktor, seen):
        for lo in [l for l in los if link(l.get("ci")) == name]:
            ds = link(lo.get("ds")); n = notes.get(ds, {"_name": ds or "?"})
            st = str(lo.get("status", "")).strip().lower()
            if (st == "offen" and ds not in mit) or ds in ohne:
                continue
            try:
                m = float(str(lo.get("menge")).replace(",", "."))
            except (TypeError, ValueError):
                m = None
            ges = None if m is None or faktor is None else m * faktor
            key = kette + "/" + (n.get("teilenummer") or ds)
            if key in out:  # dasselbe Teil zweimal (z. B. Schlauch als Stück und als Leitung): Einheit unterscheidet
                key += "@" + str(lo.get("einheit") or "")
            basis, n_lo = key, 2
            while key in out:  # dritte und weitere Einbaustelle derselben DS: nie überschreiben
                n_lo += 1; key = "%s#%d" % (basis, n_lo)
            out[key] = {"teilenummer": n.get("teilenummer", ""), "name": n["_name"], "menge": ges, "einheit": lo.get("einheit") or "Stück",
                        "rev_verbaut": str(lo.get("revision") or ""), "rev_teil": str(n.get("revision") or ""), "status": str(lo.get("status") or ""),
                        "lo": str(lo.get("lo_nummer") or ""), "lage": plm_lo.lagetext(lo)}
            if ds not in seen and any(link(x.get("ci")) == ds for x in los):
                rek(ds, key, ges, seen | {ds})

    rek(ci["_name"], ci.get("teilenummer", ci["_name"]), 1.0, {ci["_name"]})
    return out


def git_dir(kz):
    p = cfg.get("projekte", {}).get(kz, {})
    return p.get("git_dir"), p.get("ordner")


def fremde(nr, pos):
    """Kürzel der anderen Projekte, aus denen etwas in der Baugruppe steckt. Die Blender-Datei eines umgezogenen Teils liegt noch im früheren."""
    orte = {plm_lo.kuerzel(p["teilenummer"]) for p in pos.values()}
    for p in {p["teilenummer"]: p for p in pos.values() if p["teilenummer"] in cfg.get("umgezogen", {}).values()}.values():
        orte.add(plm_lo.heimat(cfg, plm_blender.blend_von(p["teilenummer"], str(notes.get(p["name"], {}).get("blender") or ""))))
    return sorted((orte & set(cfg.get("projekte", {}))) - {plm_lo.kuerzel(nr)})


projektname = lambda kz: "%s (%s)" % (cfg["projekte"][kz].get("name", kz), kz)


def git(gd, wt, *args):
    r = subprocess.run(["git", "--git-dir=" + gd] + (["--work-tree=" + wt] if wt else []) + list(args), capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode, (r.stdout or "").strip(), (r.stderr or "").strip()


fmt = lambda v: "–" if v is None else ("%g" % v).replace(".", KOMMA)
slug = lambda s: re.sub(r"[^A-Za-z0-9._-]+", "-", s).strip("-").lower()


def einfrieren(a):
    ci = finde_ci(a.ci)
    nr = ci.get("teilenummer", ci["_name"])
    titel = "%s %s" % (nr, a.name)
    pfad = os.path.join(ziel, re.sub(r'[\\/:*?"<>|#^\[\]]', "-", titel) + ".md")
    if os.path.exists(pfad):
        sys.exit(tr("Baseline gibt es schon: %s") % os.path.basename(pfad))
    pos = positionen(ci, liste(a.mit), liste(a.ohne))
    warn = []

    def sichern(kz, vor=""):
        """Commit und Tag im Git eines Projekts; vor = Projektname vor den Hinweisen, wenn es nicht das eigene ist."""
        gd, wt = git_dir(kz)
        if not (gd and os.path.isdir(gd)):
            warn.append(vor + tr("Dieses Projekt hat keine Git-Sicherung, eingefroren ist deshalb nur diese Liste, nicht die Blender-Datei."))
            return "", ""
        c, commit, _ = git(gd, wt, "rev-parse", "--verify", "-q", "HEAD")
        if c:  # Speicher ohne ersten Stand
            warn.append(vor + tr("Dieses Projekt hat keine Git-Sicherung, eingefroren ist deshalb nur diese Liste, nicht die Blender-Datei."))
            return "", ""
        _, dirty, _ = git(gd, wt, "status", "--porcelain")
        if dirty:
            warn.append(vor + tr("Im Projektordner gibt es nicht eingecheckte Änderungen (%d Dateien). Der Git-Stand unten ist der letzte Commit, nicht der Ordnerinhalt.") % len(dirty.splitlines()))
        tag = "baseline/%s/%s" % (nr, slug(a.name))
        c, _, err = git(gd, None, "tag", "-a", tag, "-m", "Baseline %s" % titel, commit)
        if c:
            warn.append(vor + tr("Git-Tag nicht gesetzt: %s") % err); tag = ""
        elif not a.ohne_push and git(gd, None, "remote")[1]:  # ohne GitHub liegt die Sicherung nur hier, das ist so gewollt
            c, _, err = git(gd, None, "push", "-q", "origin", tag)
            if c:
                warn.append(vor + tr("Tag nicht gepusht: %s") % err[-200:])
        return commit[:12], tag

    commit, tag = sichern(plm_lo.kuerzel(nr))
    weitere = {kz: sichern(kz, projektname(kz) + ": ") for kz in fremde(nr, pos)}
    heute = datetime.date.today().isoformat()
    zeilen = [tr("| Teilenummer | Benennung | Menge | Einheit | Rev. verbaut | Rev. Teil | Status | LO | Lage (mm, Grad) |"), "|---|---|---|---|---|---|---|---|---|"]
    for k, p in pos.items():
        tiefe = k.count("/") - 1
        abw = " ⚠" if p["rev_verbaut"] and p["rev_teil"] and p["rev_verbaut"] != p["rev_teil"] else ""
        zeilen.append("| %s%s | [[%s]] | %s | %s | %s | %s%s | %s | %s | %s |" % ("↳ " * tiefe, p["teilenummer"], p["name"], fmt(p["menge"]), anzeige(p["einheit"]), p["rev_verbaut"], p["rev_teil"], abw, anzeige(p["status"]), p["lo"], p["lage"]))
    fm = {"tags": ["plm-baseline"], "ci": "[[%s]]" % ci["_name"], "teilenummer": nr, "ci_revision": str(ci.get("revision", "")), "name": a.name,
          "datum": heute, "git_commit": commit, "git_tag": tag, "mit": sorted(liste(a.mit)), "ohne": sorted(liste(a.ohne))}
    if any(c for c, _ in weitere.values()):
        fm["git_weitere"] = ["%s %s" % (kz, c) for kz, (c, _) in weitere.items() if c]
    body = ["# Baseline %s" % titel, "", tr("Eingefroren am %s aus den Verknüpfungen von [[%s]]. Nicht von Hand ändern, ein neuer Stand bekommt eine neue Baseline.") % (heute, ci["_name"]), ""]
    if a.mit or a.ohne:
        body += [tr("Variante: mit %s, ohne %s.") % (", ".join(sorted(liste(a.mit))) or "–", ", ".join(sorted(liste(a.ohne))) or "–"), ""]
    body += ["> [!warning] " + w for w in warn] + ([""] if warn else [])
    body += zeilen + ["", tr("⚠ = Die Verknüpfung nennt eine andere Revision als die Teilenotiz."), ""]
    if commit:
        body += ["Git: Commit `%s`%s." % (commit, ", Tag `%s`" % tag if tag else ""), ""]
    for kz, (c, tg) in weitere.items():
        body += ["Git %s: Commit `%s`%s." % (projektname(kz), c, ", Tag `%s`" % tg if tg else ""), ""] if c else []
    body += ["## Daten", "", "```json", json.dumps(pos, ensure_ascii=False, indent=1), "```", ""]
    os.makedirs(ziel, exist_ok=True)
    with open(pfad, "w", encoding="utf-8", newline="") as fh:
        fh.write("---\n" + yaml.safe_dump(fm, allow_unicode=True, sort_keys=False) + "---\n\n" + "\n".join(body))
    print("Baseline:", pfad)
    for w in warn:
        print("Hinweis:", w)


def lade_baseline(name):
    if name == "aktuell":
        return None
    for f in os.listdir(ziel) if os.path.isdir(ziel) else []:
        if f[:-3] == name or f[:-3].lower() == name.lower():
            fm, body = lese(os.path.join(ziel, f))
            m = re.search(r"```json\s*(.*?)```", body, re.S)
            return {"titel": f[:-3], "fm": fm, "pos": json.loads(m.group(1)) if m else {}}
    sys.exit(tr("Baseline nicht gefunden: %s") % name)


nummern = {str(n["teilenummer"]): n for n in notes.values()}
frueher = lambda p: re.split(r"[,;\s]+", str(nummern.get(p["teilenummer"], {}).get("alte_nummer") or ""))


def zuordnen(pa, pb):
    """Schlüssel von B auf die von A legen: gleiche LO-Nummer ist dieselbe Einbaustelle, auch wenn davor eine entfallen ist."""
    rest, neu = dict(pb), {}
    eltern = lambda k: k.rsplit("/", 1)[0]
    for ka, x in pa.items():
        kb = next((k for k, y in rest.items() if x.get("lo") and y.get("lo") == x["lo"] and eltern(k) == eltern(ka)), None)
        if kb:
            neu[ka] = rest.pop(kb)
    for ka, x in pa.items():  # umgezogen oder neu nummeriert: das Teil trägt seine frühere Nummer in der Notiz
        if ka not in neu and ka not in rest and x["teilenummer"] not in nummern:
            kb = next((k for k, y in rest.items() if x["teilenummer"] in frueher(y) and k not in pa), None)
            if kb:
                neu[ka] = rest.pop(kb)
    for k, y in rest.items():
        z = k; n = 1
        while z in neu or (z in pa and pa[z].get("lo") and y.get("lo")):  # anderer Einbau desselben Teils
            n += 1; z = "%s~%d" % (k, n)
        neu[z] = y
    return neu


def vergleich(a):
    A, B = lade_baseline(a.a), lade_baseline(a.b)
    if A is None:
        sys.exit(tr("Der erste Stand muss eine Baseline sein."))
    if B is None:
        ci = finde_ci(A["fm"]["teilenummer"])
        B = {"titel": tr("aktueller Stand"), "fm": {"teilenummer": A["fm"]["teilenummer"], "git_commit": "HEAD"},
             "pos": positionen(ci, set(A["fm"].get("mit") or []), set(A["fm"].get("ohne") or []))}
    pa, pb = ({re.sub(r"[A-Z]{2,4}-(?:DS|CI)-\d{4}", lambda m: heutige(m.group()), k): p for k, p in s["pos"].items()} for s in (A, B))
    pb = zuordnen(pa, pb)
    neu = [pb[k] for k in pb if k not in pa]
    weg = [pa[k] for k in pa if k not in pb]
    anders = []
    for k in pa.keys() & pb.keys():
        x, y = pa[k], pb[k]
        d = [("%s: %s → %s" % (lab, x[f] if x[f] not in (None, "") else "–", y[f] if y[f] not in (None, "") else "–"))
             for f, lab in (("teilenummer", tr("Teilenummer")), ("rev_verbaut", tr("Revision")), ("menge", tr("Menge")), ("rev_teil", tr("Rev. Teil")), ("status", tr("Status")), ("lage", tr("Lage"))) if f in x and f in y and x[f] != y[f]]
        if d:
            anders.append((y, d))
    zeilen = [tr("# Vergleich %s zu %s") % (A["titel"], B["titel"]), "", tr("Erzeugt am %s mit plm_baseline.py.") % datetime.date.today().isoformat(), ""]
    # Darstellung wie ein Coordination Memo: grün neu, gelb geändert, rot entfallen, ohne Farbe unverändert
    farbe = {"neu": ("#c6efce", "#006100"), "geändert": ("#ffeb9c", "#7f6000"), "entfallen": ("#ffc7ce", "#9c0006"), "gleich": ("transparent", "inherit")}
    tag = lambda s: '<span style="background:%s;color:%s;padding:1px 8px;border-radius:3px;font-weight:600">%s</span>' % (farbe[s][0], farbe[s][1], tr(s))
    reihen = []  # (status, teil, A, B, änderung)
    geaendert = {id(p): d for p, d in anders}
    for k in sorted(pa.keys() | pb.keys()):
        x, y = pa.get(k), pb.get(k)
        st = "neu" if x is None else "entfallen" if y is None else ("geändert" if id(y) in geaendert else "gleich")
        p = y or x
        mr = lambda q: "" if q is None else "%s %s, %s" % (fmt(q["menge"]), anzeige(q["einheit"]), q["rev_verbaut"] or "–")
        reihen.append((st, p, mr(x), mr(y), "; ".join(geaendert.get(id(y), [])) if y is not None else ""))
    reihen.sort(key=lambda r: (["neu", "geändert", "entfallen", "gleich"].index(r[0]), r[1]["teilenummer"]))
    zeilen += [tr("| Status | Teilenummer | Benennung | A: Menge, Rev. | B: Menge, Rev. | Änderung |"), "|---|---|---|---|---|---|"]
    zeilen += ["| %s | %s | [[%s]] | %s | %s | %s |" % (tag(s), p["teilenummer"], p["name"], ma or "–", mb or "–", d) for s, p, ma, mb, d in reihen]
    zeilen += ["", tr("Neu %d · geändert %d · entfallen %d · unverändert %d") % (len(neu), len(anders), len(weg), sum(1 for r in reihen if r[0] == "gleich")), ""]
    try:  # dieselbe Tabelle als Excel-Blatt, wie die CMs
        import openpyxl
        from openpyxl.styles import PatternFill, Font
        wb = openpyxl.Workbook(); ws = wb.active; ws.title = tr("Vergleich")
        ws.append([tr("Status"), tr("Teilenummer"), tr("Benennung"), "A: " + A["titel"], "B: " + B["titel"], tr("Änderung")])
        for c in ws[1]:
            c.font = Font(bold=True)
        for s, p, ma, mb, d in reihen:
            ws.append([tr(s), p["teilenummer"], p["name"], ma, mb, d])
            if s != "gleich":
                for c in ws[ws.max_row]:
                    c.fill = PatternFill("solid", fgColor=farbe[s][0][1:]); c.font = Font(color=farbe[s][1][1:])
        for col, w in zip("ABCDEF", (11, 14, 26, 26, 26, 50)):
            ws.column_dimensions[col].width = w
        xlsx = os.path.join(ziel, re.sub(r'[\\/:*?"<>|#^\[\]]', "-", tr("Vergleich %s zu %s") % (A["titel"], B["titel"])) + ".xlsx")
        try:
            wb.save(xlsx)
        except PermissionError:
            sys.exit(plm_lo.geoeffnet(xlsx))
        zeilen += [tr("Als Excel: [[%s]]") % os.path.basename(xlsx), ""]
        print("Excel:", xlsx)
    except ImportError:
        pass
    eigen = plm_lo.kuerzel(A["fm"]["teilenummer"])

    def commits(s):  # Kürzel -> Commit, das eigene Projekt zuerst
        w = dict(str(x).split(" ", 1) for x in s["fm"].get("git_weitere") or [])
        return {eigen: s["fm"].get("git_commit"), **(w or {kz: "HEAD" for kz in fremde(A["fm"]["teilenummer"], s["pos"]) if s["fm"].get("git_commit") == "HEAD"})}

    for kz, ca in commits(A).items():
        gd, cb = git_dir(kz)[0], commits(B).get(kz)
        if not (gd and ca and cb):
            continue
        c, out, _ = git(gd, None, "diff", "--name-status", ca, cb)
        dateien = out.splitlines() if c == 0 else []
        zeilen += [tr("## Dateien in Git (%s → %s)") % (ca, cb) + ("" if kz == eigen else ", " + projektname(kz)), ""] + (["- `%s`" % l.replace("\t", "` `") for l in dateien] or [tr("Keine Änderungen.")]) + [""]
    pfad = os.path.join(ziel, re.sub(r'[\\/:*?"<>|#^\[\]]', "-", tr("Vergleich %s zu %s") % (A["titel"], B["titel"])) + ".md")
    with open(pfad, "w", encoding="utf-8", newline="") as fh:
        fh.write("---\ntags: [plm-baseline-vergleich]\n---\n\n" + "\n".join(zeilen))
    print("Vergleich:", pfad)
    print("Ergebnis:", tr("Neu %d, entfallen %d, geändert %d") % (len(neu), len(weg), len(anders)))


ap = argparse.ArgumentParser()
sub = ap.add_subparsers(dest="cmd", required=True)
e = sub.add_parser("einfrieren"); e.add_argument("ci"); e.add_argument("--name", required=True)
e.add_argument("--mit", default=""); e.add_argument("--ohne", default=""); e.add_argument("--ohne-push", action="store_true")
v = sub.add_parser("vergleich"); v.add_argument("a"); v.add_argument("b")
a = ap.parse_args()
einfrieren(a) if a.cmd == "einfrieren" else vergleich(a)
