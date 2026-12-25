"""PLM-31: Verknüpfungen (LO) mit Nummer und Einbaulage.

Felder der LO-Notiz: lo_nummer (KI-LO-0001), lage_x/y/z in mm und dreh_x/y/z in Grad (wie im Blender-Reiter Element,
Drehung XYZ), objekt = Name in Blender. Ohne Lage sitzt das Teil dort, wo sein Modell in Blender steht.
name = eigener Name der Einbaustelle (PLM-52), z. B. „Scheibe links“. Ohne ihn heißt sie wie das Objekt in Blender.
LOs mit status "entfallen" zählen nirgends mehr mit. Der Abgleich setzt ihn, wenn die Kopie in Blender gelöscht wurde, und merkt sich
den alten Stand in status_vorher. Ohne status_vorher ist die Einbaustelle mit Absicht entfernt: Das Objekt darf in Blender bleiben.
"""
import datetime, json, math, os, re, time
from plm_sprache import tr, KOMMA
import yaml

LAGE, DREH = ("lage_x", "lage_y", "lage_z"), ("dreh_x", "dreh_y", "dreh_z")
WUNSCH = ("wunsch_x", "wunsch_y", "wunsch_z", "wunsch_dreh_x", "wunsch_dreh_y", "wunsch_dreh_z")  # PLM-34: wartet in Blender auf „Übernehmen“


# --- Dateien ---
def lies_json(pfad):
    """Inhalt einer JSON-Datei als {}. Leer, wenn sie fehlt oder unlesbar ist."""
    try:
        with open(pfad, encoding="utf-8-sig") as fh:
            aus = json.load(fh)
        return aus if isinstance(aus, dict) else {}
    except (OSError, ValueError):
        return {}


def schreibe_json(pfad, daten, einzug=2):
    """Erst daneben schreiben, dann tauschen: Ein Abbruch hinterlässt nie eine halbe Datei. Liest gerade jemand mit, kurz warten."""
    neu = "%s.%d.neu" % (pfad, os.getpid())
    with open(neu, "w", encoding="utf-8") as fh:
        json.dump(daten, fh, ensure_ascii=False, indent=einzug)
    for versuch in range(20):
        try:
            os.replace(neu, pfad); return
        except PermissionError:
            if versuch == 19:
                os.remove(neu); raise
            time.sleep(0.1)


def yaml_wert(v):
    """Text als Wert fürs Frontmatter. In Anführungszeichen nur, wenn YAML ihn sonst anders lesen würde (Doppelpunkt, #, „no“, 1.0)."""
    v = re.sub(r"\s+", " ", str(v)).strip()
    try:
        float(v); gleich = False
    except ValueError:
        try:
            gleich = yaml.safe_load("k: " + v) == {"k": v}
        except yaml.YAMLError:
            gleich = False
    return v if gleich else json.dumps(v, ensure_ascii=False)


def geoeffnet(pfad):
    """Meldung, wenn sich eine Datei nicht schreiben lässt, weil zum Beispiel Excel sie offen hat."""
    return tr("%s ist gerade in einem anderen Programm geöffnet. Bitte dort schließen und noch einmal versuchen.") % os.path.basename(pfad)


def blend_name(feld):
    """Dateiname aus dem Feld blender: „Kiste.blend, Objekt Griff“. Auch Dateinamen dürfen ein Komma enthalten."""
    m = re.match(r"\s*(.+?\.blend)\s*(?:,|$)", str(feld or ""), re.I)
    return os.path.basename(m.group(1).replace("\\", "/")) if m else ""


def kuerzel(nummer):
    """Projektkürzel einer Teilenummer: 'KI-DS-0001' gehört zu 'KI', das Kürzel hat 2 bis 4 Buchstaben."""
    return str(nummer or "").split("-", 1)[0]


# --- Umgezogene Teile (PLM-56): plm_config.json "umgezogen" = {frühere Nummer: heutige Nummer} ---
def nummern_von(cfg, nr):
    """Alle Nummern, unter denen ein Teil in Blender-Dateien, Ständen und im Git stehen kann, die heutige zuerst."""
    return [nr] + [a for a, n in cfg.get("umgezogen", {}).items() if n == nr]


def heimat(cfg, pfad):
    """Kürzel des Projekts, in dessen Ordner die Datei liegt. Nach einem Umzug muss das nicht das Projekt der Nummer sein."""
    p = os.path.normcase(os.path.abspath(pfad)) if pfad else ""
    return next((k for k, pr in cfg.get("projekte", {}).items() if p and pr.get("ordner") and p.startswith(os.path.normcase(os.path.abspath(pr["ordner"])) + os.sep)), "")


NUMMER = r"""^teilenummer:[ \t]*["']?([^\s"'#]+)"""  # Zeile im Frontmatter, bleibt ohne Eintrag in der Zeile


def vergeben(root, cfg):
    """Alle Teilenummern im PLM-Ordner, auch in Vorlagen und Verknüpfungen nicht doppelt. Die früheren umgezogener Teile bleiben belegt."""
    nums = set(cfg.get("umgezogen", {}))
    for dp, _, fs in os.walk(root):
        for f in fs:
            if f.endswith(".md"):
                with open(os.path.join(dp, f), encoding="utf-8", errors="replace") as fh:
                    nums.update(re.findall(NUMMER, fh.read().split("\n---", 1)[0], re.M))
    return nums


def naechste_nummer(belegt, projekt, art):
    pat = re.compile(r"^%s-%s-(\d{4})$" % (re.escape(projekt), re.escape(art)))
    return "%s-%s-%04d" % (projekt, art, max([int(m.group(1)) for n in belegt for m in [pat.match(n)] if m] or [0]) + 1)


def zahl(v):
    try:
        z = float(str(v).replace(",", "."))
        return z if math.isfinite(z) else None
    except (TypeError, ValueError):
        return None


def entfallen(lo):
    return str(lo.get("status", "")).strip().lower() == "entfallen"


def hat_lage(lo):
    return any(zahl(lo.get(k)) is not None for k in LAGE + DREH)


def sauber(objekt):
    """Objektname aus Blender lesbar: „Glas_Links.001“ wird „Glas Links“. Wie in src/lo.ts."""
    return re.sub(r"[_\s]+", " ", re.sub(r"\.\d{3,}$", "", str(objekt or ""))).strip()


def stellenname(lo):
    """Name der Einbaustelle: der eigene, sonst der des Objekts in Blender."""
    return str(lo.get("name") or "").strip() or sauber(lo.get("objekt"))


def lagetext(lo):
    if not hat_lage(lo):
        return ""
    f = lambda k: ("%g" % (round(zahl(lo.get(k)) or 0.0, 2) + 0.0)).replace(".", KOMMA)
    t = " / ".join(f(k) for k in LAGE)
    return t + (" ∠ " + " / ".join(f(k) for k in DREH) if any(abs(zahl(lo.get(k)) or 0) >= 0.005 for k in DREH) else "")


# --- Matrizen 4×4 als Listen, Lage in Metern ---
EINS = [[1.0 if i == j else 0.0 for j in range(4)] for i in range(4)]


def mal(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def invers(m):
    """Umkehrung einer starren Bewegung."""
    r = [[m[j][i] for j in range(3)] for i in range(3)]
    return [r[i] + [-sum(r[i][k] * m[k][3] for k in range(3))] for i in range(3)] + [[0.0, 0.0, 0.0, 1.0]]


def matrix(lo):
    """Lage und Drehung eines LO als Matrix (Reihenfolge XYZ wie Blender)."""
    a, b, c = (math.radians(zahl(lo.get(k)) or 0.0) for k in DREH)
    x, y, z = ((zahl(lo.get(k)) or 0.0) / 1000.0 for k in LAGE)
    ca, sa, cb, sb, cc, sc = math.cos(a), math.sin(a), math.cos(b), math.sin(b), math.cos(c), math.sin(c)
    return [[cb * cc, sa * sb * cc - ca * sc, ca * sb * cc + sa * sc, x],
            [cb * sc, sa * sb * sc + ca * cc, ca * sb * sc - sa * cc, y],
            [-sb, sa * cb, ca * cb, z], [0.0, 0.0, 0.0, 1.0]]


def wunsch(lo):
    """In Obsidian geänderte Lage, die in Blender noch nicht übernommen ist, als Felder LAGE und DREH. Sonst None."""
    if all(zahl(lo.get(k)) is None for k in WUNSCH):
        return None
    return {k: zahl(lo.get(w)) or 0.0 for k, w in zip(LAGE + DREH, WUNSCH)}


def gleiche_lage(a, b):
    """Gleich auf 0,01 mm und 0,01 Grad. Verglichen wird die Matrix, denn dieselbe Drehung hat mehrere Schreibweisen."""
    a, b = matrix(a), matrix(b)
    return all(abs(a[i][3] - b[i][3]) < 1.5e-5 and all(abs(a[i][j] - b[i][j]) < 2e-4 for j in range(3)) for i in range(3))


def fast_eins(m):
    return all(abs(m[i][j] - EINS[i][j]) < 1e-6 for i in range(4) for j in range(4))


# --- Notizen ---
def link(v):
    m = re.search(r"\[\[([^\]|#]+)", str(v or ""))
    return m.group(1).strip() if m else None


def kopf(pfad):
    """Eigenschaften einer Notiz, {} ohne oder mit unlesbarem Kopf."""
    with open(pfad, encoding="utf-8-sig", errors="replace") as fh:
        m = re.match(r"---\r?\n(.*?)\r?\n---", fh.read(), re.S)
    try:
        aus = yaml.safe_load(m.group(1)) if m else {}
    except (yaml.YAMLError, ValueError):  # ValueError: unmögliches Datum
        return {}
    return aus if isinstance(aus, dict) else {}


def alle_los(root):
    """Alle LO-Notizen als [{... Felder, _pfad}], nach Dateiname."""
    aus = []
    for dp, ds, fs in os.walk(root):
        ds[:] = [d for d in ds if d not in ("Backlog", "Baselines", "Stücklisten", "Export", "templates", "Zeichnungen", "Vorschau")]
        for f in fs:
            if f.endswith(".md"):
                fm = kopf(os.path.join(dp, f)); tags = fm.get("tags") or []
                if "plm-lo" in (tags if isinstance(tags, list) else [tags]):
                    aus.append(dict(fm, _pfad=os.path.join(dp, f)))
    return sorted(aus, key=lambda l: os.path.basename(l["_pfad"]).lower())


def bekannt(los, nummern):
    """{Teilenummer: Objektnamen aus den LOs}. nummern: Name der Teil-Notiz -> Teilenummer."""
    aus = {}
    for l in los:
        nr = nummern(link(l.get("ds")))
        if nr and l.get("objekt"):
            aus.setdefault(str(nr), []).append(str(l["objekt"]))
    return aus


def naechste(los, projekt):
    pat = re.compile(r"^%s-LO-(\d{4})$" % re.escape(projekt))
    return "%s-LO-%04d" % (projekt, max([int(m.group(1)) for l in los for m in [pat.match(str(l.get("lo_nummer") or ""))] if m] or [0]) + 1)


def setze(lo, werte):
    """Felder in der Notiz und im Datensatz setzen, nichts anderes anfassen. Schreibt nur bei Änderung."""
    with open(lo["_pfad"], encoding="utf-8", newline="") as fh:
        t = fh.read()
    m = re.match(r"---\r?\n(.*?)\r?\n---", t, re.S)
    if not m:
        return False
    fm = m.group(1); nl = "\r\n" if "\r\n" in m.group(0) else "\n"
    for k, v in werte.items():
        zeile = "%s: %s" % (k, json.dumps(v, ensure_ascii=False) if isinstance(v, str) and k not in ("status", "lo_nummer") else v)
        fm = re.sub(r"^%s:[^\r\n]*" % k, lambda _: zeile, fm, count=1, flags=re.M) if re.search(r"^%s:" % k, fm, re.M) else fm + nl + zeile
        lo[k] = v
    neu = t[:m.start(1)] + fm + t[m.end(1):]
    if neu != t:
        with open(lo["_pfad"], "w", encoding="utf-8", newline="") as fh:
            fh.write(neu)
    return neu != t


def loesche(lo, felder):
    """Felder aus der Notiz und dem Datensatz entfernen."""
    with open(lo["_pfad"], encoding="utf-8", newline="") as fh:
        t = fh.read()
    m = re.match(r"---\r?\n(.*?\r?\n)---", t, re.S)
    if not m:
        return False
    fm = re.sub(r"^(?:%s):[^\r\n]*\r?\n" % "|".join(felder), "", m.group(1), flags=re.M)
    for k in felder:
        lo.pop(k, None)
    if fm == m.group(1):
        return False
    with open(lo["_pfad"], "w", encoding="utf-8", newline="") as fh:
        fh.write(t[:m.start(1)] + fm + t[m.end(1):])
    return True


def nummerieren(los, praefix):
    """LOs ohne Nummer nachtragen. praefix(ci-Name) liefert das Projektkürzel oder None."""
    n = 0
    for lo in los:
        p = None if lo.get("lo_nummer") else praefix(link(lo.get("ci")))
        if p:
            setze(lo, {"lo_nummer": naechste(los, p)}); n += 1
    return n


def anlegen(los, ordner, ci, ds, revision, projekt):
    """LO für ein neues Teil in einer Baugruppe anlegen. Objekt und Lage trägt der Abgleich beim Speichern ein."""
    sauber = lambda s: re.sub(r"\s+", " ", re.sub(r'[\\/:*?"<>|#^\[\]]', " ", s)).strip()
    name = "LO %s - %s" % (sauber(ci), sauber(ds)); os.makedirs(ordner, exist_ok=True)
    lo = {"_pfad": os.path.join(ordner, name + ".md")}
    with open(lo["_pfad"], "x", encoding="utf-8", newline="") as fh:
        fh.write(tr("---\ntags: [plm-lo]\nci: \"[[%s]]\"\nds: \"[[%s]]\"\nmenge: 1\neinheit: Stück\nrevision: %s\nstatus: aktiv\nhinweis: \"\"\n---\n\n# %s\n\n[[%s]] enthält [[%s]]. Angelegt am %s beim Vergeben der Teilenummer in Blender.\n")
                 % (ci, ds, json.dumps(str(revision), ensure_ascii=False), name, ci, ds, datetime.date.today().strftime("%d.%m.%Y")))
    lo.update(kopf(lo["_pfad"])); los.append(lo)
    setze(lo, {"lo_nummer": naechste(los, projekt)})
    return lo


def neues(los, vorbild, st, projekt):
    """LO für eine weitere Einbaustelle desselben Teils anlegen."""
    ci, ds = link(vorbild["ci"]), link(vorbild["ds"])
    sauber = lambda s: re.sub(r"\s+", " ", re.sub(r'[\\/:*?"<>|#^\[\]]', " ", s)).strip()
    ordner = os.path.dirname(vorbild["_pfad"]); i = 2
    while os.path.exists(os.path.join(ordner, "LO %s - %s %d.md" % (sauber(ci), sauber(ds), i))):
        i += 1
    name = tr("LO %s - %s %d") % (sauber(ci), sauber(ds), i)
    lo = {"_pfad": os.path.join(ordner, name + ".md")}
    with open(lo["_pfad"], "x", encoding="utf-8", newline="") as fh:
        fh.write(tr("---\ntags: [plm-lo]\nci: \"[[%s]]\"\nds: \"[[%s]]\"\nmenge: 1\neinheit: Stück\nrevision: %s\nstatus: %s\nhinweis: \"\"\n---\n\n# %s\n\n[[%s]] enthält [[%s]] an einer weiteren Stelle. Angelegt am %s beim Speichern in Blender.\n")
                 % (ci, ds, json.dumps(str(vorbild.get("revision") or ""), ensure_ascii=False), str(vorbild.get("status") or "aktiv") if not entfallen(vorbild) else "aktiv",
                    name, ci, ds, datetime.date.today().strftime("%d.%m.%Y")))
    lo.update(kopf(lo["_pfad"])); los.append(lo)
    setze(lo, dict({"lo_nummer": naechste(los, projekt), "objekt": st["objekt"]}, **st["lage"]))
    return lo


def abgleichen(los, ds, stellen, praefix):
    """Einbaustellen aus Blender (je {"objekt", "lage": {Felder}, "fehler"}) auf die LOs des Teils ds verteilen. Liefert Berichtszeilen."""
    bericht = [tr("`%s` trägt die Teilenummer von [[%s]], %s. Kein LO angelegt. Ist es ein neues Teil, in Blender im Reiter Blendwerk die Nummer lösen und neu vergeben.")
               % (s["objekt"], ds, s["fehler"]) for s in stellen if s["fehler"]]
    gesperrt = {s["objekt"] for s in stellen if s["fehler"]}
    stellen = [s for s in stellen if not s["fehler"]]
    eigene = [l for l in los if link(l.get("ds")) == ds and (l.get("einheit") or "Stück") == "Stück" and (not entfallen(l) or l.get("status_vorher"))]
    weg = {str(l["objekt"]) for l in los if link(l.get("ds")) == ds and l.get("objekt") and entfallen(l) and not l.get("status_vorher")}
    if not eigene:
        stellen = [s for s in stellen if s["objekt"] not in weg]
    if not stellen or not eigene:
        if len(stellen) > 1:
            bericht.append(tr("[[%s]] steht %d-mal in Blender, hängt aber in keiner Baugruppe. Bitte einmal über „Teil hinzufügen“ einhängen, die übrigen folgen beim nächsten Speichern.") % (ds, len(stellen)))
        return bericht
    paare, frei_l, frei_s = [], list(eigene), list(stellen)

    def paare_nach(bed):
        for s in list(frei_s):
            l = next((l for l in frei_l if bed(l, s)), None)
            if l:
                paare.append((l, s)); frei_l.remove(l); frei_s.remove(s)

    gleich = lambda l, s: hat_lage(l) and all(abs((zahl(l.get(k)) or 0) - s["lage"][k]) < 0.01 for k in LAGE + DREH)
    benannt = lambda l, s: bool(l.get("name")) and sauber(l["name"]) == sauber(s["objekt"])  # Name aus Obsidian ist in Blender übernommen
    paare_nach(lambda l, s: l.get("objekt") == s["objekt"] and gleich(l, s))
    paare_nach(lambda l, s: benannt(l, s) and gleich(l, s))  # vor dem alten Namen: Den kann jetzt ein anderes Objekt tragen
    paare_nach(lambda l, s: l.get("objekt") == s["objekt"])
    paare_nach(benannt)
    paare_nach(gleich)  # in Blender umbenannt oder in Obsidian von Hand angelegt
    paare_nach(lambda l, s: not l.get("objekt") and not hat_lage(l) and not entfallen(l))
    entfernt = [s for s in frei_s if s["objekt"] in weg]  # mit Absicht entfernt, kein neues LO anlegen
    frei_s = [s for s in frei_s if s["objekt"] not in weg]
    for l, s in paare:
        w = dict({"objekt": s["objekt"]}, **s["lage"]); alt = l.get("objekt")
        if alt and alt != s["objekt"] and l.get("name") and sauber(l["name"]) == sauber(alt) != sauber(s["objekt"]):  # hieß überall gleich, der Name geht mit
            w["name"] = sauber(s["objekt"])
            bericht.append(tr("%s heißt jetzt „%s“, wie in Blender.") % (l.get("lo_nummer") or "", w["name"]))
        if entfallen(l):  # Kopie ist wieder da
            w.update(status=l["status_vorher"], status_vorher="")
            bericht.append(tr("%s ist wieder in Blender, Status zurückgesetzt.") % (l.get("lo_nummer") or ""))
        setze(l, w)
        gewuenscht = wunsch(kopf(l["_pfad"]))  # frisch lesen, in Obsidian kann inzwischen eine neue Lage dazugekommen sein
        if gewuenscht and gleiche_lage(gewuenscht, s["lage"]):
            loesche(l, WUNSCH)
            bericht.append(tr("%s: neue Lage aus Obsidian ist in Blender übernommen.") % (l.get("lo_nummer") or ""))
    aktive = [l for l, _ in paare]
    viele = next((l for l in aktive if (zahl(l.get("menge")) or 1) > 1), None)
    if frei_s and viele:
        m = zahl(viele["menge"])
        if m == len(stellen) - len(entfernt):  # Menge 4 und vier Kopien: aufteilen
            setze(viele, {"menge": 1})
        else:
            bericht.append(tr("[[%s]]: Menge %g im LO, aber %d Einbaustellen in Blender. Nichts geändert, bitte die Menge anpassen.") % (ds, m, len(stellen) - len(entfernt)))
            frei_s = []
    if frei_s:
        cis = {link(l.get("ci")) for l in eigene}
        if len(cis) > 1:
            bericht.append(tr("[[%s]] steckt in mehreren Baugruppen (%s). Neue Einbaustellen bitte über „Teil hinzufügen“ zuordnen: %s")
                           % (ds, ", ".join(sorted(cis)), ", ".join("`%s`" % s["objekt"] for s in frei_s)))
        else:
            vorbild = (aktive or eigene)[0]
            for s in frei_s:
                n = neues(los, vorbild, s, praefix(link(vorbild["ci"])) or "NK")
                bericht.append(tr("%s angelegt: [[%s]], weitere Einbaustelle `%s`.") % (n["lo_nummer"], ds, s["objekt"]))
    for l in frei_l:
        if l.get("objekt") and not entfallen(l) and l["objekt"] not in gesperrt:
            setze(l, {"status_vorher": str(l.get("status") or "aktiv"), "status": "entfallen"})
            bericht.append(tr("%s auf „entfallen“ gesetzt: `%s` gibt es in Blender nicht mehr.") % (l.get("lo_nummer") or os.path.basename(l["_pfad"]), l["objekt"]))
    return bericht
