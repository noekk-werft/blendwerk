"""PLM-30: Zeichnet die Schaubilder des Handbuchs als SVG, deutsch in den eigenen Vault (Blendwerk-Handbuch_*.svg), die anderen Sprachen nach setup/ (Blendwerk-Handbook_*.svg und so weiter).

  python plm_handbuch_bilder.py      nur nötig, wenn sich an den Bildern etwas ändert

Titelbild (titelbild) zeichnet plm_handbuch.py direkt aufs Titelblatt.
"""
import html, os

TINTE, BLAU, HELL, LINIE, GRAU, AKZENT = "#14213d", "#1f5fa8", "#eaf1f9", "#b9c9da", "#5b6b7c", "#e8833a"
# Beschriftungen je Sprache, wort() ersetzt sie beim Zeichnen
WOERTER = {"en": {
       "Konstruieren": "Design", "Teilenummer vergeben": "Assign part number", "Speichern": "Save", "Teile und Baugruppen": "Parts and assemblies",
       "3D-Ansicht, Zeichnung": "3D view, drawings", "Stückliste, Stände": "Parts lists, baselines", "Jeder Stand bleibt erhalten": "Keeps every version",
       "auf dem Rechner,": "on your computer,", "auf Wunsch bei GitHub": "optionally on GitHub", "Abgleich": "Sync", "Sichern": "Backup",
       "Die Baugruppe in 3D": "The assembly in 3D", "CI  Baugruppe": "CI  assembly", "Kiste": "Box", "DS  Teil": "DS  part", "Deckel": "Lid",
       "Winkel, 4-mal verbaut": "Bracket, used 4 times", "In Blender öffnen": "Open in Blender", "Stückliste": "Parts list", "Mehr ▾": "More ▾", "Teil hinzufügen": "Add part", "Neues Teil": "New part",
       "3D-Ansicht": "3D view", "Stand einfrieren": "Freeze baseline", "Baugruppe": "Assembly", "Kiste (XY-CI-0001)": "Box (XY-CI-0001)", "Tiefe": "Depth",
       "1 Stück": "1 pc", "4 Stück": "4 pcs", "Winkel": "Bracket", "4 Einbaustellen ▾": "4 positions ▾", "Lage 4 / 4 / 5 mm": "at 4 / 4 / 5 mm",
       "Lage 66 / 4 / 5 mm, gedreht 0 / 0 / 90°": "at 66 / 4 / 5 mm, rotated 0 / 0 / 90°", "Deckel hat keine": "Lid has no", "Teilenummer": "part number",
       "Abgleich jetzt starten": "Sync now", "1  Taste N, dann": "1  Key N, then", "Reiter Blendwerk": "tab Blendwerk",
       "2  Teil auswählen und": "2  Select the part and", "die Nummer vergeben": "assign the number", "Lage ": "at "},
    "nl": {
       "Konstruieren": "Ontwerpen", "Teilenummer vergeben": "Onderdeelnummer toewijzen", "Speichern": "Opslaan", "Teile und Baugruppen": "Onderdelen en groepen",
       "3D-Ansicht, Zeichnung": "3D-weergave, tekening", "Stückliste, Stände": "Stuklijst, standen", "Jeder Stand bleibt erhalten": "Bewaart elke versie",
       "auf dem Rechner,": "op de computer,", "auf Wunsch bei GitHub": "desgewenst bij GitHub", "Abgleich": "Synchro", "Sichern": "Back-up",
       "Die Baugruppe in 3D": "De samenstelling in 3D", "CI  Baugruppe": "CI  samenstelling", "Kiste": "Kist", "DS  Teil": "DS  onderdeel", "Deckel": "Deksel",
       "Winkel, 4-mal verbaut": "Beugel, 4 keer", "In Blender öffnen": "In Blender openen", "Stückliste": "Stuklijst", "Mehr ▾": "Meer ▾", "Teil hinzufügen": "Onderdeel toevoegen",
       "3D-Ansicht": "3D-weergave", "Baugruppe": "Samenstelling", "Kiste (XY-CI-0001)": "Kist (XY-CI-0001)", "Tiefe": "Diepte",
       "1 Stück": "1 st.", "4 Stück": "4 st.", "Winkel": "Beugel", "4 Einbaustellen ▾": "4 inbouwplaatsen ▾", "Lage 4 / 4 / 5 mm": "Positie 4 / 4 / 5 mm",
       "Lage 66 / 4 / 5 mm, gedreht 0 / 0 / 90°": "Positie 66 / 4 / 5 mm, 0 / 0 / 90° gedraaid", "Deckel hat keine": "Deksel heeft geen", "Teilenummer": "onderdeelnummer",
       "Abgleich jetzt starten": "Nu synchroniseren", "1  Taste N, dann": "1  Toets N, dan", "Reiter Blendwerk": "tabblad Blendwerk",
       "2  Teil auswählen und": "2  Onderdeel kiezen en", "die Nummer vergeben": "nummer toewijzen", "Lage ": "positie "},
    "fr": {
       "Konstruieren": "Concevoir", "Teilenummer vergeben": "Attribuer un numéro de pièce", "Speichern": "Enregistrer", "Teile und Baugruppen": "Pièces et assemblages",
       "3D-Ansicht, Zeichnung": "Vue 3D, plans", "Stückliste, Stände": "Nomenclature, états", "Jeder Stand bleibt erhalten": "Garde chaque version",
       "auf dem Rechner,": "sur l'ordinateur,", "auf Wunsch bei GitHub": "au choix aussi sur GitHub", "Abgleich": "Synchro", "Sichern": "Copie",
       "Die Baugruppe in 3D": "L'assemblage en 3D", "CI  Baugruppe": "CI  assemblage", "Kiste": "Boîte", "DS  Teil": "DS  pièce", "Deckel": "Couvercle",
       "Winkel, 4-mal verbaut": "Équerre, 4 fois", "In Blender öffnen": "Ouvrir dans Blender", "Stückliste": "Nomenclature", "Mehr ▾": "Plus ▾", "Teil hinzufügen": "Ajouter une pièce",
       "3D-Ansicht": "Vue 3D", "Baugruppe": "Assemblage", "Kiste (XY-CI-0001)": "Boîte (XY-CI-0001)", "Tiefe": "Niveau",
       "1 Stück": "1 pce", "4 Stück": "4 pce", "Winkel": "Équerre", "4 Einbaustellen ▾": "4 emplacements ▾", "Lage 4 / 4 / 5 mm": "Position 4 / 4 / 5 mm",
       "Lage 66 / 4 / 5 mm, gedreht 0 / 0 / 90°": "Position 66 / 4 / 5 mm, tourné de 0 / 0 / 90°", "Deckel hat keine": "Couvercle n'a pas de", "Teilenummer": "numéro de pièce",
       "Abgleich jetzt starten": "Synchroniser maintenant", "1  Taste N, dann": "1  Touche N, puis", "Reiter Blendwerk": "onglet Blendwerk",
       "2  Teil auswählen und": "2  Choisir la pièce et", "die Nummer vergeben": "attribuer le numéro", "Lage ": "position "}}
woerter = {}


def wort(s):
    s = str(s)
    return woerter.get(s) or (woerter["Lage "] + s[5:] if woerter and s.startswith("Lage ") else s)


def eng(s, breite, g):
    """Schriftgröße, bei der auch eine lange Übersetzung in die Breite passt"""
    return round(min(g, breite / (len(wort(s)) * .53)), 1) if woerter else g


esc = lambda s: html.escape(wort(s))


def svg(w, h, *teile):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d" font-family="Segoe UI, Arial, sans-serif">'
            '<rect width="%d" height="%d" rx="10" fill="#fff"/>%s</svg>') % (w, h, w, h, w, h, "".join(teile))


def t(x, y, s, g=14, farbe=TINTE, fett=False, anker="start", schrift=""):
    return '<text x="%.1f" y="%.1f" font-size="%s" fill="%s" text-anchor="%s"%s%s>%s</text>' % (
        x, y, g, farbe, anker, ' font-weight="600"' if fett else "", ' font-family="%s"' % schrift if schrift else "", esc(s))


def feld(x, y, w, h, fuell="#fff", rand=LINIE, r=8, b=1.2):
    return '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%s" fill="%s" stroke="%s" stroke-width="%s"/>' % (x, y, w, h, r, fuell, rand, b)


def pfeil(x1, y1, x2, y2, farbe=GRAU):
    import math
    a = math.atan2(y2 - y1, x2 - x1); p = [(x2 - 9 * math.cos(a + s), y2 - 9 * math.sin(a + s)) for s in (.42, -.42)]
    return '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/><path d="M%.1f %.1fL%.1f %.1fL%.1f %.1fZ" fill="%s"/>' % (
        x1, y1, x2 - 6 * math.cos(a), y2 - 6 * math.sin(a), farbe, x2, y2, *p[0], *p[1], farbe)


def nummer(x, y, n, farbe=AKZENT, r=11):
    return '<circle cx="%.1f" cy="%.1f" r="%s" fill="%s"/>' % (x, y, r, farbe) + t(x, y + r * .4, n, r * 1.15, "#fff", True, "middle")


class Iso:
    """Körper in isometrischer Ansicht, Blick von vorn oben. Zeichenreihenfolge wie aufgerufen, also von unten nach oben."""
    def __init__(self, x, y, m, rand=TINTE, b=1.2, farben=("#ffffff", "#dbe6f2", "#b7cbe0")):
        self.o, self.m, self.rand, self.b, self.farben = (x, y), m, rand, b, farben

    def p(self, x, y, z):
        return self.o[0] + (x - y) * .866 * self.m, self.o[1] + ((x + y) * .5 - z) * self.m

    def flaeche(self, punkte, fuell):
        return '<path d="M%sZ" fill="%s" stroke="%s" stroke-width="%s" stroke-linejoin="round"/>' % (
            "L".join("%.1f %.1f" % self.p(*q) for q in punkte), fuell, self.rand, self.b)

    def quader(self, x, y, z, w, d, h, farben=None):
        o, l, r = farben or self.farben; X, Y, Z = x + w, y + d, z + h
        return (self.flaeche([(x, Y, z), (X, Y, z), (X, Y, Z), (x, Y, Z)], l) + self.flaeche([(X, y, z), (X, Y, z), (X, Y, Z), (X, y, Z)], r)
                + self.flaeche([(x, y, Z), (X, y, Z), (X, Y, Z), (x, Y, Z)], o))

    def wanne(self, x, y, z, w, d, h, s=4):
        """Offener Kasten: Außenquader, dann Innenwände und Boden"""
        o, l, r = self.farben; a, b, A, B, Z, t0 = x + s, y + s, x + w - s, y + d - s, z + h, z + max(s, h * .35)
        rand = [(a, b, Z), (A, b, Z), (A, B, Z), (a, B, Z)]  # durch die Öffnung sieht man Innenwände und Boden
        weg = "M%sZ" % "L".join("%.1f %.1f" % self.p(*q) for q in rand)
        return (self.quader(x, y, z, w, d, h) + '<clipPath id="oeffnung"><path d="%s"/></clipPath><g clip-path="url(#oeffnung)">' % weg + self.flaeche(rand, r)
                + self.flaeche([(a, b, Z), (A, b, Z), (A, b, t0), (a, b, t0)], l) + self.flaeche([(a, b, Z), (a, B, Z), (a, B, t0), (a, b, t0)], o)
                + '</g><path d="%s" fill="none" stroke="%s" stroke-width="%s"/>' % (weg, self.rand, self.b))

    def achse(self, x, y, z0, z1):
        (a, b), (c, d) = self.p(x, y, z0), self.p(x, y, z1)
        return '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%s" stroke-dasharray="7 3 2 3" opacity=".7"/>' % (a, b, c, d, self.rand, self.b * .8)

    def schraube(self, x, y, z):
        import math
        aus = ""
        for r, h, z0 in ((1.6, 9, z), (3.2, 3, z + 9)):
            (a, b), rx = self.p(x, y, z0), r * 1.22 * self.m; ry, hh = rx * .577, h * self.m
            aus += '<path d="M%.1f %.1fA%.1f %.1f 0 0 0 %.1f %.1fL%.1f %.1fA%.1f %.1f 0 0 0 %.1f %.1fZ" fill="%s" stroke="%s" stroke-width="%s"/>' % (
                a - rx, b, rx, ry, a + rx, b, a + rx, b - hh, rx, ry, a - rx, b - hh, self.farben[1], self.rand, self.b)
            aus += '<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" stroke="%s" stroke-width="%s"/>' % (a, b - hh, rx, ry, self.farben[0], self.rand, self.b)
        return aus


ECKEN = ((8, 8), (92, 8), (8, 62), (92, 62))


def titelbild():
    """Explosionsansicht eines Gehäuses als helle Linien, für dunklen Grund. Ohne Hintergrund."""
    i = Iso(300, 470, 3.0, "#9cc4ee", 1.6, ("#24508a", "#1a3d6d", "#142f56")); s = ""
    s += "".join(i.achse(x, y, 20, 146) for x, y in ECKEN)
    s += i.wanne(0, 0, 0, 100, 70, 26)
    s += i.quader(14, 14, 52, 72, 42, 3, ("#2f6b4f", "#235540", "#1b4433"))
    s += "".join(i.quader(x, y, 55, w, d, h) for x, y, w, d, h in ((22, 20, 18, 14, 4), (50, 20, 12, 12, 7), (50, 40, 26, 9, 5)))
    s += i.quader(0, 0, 92, 100, 70, 8)
    s += "".join(i.schraube(x, y, 122) for x, y in ECKEN)
    for n, (x, y, z), dy in ((1, (100, 35, 13), 40), (2, (86, 35, 53), 30), (3, (100, 35, 96), 20), (4, (92, 8, 131), -10)):
        a, b = i.p(x, y, z); X, Y = 612, b - dy
        s += '<circle cx="%.1f" cy="%.1f" r="3" fill="#ffb27a"/><path d="M%.1f %.1fL%.1f %.1f" stroke="#ffb27a" stroke-width="1.4"/>' % (a, b, a, b, X - 20, Y)
        s += '<circle cx="%.1f" cy="%.1f" r="20" fill="none" stroke="#ffb27a" stroke-width="1.8"/>' % (X, Y) + t(X, Y + 7, n, 20, "#ffd9bd", True, "middle")
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="90 60 550 640" font-family="Segoe UI, Arial, sans-serif">%s</svg>' % s


def ablauf():
    s = ""
    for k, (x, kopf, z) in enumerate(((20, "Blender", ("Konstruieren", "Teilenummer vergeben", "Speichern")), (270, "Obsidian", ("Teile und Baugruppen", "3D-Ansicht, Zeichnung", "Stückliste, Stände")),
                                      (520, "Git", ("Jeder Stand bleibt erhalten", "auf dem Rechner,", "auf Wunsch bei GitHub")))):
        s += feld(x, 24, 190, 132, HELL if k != 1 else "#dcebfb", BLAU if k == 1 else LINIE) + nummer(x + 24, 48, k + 1, BLAU) + t(x + 44, 54, kopf, 17, fett=True)
        s += "".join(t(x + 18, 88 + 23 * j, u, eng(u, 172, 13.5), GRAU) for j, u in enumerate(z))
    s += pfeil(213, 90, 267, 90) + pfeil(463, 90, 517, 90) + t(240, 80, "Abgleich", 11, GRAU, anker="middle") + t(490, 80, "Sichern", 11, GRAU, anker="middle")
    return svg(730, 180, s)


def begriffe():
    i = Iso(122, 160, 1.5); s = ""
    winkel = lambda x, y, z: i.quader(x, y, z, 10, 10, 8, ("#fff", "#f7c79f", AKZENT))
    s += i.quader(0, 0, 0, 80, 56, 5) + "".join(winkel(x, y, 5) for x, y in ((4, 4), (66, 4), (4, 42), (66, 42))) + i.quader(0, 0, 58, 80, 56, 5)
    s += t(140, 298, "Die Baugruppe in 3D", 12, GRAU, anker="middle")
    s += feld(300, 24, 180, 46, "#dcebfb", BLAU) + t(314, 43, "CI  Baugruppe", 11.5, BLAU, True) + t(314, 60, "Kiste", 14, fett=True)
    for k, y in enumerate((92, 134, 176, 218, 260)):
        teil = k == 0; ds = 104 if teil else 206
        s += '<path d="M312 %d V%d H330" fill="none" stroke="%s" stroke-width="1.6"/>' % (70 if k == 0 else 92, y + 16, LINIE)
        s += feld(330, y, 150, 32, "#fff", LINIE, 6) + t(342, y + 14, "LO-000%d" % (k + 1), 11.5, GRAU, True) + t(342, y + 27, "Lage %s" % ("0 / 0 / 58", "4 / 4 / 5", "66 / 4 / 5", "4 / 42 / 5", "66 / 42 / 5")[k], 11, GRAU)
        s += pfeil(482, y + 16, 556, ds + (0 if teil else (k - 2.5) * 6), GRAU)
    s += feld(560, 80, 170, 48, HELL, LINIE) + t(574, 99, "DS  Teil", 11.5, BLAU, True) + t(574, 117, "Deckel", 14, fett=True)
    s += feld(560, 182, 170, 48, "#fdeee1", AKZENT) + t(574, 201, "DS  Teil", 11.5, "#b85c17", True) + t(574, 219, "Winkel, 4-mal verbaut", 14, fett=True)
    return svg(750, 316, s)


def zahnrad(x, y):
    return '<circle cx="%d" cy="%d" r="6.5" fill="none" stroke="%s" stroke-width="3.4" stroke-dasharray="2.9 2.2"/><circle cx="%d" cy="%d" r="4.6" fill="none" stroke="%s" stroke-width="1.8"/>' % (x, y, GRAU, x, y, GRAU)


def baum():
    s = feld(8, 8, 714, 234, "#fbfcfe")
    x = 24
    for n, (k, w) in enumerate((("Teil hinzufügen", 116), ("In Blender öffnen", 128), ("3D-Ansicht", 88), ("Stückliste", 88), ("Mehr ▾", 70))):
        w = max(w, round(len(wort(k)) * 6.2 + 20))
        s += feld(x, 54, w, 28, BLAU if n == 0 else "#e9eef4", "none", 5) + t(x + w / 2, 73, k, 12.5, "#fff" if n == 0 else TINTE, anker="middle"); x += w + 8
    d = max(0, round(len(wort("Baugruppe")) * 6.8 + 32) - 96); dt = d + max(0, round(len(wort("Tiefe")) * 6.8 + 8) - 42)
    s += t(24, 38, "Baugruppe", 13) + feld(96 + d, 20, 190, 26, "#fff", LINIE, 5) + t(106 + d, 38, "Kiste (XY-CI-0001)", 12.5) + t(302 + d, 38, "Tiefe", 13) + feld(338 + dt, 20, 44, 26, "#fff", LINIE, 5) + t(348 + dt, 38, "2", 12.5) + zahnrad(696, 33)
    mono, x0 = "Consolas, monospace", x
    zeilen = ((112, 24, "▾", "", "XY-CI-0001", "Kiste", ""), (140, 48, "", "1 Stück", "XY-DS-0001", "Deckel", ""), (168, 48, "", "4 Stück", "XY-DS-0002", "Winkel", "4 Einbaustellen ▾"))
    for y, x, auf, m, nr, n, e in zeilen:
        s += '<line x1="24" y1="%d" x2="706" y2="%d" stroke="#e3e9f0"/>' % (y + 9, y + 9) + t(x, y, auf, 12) + t(x + 16, y, m, 13) + t(x + (84 if m else 20), y, nr, 12.5, GRAU, schrift=mono)
        s += t(x + (172 if m else 108), y, n, 13.5, BLAU, True) + t(x + 236, y, e, 12.5, BLAU)
    for y, nr, l in ((194, "XY-LO-0002", "Lage 4 / 4 / 5 mm"), (218, "XY-LO-0003", "Lage 66 / 4 / 5 mm, gedreht 0 / 0 / 90°")):
        s += t(132, y, nr, 12, GRAU, schrift=mono) + t(220, y, l, 12.5, BLAU)
    s += nummer(404 + dt, 33, 1) + nummer(x0 + 12, 68, 2) + nummer(414, 164, 3)
    return svg(730, 250, s)


def blender():
    s = feld(8, 8, 484, 244, "#3a3d42", "none") + "".join('<path d="M8 %d L330 %d" stroke="#4a4e55"/><path d="M%d 252 L%d 60" stroke="#4a4e55"/>' % (80 + 34 * k, 60 + 34 * k, 10 + 64 * k, 60 + 64 * k) for k in range(5))
    i = Iso(170, 130, 1.5, "#ffa14a", 1.8, ("#d9dde2", "#aeb5bd", "#8b939c")); s += i.quader(0, 0, 0, 70, 50, 10)
    s += feld(322, 16, 140, 226, "#2b2d31", "#1d1f22", 6) + '<rect x="464" y="16" width="22" height="62" rx="4" fill="#232528"/>' + feld(464, 84, 22, 50, BLAU, "none", 4)
    s += '<text transform="translate(479 109) rotate(-90)" text-anchor="middle" font-size="10.5" fill="#fff" font-weight="600">Blendwerk</text>'
    s += t(334, 38, "Blendwerk", 13, "#fff", True) + "".join(t(334, y, u, 11, "#c9ced6") for y, u in ((62, "Deckel hat keine"), (78, "Teilenummer")))
    for y, u in ((92, "Teilenummer vergeben"), (136, "Abgleich jetzt starten")):
        s += feld(332, y, 122, 26, "#54585f", "none", 5) + t(393, y + 17, u, eng(u, 116, 10.5), "#fff", anker="middle")
    s += nummer(326, 105, 2) + nummer(475, 148, 1)
    s += t(512, 60, "1  Taste N, dann", 13.5, TINTE) + t(530, 78, "Reiter Blendwerk", 13.5, TINTE) + t(512, 112, "2  Teil auswählen und", 13.5, TINTE) + t(530, 130, "die Nummer vergeben", 13.5, TINTE)
    return svg(690, 260, s)


BILDER = {"Ablauf": ablauf, "Begriffe": begriffe, "Strukturbaum": baum, "Blender": blender}
if __name__ == "__main__":
    import plm_blatt as pb
    from plm_sprache import HANDBUCH
    setup = lambda l: os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "setup", "vault" if l == "en" else "vault_" + l, "Projekte", "PLM", "Vorschau")
    for l, titel in HANDBUCH.items():
        ziel = os.path.join(pb.cfg["vault"], pb.cfg["note_dir"], "Vorschau") if l == "de" else setup(l)
        woerter.clear(); woerter.update(WOERTER.get(l, {})); os.makedirs(ziel, exist_ok=True)
        for name, f in BILDER.items():
            with open(os.path.join(ziel, "Blendwerk-%s_%s.svg" % (titel, name)), "w", encoding="utf-8", newline="\n") as fh:
                fh.write(f())
            print(titel, name)
