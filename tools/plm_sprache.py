"""Sprache der Ausgaben. Im Quelltext steht der deutsche Text, die Übersetzung liegt in lang/<kürzel>.json.

Welche Sprache gilt, steht als "sprache" in ~/Blendwerk/ort.json (dieselbe Einstellung wie im Plugin und in Blender),
für Tests übersteuert BLENDWERK_SPRACHE. Neue Sprache: Datei in lang/ anlegen, prüfen mit: python plm_sprache.py
Mit Land (nl-BE): Texte der Grundsprache, nur das Datum richtet sich nach dem Land.
"""
import glob, json, os

HERE = os.path.dirname(os.path.abspath(__file__))


def _lies(p):
    try:
        with open(p, encoding="utf-8-sig") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {}


ALLE = {os.path.basename(p)[:-5]: _lies(p) for p in glob.glob(os.path.join(HERE, "lang", "*.json"))}
SPRACHE = os.environ.get("BLENDWERK_SPRACHE") or _lies(os.path.join(os.path.expanduser("~"), "Blendwerk", "ort.json")).get("sprache") or "de"
GRUND = SPRACHE[:2]  # ohne Land
WOERTER = ALLE.get(GRUND, {})
KOMMA = "." if GRUND == "en" else ","
TAUSENDER = {"en": ",", "fr": "\u202f"}.get(GRUND, ".")
DATUM = {"de": "%d.%m.%Y", "nl": "%d-%m-%Y", "nl-BE": "%d/%m/%Y", "fr": "%d/%m/%Y", "fr-BE": "%d/%m/%Y"}.get(SPRACHE, "%Y-%m-%d")
HANDBUCH = {"de": "Handbuch", "en": "Handbook", "fr": "Manuel", "nl": "Handleiding"}  # Notiz Blendwerk-<Name>.md, PDF <Name>.pdf
WERTE = ("Stück", "aktiv", "offen", "entfallen", "in Arbeit", "Kaufteil", "Konstruktionsteil", "Baugruppe")


def tr(text):
    return WOERTER.get(text, text)


def anzeige(wert):
    """Feste Werte aus den Notizen (Einheit, Status, Art) übersetzt anzeigen. In den Notizen selbst bleiben sie deutsch."""
    return tr(wert) if wert in WERTE else wert


def abschnitt(text, *namen):
    """Erste vorhandene Überschrift '\\n## Name', egal in welcher Sprache die Notiz angelegt wurde. Sonst None."""
    for n in namen:
        for v in [n] + [w[n] for w in ALLE.values() if n in w]:
            if "\n## " + v in text:
                return "\n## " + v
    return None


if __name__ == "__main__":
    import ast, re, sys
    keys, fehler = set(), 0
    for p in glob.glob(os.path.join(HERE, "plm_*.py")):
        for n in ast.walk(ast.parse(open(p, encoding="utf-8").read())):
            if isinstance(n, ast.Call) and getattr(n.func, "id", "") == "tr" and n.args and isinstance(n.args[0], ast.Constant):
                keys.add(n.args[0].value)
    platz = lambda s: re.findall(r"%[-.\d]*[sdgfr%]", s)
    for l, w in ALLE.items():
        for k in sorted(keys | set(WERTE)):
            if k not in w or platz(k) != platz(w[k]):
                fehler += 1; print("%s: %s %r" % (l, "fehlt" if k not in w else "Platzhalter", k))
        print("%s: %d Texte, %d Fehler" % (l, len(keys), fehler))
    sys.exit(1 if fehler else 0)
