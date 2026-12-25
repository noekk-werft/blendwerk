"""PLM-Abgleich (PLM-02): Nach jedem Speichern einer .blend, die Teile mit Teilenummer enthält,
startet plm_sync.py für genau diese Datei im Hintergrund. Blender wartet nicht darauf.
Ein Sperrvermerk verhindert, dass mehrere Läufe gleichzeitig in die Notizen schreiben."""
import bpy, json, os, shutil, subprocess, tempfile, time
from . import gleich, verbindung
from .sprache import tr

LOCK = os.path.join(tempfile.gettempdir(), "plm_sync.lock")


class PlmPrefs(bpy.types.AddonPreferences):
    bl_idname = __package__
    tools: bpy.props.StringProperty(name=tr("Ordner der Skripte"), subtype="DIR_PATH", description=tr("Leer lassen: Es gilt, was die Installation eingetragen hat"))
    python: bpy.props.StringProperty(name="Python", description=tr("Leer lassen: Es gilt, was die Installation eingetragen hat"))
    thumbs: bpy.props.BoolProperty(name=tr("Vorschaubilder neu rendern"), default=True)
    active: bpy.props.BoolProperty(name=tr("Abgleich nach dem Speichern"), default=True)
    commit: bpy.props.BoolProperty(name=tr("Nach dem Speichern in Git einchecken und pushen"), default=True)

    def draw(self, context):
        for p in ("active", "commit", "thumbs", "tools", "python"):
            self.layout.prop(self, p)
        self.layout.operator("plm.abgleich_jetzt")


def prefs():
    return bpy.context.preferences.addons[__package__].preferences


def werkzeuge():
    """(Ordner der Skripte, Python): eigene Einstellung, sonst der Eintrag der Installation (plm_einrichten.py)"""
    p, ort = prefs(), {}
    try:
        with open(os.path.join(os.path.expanduser("~"), "Blendwerk", "ort.json"), encoding="utf-8-sig") as fh:
            ort = json.load(fh)
    except (OSError, ValueError):
        pass
    py = p.python or ort.get("python") or "python"
    return p.tools or ort.get("tools") or "", shutil.which(py) or py


def has_parts():
    return any(i.get("teilenummer") for i in list(bpy.data.objects) + list(bpy.data.collections))


def start_sync(blend):
    p = prefs()
    tools, py = werkzeuge()
    script = os.path.join(tools, "plm_sync.py")
    if not os.path.exists(script):
        print("PLM: plm_sync.py nicht gefunden:", script); return tr("Blendwerk-Skripte nicht gefunden, bitte Blendwerk installieren")
    if os.path.exists(LOCK) and time.time() - os.path.getmtime(LOCK) < 600:
        with open(LOCK + ".wartet", "a", encoding="utf-8") as fh:  # plm_sync.py holt die Datei am Ende seines Laufs nach
            fh.write(blend + "\n")
        print("PLM: Abgleich läuft noch, danach folgt", blend); return tr("Der Abgleich läuft noch, diese Datei kommt gleich danach dran")
    with open(LOCK, "w", encoding="utf-8") as fh:
        fh.write(blend)
    # plm_sync.py entfernt den Sperrvermerk selbst (--lock); kein Fenster, Blender wartet nicht
    args = [py, script, "--blend", blend, "--lock", LOCK] + ([] if p.thumbs else ["--no-thumbs"]) + (["--commit"] if p.commit else [])
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0) \
        | getattr(subprocess, "CREATE_BREAKAWAY_FROM_JOB", 0)
    log = open(LOCK + ".log", "w", encoding="utf-8")
    try:
        for f in (flags, flags & ~getattr(subprocess, "CREATE_BREAKAWAY_FROM_JOB", 0)):  # Ausbrechen aus dem Job kann verboten sein, dann ohne
            try:
                subprocess.Popen(args, cwd=tools, stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, creationflags=f, env=dict(os.environ, PYTHONIOENCODING="utf-8")); break
            except OSError as e:
                grund = e
        else:  # Python fehlt: der Sperrvermerk darf die nächsten Versuche nicht aufhalten
            os.remove(LOCK); print("PLM: Python startet nicht:", py, grund); return tr("Blendwerk-Skripte nicht gefunden, bitte Blendwerk installieren")
    finally:
        log.close()
    print("PLM: Abgleich gestartet für", blend)
    return None


@bpy.app.handlers.persistent
def on_save(*args):
    try:
        if verbindung.ganz():  # PLM-63: Die Teile stehen in ihren eigenen Dateien, hier gibt es nichts abzugleichen
            if not bpy.app.background:
                bpy.app.timers.register(lambda: verbindung.hinweis(tr("Gespeichert ist nur diese Ansicht. Teile änderst Du im Original.")), first_interval=0.3)
            return
        if not prefs().active or not has_parts():
            return
        blend = args[0] if args and isinstance(args[0], str) and args[0] else bpy.data.filepath
        if blend:
            start_sync(blend)
        hier = archiviert_hier(True)
        if hier and hier[0] not in _GEMELDET and not bpy.app.background:  # einmal je Sitzung reicht. Erst nach dem Speichern, nicht mittendrin
            _GEMELDET.add(hier[0]); bpy.app.timers.register(lambda: verbindung.hinweis(tr("%s ist archiviert, gespeichert ist trotzdem") % hier[1], "plm.projekt_zurueckholen"), first_interval=0.3)
    except Exception as e:  # Speichern darf nie am Abgleich scheitern
        print("PLM: Abgleich nicht gestartet:", e)


class PLM_OT_abgleich_jetzt(bpy.types.Operator):
    bl_idname = "plm.abgleich_jetzt"
    bl_label = tr("Abgleich jetzt starten")

    def execute(self, context):
        if not bpy.data.filepath:
            self.report({"WARNING"}, tr("Datei ist noch nicht gespeichert")); return {"CANCELLED"}
        err = start_sync(bpy.data.filepath)
        self.report({"WARNING"} if err else {"INFO"}, err or tr("Abgleich läuft im Hintergrund"))
        return {"FINISHED"}


def run_neu(*args, skript="plm_neu.py", sekunden=60):
    """plm_neu.py oder ein anderes Skript aufrufen, Antwort ist eine JSON-Zeile."""
    tools, py = werkzeuge()
    if not os.path.exists(os.path.join(tools, skript)):
        return {"fehler": tr("Blendwerk-Skripte nicht gefunden, bitte Blendwerk installieren")}
    try:
        r = subprocess.run([py, os.path.join(tools, skript), *args], cwd=tools,
                           capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=sekunden,
                           env=dict(os.environ, PYTHONIOENCODING="utf-8"), creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except (OSError, subprocess.TimeoutExpired) as e:  # Python fehlt oder antwortet nicht
        return {"fehler": str(e)[-300:]}
    try:
        return json.loads(r.stdout.strip().splitlines()[-1])
    except Exception:
        return {"fehler": (r.stderr or r.stdout or tr("keine Antwort"))[-300:]}


_PROJEKTE, _BAUGRUPPEN, _ORDNER, _AUSWAHL, _ZULETZT, _ARCHIV = [], {}, {}, {}, {}, {}
_WAHL = [0, [], ""]  # für das Fenster: Zahl der gleichen und Namen der abweichenden Objekte, gleiches Teil mit Nummer
LOSE = "-"
EIGEN = gleich.EIGEN


def lade_listen():
    """Projekte und Baugruppen einmal je Fenster holen, nicht bei jedem Neuzeichnen."""
    _PROJEKTE.clear(); _BAUGRUPPEN.clear(); _ORDNER.clear(); _AUSWAHL.clear(); _ARCHIV.clear()
    res, cis = run_neu("--projekte"), run_neu("--baugruppen")
    grund = res.get("fehler"); res = {} if grund else res
    _ORDNER.update({k: v.get("ordner") or "" for k, v in res.items()}); _ARCHIV.update({k: v.get("name", k) for k, v in res.items() if v.get("archiviert")})
    hier = projekt_der_datei(bpy.data.filepath)
    _PROJEKTE.extend((k, "%s (%s)" % (v.get("name", k), k), "") for k, v in res.items() if k not in _ARCHIV or k == hier)
    if "fehler" not in cis:
        _BAUGRUPPEN.update(cis)
    if not _PROJEKTE:
        _PROJEKTE.append((LOSE, grund or tr("Noch kein Projekt, bitte in Obsidian anlegen"), ""))


def projekt_items(self, context):
    if not _PROJEKTE:
        lade_listen()
    return _PROJEKTE


def baugruppe_items(self, context):
    """Baugruppen des gewählten Projekts, die zuletzt benutzte zuerst"""
    projekt_items(self, context); k = self.projekt
    if k not in _AUSWAHL:  # Blender braucht die Texte dauerhaft im Speicher
        cis = sorted((nr for nr in _BAUGRUPPEN if nr.split("-")[0] == k), key=lambda nr: (nr != _ZULETZT.get(k), nr))
        _AUSWAHL[k] = [(nr, "%s (%s)" % (_BAUGRUPPEN[nr], nr), "") for nr in cis] + [(LOSE, tr("Noch nicht einhängen"), "")]
    return _AUSWAHL[k]


def projekt_gewechselt(self, context):
    self.baugruppe = baugruppe_items(self, context)[0][0]


def projekt_der_datei(blend, ordner=None):
    """Projekt, in dessen Ordner die geöffnete Datei liegt"""
    norm = lambda p: os.path.normcase(os.path.abspath(p)).rstrip(os.sep) + os.sep
    return next((k for k, o in (_ORDNER if ordner is None else ordner).items() if o and blend and norm(blend).startswith(norm(o))), None)


_STAND, _GEMELDET = [0, "", None], set()


def archiviert_hier(frisch=False):
    """PLM-42: (Kürzel, Name), wenn die offene Datei zu einem archivierten Projekt gehört. Der Reiter fragt bei jedem Zeichnen, gelesen wird alle paar Sekunden."""
    blend = bpy.data.filepath
    if frisch or _STAND[1] != blend or time.time() - _STAND[0] > 5:
        try:
            with open(os.path.join(werkzeuge()[0], "plm_config.json"), encoding="utf-8") as fh:
                p = json.load(fh).get("projekte", {})
        except (OSError, ValueError):
            p = {}
        k = projekt_der_datei(blend, {k: v.get("ordner") for k, v in p.items()})
        _STAND[:] = time.time(), blend, (k, p[k].get("name", k)) if k and p[k].get("archiviert") else None
    return _STAND[2]


class PLM_OT_projekt_zurueckholen(bpy.types.Operator):
    bl_idname = "plm.projekt_zurueckholen"
    bl_label = tr("Projekt zurückholen")
    bl_description = tr("Das Projekt steht danach wieder in allen Listen")

    def execute(self, context):
        hier = archiviert_hier(True)
        res = run_neu("--zurueckholen", hier[0], skript="plm_projekt.py") if hier else {}
        archiviert_hier(True)
        if "fehler" in res:
            self.report({"ERROR"}, res["fehler"]); return {"CANCELLED"}
        if hier:
            self.report({"INFO"}, tr("%s ist wieder aktiv") % hier[1])
        return {"FINISHED"}


class PLM_OT_nummer_vergeben(bpy.types.Operator):
    bl_idname = "plm.nummer_vergeben"
    bl_description = tr("Nächste freie Teilenummer vergeben, Notiz in Obsidian anlegen und am aktiven Objekt eintragen")
    bl_label = tr("Teilenummer vergeben")
    bl_options = {"REGISTER", "UNDO"}
    projekt: bpy.props.EnumProperty(name=tr("Projekt"), items=projekt_items, update=projekt_gewechselt)
    art: bpy.props.EnumProperty(name=tr("Art"), items=[("DS", tr("Teil (DS)"), ""), ("CI", tr("Baugruppe (CI)"), "")])
    baugruppe: bpy.props.EnumProperty(name=tr("Einhängen in"), description=tr("In dieser Baugruppe erscheint das Teil im Strukturbaum und in der Stückliste"), items=baugruppe_items)
    benennung: bpy.props.StringProperty(name=tr("Benennung"))
    revision: bpy.props.StringProperty(name=tr("Revision"), default="v1")
    mehrere: bpy.props.BoolProperty(name=tr("Gleiche Objekte sind dasselbe Teil"), description=tr("Ein Teil mit mehreren Einbaustellen. Die Objekte teilen sich danach ein Netz"), default=True)
    vorhanden: bpy.props.BoolProperty(name=tr("Als weitere Einbaustelle eintragen"), description=tr("Kein neues Teil: Das Objekt bekommt die Nummer des gleichen Teils"), default=False)

    @classmethod
    def poll(cls, context):
        o = context.active_object
        return o is not None and not o.get("teilenummer")

    def invoke(self, context, event):
        self.benennung = context.active_object.name.replace("_", " ")
        lade_listen()
        if _PROJEKTE[0][0] == LOSE:
            self.report({"ERROR"}, _PROJEKTE[0][1]); return {"CANCELLED"}
        gleiche, anders = gleich.sortiere(context.active_object, context.selected_objects) if context.mode == "OBJECT" else ([], [])
        ref = gleich.bekannt(context.active_object) if context.mode == "OBJECT" else None
        _WAHL[:] = len(gleiche), [o.name for o in anders], ref["teilenummer"] if ref else ""
        self.vorhanden = bool(ref) and not context.active_object.get(EIGEN)  # wer gerade „Eigenes Teil daraus machen“ gewählt hat, will eine neue Nummer
        self.projekt = projekt_der_datei(bpy.data.filepath) or _PROJEKTE[0][0]; projekt_gewechselt(self, context)
        return context.window_manager.invoke_props_dialog(self, width=400)

    def draw(self, context):
        if _WAHL[2]:
            self.layout.label(text=tr("Dieselbe Form hat schon %s") % _WAHL[2], icon="INFO")
            self.layout.prop(self, "vorhanden", text=tr("Als weitere Einbaustelle von %s") % _WAHL[2])
        col = self.layout.column(); col.use_property_split = True; col.use_property_decorate = False
        col.enabled = not (_WAHL[2] and self.vorhanden)
        for k in ("projekt", "art", "benennung", "revision") + (("baugruppe",) if self.art == "DS" else ()):
            col.prop(self, k)
        if self.art == "DS" and _WAHL[0]:
            self.layout.prop(self, "mehrere", text=tr("%d gleiche Objekte: ein Teil mit %d Einbaustellen") % (_WAHL[0] + 1, _WAHL[0] + 1))
        if self.projekt in _ARCHIV:
            self.layout.label(text=tr("%s ist archiviert, mit der neuen Nummer wird es wieder aktiv") % _ARCHIV[self.projekt], icon="INFO")
        if self.art == "DS" and _WAHL[1]:
            self.layout.label(text=tr("Andere Form, bleibt ohne Nummer: %s") % gleich.namen(_WAHL[1]), icon="INFO")

    def execute(self, context):
        if not bpy.data.filepath:
            self.report({"ERROR"}, tr("Datei zuerst speichern")); return {"CANCELLED"}
        o = context.active_object
        ref = gleich.bekannt(o) if self.vorhanden and context.mode == "OBJECT" else None
        if ref:
            n = gleich.verbinde_alle(ref, [o] + (context.selected_objects if self.mehrere else []))[0]
            if not n:
                self.report({"ERROR"}, tr("Andere Form, bleibt ohne Nummer: %s") % o.name); return {"CANCELLED"}
            self.report({"INFO"}, tr("%s: %d neue Einbaustellen. Beim Speichern folgt der Abgleich.") % (ref["teilenummer"], n))
            return {"FINISHED"}
        ziel = self.baugruppe if self.art == "DS" and self.baugruppe not in ("", LOSE) else ""
        res = run_neu("--projekt", self.projekt, "--art", self.art, "--name=" + self.benennung.strip(),
                      "--revision=" + (self.revision.strip() or "v1"), "--blend", bpy.data.filepath, "--objekt=" + o.name, *(("--baugruppe", ziel) if ziel else ()))
        if "fehler" in res:
            self.report({"ERROR"}, res["fehler"]); return {"CANCELLED"}
        o["teilenummer"], o["revision"], o["benennung"] = res["teilenummer"], res["revision"], res["benennung"]
        if EIGEN in o:
            del o[EIGEN]
        n = gleich.verbinde_alle(o, context.selected_objects)[0] + 1 if self.art == "DS" and self.mehrere and context.mode == "OBJECT" else 1
        if ziel:
            _ZULETZT[self.projekt] = ziel
        if res.get("hinweis"):
            self.report({"WARNING"}, res["hinweis"])
        elif n > 1:
            self.report({"INFO"}, tr("%s vergeben, %d Einbaustellen. Beim Speichern folgt der Abgleich.") % (res["teilenummer"], n))
        elif res.get("lo"):
            self.report({"INFO"}, tr("%s vergeben und in „%s“ eingehängt. Beim Speichern folgt der Abgleich.") % (res["teilenummer"], res["baugruppe"]))
        else:
            self.report({"INFO"}, tr("%s vergeben, Notiz angelegt. Beim Speichern folgt der Abgleich.") % res["teilenummer"])
        return {"FINISHED"}


class PLM_OT_nummer_loesen(bpy.types.Operator):
    bl_idname = "plm.nummer_loesen"
    bl_description = tr("Aus der Kopie wird ein eigenes Teil mit eigener Form: Änderungen wirken nicht mehr auf das Original. Danach „Teilenummer vergeben“")
    bl_label = tr("Eigenes Teil daraus machen")
    bl_options = {"REGISTER", "UNDO"}

    @classmethod
    def poll(cls, context):
        o = context.active_object
        nr = o.get("teilenummer") if o else None
        return bool(nr) and any(x is not o and x.get("teilenummer") == nr for x in bpy.data.objects)

    def execute(self, context):
        o = context.active_object
        for k in ("teilenummer", "revision", "benennung"):
            if k in o:
                del o[k]
        if o.data and o.data.users > 1:
            o.data = o.data.copy()  # sonst ändert sich das Original beim Bearbeiten mit
        o[EIGEN] = True
        self.report({"INFO"}, tr("Nummer gelöst, jetzt „Teilenummer vergeben“"))
        return {"FINISHED"}


class PLM_OT_original_oeffnen(bpy.types.Operator):
    bl_idname = "plm.original_oeffnen"
    bl_label = tr("Original öffnen")
    bl_description = tr("Öffnet die Blender-Datei, in der dieses Teil konstruiert ist")

    @classmethod
    def poll(cls, context):
        return bool(context.active_object and context.active_object.get("teilenummer"))

    def execute(self, context):
        o = context.active_object
        res = run_neu("--oeffnen", o["teilenummer"], "--objekt=" + str(o.get("objekt") or ""), skript="plm_blender.py")
        if "fehler" in res:
            self.report({"ERROR"}, res["fehler"]); return {"CANCELLED"}
        self.report({"INFO"}, res.get("datei", ""))
        return {"FINISHED"}


class PLM_OT_ganz_neu(bpy.types.Operator):
    bl_idname = "plm.ganz_neu"
    bl_label = tr("Auf den neuesten Stand bringen")
    bl_description = tr("Setzt die Baugruppe aus den gespeicherten Dateien neu zusammen. Was Du nur hier verschoben hast, geht dabei zurück")

    def execute(self, context):
        hier = verbindung.ganz()
        res = run_neu("--ganz", hier[0], skript="plm_blender.py", sekunden=600) if hier else {"fehler": ""}
        if "fehler" in res:
            self.report({"ERROR"}, res["fehler"]); return {"CANCELLED"}
        verbindung.neu_laden()
        return {"FINISHED"}


def zeichne_ganz(layout, context):
    """PLM-63: Reiter in der Datei, die eine ganze Baugruppe zeigt"""
    nr, name = verbindung.ganz()
    box = layout.box(); box.label(text=name, icon="OUTLINER_COLLECTION"); box.label(text=nr)
    box.label(text=tr("Ändern geht im Original"))
    box.operator("plm.ganz_neu", icon="FILE_REFRESH")
    o, col = context.active_object, layout.column()
    if o is None or not o.get("teilenummer"):
        col.label(text=tr("Kein Objekt gewählt")); return
    for k in ("teilenummer", "revision", "benennung"):
        col.label(text="%s: %s" % (tr(k.capitalize()), o.get(k, "\u2013")))
    if o.get("lo"):
        col.label(text=str(o["lo"]))
    col.operator("plm.original_oeffnen", icon="FILE_BLEND")


class PLM_PT_panel(bpy.types.Panel):
    bl_label = "Blendwerk"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Blendwerk"

    def draw(self, context):
        if verbindung.ganz():
            zeichne_ganz(self.layout, context); return
        verbindung.zeichne(self.layout)
        hier = archiviert_hier()
        if hier:
            box = self.layout.box(); box.label(text=tr("%s ist archiviert") % hier[1], icon="INFO"); box.operator("plm.projekt_zurueckholen", icon="LOOP_BACK")
        col = self.layout.column()
        o = context.active_object
        if o is None:
            col.label(text=tr("Kein Objekt gewählt"))
        elif o.get("teilenummer"):
            for k in ("teilenummer", "revision", "benennung"):
                col.label(text="%s: %s" % (tr(k.capitalize()), o.get(k, "–")))
            n = sum(1 for x in bpy.data.objects if x.get("teilenummer") == o["teilenummer"])
            if n > 1:
                col.label(text=tr("%d Einbaustellen") % n)
                col.operator("plm.nummer_loesen", icon="UNLINKED")
        else:
            col.label(text=tr("%s hat keine Teilenummer") % o.name)
            col.operator("plm.nummer_vergeben", icon="ADD")
        ref = gleich.vorbild(context)
        if ref:
            col.operator("plm.einbaustelle", text=tr("Als weitere Einbaustelle von %s") % ref["teilenummer"], icon="LINKED")
        col.separator()
        col.operator("plm.abgleich_jetzt", icon="FILE_REFRESH")


CLASSES = (PlmPrefs, PLM_OT_abgleich_jetzt, PLM_OT_nummer_vergeben, PLM_OT_nummer_loesen, PLM_OT_projekt_zurueckholen, PLM_OT_original_oeffnen, PLM_OT_ganz_neu, gleich.PLM_OT_einbaustelle, PLM_PT_panel)


def register():
    for c in CLASSES:
        bpy.utils.register_class(c)
    bpy.app.handlers.save_post.append(on_save)
    verbindung.an(werkzeuge)


def unregister():
    verbindung.aus()
    if on_save in bpy.app.handlers.save_post:
        bpy.app.handlers.save_post.remove(on_save)
    for c in reversed(CLASSES):
        bpy.utils.unregister_class(c)
