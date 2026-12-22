"""PLM-24: Gemeinsames Zeichenblatt für Stückliste und Explosionszeichnung, alles als SVG in Millimetern.

Angelehnt an: DIN EN ISO 5457 (Format, Rand 20/10 mm, Mittenmarken, Feldeinteilung), DIN EN ISO 7200 (Schriftfeld 180 mm,
Datenfelder), DIN ISO 7573 (Stückliste). Eigentümer und Ersteller stehen in plm_config.json unter "schriftfeld".
"""
import datetime, html, json, os, subprocess
from plm_sprache import tr, SPRACHE

HERE = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))
FORMATE = {"A4": (210, 297), "A3": (420, 297)}  # A4 hoch, A3 quer
FELD_H = 27  # Höhe des Schriftfelds
EDGE = [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"]
PT = 1.39  # Schriftgröße je mm Versalhöhe (Arial: Versalhöhe 0,716 em)
esc = lambda s: html.escape(str("" if s is None else s))

try:
    from PIL import ImageFont
    _f = {b: ImageFont.truetype(r"C:\Windows\Fonts\%s.ttf" % ("arialbd" if b else "arial"), 200) for b in (False, True)}
    breite = lambda t, h, fett=False: _f[fett].getlength(str(t)) / 200 * h * PT
except Exception:
    breite = lambda t, h, fett=False: len(str(t)) * h * PT * (0.58 if fett else 0.54)


def text(x, y, t, h=2.5, anker="start", fett=False, farbe="#000", max_b=None):
    """Text mit Versalhöhe h (mm), y = Grundlinie. Zu lange Texte werden bis max_b verkleinert."""
    b = breite(t, h, fett)
    if max_b and b > max_b:
        h = h * max_b / b
    return '<text x="%.2f" y="%.2f" font-size="%.3f" text-anchor="%s"%s fill="%s">%s</text>' % (
        x, y, h * PT, anker, ' font-weight="700"' if fett else "", farbe, esc(t))


def linie(x1, y1, x2, y2, b=0.25):
    return '<line x1="%.2f" y1="%.2f" x2="%.2f" y2="%.2f" stroke="#000" stroke-width="%s"/>' % (x1, y1, x2, y2, b)


def rechteck(x, y, w, h, b=0.25, fuell="none"):
    return '<rect x="%.2f" y="%.2f" width="%.2f" height="%.2f" fill="%s" stroke="#000" stroke-width="%s"/>' % (x, y, w, h, fuell, b)


def umbruch(t, h, max_b, fett=False):
    """Text in Zeilen brechen, überlange Wörter hart trennen."""
    aus, z = [], ""
    for wort in str("" if t is None else t).split():
        while breite(wort, h, fett) > max_b:
            n = len(wort)
            while n > 1 and breite(wort[:n], h, fett) > max_b:
                n -= 1
            if z:
                aus.append(z); z = ""
            aus.append(wort[:n]); wort = wort[n:]
        if z and breite(z + " " + wort, h, fett) > max_b:
            aus.append(z); z = wort
        else:
            z = (z + " " + wort).strip()
    return aus + ([z] if z or not aus else [])


def rahmen(fmt):
    """Zeichenfläche (x, y, breite, höhe) innerhalb des Rahmens."""
    w, h = FORMATE[fmt]
    return 20, 10, w - 30, h - 20


def _rahmen_svg(fmt):
    w, h = FORMATE[fmt]
    x, y, b, hh = rahmen(fmt)
    r, u = x + b, y + hh
    s = [rechteck(x, y, b, hh, 0.7)]
    s.append(rechteck(x - 5, y - 5, b + 10, hh + 10, 0.35))
    cx, cy = w / 2, h / 2  # Mittenmarken auf den Mittelachsen des Blatts
    s += [linie(cx, 5, cx, y + 5, 0.7), linie(cx, h - 5, cx, u - 5, 0.7), linie(x - 5, cy, x + 5, cy, 0.7), linie(r + 5, cy, r - 5, cy, 0.7)]
    nx, ny = (4, 6) if fmt == "A4" else (8, 6)
    # Feldeinteilung 50 mm, von den Mittenmarken aus gezählt; bei A4 nur oben und rechts
    gx = [x] + [cx + (i - nx / 2) * 50 for i in range(1, nx)] + [r]
    gy = [y] + [cy + (i - ny / 2) * 50 for i in range(1, ny)] + [u]
    for i in range(nx):
        m = (gx[i] + gx[i + 1]) / 2
        for oben in ((True,) if fmt == "A4" else (True, False)):
            y0 = y - 5 if oben else u
            s.append(text(m, y0 + 3.75, i + 1, 2.5, "middle"))
            if i and abs(gx[i] - cx) > 1:
                s.append(linie(gx[i], y0, gx[i], y0 + 5, 0.35))
    for i in range(ny):
        m = (gy[i] + gy[i + 1]) / 2
        for rechts in ((True,) if fmt == "A4" else (True, False)):
            x0 = r if rechts else x - 5
            s.append(text(x0 + 2.5, m + 1.25, "ABCDEFGH"[i], 2.5, "middle"))
            if i and abs(gy[i] - cy) > 1:
                s.append(linie(x0, gy[i], x0 + 5, gy[i], 0.35))
    return "".join(s)


def schriftfeld(fmt, d):
    """Schriftfeld unten rechts, 180 mm breit. d: titel, zusatz, nummer, revision, art, status, datum, blatt, blaetter."""
    x0, y0, b, h = rahmen(fmt)
    x, y = x0 + b - 180, y0 + h - FELD_H
    k = cfg.get("schriftfeld", {})
    s = [rechteck(x, y, 180, FELD_H, 0.7, "#fff")]

    def feld(fx, fy, fw, fh, name, wert, gross=2.5, fett=False):
        s.append(rechteck(x + fx, y + fy, fw, fh, 0.35))
        s.append(text(x + fx + 1, y + fy + 2.6, name, 1.5, farbe="#333", max_b=fw - 2))
        if wert:
            s.append(text(x + fx + 1.5, y + fy + fh - 1.8, wert, gross, fett=fett, max_b=fw - 3))
    feld(0, 0, 45, 9, tr("Erstellt durch"), k.get("ersteller", ""))
    feld(45, 0, 45, 9, tr("Genehmigt von"), "")
    feld(90, 0, 50, 9, tr("Dokumentenart"), d["art"])
    feld(140, 0, 40, 9, tr("Dokumentenstatus"), d.get("status", ""))
    feld(0, 9, 45, 18, tr("Gesetzlicher Eigentümer"), k.get("eigentuemer", ""), 3.5)
    s.append(rechteck(x + 45, y + 9, 75, 18, 0.35))
    s.append(text(x + 46, y + 11.6, tr("Titel, Zusätzlicher Titel"), 1.5, farbe="#333"))
    s.append(text(x + 46.5, y + 18.5, d["titel"], 3.5, fett=True, max_b=72))
    s.append(text(x + 46.5, y + 24.5, d.get("zusatz", ""), 2.5, max_b=72))
    feld(120, 9, 60, 9, tr("Sachnummer"), d["nummer"], 3.5, True)
    feld(120, 18, 12, 9, tr("Änd."), d["revision"])
    feld(132, 18, 24, 9, tr("Ausgabedatum"), d.get("datum") or datetime.date.today().isoformat())
    feld(156, 18, 10, 9, tr("Spr."), SPRACHE)
    feld(166, 18, 14, 9, tr("Blatt"), "%s/%s" % (d["blatt"], d["blaetter"]))
    s.append(rechteck(x, y, 180, FELD_H, 0.7))
    return "".join(s)


def dokument(titel, fmt, seiten, daten):
    """seiten: Liste von SVG-Inhalten. Gibt ein druckfertiges HTML zurück, je Seite ein Blatt mit Rahmen und Schriftfeld."""
    w, h = FORMATE[fmt]
    aus = []
    for i, inhalt in enumerate(seiten, 1):
        aus.append('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d">%s%s%s</svg>' % (
            w, h, _rahmen_svg(fmt), inhalt, schriftfeld(fmt, dict(daten, blatt=i, blaetter=len(seiten)))))
    return ('<!DOCTYPE html><html><head><meta charset="utf-8"><title>%s</title><style>@page{size:%dmm %dmm;margin:0}'
            'html,body{margin:0;padding:0}svg{display:block;width:%dmm;height:%dmm;break-after:page;font-family:Arial,sans-serif}'
            'svg:last-child{break-after:auto}</style></head><body>%s</body></html>') % (esc(titel), w, h, w, h, "".join(aus))


def pdf(doc, pdf_pfad, html_behalten=False):
    """HTML über Edge ohne Fenster als PDF drucken. Gibt True bei Erfolg zurück."""
    html_pfad = os.path.splitext(pdf_pfad)[0] + ".html"
    with open(html_pfad, "w", encoding="utf-8") as fh:
        fh.write(doc)
    edge = next((x for x in EDGE if os.path.exists(x)), None)
    if not edge:
        print(tr("Edge nicht gefunden, nur HTML:"), html_pfad); return False
    vorher = os.path.getmtime(pdf_pfad) if os.path.exists(pdf_pfad) else None
    subprocess.run([edge, "--headless", "--disable-gpu", "--no-pdf-header-footer", "--generate-pdf-document-outline", "--print-to-pdf=" + pdf_pfad,
                    "file:///" + html_pfad.replace("\\", "/")], capture_output=True, timeout=120)
    if not os.path.exists(pdf_pfad) or os.path.getmtime(pdf_pfad) == vorher:  # z. B. PDF noch in einem anderen Programm offen
        print(tr("PDF nicht erzeugt (noch geöffnet?), HTML liegt bei:"), html_pfad); return False
    if not html_behalten:
        os.remove(html_pfad)
    print("PDF:", pdf_pfad)
    return True


def tabelle(x, y, spalten, zeilen, max_h, h=2.5, kopf_unten=False):
    """Stücklistentabelle. spalten: (Titel, Breite, Ausrichtung). kopf_unten: auf der Zeichnung, Pos. 1 unten, y = Unterkante.
    Gibt (svg, belegte Höhe, Zahl der untergebrachten Zeilen) zurück."""
    zh = h * 1.75
    fertig, summe = [], 7.0
    for z in zeilen:
        zellen = [umbruch(t, h, sp[1] - 2) for t, sp in zip(z, spalten)]
        hoehe = max(6.0, max(len(c) for c in zellen) * zh + 1.6)
        if summe + hoehe > max_h:
            break
        fertig.append((zellen, hoehe)); summe += hoehe
    b = sum(sp[1] for sp in spalten)
    oben = y - summe if kopf_unten else y
    s = []

    def reihe(ry, rh, zellen, fett):
        cx = x
        for c, (_, sb, aus) in zip(zellen, spalten):
            tx, an = (cx + sb - 1, "end") if aus == "r" else (cx + sb / 2, "middle") if aus == "m" else (cx + 1, "start")
            start = ry + (rh - len(c) * zh) / 2 + zh - (zh - h) / 2
            for i, t in enumerate(c):
                s.append(text(tx, start + i * zh, t, h, an, fett))
            cx += sb
        s.append(linie(x, ry + rh, x + b, ry + rh, 0.25))
    kopf = [[sp[0]] for sp in spalten]
    if kopf_unten:
        ry = y - 7; reihe(ry, 7, kopf, True); s.append(linie(x, ry, x + b, ry, 0.5))
        for zellen, hoehe in fertig:
            ry -= hoehe; reihe(ry, hoehe, zellen, False)
        s.append(linie(x, y - 7, x + b, y - 7, 0.5))
    else:
        reihe(oben, 7, kopf, True); s.append(linie(x, oben + 7, x + b, oben + 7, 0.5)); ry = oben + 7
        for zellen, hoehe in fertig:
            reihe(ry, hoehe, zellen, False); ry += hoehe
    cx = x
    for sp in spalten[:-1]:
        cx += sp[1]; s.append(linie(cx, oben, cx, oben + summe, 0.25))
    s.append(rechteck(x, oben, b, summe, 0.5))
    return "".join(s), summe, len(fertig)
