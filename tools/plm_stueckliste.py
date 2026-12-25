"""PLM-11: Stückliste zum Drucken. Löst eine Baugruppe (CI) über ihre Verknüpfungen (LO) mehrstufig auf
und schreibt PDF (Blatt nach DIN über plm_blatt.py) und CSV (Semikolon, für Excel) nach Projekte/PLM/Stücklisten.

  python plm_stueckliste.py Kiste            Name oder Teilenummer der Baugruppe
  python plm_stueckliste.py KI-CI-0001 --nur-csv

LOs mit status "offen" gehören nicht in die Stückliste, sie stehen getrennt unter „Offene Zuordnungen“.
Liest nur, ändert keine Notiz. Alte Ausgaben bleiben liegen, der Dateiname trägt Revision und Datum.
"""
import csv, datetime, json, os, re, sys
from plm_sprache import tr, KOMMA, anzeige
import yaml
import plm_lo
from plm_name import dateiname

HERE = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))
root = os.path.join(cfg["vault"], cfg["note_dir"])
ziel = os.path.join(root, "Stücklisten")


def lese(path):
    t = open(path, encoding="utf-8").read()
    m = re.match(r"---\r?\n(.*?)\r?\n---", t, re.S)
    try:
        fm = yaml.safe_load(m.group(1)) if m else {}
    except yaml.YAMLError:
        fm = {}
    return fm or {}


def link(v):
    m = re.search(r"\[\[([^\]|#]+)", str(v or ""))
    return m.group(1).strip() if m else None


notes, los = {}, []
for dp, _, fs in os.walk(root):
    for f in fs:
        if f.endswith(".md") and "Backlog" not in dp and "Baselines" not in dp and "Stücklisten" not in dp:
            fm = lese(os.path.join(dp, f))
            tags = fm.get("tags") or []
            tags = tags if isinstance(tags, list) else [tags]
            if "plm-lo" in tags:
                if not plm_lo.entfallen(fm):
                    los.append(fm)
            elif fm.get("teilenummer") and "templates" not in dp and ({"plm-ds", "plm-ci"} & set(map(str, tags))):
                notes[f[:-3]] = dict(fm, _name=f[:-3], _tags=tags)

if len(sys.argv) < 2:
    sys.exit(__doc__)
frage = sys.argv[1]
ci = notes.get(frage) or next((n for n in notes.values() if n.get("teilenummer") == frage), None)
if not ci:
    sys.exit(tr("Baugruppe nicht gefunden: %s") % frage)


def menge(v):
    try:
        return float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        return None


zeilen, offen, summe = [], [], {}
LAENGE = {"mm": 0.001, "cm": 0.01, "m": 1.0}


def kilopreis(material):
    """€ je kg aus plm_config.json 'materialpreise', passend zum Anfang des Materialnamens (wie die Dichten)."""
    m = str(material or "").upper()
    return next((menge(v) for k, v in sorted(cfg.get("materialpreise", {}).items(), key=lambda kv: -len(kv[0])) if m.startswith(k.upper())), None)


def preis(n, ges, einheit):
    """Preis der Position: preis gilt je preis_je (Standard: Stück bzw. die Einheit der Verknüpfung); mm/cm/m werden umgerechnet."""
    p, je = menge(n.get("preis")), str(n.get("preis_je") or einheit)
    if p is None and ges is not None and einheit == "Stück":  # Druckteil: Materialpreis aus dem Gewicht
        g, kg = menge(n.get("masse_g")), kilopreis(n.get("material"))
        return None if g is None or kg is None else g * ges / 1000 * kg
    if p is None or ges is None:
        return None
    if je == einheit:
        return p * ges
    if je in LAENGE and einheit in LAENGE:
        return p * ges * LAENGE[einheit] / LAENGE[je]
    return None


def zusammenfassen(kinder):
    """PLM-31: Mehrere Einbaustellen desselben Teils (je ein LO) sind in der Stückliste eine Position mit der Summe."""
    aus = {}
    for lo in kinder:
        k = (link(lo.get("ds")), lo.get("einheit") or "Stück", str(lo.get("revision") or ""), str(lo.get("status") or "").strip().lower())
        if k[1] != "Stück" or k not in aus:  # Meterware bleibt getrennt, jedes Stück hat seine eigene Länge
            aus[k if k[1] == "Stück" else k + (len(aus),)] = dict(lo); continue
        z = aus[k]; a, b = menge(z.get("menge")), menge(lo.get("menge"))
        z["menge"] = None if a is None or b is None else a + b
        h = [str(x.get("hinweis") or "").strip() for x in (z, lo)]
        z["hinweis"] = h[0] if h[1] in h[0] else "; ".join(x for x in h if x)
    return list(aus.values())


def aufloesen(name, faktor, prefix, ebene, pfad, im_kauf=False):
    kinder = zusammenfassen([lo for lo in los if link(lo.get("ci")) == name])
    kinder.sort(key=lambda lo: (notes.get(link(lo.get("ds")), {}).get("teilenummer", "~"), link(lo.get("ds")) or ""))
    pos = 0
    for lo in kinder:
        ds = link(lo.get("ds")); n = notes.get(ds, {"_name": ds or "?"})
        if str(lo.get("status", "")).strip().lower() == "offen":
            offen.append({"ci": name, "teil": ds, "nummer": n.get("teilenummer", ""), "hinweis": lo.get("hinweis", "")}); continue
        pos += 1
        p = "%s%d" % (prefix, pos)
        m = menge(lo.get("menge"))
        ges = None if m is None or faktor is None else m * faktor
        zeilen.append({"pos": p, "ebene": ebene, "menge": m, "gesamt": ges, "einheit": lo.get("einheit") or "Stück",
                       "nummer": n.get("teilenummer", ""), "name": n["_name"], "art": n.get("art", ""),
                       "material": n.get("material") or n.get("hersteller") or "", "revision": lo.get("revision") or n.get("revision", ""), "gerechnet": menge(n.get("preis")) is None,
                       "status": lo.get("status") or "", "hinweis": lo.get("hinweis") or "",
                       "masse": None if menge(n.get("masse_g")) is None or ges is None or (lo.get("einheit") or "Stück") != "Stück" else menge(n.get("masse_g")) * ges,
                       "preis": None if im_kauf else preis(n, ges, lo.get("einheit") or "Stück"),
                       "kauf": str(n.get("art") or "") == "Kaufteil", "im_kauf": im_kauf})  # Kaufteil mit Unterteilen: wird als Ganzes gekauft und gezählt
        if ds in pfad:
            zeilen[-1]["hinweis"] = tr("Zyklus, nicht weiter aufgelöst"); continue
        kauf, unter = zeilen[-1]["kauf"], any(link(x.get("ci")) == ds for x in los)
        if unter:  # Unterbaugruppe
            aufloesen(ds, ges, p + ".", ebene + 1, pfad | {ds}, im_kauf or kauf)
        if not im_kauf and (kauf or not unter):
            k = (n.get("teilenummer", ""), n["_name"], lo.get("einheit") or "Stück")
            if k not in summe:
                summe[k] = 0.0
            summe[k] = None if summe[k] is None or ges is None else summe[k] + ges


aufloesen(ci["_name"], 1.0, "", 1, {ci["_name"]})
fmt = lambda v: "" if v is None else (("%g" % v).replace(".", KOMMA))
heute = datetime.date.today()
basis = dateiname("%s_%s_%s" % (ci.get("teilenummer", ci["_name"]), ci.get("revision", ""), heute.isoformat()))
os.makedirs(ziel, exist_ok=True)

if "--json" in sys.argv:  # für plm_zeichnung.py: nur die aufgelösten Positionen
    json.dump({"ci": {k: str(v) for k, v in ci.items()}, "zeilen": zeilen, "offen": offen}, open(sys.argv[sys.argv.index("--json") + 1], "w", encoding="utf-8"), ensure_ascii=False)
    sys.exit(0)
# CSV für Excel: UTF-8 mit BOM, Semikolon, Dezimalkomma
csv_pfad = os.path.join(ziel, basis + ".csv")
try:
    fh = open(csv_pfad, "w", encoding="utf-8-sig", newline="")
except PermissionError:
    sys.exit(plm_lo.geoeffnet(csv_pfad))
with fh:
    w = csv.writer(fh, delimiter=";")
    w.writerow([tr("Pos"), tr("Ebene"), tr("Menge"), tr("Gesamtmenge"), tr("Einheit"), tr("Teilenummer"), tr("Benennung"), tr("Art"), tr("Material/Hersteller"), tr("Revision"), tr("Status"), tr("Gewicht g"), tr("Preis EUR"), tr("Hinweis")])
    for z in zeilen:
        w.writerow([z["pos"], z["ebene"], fmt(z["menge"]), fmt(z["gesamt"]), anzeige(z["einheit"]), z["nummer"], z["name"], anzeige(z["art"]), z["material"], z["revision"], anzeige(z["status"]), fmt(z["masse"]), fmt(z["preis"]), z["hinweis"]])
print("CSV:", csv_pfad)
if "--nur-csv" in sys.argv:
    sys.exit(0)

import plm_blatt as pb

teile = [z for z in zeilen if not z["im_kauf"] and (z["kauf"] or not any(y["pos"].startswith(z["pos"] + ".") for y in zeilen))]  # nur Teile, keine Unterbaugruppen doppelt
gm = [z["masse"] for z in teile if z["masse"] is not None]; pr = [z["preis"] for z in teile if z["preis"] is not None]
geld = lambda v: "" if v is None else ("%.2f" % v).replace(".", KOMMA)


def bemerkung(z):
    st = str(z["status"]).strip()
    return ". ".join(x for x in ((anzeige(st) if st.lower() not in ("", "aktiv") else ""), str(z["hinweis"]).strip()) if x)


SPALTEN = [(tr("Pos."), 10, "m"), (tr("Menge"), 14, "r"), (tr("Einheit"), 14, "l"), (tr("Benennung"), 35, "l"), (tr("Sachnummer"), 24, "l"), (tr("Änd."), 13, "l"),
           (tr("Werkstoff"), 22, "l"), (tr("Gew. g"), 13, "r"), (tr("Preis €"), 13, "r"), (tr("Bemerkung"), 22, "l")]
x0, y0, bb, hh = pb.rahmen("A4")
unten = y0 + hh - pb.FELD_H - 4
daten = [[z["pos"], fmt(z["gesamt"]) or tr("offen"), anzeige(z["einheit"]), z["name"], z["nummer"], z["revision"], z["material"], fmt(z["masse"]) or "–", geld(z["preis"]) or "–", ""] for z in zeilen]
# Lange Hinweise sprengen die schmale Spalte: dort steht nur ein Verweis, der Text folgt unter der Tabelle
notizen = []
for d, z in zip(daten, zeilen):
    b = bemerkung(z)
    if b and len(pb.umbruch(b, 2.5, 20)) > 2:
        notizen.append(tr("Pos. %s: %s") % (z["pos"], b)); d[9] = tr("siehe unten")
    else:
        d[9] = b
seiten, svg, y, rest = [], "", y0 + 6, list(daten)


def neue_seite():
    global svg, y
    seiten.append(svg); svg = ""; y = y0 + 6


while True:
    s, h, n = pb.tabelle(x0, y, SPALTEN, rest, unten - y)
    svg += s; y += h; rest = rest[n:]
    if not rest or not n:
        break
    neue_seite()


def absatz(titel, texte):
    """Überschrift mit Textzeilen unter der Tabelle, bei Bedarf auf dem nächsten Blatt weiter."""
    global svg, y
    if not texte:
        return
    if y + 16 > unten:
        neue_seite()
    y += 9; svg += pb.text(x0 + 7, y, titel, 2.5, fett=True); y += 1.5
    for t in texte:
        for z in pb.umbruch(t, 2.5, bb - 14):
            if y + 4.4 > unten:
                neue_seite()
            y += 4.4; svg += pb.text(x0 + 7, y, z, 2.5)


gerechnet = [z["preis"] for z in teile if z["preis"] is not None and z["gerechnet"]]
absatz(tr("Summen"), [tr("Gewicht gesamt %s g als Vollkörper (%d von %d Positionen bekannt)") % (fmt(round(sum(gm), 1)) if gm else "–", len(gm), len(teile)),
                  tr("Preis gesamt %s € (%d von %d Positionen bekannt)") % (geld(sum(pr)) if pr else "–", len(pr), len(teile))]
       + ([tr("Darin %s € Material der Druckteile, gerechnet aus dem Gewicht als Vollkörper und dem Preis je kg") % geld(sum(gerechnet))] if gerechnet else []))
absatz(tr("Bemerkungen"), notizen)
mehrfach = [k for k in summe if sum(1 for z in teile if z["name"] == k[1] and z["einheit"] == k[2]) > 1]  # nur Teile, die auf mehreren Positionen stehen
absatz(tr("Summe je Teil"), ["%s %s: %s %s" % (k[0], k[1], fmt(summe[k]) or tr("Menge offen"), anzeige(k[2])) for k in sorted(mehrfach)])
absatz(tr("Offene Zuordnungen (nicht in der Stückliste)"), ["%s %s: %s" % (o["nummer"], o["teil"], o["hinweis"]) for o in offen])
seiten.append(svg)
doc = pb.dokument(tr("Stückliste %s") % ci["_name"], "A4", seiten, {
    "titel": ci["_name"], "zusatz": cfg.get("projekte", {}).get(plm_lo.kuerzel(ci.get("teilenummer")), {}).get("name", ""), "nummer": ci.get("teilenummer", ""),
    "revision": ci.get("revision", ""), "art": tr("Stückliste"), "status": anzeige(ci.get("status", "")), "datum": heute.isoformat()})
pb.pdf(doc, os.path.join(ziel, basis + ".pdf"), "--html" in sys.argv)
