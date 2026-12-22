"""PLM-01, Teil 2 (läuft in Blender): Teilenummer und Revision als Custom Properties setzen
und das Ergebnis als KOPIE speichern. Die geöffnete Arbeitsdatei wird nie überschrieben.

Aufruf:
  blender.exe -b <datei.blend> --factory-startup -P blender_stamp.py -- <auftrag.json>

auftrag.json: {"copy": "<ziel.blend>", "out": "<ergebnis.json>", "items": [
    {"key": "KI-DS-0001", "object": "Kiste_Deckel", "revision": "v4", "benennung": "Kiste Deckel"} ]}
"""
import sys, json, os
import bpy

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
job = json.load(open(argv[0], encoding="utf-8"))
src = os.path.normcase(os.path.abspath(bpy.data.filepath))
dst = os.path.normcase(os.path.abspath(job["copy"]))
if src == dst:
    raise SystemExit("PLM|FEHLER|Ziel ist die Arbeitsdatei selbst, Abbruch.")

result = {"blend": bpy.data.filepath, "copy": job["copy"], "items": {}}
for item in job["items"]:
    ids = bpy.data.objects.get(item["object"]) if "object" in item else bpy.data.collections.get(item["collection"])
    if ids is None:
        result["items"][item["key"]] = {"gefunden": False}
        continue
    vorher = {k: ids.get(k) for k in ("teilenummer", "revision", "benennung")}
    ids["teilenummer"] = item["key"]
    ids["revision"] = item["revision"]
    if item.get("benennung"):
        ids["benennung"] = item["benennung"]
    result["items"][item["key"]] = {"gefunden": True, "vorher": vorher,
                                    "nachher": {k: ids.get(k) for k in ("teilenummer", "revision", "benennung")}}

# Die Kopie liegt im selben Ordner wie die Arbeitsdatei, damit relative Pfade beim Übernehmen gültig bleiben.
# copy=True: die Kopie wird geschrieben, die geladene Datei bleibt die Quelle.
bpy.ops.wm.save_as_mainfile(filepath=job["copy"], copy=True, relative_remap=False, compress=True)
json.dump(result, open(job["out"], "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("PLM|FERTIG|%s" % job["out"])
