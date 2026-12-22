"""PLM-01: Teilenummer und Revision aus den DS-Notizen in die Blender-Dateien schreiben.

  python plm_stempeln.py               erzeugt je Blender-Datei einen Vorschlag  <name>_PLM-Vorschlag.blend
                                       im selben Ordner. Die Arbeitsdatei bleibt unverändert.
  python plm_stempeln.py --uebernehmen ersetzt die Arbeitsdatei durch den Vorschlag. Die bisherige Datei bleibt als
                                       <name>_vor-PLM-Stempel.blend daneben liegen. Verweigert, wenn die Arbeitsdatei
                                       nach dem Vorschlag noch gespeichert wurde.

  --blend <datei>                      nur diese Blender-Datei, sonst alle eingetragenen

Quelle für Revision und Benennung ist die DS-Notiz (Frontmatter teilenummer/revision, Titel = Dateiname).
"""
import json, os, re, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))
note_root = os.path.join(cfg["vault"], cfg["note_dir"])


if "--blend" in sys.argv:
    _nur = os.path.normcase(os.path.abspath(sys.argv[sys.argv.index("--blend") + 1]))
    cfg["jobs"] = [j for j in cfg["jobs"] if os.path.normcase(os.path.abspath(j["blend"])) == _nur]


def ds_notes():
    found = {}
    for dp, _, fs in os.walk(note_root):
        for f in fs:
            if not f.endswith(".md"):
                continue
            p = os.path.join(dp, f)
            head = open(p, encoding="utf-8").read().split("\n---", 1)[0]
            m = re.search(r"^teilenummer:\s*(\S+)\s*$", head, re.M)
            r = re.search(r"^revision:\s*(\S+)\s*$", head, re.M)
            if m and "plm-ds" in head:
                found[m.group(1)] = {"revision": r.group(1) if r else None, "benennung": f[:-3]}
    return found


def vorschlag_pfad(blend):
    stem, ext = os.path.splitext(blend)
    return stem + "_PLM-Vorschlag" + ext


def erzeugen():
    notes = ds_notes()
    tmp = tempfile.mkdtemp(prefix="plm_stamp_")
    for n, job in enumerate(cfg["jobs"]):
        items = []
        for it in job["items"]:
            info = notes.get(it["key"])
            if not info or not info["revision"]:
                print("- %s: keine DS-Notiz mit Revision gefunden, übersprungen" % it["key"]); continue
            items.append(dict(it, **info))
        jf = os.path.join(tmp, "job%d.json" % n); out = os.path.join(tmp, "res%d.json" % n)
        json.dump({"copy": vorschlag_pfad(job["blend"]), "out": out, "items": items}, open(jf, "w", encoding="utf-8"))
        r = subprocess.run([cfg["blender"], "-b", job["blend"], "--factory-startup", "-P",
                            os.path.join(HERE, "blender_stamp.py"), "--", jf], capture_output=True, text=True,
                           encoding="utf-8", errors="replace")
        if not os.path.exists(out):
            print("- FEHLER bei %s: %s" % (os.path.basename(job["blend"]), (r.stderr or r.stdout)[-400:])); continue
        res = json.load(open(out, encoding="utf-8"))
        print("Vorschlag: %s" % res["copy"])
        for key, v in res["items"].items():
            if not v["gefunden"]:
                print("  %s: Objekt nicht gefunden" % key)
            else:
                print("  %s: %s -> %s" % (key, v["vorher"], v["nachher"]))


def uebernehmen():
    for job in cfg["jobs"]:
        blend, vor = job["blend"], vorschlag_pfad(job["blend"])
        if not os.path.exists(vor):
            print("- kein Vorschlag für %s" % os.path.basename(blend)); continue
        if os.path.getmtime(blend) > os.path.getmtime(vor):
            print("- %s wurde nach dem Vorschlag gespeichert, nicht übernommen. Vorschlag neu erzeugen." % os.path.basename(blend)); continue
        stem, ext = os.path.splitext(blend)
        alt = stem + "_vor-PLM-Stempel" + ext
        if os.path.exists(alt):
            print("- %s existiert schon, nicht übernommen." % os.path.basename(alt)); continue
        os.rename(blend, alt)
        os.rename(vor, blend)
        print("Übernommen: %s (alte Fassung: %s)" % (os.path.basename(blend), os.path.basename(alt)))


if __name__ == "__main__":
    uebernehmen() if "--uebernehmen" in sys.argv else erzeugen()
