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
    "Objekte umbenennen": "Rename objects",
    "Objekte so nennen wie ihre Einbaustellen in Obsidian. Strg+Z macht es rückgängig, gespeichert wird von Hand": "Name the objects like their positions in Obsidian. Ctrl+Z undoes it, saving is up to you",
    "%d Objekte umbenannt, bitte speichern": "%d objects renamed, please save",
    "Neue Namen aus Obsidian": "New names from Obsidian",
    "und %d weitere": "and %d more",
    "Umbenannt, bitte speichern": "Renamed, please save",
    "Projekt": "Project",
    "Art": "Type",
    "Teil (DS)": "Part (DS)",
    "Baugruppe (CI)": "Assembly (CI)",
    "Benennung": "Description",
    "Einhängen in": "Add to",
    "Noch nicht einhängen": "Do not add yet",
    "In dieser Baugruppe erscheint das Teil im Strukturbaum und in der Stückliste": "The part appears in the structure tree and the parts list of this assembly",
    "%s vergeben und in „%s“ eingehängt. Beim Speichern folgt der Abgleich.": "%s assigned and added to \"%s\". The sync follows when you save.",
    "Datei zuerst speichern": "Save the file first",
    "%s vergeben, Notiz angelegt. Beim Speichern folgt der Abgleich.": "%s assigned, note created. The sync follows when you save.",
    "Aus der Kopie wird ein eigenes Teil mit eigener Form: Änderungen wirken nicht mehr auf das Original. Danach „Teilenummer vergeben“": "Turn the copy into a part of its own with its own shape: changes no longer affect the original. Then use “Assign part number”",
    "Eigenes Teil daraus machen": "Make it a part of its own",
    "Nummer gelöst, jetzt „Teilenummer vergeben“": "Number released, now use “Assign part number”",
    "Kein Objekt gewählt": "No object selected",
    "Teilenummer": "Part number",
    "Revision": "Revision",
    "%d Einbaustellen": "%d positions",
    "%s hat keine Teilenummer": "%s has no part number",
    "Gleiche Objekte sind dasselbe Teil": "Identical objects are the same part",
    "Ein Teil mit mehreren Einbaustellen. Die Objekte teilen sich danach ein Netz": "One part with several positions. The objects share one mesh afterwards",
    "%d gleiche Objekte: ein Teil mit %d Einbaustellen": "%d identical objects: one part with %d positions",
    "Andere Form, bleibt ohne Nummer: %s": "Different shape, gets no number: %s",
    "%s vergeben, %d Einbaustellen. Beim Speichern folgt der Abgleich.": "%s assigned, %d positions. The sync follows when you save.",
    "Kein neues Teil: Das Objekt bekommt die Nummer des gleichen Teils": "No new part: the object gets the number of the identical part",
    "Dieselbe Form hat schon %s": "%s already has the same shape",
    "Als weitere Einbaustelle eintragen": "Add as a further position",
    "Als weitere Einbaustelle von %s": "Add as a further position of %s",
    "Die gewählten Objekte ohne Nummer werden Einbaustellen des nummerierten Teils. Sie müssen dieselbe Form haben und teilen sich danach ein Netz": "The selected objects without a number become positions of the numbered part. They need the same shape and share one mesh afterwards",
    "%s: %d neue Einbaustellen. Beim Speichern folgt der Abgleich.": "%s: %d new positions. The sync follows when you save.",
    "%s ist in dieser Datei nicht zu finden": "%s was not found in this file",
    "%s ist ausgeblendet": "%s is hidden",
    "%s kommt aus einer anderen Blender-Datei": "%s comes from another Blender file",
    "%s ist animiert, bitte von Hand verschieben": "%s is animated, please move it by hand",
    "%s hängt an einer Bedingung (Constraint) oder einem verzerrten Elternobjekt, bitte von Hand verschieben": "%s depends on a constraint or a skewed parent object, please move it by hand",
    "Übernehmen": "Apply",
    "Objekt an die Lage aus Obsidian verschieben. Strg+Z macht es rückgängig, gespeichert wird von Hand": "Move the object to the location from Obsidian. Ctrl+Z undoes it, you save by hand",
    "Objekt nicht gefunden": "Object not found",
    "%s verschoben, bitte speichern": "%s moved, please save",
    " (%d angehängte Objekte sind mitgewandert)": " (%d attached objects moved along)",
    "Verwerfen": "Discard",
    "Die neue Lage aus Obsidian vergessen, das Objekt bleibt, wo es ist": "Forget the new location from Obsidian, the object stays where it is",
    "Neue Lage aus Obsidian": "New location from Obsidian",
    "Verschoben, bitte speichern": "Moved, please save",
    "Ort: %s mm": "Location: %s mm",
    "Drehung: %s°": "Rotation: %s°"
}}

try:
    with open(os.path.join(os.path.expanduser("~"), "Blendwerk", "ort.json"), encoding="utf-8") as fh:
        _w = WOERTER.get(json.load(fh).get("sprache"), {})
except (OSError, ValueError):
    _w = {}


def tr(text):
    return _w.get(text, text)
