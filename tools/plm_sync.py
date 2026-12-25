"""PLM-Abgleich Blender -> Obsidian-Vault.  Aufruf:  python plm_sync.py [--no-thumbs]

Liest plm_config.json, lässt Blender (headless, ohne zu speichern) die genannten Objekte vermessen,
schreibt je DS-Notiz einen abgegrenzten Block <!-- plm-auto:start --> ... <!-- plm-auto:end -->
(Handgeschriebenes bleibt unangetastet), kopiert Vorschaubilder in den Vault und prüft Dateinamen.
Fehlt eine Notiz, wird sie NICHT angelegt, sondern im Bericht als 'neu erkannt' gemeldet.
Löscht nichts.
"""
import json, os, re, shutil, subprocess, sys, datetime, tempfile, time
from plm_sprache import tr, KOMMA, TAUSENDER, abschnitt

import plm_lo, plm_name

HERE = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(os.path.join(HERE, "plm_config.json"), encoding="utf-8"))
thumbs_on = "--no-thumbs" not in sys.argv
vault = cfg["vault"]
note_dir = os.path.join(vault, cfg["note_dir"])
img_dir = os.path.join(vault, cfg["image_dir"])
os.makedirs(img_dir, exist_ok=True)
S, E = "<!-- plm-auto:start -->", "<!-- plm-auto:end -->"
jetzt = datetime.datetime.now().strftime("%d.%m.%Y %H:%M")
report = []
# PLM-20: letzter gemessener Stand je Teil und noch nicht eingecheckte Änderungen (nur hier, nicht in den Notizen)
STAND = os.path.join(HERE, "plm_stand.json")
stand = plm_lo.lies_json(STAND)
bearbeitet = []  # (Teilenummer, Notiz, Blender-Datei) für das Änderungsprotokoll
gemessen = set()  # Teilenummern, deren Stand dieser Lauf fortschreibt

def stand_schreiben():
    """Nur die Teile dieses Laufs eintragen: Ein Umzug kann die Datei seit dem Start geändert haben."""
    um = plm_lo.lies_json(os.path.join(HERE, "plm_config.json")).get("umgezogen", {}); neu = plm_lo.lies_json(STAND)
    neu.update((um.get(k, k), stand[k]) for k in gemessen)
    plm_lo.schreibe_json(STAND, neu, 1)


def find_note(key):
    for root, ds, files in os.walk(note_dir):
        ds[:] = [d for d in ds if d not in ("Backlog", "Baselines", "Stücklisten", "Export", "templates", "Zeichnungen", "Vorschau")]
        for f in files:
            if f.endswith(".md"):
                p = os.path.join(root, f)
                with open(p, encoding="utf-8", errors="replace") as fh:
                    if key in re.findall(plm_lo.NUMMER, fh.read().split("\n---", 1)[0], re.M):
                        return p
    return None

de = lambda v: "–" if v is None else ("%.1f" % v).replace(".", KOMMA)


los = plm_lo.alle_los(note_dir)  # PLM-31


def nummer_von(name):
    """Teilenummer zu einer Teil- oder Baugruppen-Notiz."""
    for dp, _, fs in os.walk(note_dir):
        if name and name + ".md" in fs and "Backlog" not in dp:
            nr = plm_lo.kopf(os.path.join(dp, name + ".md")).get("teilenummer")
            if nr:
                return str(nr)
    return None


def praefix(ci):
    m = re.match(r"([A-Z]{2,4})-", nummer_von(ci) or "")
    return m.group(1) if m else None


def dichte(material):
    """Dichte in g/cm³ aus plm_config.json 'dichten', passend zum Anfang des Materialnamens (z. B. 'PETG (FDM)')."""
    m = str(material or "").upper()
    for k, v in sorted(cfg.get("dichten", {}).items(), key=lambda kv: -len(kv[0])):
        if m.startswith(k.upper()):
            return k, v
    return None, None


def gewicht_text(info):
    vol, (mat, rho) = info.get("volumen_cm3"), dichte(info.get("_material"))
    if vol is None:
        return "–"
    if rho is None:
        m = info.get("_material")
        return tr("Dichte von %s fehlt noch: in den Einstellungen von Obsidian unter Blendwerk, „Materialien“") % m if m else tr("Werkstoff fehlt noch: im Strukturbaum Rechtsklick auf das Teil, „Eigenschaften ändern“")
    info["_masse_g"] = round(vol * rho, 1)
    return tr("%s g (%s, %s g/cm³; gedruckt weniger, je nach Füllung)") % (de(info["_masse_g"]), mat, str(rho).replace(".", KOMMA))


def set_fm(path, werte):
    """Automatische Felder im Frontmatter setzen (nur die genannten)."""
    t = open(path, encoding="utf-8").read()
    m = re.match(r"---\r?\n(.*?)\r?\n---", t, re.S)
    if not m:
        return
    fm = m.group(1)
    for k, v in werte.items():
        if v is None:
            continue
        line = "%s: %s" % (k, v)
        fm = re.sub(r"^%s:.*$" % k, lambda _: line, fm, flags=re.M) if re.search(r"^%s:" % k, fm, re.M) else fm + "\n" + line
    t2 = t[:m.start(1)] + fm + t[m.end(1):]
    if t2 != t:
        with open(path, "w", encoding="utf-8", newline="") as fh:
            fh.write(t2)


def block(key, info, blend, mtime):
    if not info.get("gefunden"):
        return tr("%s\n**Abgleich %s:** in `%s` nicht gefunden (Objektname geändert?).\n%s") % (S, jetzt, os.path.basename(blend), E)
    b, br, h = (("%g" % v).replace(".", KOMMA) for v in info["masse_mm"])
    props = info.get("eigenschaften") or {}
    lines = [S, tr("**Abgleich mit Blender (%s)** – automatisch, nicht von Hand ändern.") % jetzt, "",
             tr("| Messwert | Wert |"), "|---|---|",
             tr("| Blender-Datei | `%s` (gespeichert %s) |") % (os.path.basename(blend), mtime.replace("T", " ")),
             tr("| Maße B × T × H | %s × %s × %s mm |") % (b, br, h),
             tr("| Dreiecke | %s |") % format(info["dreiecke"], ",").replace(",", TAUSENDER),
             tr("| Volumen | %s cm³%s |") % (de(info.get("volumen_cm3")), "" if not info.get("offene_kanten") else
                                          tr(" (Mesh nicht geschlossen, %d offene Kanten, Wert unsicher)") % info["offene_kanten"]),
             tr("| Gewicht als Vollkörper | %s |") % gewicht_text(info),
             tr("| Teilenummer in Blender | %s |") % (props.get("teilenummer") or tr("nicht gesetzt")),
             tr("| Revision in Blender | %s |") % (props.get("revision") or tr("nicht gesetzt"))]
    if info.get("vorschau"):
        lines += ["", "![[%s|320]]" % os.path.basename(info["vorschau"])]
    lines.append(E)
    return "\n".join(lines)

def apply(path, new_block):
    with open(path, encoding="utf-8") as fh:
        t = fh.read()
    if S in t and E in t:
        t2 = re.sub(re.escape(S) + r".*?" + re.escape(E), lambda m: new_block, t, flags=re.S)
    else:
        marker = abschnitt(t, "Verwendet in")
        sec = "\n## " + tr("Abgleich mit Blender") + "\n\n" + new_block + "\n"
        t2 = t.replace(marker, sec + marker, 1) if marker else t.rstrip() + "\n" + sec
    if t2 != t:
        with open(path, "w", encoding="utf-8", newline="") as fh:
            fh.write(t2)
    return t2 != t

if "--lock" in sys.argv:  # Sperrvermerk des Blender-Add-ons: beim Beenden entfernen, auch nach Fehlern
    import atexit
    _lock = sys.argv[sys.argv.index("--lock") + 1]
    _wartet = _lock + ".wartet"  # hier trägt die Erweiterung ein, was während eines Laufs gespeichert wird

    def _hole():
        """Wartende Dateien, jede einmal. Der Vermerk ist danach weg."""
        for _ in range(40):
            if not os.path.exists(_wartet):
                return []
            try:
                os.replace(_wartet, _wartet + ".da"); break
            except OSError:  # Blender schreibt gerade hinein
                time.sleep(0.05)
        else:
            return []
        with open(_wartet + ".da", encoding="utf-8") as fh:
            zeilen = list(dict.fromkeys(z.strip() for z in fh if z.strip()))
        os.remove(_wartet + ".da")
        return zeilen

    def _fertig():
        """Sperrvermerk entfernen oder, wenn inzwischen gespeichert wurde, gleich den nächsten Lauf starten."""
        rest = _hole()
        if not rest:
            if os.path.exists(_lock):
                os.remove(_lock)
            rest = _hole()  # genau dazwischen gespeichert
        if not rest:
            return
        with open(_lock, "w", encoding="utf-8") as fh:
            fh.write(rest[0])
        if rest[1:]:
            with open(_wartet, "a", encoding="utf-8") as fh:
                fh.write("".join(z + "\n" for z in rest[1:]))
        args = list(sys.argv); args[args.index("--blend") + 1] = rest[0]
        with open(_lock + ".log", "a", encoding="utf-8") as log:
            subprocess.Popen([sys.executable] + args, cwd=HERE, stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                             env=dict(os.environ, PYTHONIOENCODING="utf-8"), creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    atexit.register(_fertig)

only = None
if "--blend" in sys.argv:  # vom Blender-Add-on beim Speichern: nur diese Datei abgleichen
    only = os.path.normcase(os.path.abspath(sys.argv[sys.argv.index("--blend") + 1]))
jobs = [j for j in cfg.get("jobs", []) if only is None or os.path.normcase(os.path.abspath(j["blend"])) == only]
if only and not jobs:  # nicht eingetragen: Teile allein an ihrer Teilenummer in Blender erkennen
    jobs = [{"blend": sys.argv[sys.argv.index("--blend") + 1], "items": []}]
if only:
    report.append(tr("- Teilabgleich nach dem Speichern von `%s`, andere Dateien nicht geprüft.") % os.path.basename(jobs[0]["blend"]))

for job in jobs:
    blend = job["blend"]
    if not os.path.exists(blend):
        report.append(tr("- Blender-Datei fehlt: `%s`") % blend); continue
    tmp = tempfile.mkdtemp(prefix="plm_")
    out = os.path.join(tmp, "out.json")
    jf = os.path.join(tmp, "job.json")
    json.dump({"out": out, "thumbdir": os.path.join(tmp, "t"), "tag": "blend", "thumbs": thumbs_on, "discover": True, "bekannt": plm_lo.bekannt(los, nummer_von),
               "items": [{k: v for k, v in i.items() if k in ("key", "object", "collection")} for i in job["items"]]},
              open(jf, "w", encoding="utf-8"))
    try:
        r = subprocess.run([cfg["blender"], "-b", blend, "--factory-startup", "-P", os.path.join(HERE, "blender_probe.py"), "--", jf],
                           capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=900)
        aus = r.stderr or r.stdout
    except (OSError, subprocess.TimeoutExpired) as ex:
        aus = str(ex)
    if not os.path.exists(out):
        report.append(tr("- Blender-Lauf für `%s` fehlgeschlagen: %s") % (os.path.basename(blend), aus[-300:].replace("\n", " ")))
        shutil.rmtree(tmp, ignore_errors=True); continue
    res = json.load(open(out, encoding="utf-8"))
    for key, info in res["items"].items():
        note = find_note(key)
        if not note:
            report.append(tr("- **Neu erkannt, keine Notiz:** `%s` (%s)") % (key, os.path.basename(blend))); continue
        if key not in {i["key"] for i in job["items"]}:  # nur an der Teilenummer erkannt: gehört das Teil zu dieser Datei?
            feld = str(plm_lo.kopf(note).get("blender") or "").strip()
            if feld and os.path.basename(blend).lower() not in feld.lower():
                report.append(tr("- `%s` steht auch in `%s`, die Notiz nennt `%s`. Nicht überschrieben (Kopie?).")
                              % (key, os.path.basename(blend), feld)); continue
        if info.get("vorschau") and os.path.exists(info["vorschau"]):  # erst hier: das Bild einer Kopie darf das des Teils nicht ersetzen
            dst = os.path.join(img_dir, os.path.basename(info["vorschau"]))
            shutil.copyfile(info["vorschau"], dst)
            info["vorschau"] = dst
        material = str(plm_lo.kopf(note).get("material") or "").strip()
        if info.get("gefunden"):  # PLM-49
            gemessen.add(key)
            note, was = plm_name.abgleichen(note, info.get("benennungen") or [], stand.setdefault(key, {}), note_dir, vault)
            if was:
                report.append("- `%s` %s" % (key, was)); los[:] = plm_lo.alle_los(note_dir)
        info["_material"] = material
        changed = apply(note, block(key, info, blend, res["blend_mtime"]))
        if info.get("gefunden"):  # PLM-20: was hat sich seit dem letzten Abgleich geändert?
            num = lambda v: ("%g" % v).replace(".", KOMMA)
            neu = {"masse": " × ".join(num(x) for x in info["masse_mm"]), "dreiecke": info["dreiecke"],
                   "volumen": info.get("volumen_cm3"), "rev": (info.get("eigenschaften") or {}).get("revision")}
            alt = stand.get(key, {})
            diffs = []
            if alt.get("rev") is not None and alt["rev"] != neu["rev"]:
                diffs.append(tr("Revision in Blender %s → %s") % (alt["rev"], neu["rev"]))
            if alt.get("masse") and alt["masse"] != neu["masse"]:
                diffs.append(tr("Maße %s → %s mm") % (alt["masse"], neu["masse"]))
            if alt.get("volumen") is not None and neu["volumen"] is not None and abs(alt["volumen"] - neu["volumen"]) >= 0.01:
                diffs.append(tr("Volumen %s → %s cm³") % (num(alt["volumen"]), num(neu["volumen"])))
            if alt.get("dreiecke") is not None and alt["dreiecke"] != neu["dreiecke"] and not diffs:
                diffs.append(tr("Netz geändert (%s → %s Dreiecke)") % (alt["dreiecke"], neu["dreiecke"]))
            notiz_rev = str(plm_lo.kopf(note).get("revision") or "").strip()  # PLM-64
            if neu["rev"] and notiz_rev and str(neu["rev"]) != notiz_rev:
                if alt.get("rev") is not None and str(alt["rev"]) == notiz_rev:  # nur in Blender geändert: Notiz und Einbaustellen ziehen nach
                    import plm_revision
                    plm_revision.setze(note, str(neu["rev"]), "", plm_revision.eingebaut(los, os.path.basename(note)[:-3]), os.path.basename(blend))
                    report.append(tr("- `%s` Revision %s aus Blender übernommen") % (key, neu["rev"]))
                else:
                    report.append(tr("- `%s` Revision weicht ab: Blender %s, Obsidian %s. In Blender im Reiter Blendwerk übernehmen.") % (key, neu["rev"], notiz_rev))
            offen = alt.get("offen", [])
            if diffs:
                offen = offen + ["; ".join(diffs)]
            stand[key] = dict(alt, **neu); stand[key].update(offen=offen, blend=os.path.abspath(blend))
            bearbeitet.append((key, note, blend))
        if info.get("volumen_cm3") is not None:  # PLM-14: Masseneigenschaften für Stückliste und Ansichten
            set_fm(note, {"volumen_cm3": info["volumen_cm3"], "masse_g": info.get("_masse_g")})
        if info.get("einbau"):
            report.extend("- " + z for z in plm_lo.abgleichen(los, os.path.basename(note)[:-3], info["einbau"], praefix))
        props = info.get("eigenschaften") or {}
        flag = "" if props.get("teilenummer") else tr(" – Blender trägt noch keine Teilenummer")
        report.append("- `%s` %s: %s%s" % (key, os.path.basename(note)[:-3], tr("aktualisiert") if changed else tr("unverändert"), flag))
    shutil.rmtree(tmp, ignore_errors=True)

if only:  # offenes Blender zeigt danach nur noch die Lagen, die wirklich warten
    try:
        import plm_blender
        plm_blender.melde(jobs[0]["blend"])
    except Exception as ex:  # die Anzeige in Blender darf den Abgleich nie scheitern lassen
        print("Blender:", ex)

n_neu = plm_lo.nummerieren(los, praefix)
if n_neu:
    report.append(tr("- %d Verknüpfungen haben eine LO-Nummer bekommen.") % n_neu)

# Dateinamen: Exporte und Bilder müssen eine Revision (_vN) tragen
bad = []
nc = cfg.get("name_check") or {"folders": [p["ordner"] for p in cfg.get("projekte", {}).values() if p.get("ordner")]}
for folder in nc["folders"]:
    if not os.path.isdir(folder):  # z. B. Laufwerk nicht verbunden
        continue
    for f in sorted(os.listdir(folder)):
        p = os.path.join(folder, f)
        ext = os.path.splitext(f)[1].lower()
        if os.path.isfile(p) and ext in nc.get("extensions", (".stl", ".glb", ".gltf", ".3mf", ".step")) and not re.search(r"_v\d+(\.\d+)?(\D|$)", f) \
                and f not in nc.get("ignore", []):
            bad.append("`%s`" % os.path.relpath(p, nc.get("root") or os.path.dirname(folder)))

# Prüfregel: jede Teilenummer genau einmal (Vorlagen ohne Nummer zählen nicht)
seen = {}
for dp, _, fs in os.walk(note_dir):
    if "Baselines" in dp or "templates" in dp:
        continue
    for f in fs:
        if f.endswith(".md"):
            with open(os.path.join(dp, f), encoding="utf-8", errors="replace") as fh:
                for n in re.findall(plm_lo.NUMMER, fh.read().split("\n---", 1)[0], re.M):
                    seen.setdefault(n, []).append(f[:-3])
dups = ["`%s`: %s" % (n, ", ".join("[[%s]]" % x for x in v)) for n, v in sorted(seen.items()) if len(v) > 1]

with open(os.path.join(note_dir, "Abgleich.md"), "w", encoding="utf-8", newline="") as fh:
    fh.write(tr("---\ntags: [plm, generiert]\nstand: %s\n---\n\n# Abgleich Blender und Dateien\n\nErzeugt von `plm_sync.py` am %s. Nicht von Hand ändern, der nächste Lauf überschreibt die Datei.\n\n## Teile\n\n%s\n\n## Dateien ohne Revision im Namen\n\n%s\n\n## Doppelte Teilenummern\n\n%s\n")
             % (datetime.date.today().isoformat(), jetzt, "\n".join(report) or tr("- nichts zu tun"),
                "\n".join("- " + b for b in bad) if bad else tr("Keine. Alle Exporte und Bilder tragen eine Revision."),
                "\n".join("- " + d for d in dups) if dups else tr("Keine.")))
print("\n".join(report)); print("Ohne Revision:", bad)
stand_schreiben()

# Nach dem Speichern in Blender (--commit): die gespeicherte Datei im Git ihres Projekts einchecken und pushen
if only and "--commit" in sys.argv:
    blend = jobs[0]["blend"]
    for kz, p in cfg.get("projekte", {}).items():
        ordner, gd = p.get("ordner"), p.get("git_dir")
        if not (ordner and gd and os.path.normcase(os.path.abspath(blend)).startswith(os.path.normcase(os.path.abspath(ordner)) + os.sep)):
            continue
        rel = os.path.relpath(blend, ordner).replace("\\", "/")
        g = ["git", "--git-dir=" + gd, "--work-tree=" + ordner]
        subprocess.run(g + ["add", "--", rel], capture_output=True)
        if subprocess.run(g + ["diff", "--cached", "--quiet", "--", rel]).returncode == 0:
            print("Git: keine Änderung an", rel); break
        # PLM-20: je geändertem Teil eine Zeile und ein Trailer „PLM-Teil: <Nummer> <Revision>“ für das Protokoll
        teile = [(k, n) for k, n, b in bearbeitet if os.path.normcase(os.path.abspath(b)) == os.path.normcase(os.path.abspath(blend)) and stand.get(k, {}).get("offen")]
        def rev_der_notiz(n):  # ein Wort, so liest es das Protokoll wieder
            return re.sub(r"\s+", "_", str(plm_lo.kopf(n).get("revision") or "").strip()) or "?"
        msg = tr("Blender gespeichert: %s") % rel
        if teile:
            msg += "\n\n" + "\n".join("%s %s: %s" % (k, rev_der_notiz(n), " / ".join(stand[k]["offen"])) for k, n in teile)
            msg += "\n\n" + "\n".join("PLM-Teil: %s %s" % (k, rev_der_notiz(n)) for k, n in teile)
        r = subprocess.run(g + ["commit", "-q", "-F", "-", "--", rel], input=msg, capture_output=True, text=True, encoding="utf-8")
        if r.returncode == 0:
            for k, n in teile:
                stand[k]["offen"] = []
            stand_schreiben()
        print("Git:", "eingecheckt" if r.returncode == 0 else "Commit fehlgeschlagen " + (r.stderr or "")[-200:], rel)
        if r.returncode == 0 and subprocess.run(["git", "--git-dir=" + gd, "remote"], capture_output=True, text=True).stdout.strip():  # sonst nur lokal
            r = subprocess.run(["git", "--git-dir=" + gd, "push", "-q"], capture_output=True, text=True)
            print("Git: gepusht" if r.returncode == 0 else "Git: Push fehlgeschlagen " + (r.stderr or "")[-200:])
        break

# PLM-20: Änderungsprotokoll der abgeglichenen Teile aus dem Git-Log neu schreiben (nach einem Commit ist er schon drin)
try:
    import plm_protokoll
    for key, note, blend in bearbeitet:
        plm_protokoll.schreibe(note, key)
except Exception as ex:  # Protokoll darf den Abgleich nie scheitern lassen
    print("Protokoll:", ex)
