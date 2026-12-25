"""PLM-30: Druckt das Handbuch aus der Notiz Blendwerk-Handbuch.md (andere Sprachen: HANDBUCH in plm_sprache.py) als PDF, mit Titelblatt, Inhaltsverzeichnis und Seitenzahlen.
Der Titel kommt aus der Überschrift der Notiz, die Schaubilder zeichnet plm_handbuch_bilder.py.

  python plm_handbuch.py [--ordner <Notizen>] [--ziel <Datei.pdf>]      ohne --ordner der eigene Vault, ohne --ziel neben die Notiz
"""
import base64, contextlib, datetime, html, io, os, re, sys, tempfile

import markdown, pypdf

import plm_blatt as pb
import plm_handbuch_bilder as bilder
from plm_sprache import DATUM, GRUND, HANDBUCH, SPRACHE, tr

NOTIZEN = sys.argv[sys.argv.index("--ordner") + 1] if "--ordner" in sys.argv else os.path.join(pb.cfg["vault"], pb.cfg["note_dir"])
NAME = next((n for n in ("Blendwerk-" + HANDBUCH.get(g, "") for g in (GRUND, "en", "de")) if os.path.exists(os.path.join(NOTIZEN, n + ".md"))), "Blendwerk-Handbook")  # fehlt die Sprache, dann englisch
CSS = """
@page { size: A4; margin: 24mm 20mm 22mm 24mm;
  @bottom-left { content: "TITEL"; font: 8.5pt "Segoe UI", sans-serif; color: #5b6b7c }
  @bottom-right { content: counter(page); font: 600 10pt "Segoe UI", sans-serif; color: #1f5fa8 } }
@page titel { margin: 0; @bottom-left { content: "" } @bottom-right { content: "" } }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact }
body { font: 10.5pt/1.55 "Segoe UI", Arial, sans-serif; color: #1d2733; margin: 0 }
a { color: #1f5fa8; text-decoration: none }
.titel { page: titel; height: 297mm; background: #14213d; color: #fff; padding: 26mm 24mm 20mm; display: flex; flex-direction: column; break-after: page; overflow: hidden }
.titel h1 { font: 600 40pt/1.1 "Segoe UI", sans-serif; margin: 0; letter-spacing: -.5pt } .titel p { margin: 4mm 0 0; font-size: 14pt; color: #b9d3ee }
.titel svg { flex: 1; min-height: 0; width: 100%; margin: 8mm 0 } .titel .stand { font-size: 10.5pt; margin: 0 }
.inhalt { break-after: page } .inhalt > h1 { font: 600 24pt "Segoe UI", sans-serif; color: #14213d; margin: 0 0 3mm }
.inhalt h2 { font: 600 9.5pt "Segoe UI", sans-serif; letter-spacing: .6pt; color: #c4651c; margin: 3.6mm 0 .5mm; padding: 0; background: none } .inhalt a { display: flex; color: #1d2733; padding: .35mm 0; border-bottom: .2mm solid #dde5ee; font-size: 11pt }
.inhalt a span:first-child { flex: 1 } .inhalt a span:last-child { color: #1f5fa8; font-weight: 600 }
section { break-before: page } section > .teil { background: #14213d; color: #fff; padding: 5mm 7mm 6mm; border-radius: 2.5mm; margin: 0 0 8mm }
.teil b { display: block; font: 600 9.5pt "Segoe UI", sans-serif; color: #ffb27a; letter-spacing: .6pt } .teil span { font: 600 22pt/1.25 "Segoe UI", sans-serif }
h2 { font: 600 16pt/1.3 "Segoe UI", sans-serif; color: #14213d; margin: 10mm 0 3mm; padding-top: 3.2mm; background: linear-gradient(#e8833a, #e8833a) 0 0 / 12mm 1mm no-repeat; break-after: avoid; break-inside: avoid }
.teil + h2 { margin-top: 0 } h2 + * { break-before: avoid } p { margin: 2.4mm 0; orphans: 3; widows: 3 } p:has(+ p > img), p:has(+ ol), p:has(+ ul), p:has(+ table) { break-after: avoid }
ol { list-style: none; counter-reset: s; padding: 0; margin: 3mm 0 } ol > li { counter-increment: s; position: relative; padding: .3mm 0 .3mm 10mm; margin: 2.2mm 0; break-inside: avoid }
ol > li::before { content: counter(s); position: absolute; left: 0; top: .2mm; width: 6mm; height: 6mm; border-radius: 50%; background: #1f5fa8; color: #fff; font: 600 9pt/6mm "Segoe UI", sans-serif; text-align: center }
ul { padding-left: 5mm; margin: 3mm 0 } ul > li { margin: 1.6mm 0; padding-left: 1.5mm; break-inside: avoid } ul > li::marker { color: #e8833a }
table { border-collapse: collapse; width: 100%; margin: 4mm 0; font-size: 9.6pt; line-height: 1.45 } thead { display: table-header-group } tr, table:not(:has(tbody tr:nth-child(7))) { break-inside: avoid }
th { text-align: left; font-weight: 600; color: #fff; background: #1f5fa8; padding: 1.8mm 2.6mm } th:first-child { border-radius: 1.5mm 0 0 0 } th:last-child { border-radius: 0 1.5mm 0 0 }
td { padding: 1.9mm 2.6mm; vertical-align: top; border-bottom: .2mm solid #d5dfea } tbody tr:nth-child(even) td { background: #f5f8fc } td:first-child { min-width: 34mm }
code { font: 9.3pt Consolas, monospace; background: #edf1f6; padding: .3mm 1.2mm; border-radius: .8mm; overflow-wrap: break-word }
kbd { font: 600 8.8pt "Segoe UI", sans-serif; background: #fff; border: .25mm solid #a9b7c6; border-bottom-width: .7mm; border-radius: 1mm; padding: .1mm 1.6mm; white-space: nowrap }
pre { background: #14213d; color: #e4edf7; padding: 4mm; border-radius: 2mm; white-space: pre-wrap; break-inside: avoid } pre code { background: none; padding: 0; color: inherit }
.kasten { background: #eaf1f9; border-radius: 2mm; padding: 3.5mm 5mm 3.5mm 15mm; margin: 5mm 0; break-inside: avoid; position: relative } .kasten p { margin: 1mm 0 }
.kasten::before { content: "i"; position: absolute; left: 5mm; top: 4mm; width: 6mm; height: 6mm; border-radius: 50%; background: #1f5fa8; color: #fff; font: 600 10pt/6mm "Segoe UI", sans-serif; text-align: center }
.kasten.important { background: #fdeee1 } .kasten.important::before { content: "!"; background: #e8833a } .kasten b.kopf { display: block; font-weight: 600; color: #14213d }
img { max-width: 100%; display: block; margin: 5mm auto; break-inside: avoid } img.blatt { border: .2mm solid #c9d3de; max-height: 104mm; width: auto }
"""
TASTEN = re.compile(r"`((?:Strg|Ctrl|Alt|Shift|Umschalt|Maj)\+\w|[A-Z])`")


def anker(s):
    return re.sub(r"[^\w]+", "-", s.lower()).strip("-")


def bild(m):
    name = m.group(1).partition("|")[0]
    for dp, _, fs in os.walk(NOTIZEN):
        if name in fs:
            with open(os.path.join(dp, name), "rb") as fh:
                daten = base64.b64encode(fh.read()).decode()
            ende = name.rsplit(".", 1)[-1].lower()
            # Gedruckte Blätter bekommen einen Rand, Schaubilder die volle Breite
            return '<img %s src="data:image/%s;base64,%s">' % ('class="blatt"' if ende == "png" else 'width="100%"', "svg+xml" if ende == "svg" else ende, daten)
    return ""


def verweis(m):
    ziel, _, text = m.group(1).partition("|")
    notiz, _, kapitel = ziel.partition("#")
    if kapitel and notiz in ("", NAME):
        return "[%s](#%s)" % (text or kapitel, anker(kapitel))
    return "**%s**" % (text or notiz)


def kaesten(t):
    """Obsidian-Hinweise (> [!note] Titel) in Kästen umwandeln."""
    aus, zeilen, i = [], t.split("\n"), 0
    while i < len(zeilen):
        m = re.match(r"> \[!(\w+)\][-+]?\s*(.*)", zeilen[i])
        if not m:
            aus.append(zeilen[i]); i += 1; continue
        innen = []; i += 1
        while i < len(zeilen) and zeilen[i].startswith(">"):
            innen.append(re.sub(r"^> ?", "", zeilen[i])); i += 1
        aus += ["", '<div class="kasten %s" markdown="1">' % m.group(1), '<b class="kopf">%s</b>' % html.escape(m.group(2)), "", *innen, "", "</div>", ""]
    return "\n".join(aus)


def dokument(text, seiten):
    """seiten: Kapitel -> Seitenzahl aus dem ersten Durchgang. Teile beginnen in der Notiz mit <!-- teil: Name -->."""
    text = re.sub(r"\A---\n.*?\n---\n", "", text, flags=re.S)
    m = re.search(r"^# (.+)$", text, re.M)
    titel, text = m.group(1).strip(), text[m.end():]
    text = TASTEN.sub(r"<kbd>\1</kbd>", text)
    text = re.sub(r"!\[\[([^\]]+)\]\]", bild, text)
    text = re.sub(r"(?<!!)\[\[([^\]]+)\]\]", verweis, text)
    # Was vor dem ersten Teil steht, richtet sich an Leser in Obsidian und kommt nicht ins PDF
    stuecke = re.split(r"^<!-- teil: (.+?) -->$", text, flags=re.M)[1:]
    inhalt = koerper = kopfzeilen = ""
    for n, (name, md) in enumerate(zip(stuecke[::2], stuecke[1::2]), 1):
        koerper += '<section style="page: teil%d"><div class="teil"><b>%s</b><span>%s</span></div>%s</section>' % (n, tr("Teil %d") % n, html.escape(name), markdown.markdown(
            kaesten(md), extensions=["tables", "fenced_code", "sane_lists", "md_in_html", "toc"], extension_configs={"toc": {"slugify": lambda s, _: anker(s)}}))
        kopfzeilen += '@page teil%d { @top-right { content: "%s"; font: 8.5pt "Segoe UI", sans-serif; color: #5b6b7c } }\n' % (n, name)
        inhalt += "<h2>%s%s: %s</h2>" % (tr("Teil %d") % n, "&nbsp;" if GRUND == "fr" else "", html.escape(name)) + "".join('<a href="#%s"><span>%s</span><span>%s</span></a>' % (
            anker(k), html.escape(k), seiten.get(k, "")) for k in re.findall(r"^## (.+)$", md, re.M))
    return ('<!DOCTYPE html><html lang="%s"><head><meta charset="utf-8"><title>%s</title><style>%s</style></head><body>'
            '<div class="titel"><h1>%s</h1><p>%s</p>%s<p class="stand">%s</p></div>'
            '<div class="inhalt"><h1>%s</h1>%s</div>%s</body></html>') % (SPRACHE, titel, CSS.replace("TITEL", titel) + kopfzeilen, titel, tr("Teileverwaltung für Blender-Projekte in Obsidian"), bilder.titelbild(),
                                                                              tr("Stand %s") % datetime.date.today().strftime(DATUM), tr("Inhalt"), inhalt, koerper)


def seitenzahlen(pdf):
    """Seite jedes Kapitels aus den Lesezeichen, die Edge beim Drucken anlegt."""
    r, aus = pypdf.PdfReader(pdf), {}
    def lauf(zweig):
        for e in zweig:
            if isinstance(e, list):
                lauf(e)
            else:
                aus[e.title.strip()] = r.get_destination_page_number(e) + 1
    lauf(r.outline)
    return aus


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    ziel = os.path.abspath(sys.argv[sys.argv.index("--ziel") + 1] if "--ziel" in sys.argv else os.path.join(NOTIZEN, NAME + ".pdf"))
    with open(os.path.join(NOTIZEN, NAME + ".md"), encoding="utf-8") as fh:
        notiz = fh.read()
    with tempfile.TemporaryDirectory() as tmp:
        probe = os.path.join(tmp, "probe.pdf")
        with contextlib.redirect_stdout(io.StringIO()):
            seiten = seitenzahlen(probe) if pb.pdf(dokument(notiz, {}), probe) else {}
    sys.exit(0 if pb.pdf(dokument(notiz, seiten), ziel) else 1)
