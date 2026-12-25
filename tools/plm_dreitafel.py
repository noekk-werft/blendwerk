"""PLM-25: Konstruktionszeichnung als Dreitafelprojektion mit Außenmaßen, aus der 3D-Ansicht des Blendwerks.

  python plm_dreitafel.py <auftrag.json> [--html]

auftrag.json (schreibt der Navigator, src/threeview.ts): format, massstab, faktor, masse [breite, tiefe, höhe] in mm,
 objekt {teil, name, nummer, revision, status, material, masse_g}, ansichten [{name, bild, x, y, b, h, bildX, bildY, bildB, bildH, verdeckt}]
 eigene: im Navigator gesetzte Maße (PLM-26).
 Alle Lagen in mm auf dem Blatt. Projektionsmethode 1 (angelehnt an DIN EN ISO 5456-2), Maße angelehnt an DIN EN ISO 129-1.
Ziel: Projekte/PLM/Zeichnungen.
"""
import base64, datetime, json, math, os, sys
from plm_sprache import tr, KOMMA, anzeige
import plm_blatt as pb
import plm_lo
from plm_name import dateiname

if len(sys.argv) < 2:
    sys.exit(__doc__)
job = json.load(open(sys.argv[1], encoding="utf-8"))
fmt, o = job["format"], job["objekt"]
x0, y0, bb, hh = pb.rahmen(fmt)
B, T, H = job["masse"]
wert = lambda v: ("%.1f" % v).rstrip("0").rstrip(".").replace(".", KOMMA)
PFEIL, UEBER = 3.0, 2.0  # Pfeillänge, Überstand der Maßhilfslinie


def pfeil(x, y, dx, dy):
    """Gefüllter Maßpfeil, Spitze bei x, y, zeigt in Richtung dx, dy."""
    nx, ny = -dy, dx
    p = [(x, y), (x - dx * PFEIL + nx * 0.5, y - dy * PFEIL + ny * 0.5), (x - dx * PFEIL - nx * 0.5, y - dy * PFEIL - ny * 0.5)]
    return '<polygon points="%s"/>' % " ".join("%.2f,%.2f" % q for q in p)


def mass(p1, p2, q1, q2, v, vor=False):
    """Maßlinie von p1 nach p2 mit Maßhilfslinien von den Punkten q1, q2 am Teil. Zahl über der Linie, von unten oder rechts lesbar.
    vor: Zahl bei schmalen Maßen vor p1 statt hinter p2."""
    w = math.degrees(math.atan2(p2[1] - p1[1], p2[0] - p1[0]))
    if w >= 89.9 or w < -90.1:
        p1, p2, q1, q2, vor = p2, p1, q2, q1, not vor
        w = math.degrees(math.atan2(p2[1] - p1[1], p2[0] - p1[0]))
    s = []
    for p, q in ((p1, q1), (p2, q2)):
        dx, dy = p[0] - q[0], p[1] - q[1]
        l = math.hypot(dx, dy)
        if l > 1.5:
            dx, dy = dx / l, dy / l
            s.append(pb.linie(q[0] + dx, q[1] + dy, p[0] + dx * UEBER, p[1] + dy * UEBER, 0.18))
    l, tb = math.hypot(p2[0] - p1[0], p2[1] - p1[1]), pb.breite(v, 3.5)
    if l >= 2 * PFEIL + 2:
        g = [pb.linie(0, 0, l, 0, 0.18), pfeil(0, 0, -1, 0), pfeil(l, 0, 1, 0)]
    else:  # zu schmal: Pfeile von außen
        g = [pb.linie(-7, 0, l + 7, 0, 0.18), pfeil(0, 0, 1, 0), pfeil(l, 0, -1, 0)]
    if l >= tb + 1:
        tx, an = l / 2, "middle"
    elif vor:
        g.append(pb.linie(-8 - tb, 0, 0, 0, 0.18)); tx, an = -7.5 - tb, "start"
    else:
        g.append(pb.linie(l, 0, l + 8 + tb, 0, 0.18)); tx, an = l + 7.5, "start"
    # weiß hinterlegt, damit die Zahl über Kanten lesbar bleibt
    x0_ = tx - tb / 2 if an == "middle" else tx
    g.append('<rect x="%.2f" y="-4.8" width="%.2f" height="4.2" fill="#fff"/>' % (x0_ - 0.3, tb + 0.6) + pb.text(tx, -1, v, 3.5, an))
    return "".join(s) + '<g transform="translate(%.2f %.2f) rotate(%.2f)">%s</g>' % (p1[0], p1[1], w, "".join(g))


def durchmesser(c, r, e, v, radius=False):
    """Mittellinienkreuz und Hinweislinie mit Pfeil am Kreis. Am Radius (PLM-57) nur die Hinweislinie, sie zeigt auf die Mitte des Bogens."""
    s = [] if radius else ['<line x1="%.2f" y1="%.2f" x2="%.2f" y2="%.2f" stroke="#000" stroke-width="0.18" stroke-dasharray="%s"/>' % (
        c[0] - a * (r + 2), c[1] - b * (r + 2), c[0] + a * (r + 2), c[1] + b * (r + 2), "4 0.7 0.5 0.7" if r > 4 else "none") for a, b in ((1, 0), (0, 1))]
    dx, dy = e[0] - c[0], e[1] - c[1]
    l = math.hypot(dx, dy); dx, dy = dx / l, dy / l
    tb, re = pb.breite(v, 3.5), 1 if dx >= 0 else -1
    x = e[0] if re > 0 else e[0] - tb - 1
    s += [pb.linie(c[0] + dx * r, c[1] + dy * r, e[0], e[1], 0.18), pfeil(c[0] + dx * r, c[1] + dy * r, -dx, -dy),
          '<rect x="%.2f" y="%.2f" width="%.2f" height="4.2" fill="#fff"/>' % (x + 0.2, e[1] - 4.8, tb + 0.6),
          pb.linie(e[0], e[1], e[0] + re * (tb + 1), e[1], 0.18), pb.text(x + 0.5, e[1] - 1, v, 3.5)]
    return "".join(s)


def schnittverlauf(p1, p2, blick):
    """Schnittlinie: schmale Strichpunktlinie, breite Enden, Pfeile in Blickrichtung, Buchstabe A an beiden Enden."""
    dx, dy = p2[0] - p1[0], p2[1] - p1[1]
    l = math.hypot(dx, dy); dx, dy = dx / l, dy / l
    s = ['<line x1="%.2f" y1="%.2f" x2="%.2f" y2="%.2f" stroke="#000" stroke-width="0.25" stroke-dasharray="6 1 0.6 1"/>' % (*p1, *p2)]
    for (x, y), r in ((p1, 1), (p2, -1)):
        s.append(pb.linie(x, y, x + dx * r * 3, y + dy * r * 3, 0.7))
        bx, by = blick[0], blick[1]
        s += [pb.linie(x - bx * 7, y - by * 7, x, y, 0.25), pfeil(x, y, bx, by)]
        # Buchstabe am Ende des Pfeilschafts, so bleibt daneben Platz für Maßlinien
        s.append(pb.text(x - bx * 9.3, y - by * 9.3 + 1.75, "A", 3.5, "middle", True))
    return "".join(s)


def symbol(cx, cy, h=5.0):
    """Symbol der Projektionsmethode 1: Kegelstumpf, rechts daneben die Ansicht von links."""
    l, k = h * 1.1, h / 2
    xa = cx - l - 1.2
    s = ['<polygon points="%.2f,%.2f %.2f,%.2f %.2f,%.2f %.2f,%.2f" fill="none" stroke="#000" stroke-width="0.35"/>' % (
        xa, cy - k / 2, xa + l, cy - h / 2, xa + l, cy + h / 2, xa, cy + k / 2)]
    mx = cx + 1.2 + h / 2
    for r in (h / 2, k / 2):
        s.append('<circle cx="%.2f" cy="%.2f" r="%.2f" fill="none" stroke="#000" stroke-width="0.35"/>' % (mx, cy, r))
    achse = '<line x1="%.2f" y1="%.2f" x2="%.2f" y2="%.2f" stroke="#000" stroke-width="0.18" stroke-dasharray="1.6 0.4 0.3 0.4"/>'
    s += [achse % (xa - 1, cy, xa + l + 1, cy), achse % (mx - h / 2 - 1, cy, mx + h / 2 + 1, cy), achse % (mx, cy - h / 2 - 1, mx, cy + h / 2 + 1)]
    return "".join(s)


svg = []
for a in job["ansichten"]:
    svg.append('<image x="%.3f" y="%.3f" width="%.3f" height="%.3f" preserveAspectRatio="none" href="data:image/png;base64,%s"/>' % (
        a["bildX"], a["bildY"], a["bildB"], a["bildH"], base64.b64encode(open(a["bild"], "rb").read()).decode()))
    if a["verdeckt"]:
        d = "".join("M" + "L".join("%.2f %.2f" % (l[i], l[i + 1]) for i in range(0, len(l), 2)) for l in a["verdeckt"])
        svg.append('<path d="%s" fill="none" stroke="#000" stroke-width="0.25" stroke-dasharray="2.4 0.9"/>' % d)

v, s = job["ansichten"][0], job["ansichten"][1]
xa, xb, ya, yb = v["x"], v["x"] + v["b"], v["y"], v["y"] + v["h"]
svg.append(mass((xa, ya - 10), (xb, ya - 10), (xa, ya), (xb, ya), wert(B)))
svg.append(mass((s["x"], ya - 10), (s["x"] + s["b"], ya - 10), (s["x"], ya), (s["x"] + s["b"], ya), wert(T)))
svg.append(mass((xa - 10, ya), (xa - 10, yb), (xa, ya), (xa, yb), wert(H)))
for m in job.get("eigene", []):  # im Navigator gesetzt, Lage kommt fertig von dort (src/dimension.ts)
    svg.append(durchmesser(m["c"], m["r"], m["e"], m["text"], m.get("radius", False)) if m["typ"] == "kreis" else mass(m["p1"], m["p2"], m["q1"], m["q2"], m["text"], m.get("vor", False)))

if job.get("schnitt"):  # PLM-27
    k = job["schnitt"]
    svg.append(schnittverlauf(k["p1"], k["p2"], k["blick"]))
    a = job["ansichten"][k["ansicht"]]
    svg.append(pb.text(a["x"] + a["b"] / 2, a["y"] - 17, "A-A", 5, "middle"))

# Angabenstreifen über dem Schriftfeld
sx, sy, sh = x0 + bb - 180, y0 + hh - pb.FELD_H - 9, 9


def feld(fx, fb, name, t):
    r = pb.rechteck(sx + fx, sy, fb, sh, 0.35) + pb.text(sx + fx + 1, sy + 2.6, name, 1.5, farbe="#333", max_b=fb - 2)
    return r + (pb.text(sx + fx + 1.5, sy + sh - 1.8, t, 2.5, max_b=fb - 3) if t else "")


g = plm_lo.zahl(o.get("masse_g"))
svg.append(pb.rechteck(sx, sy, 180, sh, 0.7, "#fff") + feld(0, 25, tr("Maßstab"), job["massstab"]) + feld(25, 30, tr("Projektionsmethode 1"), "") + symbol(sx + 41, sy + 5.9, 3.6)
           + feld(55, 50, tr("Werkstoff"), o.get("material") or "") + feld(105, 30, tr("Gewicht als Vollkörper"), ("%s g" % wert(g)) if g else "")
           + feld(135, 45, tr("Angaben"), tr("Maße in mm") if job.get("eigene") else tr("Außenmaße in mm")))

art = tr("Teilezeichnung") if o.get("teil") else tr("Zusammenbauzeichnung")
heute = datetime.date.today().isoformat()
doc = pb.dokument("%s %s" % (art, o["name"]), fmt, ["".join(svg)], {
    "titel": o["name"], "zusatz": pb.cfg.get("projekte", {}).get(plm_lo.kuerzel(o.get("nummer")), {}).get("name", ""), "nummer": o.get("nummer", ""),
    "revision": o.get("revision", ""), "art": art, "status": anzeige(o.get("status", "")), "datum": heute})
ziel = os.path.join(pb.cfg["vault"], pb.cfg["note_dir"], "Zeichnungen")
os.makedirs(ziel, exist_ok=True)
pb.pdf(doc, os.path.join(ziel, dateiname(tr("%s_%s_Dreitafel_%s.pdf") % (o.get("nummer") or o["name"], o.get("revision", ""), heute))), "--html" in sys.argv)
