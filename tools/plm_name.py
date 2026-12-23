"""PLM-49: Benennung in Blender und Name der Notiz zusammenhalten.

Die Notiz heißt wie das Teil, in Blender steht der Name im Feld benennung. Gemerkt wird, wie beide beim letzten Abgleich hießen
(plm_stand.json: name, namen_blender). Hat sich nur Blender geändert, wird die Notiz mit allen Verweisen umbenannt. Hat sich auch die
Notiz geändert, wird nichts überschrieben, sondern gemeldet. Eingefrorene Stände und fertige Stücklisten behalten den alten Namen.
"""
import os, re
import plm_lo
from plm_sprache import tr

FEST = ("Baselines", "Stücklisten", "Export")


def dateiname(name):
    return re.sub(r'[\\/:*?"<>|#^\[\]]', "-", name).strip(" .")


def lies(p):
    with open(p, encoding="utf-8", newline="") as fh:
        return fh.read()


def schreib(p, t):
    with open(p, "w", encoding="utf-8", newline="") as fh:
        fh.write(t)


def notizen(ordner):
    for dp, ds, fs in os.walk(ordner):
        ds[:] = [d for d in ds if not d.startswith(".") and d not in FEST]
        for f in fs:
            if f.endswith(".md"):
                yield os.path.join(dp, f)


def titel(text):
    """Name aus der Überschrift „# Name (DS)“: So hieß das Teil beim Anlegen."""
    m = re.search(r"(?m)^# (.*?) \((?:DS|CI)\)[ \t]*\r?$", text)
    return dateiname(m.group(1)) if m else None


def entscheide(notiz, namen, alt, ueberschrift):
    """('gleich'|'neu'|'abweichend'|'beide', neuer Name). alt: gemerkter Stand, namen: Benennungen aller Objekte mit dieser Nummer."""
    namen = {n for n in (dateiname(str(x)) for x in namen) if n}
    if not namen or namen == {notiz}:
        return "gleich", None
    name = alt.get("name") or ueberschrift
    if not name:  # nichts gemerkt: Wer geändert hat, ist nicht zu erkennen
        return "abweichend", sorted(namen - {notiz})[0]
    neu = namen - set(alt.get("namen_blender") or [name]) - {notiz}
    if len(neu) == 1 and notiz == name:
        return "neu", neu.pop()
    if neu:
        return "beide", ", ".join(sorted(neu))
    return ("gleich", None) if notiz in namen else ("abweichend", sorted(namen)[0])


def umbenennen(pfad, neu, root, vault):
    """Notiz, ihre Verknüpfungen und alle Verweise umbenennen. Liefert den neuen Pfad. ValueError, wenn der Name vergeben ist."""
    alt = os.path.basename(pfad)[:-3]
    alle = list(notizen(root))
    if any(os.path.basename(p)[:-3].lower() == neu.lower() and p != pfad for p in alle):
        raise ValueError(tr("den Namen gibt es schon"))
    ziele = {pfad: neu}
    for p in alle:  # LO-Notizen tragen den Namen im Dateinamen: „LO Baugruppe - Teil 2“
        fm = plm_lo.kopf(p) if os.path.basename(p).startswith("LO ") else {}
        b = os.path.basename(p)[:-3]
        if plm_lo.link(fm.get("ds")) == alt:
            b = re.sub(r" - %s(?= \d+$|$)" % re.escape(alt), lambda _: " - " + neu, b)
        if plm_lo.link(fm.get("ci")) == alt:
            b = re.sub(r"^LO %s(?= - )" % re.escape(alt), lambda _: "LO " + neu, b)
        frei = b.lower() == os.path.basename(p)[:-3].lower() or not os.path.exists(os.path.join(os.path.dirname(p), b + ".md"))
        if b != os.path.basename(p)[:-3] and frei:
            ziele[p] = b
    # Verweise im ganzen Vault, solange der alte Name dort nur einmal vorkommt. Sonst könnten sie eine andere Notiz meinen.
    ueberall = list(notizen(vault))
    wo = ueberall if sum(os.path.basename(p)[:-3].lower() == alt.lower() for p in ueberall) == 1 else alle
    namen = {os.path.basename(p)[:-3].lower(): b for p, b in ziele.items()}
    verweis = re.compile(r"(\[\[(?:[^\]|#\\\r\n]*/)?)(%s)(?=[\]|#\\])" % "|".join(re.escape(n) for n in sorted(namen, key=len, reverse=True)), re.I)
    for p in wo:
        try:
            t = lies(p)
        except (OSError, UnicodeDecodeError):
            continue
        t2 = verweis.sub(lambda m: m.group(1) + namen[m.group(2).lower()], t)
        if p in ziele:
            t2 = re.sub(r"(?m)^# .*$", lambda m: m.group(0).replace(alt, neu), t2, count=1)
        if t2 != t:
            schreib(p, t2)
    for p, b in ziele.items():
        os.rename(p, os.path.join(os.path.dirname(p), b + ".md"))
    return os.path.join(os.path.dirname(pfad), neu + ".md")


def abgleichen(pfad, namen, stand, root, vault):
    """Ein Teil abgleichen. stand: Eintrag aus plm_stand.json, wird fortgeschrieben. Liefert (Pfad der Notiz, Meldung oder None)."""
    if not re.search(r"plm-(ds|ci)\b", lies(pfad).split("\n---", 1)[0]):
        return pfad, None
    notiz = os.path.basename(pfad)[:-3]
    was, neu = entscheide(notiz, namen, stand, titel(lies(pfad)))
    meldung = None
    if was == "neu":
        try:
            pfad = umbenennen(pfad, neu, root, vault)
            meldung = tr("Benennung aus Blender übernommen: „%s“ heißt jetzt „%s“") % (notiz, neu)
            notiz = neu
        except (OSError, ValueError) as ex:
            return pfad, tr("Benennung „%s“ aus Blender nicht übernommen: %s") % (neu, ex)
    elif was == "beide":
        return pfad, tr("Benennung in Blender und in Obsidian geändert, nichts überschrieben: Blender „%s“, Obsidian „%s“. Bitte auf beiden Seiten denselben Namen eintragen.") % (neu, notiz)
    elif was == "abweichend":
        return pfad, tr("Benennung weicht ab: Blender „%s“, Obsidian „%s“. Nichts geändert.") % (neu, notiz)
    if namen:
        stand.update(name=notiz, namen_blender=sorted({dateiname(str(n)) for n in namen}))
    return pfad, meldung
