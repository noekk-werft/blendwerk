"""Sprache wie im Obsidian-Plugin: "sprache" in ~/Blendwerk/ort.json. Neue Sprache: hier ein weiteres Wörterbuch eintragen."""
import json, os

WOERTER = {"en": {
    "Ordner der Skripte": "Script folder",
    "Leer lassen: Es gilt, was die Installation eingetragen hat": "Leave empty to use what the installation has set",
    "Vorschaubilder neu rendern": "Render new preview pictures",
    "Abgleich nach dem Speichern": "Sync after saving",
    "Nach dem Speichern in Git einchecken und pushen": "Back up after saving (commit and push with Git)",
    "Blendwerk-Skripte nicht gefunden, bitte Blendwerk installieren": "Blendwerk scripts not found, please install Blendwerk",
    "Abgleich läuft noch": "Sync is still running",
    "Abgleich jetzt starten": "Sync now",
    "Datei ist noch nicht gespeichert": "The file has not been saved yet",
    "Abgleich läuft im Hintergrund": "Sync is running in the background",
    "keine Antwort": "no answer",
    "Noch kein Projekt, bitte in Obsidian anlegen": "No project yet, please create one in Obsidian",
    "Nächste freie Teilenummer vergeben, Notiz in Obsidian anlegen und am aktiven Objekt eintragen": "Assign the next free part number, create the note in Obsidian and store the number on the active object",
    "Teilenummer vergeben": "Assign part number",
    "Projekt": "Project",
    "Art": "Type",
    "Teil (DS)": "Part (DS)",
    "Baugruppe (CI)": "Assembly (CI)",
    "Benennung": "Description",
    "Datei zuerst speichern": "Save the file first",
    "%s vergeben, Notiz angelegt. Beim Speichern folgt der Abgleich.": "%s assigned, note created. The sync follows when you save.",
    "Aus der Kopie wird ein eigenes Teil mit eigener Form: Änderungen wirken nicht mehr auf das Original. Danach „Teilenummer vergeben“": "Turn the copy into a part of its own with its own shape: changes no longer affect the original. Then use “Assign part number”",
    "Eigenes Teil daraus machen": "Make it a part of its own",
    "Nummer gelöst, jetzt „Teilenummer vergeben“": "Number released, now use “Assign part number”",
    "Kein Objekt gewählt": "No object selected",
    "Teilenummer": "Part number",
    "Revision": "Revision",
    "%d Einbaustellen": "%d positions",
    "%s hat keine Teilenummer": "%s has no part number"
}}

try:
    with open(os.path.join(os.path.expanduser("~"), "Blendwerk", "ort.json"), encoding="utf-8") as fh:
        _w = WOERTER.get(json.load(fh).get("sprache"), {})
except (OSError, ValueError):
    _w = {}


def tr(text):
    return _w.get(text, text)
