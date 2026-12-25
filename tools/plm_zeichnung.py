"""PLM-24: Explosionszeichnung nach DIN aus der 3D-Ansicht des Blendwerks.

  python plm_zeichnung.py <auftrag.json> [--html]

auftrag.json (schreibt der Navigator): {"ci": "KI-CI-0001", "format": "A4"|"A3", "explosion": true, "bild": "<png>",
 "breite": px, "hoehe": px, "anker": [{"name", "nummer", "x", "y"}]}   x/y = Punkt auf dem Teil, 0..1 im Bild
Positionsnummern (DIN EN ISO 6433) kommen aus plm_stueckliste.py, passen also immer zur Stückliste. Die Stückliste steht
über dem Schriftfeld, von unten nach oben; passt sie nicht aufs Blatt, folgt sie auf weiteren Blättern.
Ziel: Projekte/PLM/Zeichnungen.
"""
import base64, datetime, json, os, subprocess, sys, tempfile
from plm_sprache import tr, KOMMA, anzeige
import plm_blatt as pb
import plm_lo
from plm_name import dateiname

HERE = os.path.dirname(os.path.abspath(__file__))
if len(sys.argv) < 2:
    sys.exit(__doc__)
job = json.load(open(sys.argv[1], encoding="utf-8"))
with tempfile.TemporaryDirectory() as td:
    sj = os.path.join(td, "s.json")
    r = subprocess.run([sys.executable, os.path.join(HERE, "plm_stueckliste.py"), job["ci"], "--json", sj], capture_output=True, text=True,
                       encoding="utf-8", env=dict(os.environ, PYTHONIOENCODING="utf-8"))
    if not os.path.exists(sj):
        sys.exit(tr("Stückliste nicht lesbar: ") + (r.stderr or r.stdout)[-300:])
    sl = json.load(open(sj, encoding="utf-8"))
ci, zeilen = sl["ci"], sl["zeilen"]
fmt = job.get("format", "A4")
x0, y0, bb, hh = pb.rahmen(fmt)
zahl = lambda v: tr("offen") if v is None else ("%g" % v).replace(".", KOMMA)

# Positionen der Stückliste den Teilen im Bild zuordnen (gleiches Teil mehrfach: der Reihe nach)
frei = list(zeilen)
marken = []
for a in job["anker"]:
    z = next((z for z in frei if z["nummer"] == a["nummer"] and z["name"] == a["name"]), None)
    if z:
        frei.remove(z)
    elif any(y["nummer"] == a["nummer"] and y["name"] == a["name"] for y in zeilen):
        continue  # weitere Einbaustelle derselben Position: eine Positionsnummer genügt
    marken.append(dict(a, pos=z["pos"] if z else "–", offen=z is None))
gezeigt = {m["pos"] for m in marken}

SP = [(tr("Pos."), 11, "m"), (tr("Menge"), 15, "r"), (tr("Einheit"), 15, "l"), (tr("Benennung"), 46, "l"), (tr("Sachnummer"), 28, "l"), (tr("Änd."), 13, "l"), (tr("Werkstoff"), 25, "l"), (tr("Bemerkung"), 27, "l")]
daten = []
for z in zeilen:
    unter = any(y["pos"].startswith(z["pos"] + ".") for y in zeilen)
    st = str(z["status"]).strip()
    bem = [anzeige(st)] if st.lower() not in ("", "aktiv") else []
    if z["pos"] not in gezeigt and not unter:
        bem.append(tr("nicht dargestellt"))
    daten.append([z["pos"], zahl(z["gesamt"]), anzeige(z["einheit"]), z["name"], z["nummer"], z["revision"], z["material"], ", ".join(bem)])

fuss = y0 + hh - pb.FELD_H
tab, th, n = pb.tabelle(x0 + bb - 180, fuss, SP, daten, hh * 0.4, kopf_unten=True) if daten else ("", 0, 0)
extra = []
if n < len(daten):  # zu lang für die Zeichnung: eigene Blätter, dort von oben nach unten
    tab, th, rest = "", 0, daten
    while rest:
        s, _, k = pb.tabelle(x0 + bb - 180, y0 + 6, SP, rest, fuss - y0 - 10)
        extra.append(s); rest = rest[max(k, 1):]

# Bildfläche: A4 über der Tabelle, A3 links neben Schriftfeld und Tabelle ist zu schmal, daher ebenfalls darüber
oben, unten = y0 + 8, fuss - th - 6
links, rechts = x0 + 8, x0 + bb - 8
KREIS, TXT = 5.0, 2.5
textb = max([max(pb.breite(m["nummer"], TXT, True), pb.breite(m["name"], TXT)) for m in marken] or [0])
textb = min(textb, 52)
spalte = 2 * KREIS + 2 + textb
zwei = len(marken) > 8 or (fmt == "A3" and len(marken) > 3)
frei_b = rechts - links - spalte * (2 if zwei else 1) - 12 * (2 if zwei else 1)
m_ = min(frei_b / job["breite"], (unten - oben) / job["hoehe"])
# Andere Anordnung: Hinweise in je einer Reihe über und unter dem Bild. Lohnt sich bei langen Namen und breiten Bildern
reihe = (len(marken) + 1) // 2
platz = min(52.0, (rechts - links) / max(1, reihe))
zeil = {id(m): pb.umbruch(m["name"], TXT, platz - 2) for m in marken}
block = 3.6 * (1 + max([len(v) for v in zeil.values()] or [1]) + any(m["offen"] for m in marken)) + 1  # Höhe des Textes
rand = block + 2 * KREIS + 8
m_r = min((rechts - links) / job["breite"], (unten - oben - 2 * rand) / job["hoehe"]) if len(marken) > 1 and platz >= 26 else 0
reihen = m_r > 1.25 * m_
m_ = m_r if reihen else m_
bw, bh = job["breite"] * m_, job["hoehe"] * m_
bx = (links + rechts - bw) / 2 if reihen else links + (spalte + 12 if zwei else 0) + (frei_b - bw) / 2
by = oben + (unten - oben - bh) / 2
svg = ['<image x="%.2f" y="%.2f" width="%.2f" height="%.2f" href="data:image/png;base64,%s"/>' % (
    bx, by, bw, bh, base64.b64encode(open(job["bild"], "rb").read()).decode())]

for m in marken:
    m["ax"], m["ay"] = bx + m["x"] * bw, by + m["y"] * bh
if reihen:
    nach_y = sorted(marken, key=lambda m: m["ay"]); seiten = [("o", nach_y[:len(marken) // 2]), ("u", nach_y[len(marken) // 2:])]
elif zwei:  # linke und rechte Spalte gleich voll
    nach_x = sorted(marken, key=lambda m: m["ax"]); h = len(nach_x) // 2
    seiten = [("l", nach_x[:h]), ("r", nach_x[h:])]
else:
    seiten = [("r", marken)]


def kreuzt(a, b):
    f = lambda p, q, r: (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    p1, p2, p3, p4 = (a["ax"], a["ay"]), (a["kx"], a["ky"]), (b["ax"], b["ay"]), (b["kx"], b["ky"])
    return f(p1, p2, p3) * f(p1, p2, p4) < 0 and f(p3, p4, p1) * f(p3, p4, p2) < 0


def verteilen(werte, von, bis, abst):
    """Eng beieinander liegende Hinweise auseinanderrücken, in der Fläche halten."""
    p = [min(max(w, von), bis) for w in werte]
    for i in range(1, len(p)):
        p[i] = max(p[i], p[i - 1] + abst)
    if p[-1] > bis:
        p[-1] = bis
        for i in range(len(p) - 2, -1, -1):
            p[i] = min(p[i], p[i + 1] - abst)
    return p


for seite, liste in seiten:
    if not liste:
        continue
    quer = "kx" if reihen else "ky"  # längs dieser Richtung liegen die Hinweise nebeneinander
    liste.sort(key=lambda m: m["ax" if reihen else "ay"])
    if reihen:
        for m, kx in zip(liste, verteilen([m["ax"] for m in liste], links + platz / 2, rechts - platz / 2, platz)):
            m["kx"], m["ky"] = kx, oben + block + KREIS if seite == "o" else unten - block - KREIS
    else:
        for m, ky in zip(liste, verteilen([m["ay"] for m in liste], oben + KREIS, unten - KREIS, min(16.0, (unten - oben - 2 * KREIS) / max(1, len(liste) - 1)))):
            m["kx"], m["ky"] = rechts - textb - 2 - KREIS if seite == "r" else links + textb + 2 + KREIS, ky
    for _ in range(50):  # Hinweislinien dürfen sich nicht kreuzen
        paar = next(((a, b) for i, a in enumerate(liste) for b in liste[i + 1:] if kreuzt(a, b)), None)
        if not paar:
            break
        paar[0][quer], paar[1][quer] = paar[1][quer], paar[0][quer]
    for m in liste:
        dx, dy = m["ax"] - m["kx"], m["ay"] - m["ky"]
        l = (dx * dx + dy * dy) ** 0.5 or 1
        ex, ey = m["kx"] + dx / l * KREIS, m["ky"] + dy / l * KREIS
        svg.append('<line x1="%.2f" y1="%.2f" x2="%.2f" y2="%.2f" stroke="#fff" stroke-width="0.9"/>' % (ex, ey, m["ax"], m["ay"]))
        svg.append(pb.linie(ex, ey, m["ax"], m["ay"], 0.25))
        svg.append('<circle cx="%.2f" cy="%.2f" r="0.7" stroke="#fff" stroke-width="0.25"/>' % (m["ax"], m["ay"]))
        svg.append('<circle cx="%.2f" cy="%.2f" r="%s" fill="#fff" stroke="#000" stroke-width="0.25"/>' % (m["kx"], m["ky"], KREIS))
        svg.append(pb.text(m["kx"], m["ky"] + 2.5, m["pos"], 5, "middle", max_b=2 * KREIS - 2.4))
        if reihen:  # Text über bzw. unter dem Kreis
            z = [m["nummer"]] + zeil[id(m)] + ([tr("Zuordnung offen")] if m["offen"] else [])
            ty = m["ky"] - KREIS - 2 - 3.6 * (len(z) - 1) if seite == "o" else m["ky"] + KREIS + 4
            svg += [pb.text(m["kx"], ty + 3.6 * i, t, TXT, "middle", i == 0, max_b=platz - 1) for i, t in enumerate(z)]
            continue
        tx, an = (m["kx"] + KREIS + 2, "start") if seite == "r" else (m["kx"] - KREIS - 2, "end")
        svg.append(pb.text(tx, m["ky"] - 0.7, m["nummer"], TXT, an, True, max_b=textb))
        svg.append(pb.text(tx, m["ky"] + 3.4, m["name"], TXT, an, max_b=textb))
        if m["offen"]:
            svg.append(pb.text(tx, m["ky"] + 7, tr("Zuordnung offen"), 1.8, an))

art = tr("Explosionszeichnung") if job.get("explosion") else tr("Zusammenbauzeichnung")
heute = datetime.date.today().isoformat()
doc = pb.dokument("%s %s" % (art, ci["_name"]), fmt, ["".join(svg) + tab] + extra, {
    "titel": ci["_name"], "zusatz": pb.cfg.get("projekte", {}).get(plm_lo.kuerzel(ci.get("teilenummer")), {}).get("name", ""), "nummer": ci.get("teilenummer", ""),
    "revision": ci.get("revision", ""), "art": art, "status": anzeige(ci.get("status", "")), "datum": heute})
ziel = os.path.join(pb.cfg["vault"], pb.cfg["note_dir"], "Zeichnungen")
os.makedirs(ziel, exist_ok=True)
pb.pdf(doc, os.path.join(ziel, dateiname("%s_%s_%s_%s.pdf" % (ci.get("teilenummer", ci["_name"]), ci.get("revision", ""), art, heute))), "--html" in sys.argv)
