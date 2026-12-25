"""PLM-33/34: Aufträge aus Obsidian annehmen (Teil auswählen) und neue Lagen aus Obsidian anbieten.

~/Blendwerk/offen/<pid>.json sagt, welche Datei hier offen ist, <pid>.auftrag.json ist ein Auftrag (tools/plm_blender.py).
Eine neue Lage oder ein neuer Name ändert erst etwas, wenn „Übernehmen“ geklickt wird. Gespeichert wird nur von Hand.
"""
import atexit, bpy, json, math, os, re, subprocess, tempfile
from mathutils import Euler, Matrix, Vector
from .sprache import tr

OFFEN = os.path.join(os.path.expanduser("~"), "Blendwerk", "offen")
MELDUNG = os.path.join(OFFEN, "%d.json" % os.getpid())
AUFTRAG = os.path.join(OFFEN, "%d.auftrag.json" % os.getpid())
stand = {"blend": None, "wuensche": [], "namen": [], "nummern": {}, "revisionen": {}, "lauf": None, "aus": None}
werkzeuge = None  # setzt __init__: liefert (Ordner der Skripte, Python)
gleich = lambda a, b: bool(a and b) and os.path.normcase(os.path.abspath(a)) == os.path.normcase(os.path.abspath(b))


def weg():
    for p in (MELDUNG, AUFTRAG):
        try:
            os.remove(p)
        except OSError:
            pass


def skript(*args, aus=subprocess.PIPE):
    tools, py = werkzeuge()
    p = os.path.join(tools, "plm_blender.py")
    if not os.path.exists(p):
        return None
    return subprocess.Popen([py, p, *args], cwd=tools, stdin=subprocess.DEVNULL, stdout=aus, stderr=subprocess.DEVNULL, text=True, encoding="utf-8",
                            env=dict(os.environ, PYTHONIOENCODING="utf-8"), creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))


def neu_lesen():
    """Antwort in eine Datei statt durch eine Leitung: In die passen nur ein paar tausend Zeichen, dann bliebe das Skript stehen."""
    stand["lauf"], stand["aus"] = None, tempfile.TemporaryFile()
    if bpy.data.filepath:
        stand["lauf"] = skript("--wuensche", bpy.data.filepath, aus=stand["aus"])
    if not bpy.data.filepath:
        stand.update(wuensche=[], namen=[], nummern={}, revisionen={})


def neu_zeichnen():
    for w in bpy.context.window_manager.windows:
        for a in w.screen.areas:
            if a.type == "VIEW_3D":
                a.tag_redraw()


def fenster():
    """(Fenster, größter 3D-Bereich oder None)"""
    alle = [(a.width * a.height, i, w, a) for i, w in enumerate(bpy.context.window_manager.windows) for a in w.screen.areas if a.type == "VIEW_3D"]
    if alle:
        return max(alle, key=lambda t: t[0])[2:]
    return bpy.context.window_manager.windows[0], None


def hinweis(text, knopf=None):
    def malen(menu, context):
        menu.layout.label(text=text)
        if knopf:
            menu.layout.operator(knopf, icon="LOOP_BACK")
    w, a = fenster()
    with bpy.context.temp_override(window=w, area=a or w.screen.areas[0]):
        bpy.context.window_manager.popup_menu(malen, title="Blendwerk", icon="INFO")


def nummer(ids):
    """Teilenummer, nach einem Umzug in ein anderes Projekt schon die neue"""
    n = str(ids.get("teilenummer") or "").strip()
    return stand["nummern"].get(n, n)


def treffer(auf):
    """Objekte zum Auftrag: genau eine Einbaustelle oder alle Objekte des Teils."""
    def von(name):
        o, c = bpy.data.objects.get(name), bpy.data.collections.get(name)
        return [o] if o else list(c.all_objects) if c else []
    if auf.get("objekt"):
        return von(auf["objekt"])
    aus = [o for o in bpy.data.objects if nummer(o) == auf.get("nummer")]
    for c in bpy.data.collections:
        if nummer(c) == auf.get("nummer"):
            aus += list(c.all_objects) + [o for o in bpy.data.objects if o.instance_collection is c]
    return aus or [o for n in auf.get("namen", []) if n for o in von(n)]


def waehle(auf):
    ziele = treffer(auf)
    if not ziele:
        hinweis(tr("%s ist in dieser Datei nicht zu finden") % (auf.get("objekt") or auf.get("nummer"))); return
    w, a = fenster()
    if not any(o.name in w.scene.objects for o in ziele) and ziele[0].users_scene:
        w.scene = ziele[0].users_scene[0]
    r = next((r for r in a.regions if r.type == "WINDOW"), None) if a else None
    with bpy.context.temp_override(window=w, **({"area": a, "region": r} if r else {})):
        akt = bpy.context.view_layer.objects.active
        if akt and akt.mode != "OBJECT":
            bpy.ops.object.mode_set(mode="OBJECT")
        for o in list(bpy.context.view_layer.objects.selected):
            o.select_set(False)
        da = [o for o in ziele if o.name in bpy.context.view_layer.objects and o.visible_get()]
        for o in da:
            o.select_set(True)
        if da:
            bpy.context.view_layer.objects.active = da[0]
            if r:
                bpy.ops.view3d.view_selected()
    if not da:
        hinweis(tr("%s ist ausgeblendet") % ziele[0].name)


# --- Ganze Baugruppe (PLM-63) ---
def ganz():
    """(Nummer, Name) der Baugruppe, wenn diese Datei nur die Zusammenstellung ihrer Teile ist (tools/plm_glb.py --ganz)"""
    return next(((str(s["blendwerk_ganz"]), str(s.get("blendwerk_name", ""))) for s in bpy.data.scenes if s.get("blendwerk_ganz")), None)


def neu_laden():
    w, _ = fenster()
    with bpy.context.temp_override(window=w):
        bpy.ops.wm.open_mainfile(filepath=bpy.data.filepath, load_ui=False)


def zeige_ganz(auf):
    if auf.get("neu"):  # die Datei ist frisch gebaut, hier steht noch die alte
        if bpy.data.is_dirty:
            hinweis(tr("Die Baugruppe hat sich geändert"), "plm.ganz_neu"); return
        neu_laden()
    w, a = fenster()
    r, seite = (next((r for r in a.regions if r.type == t), None) if a else None for t in ("WINDOW", "UI"))
    if r:
        with bpy.context.temp_override(window=w, area=a, region=r):
            bpy.ops.view3d.view_all()
    try:
        seite.active_panel_category = "Blendwerk"
    except (AttributeError, TypeError):  # ältere Blender-Fassung, oder die Leiste ist zu
        pass


def takt():
    """Einmal je Sekunde: geöffnete Datei melden, Auftrag abholen, Antwort des Skripts lesen."""
    try:
        blend = bpy.data.filepath
        if blend != stand["blend"]:
            stand["blend"] = blend
            os.makedirs(OFFEN, exist_ok=True)
            with open(MELDUNG + ".neu", "w", encoding="utf-8") as fh:
                json.dump({"blend": blend}, fh, ensure_ascii=False)
            os.replace(MELDUNG + ".neu", MELDUNG)
            neu_lesen()
        if blend and os.path.exists(AUFTRAG):  # beim Start ist die Datei vielleicht noch nicht geladen
            with open(AUFTRAG, encoding="utf-8") as fh:
                auf = json.load(fh)
            os.remove(AUFTRAG)
            if gleich(auf.get("blend"), blend):
                if auf.get("art") == "waehle":
                    waehle(auf)
                elif auf.get("art") == "ganz":
                    zeige_ganz(auf)
                neu_lesen()
        lauf = stand["lauf"]
        if lauf and lauf.poll() is not None:
            stand["lauf"] = None
            with stand["aus"] as fh:
                fh.seek(0); zeilen = fh.read().decode("utf-8", "replace").strip().splitlines()
            aus = json.loads(zeilen[-1]) if zeilen else {}
            stand.update(wuensche=aus.get("wuensche", []), namen=merke(aus.get("namen", [])), nummern=aus.get("nummern", {}), revisionen=aus.get("revisionen", {}))
            neu_zeichnen()
    except Exception as e:  # Blender darf daran nie scheitern
        print("Blendwerk:", e)
    return 1.0


# --- Neue Lage ---
def ziel(lage):
    f = bpy.context.scene.unit_settings.scale_length * 1000.0
    return Matrix.LocRotScale(Vector([lage["lage_" + a] / f for a in "xyz"]), Euler([math.radians(lage["dreh_" + a]) for a in "xyz"], "XYZ"), None)


def versatz(o):
    """Eine Sammlungsinstanz misst ab dem Ursprung ihrer Sammlung (wie blender_einbau.py)."""
    return Matrix.Translation(o.instance_collection.instance_offset) if o.instance_type == "COLLECTION" and o.instance_collection else Matrix.Identity(4)


def erreicht(o, lage):
    ort, dreh, _ = (o.matrix_world @ versatz(o).inverted()).decompose()
    zo, zd, _ = ziel(lage).decompose()
    return (ort - zo).length * bpy.context.scene.unit_settings.scale_length < 1e-5 and dreh.rotation_difference(zd).angle < 1e-4


def verschieben(o, lage):
    """Setzt die Lage. Liefert None oder den Grund, warum es nicht geht (dann bleibt alles, wie es war)."""
    if o.library:
        return tr("%s kommt aus einer anderen Blender-Datei") % o.name
    if o.animation_data and (o.animation_data.action or o.animation_data.drivers):
        return tr("%s ist animiert, bitte von Hand verschieben") % o.name
    alt = {k: tuple(getattr(o, k)) for k in ("location", "rotation_euler", "rotation_quaternion", "rotation_axis_angle", "scale")}
    skal = (o.matrix_world @ versatz(o).inverted()).to_scale()
    o.matrix_world = ziel(lage) @ Matrix.Diagonal((*skal, 1.0)) @ versatz(o)
    bpy.context.view_layer.update()
    if (o.scale - Vector(alt["scale"])).length < 1e-4:  # Rundung der Matrix nicht in die Skalierung übernehmen
        o.scale = alt["scale"]; bpy.context.view_layer.update()
    if erreicht(o, lage):
        return None
    for k, v in alt.items():
        setattr(o, k, v)
    bpy.context.view_layer.update()
    return tr("%s hängt an einer Bedingung (Constraint) oder einem verzerrten Elternobjekt, bitte von Hand verschieben") % o.name


def eintrag(lo):
    return next((w for w in stand["wuensche"] if w["lo"] == lo), None)


class PLM_OT_lage_uebernehmen(bpy.types.Operator):
    bl_idname = "plm.lage_uebernehmen"
    bl_label = tr("Übernehmen")
    bl_description = tr("Objekt an die Lage aus Obsidian verschieben. Strg+Z macht es rückgängig, gespeichert wird von Hand")
    bl_options = {"REGISTER", "UNDO"}
    lo: bpy.props.StringProperty(options={"HIDDEN", "SKIP_SAVE"})

    def execute(self, context):
        w = eintrag(self.lo); o = bpy.data.objects.get(w["objekt"]) if w else None
        if not o:
            self.report({"ERROR"}, tr("Objekt nicht gefunden")); return {"CANCELLED"}
        grund = verschieben(o, w["lage"])
        if grund:
            self.report({"ERROR"}, grund); return {"CANCELLED"}
        n = len(o.children_recursive)
        self.report({"INFO"}, tr("%s verschoben, bitte speichern") % o.name + (tr(" (%d angehängte Objekte sind mitgewandert)") % n if n else ""))
        return {"FINISHED"}


class PLM_OT_lage_verwerfen(bpy.types.Operator):
    bl_idname = "plm.lage_verwerfen"
    bl_label = tr("Verwerfen")
    bl_description = tr("Die neue Lage aus Obsidian vergessen, das Objekt bleibt, wo es ist")
    lo: bpy.props.StringProperty(options={"HIDDEN", "SKIP_SAVE"})

    def execute(self, context):
        lauf = skript("--verwerfen", self.lo)
        try:
            if not lauf or not json.loads(lauf.communicate(timeout=30)[0].strip().splitlines()[-1]).get("verworfen"):
                raise ValueError
        except (OSError, ValueError, IndexError, subprocess.TimeoutExpired):
            self.report({"ERROR"}, tr("keine Antwort")); return {"CANCELLED"}
        stand["wuensche"] = [w for w in stand["wuensche"] if w["lo"] != self.lo]
        return {"FINISHED"}


# --- Neuer Name (PLM-52) ---
sauber = lambda s: re.sub(r"[_\s]+", " ", re.sub(r"\.\d{3,}$", "", s)).strip()  # wie in tools/plm_lo.py


def merke(namen):
    """Objekte festhalten, bevor sich ihre Namen ändern. Beim Tauschen trägt ein anderes Objekt den alten Namen."""
    paare = [(w, bpy.data.objects.get(w["objekt"])) for w in namen]
    return [dict(w, uid=o.session_uid) for w, o in paare if o and not o.library]


def umzubenennen():
    """[(Objekt, neuer Name)] aus dieser Datei, die in Obsidian anders heißen."""
    da = {o.session_uid: o for o in bpy.data.objects}
    return [(da[w["uid"]], w["name"]) for w in stand["namen"] if w["uid"] in da and sauber(da[w["uid"]].name) != sauber(w["name"])]


class PLM_OT_namen_uebernehmen(bpy.types.Operator):
    bl_idname = "plm.namen_uebernehmen"
    bl_label = tr("Objekte umbenennen")
    bl_description = tr("Objekte so nennen wie ihre Einbaustellen in Obsidian. Strg+Z macht es rückgängig, gespeichert wird von Hand")
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        paare = umzubenennen()
        if not paare:
            self.report({"ERROR"}, tr("Objekt nicht gefunden")); return {"CANCELLED"}
        for o, _ in paare:  # erst alle alten Namen frei machen, sonst hängt Blender beim Tauschen eine Nummer an
            o.name = "blendwerk_umbenennen"
        for o, n in paare:
            o.name = n
        self.report({"INFO"}, tr("%d Objekte umbenannt, bitte speichern") % len(paare))
        return {"FINISHED"}


# --- Neue Nummer nach einem Umzug (PLM-56) ---
def umgezogene():
    """[(Objekt oder Sammlung, neue Nummer)] aus dieser Datei, deren Teil in ein anderes Projekt umgezogen ist"""
    neu = stand["nummern"]
    return [(i, neu[i["teilenummer"]]) for l in (bpy.data.objects, bpy.data.collections) for i in l if not i.library and i.get("teilenummer") in neu] if neu else []


class PLM_OT_nummern_uebernehmen(bpy.types.Operator):
    bl_idname = "plm.nummern_uebernehmen"
    bl_label = tr("Nummern übernehmen")
    bl_description = tr("Die Teile sind in ein anderes Projekt umgezogen. Schreibt ihre neuen Nummern an die Objekte. Strg+Z macht es rückgängig, gespeichert wird von Hand")
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        paare = umgezogene()
        if not paare:
            self.report({"ERROR"}, tr("Objekt nicht gefunden")); return {"CANCELLED"}
        for i, n in paare:
            i["teilenummer"] = n
        self.report({"INFO"}, tr("%d neue Nummern übernommen, bitte speichern") % len({n for _, n in paare}))
        return {"FINISHED"}


# --- Neue Revision (PLM-64) ---
def neue_revisionen():
    """[(Objekt oder Sammlung, neue Revision)]: in Obsidian hochgesetzt, hier steht noch die alte"""
    neu, aus = stand["revisionen"], []
    for i in [i for l in (bpy.data.objects, bpy.data.collections) for i in l if not i.library] if neu else ():
        alt, rev = neu.get(nummer(i)) or (None, None)
        if rev and str(i.get("revision") or "") == str(alt or ""):
            aus.append((i, rev))
    return aus


class PLM_OT_revision_uebernehmen(bpy.types.Operator):
    bl_idname = "plm.revision_uebernehmen"
    bl_label = tr("Revision übernehmen")
    bl_description = tr("Trägt die neue Revision aus Obsidian am Teil ein. Strg+Z macht es rückgängig, gespeichert wird von Hand")
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        paare = neue_revisionen()
        if not paare:
            self.report({"ERROR"}, tr("Objekt nicht gefunden")); return {"CANCELLED"}
        for i, rev in paare:
            i["revision"] = rev
        self.report({"INFO"}, tr("Neue Revision eingetragen, bitte speichern"))
        return {"FINISHED"}


def zeichne_revisionen(layout):
    zeilen = sorted({"%s %s \u2192 %s" % (nummer(i), i.get("revision") or "\u2013", rev) for i, rev in neue_revisionen()})
    if zeilen:
        box = layout.box(); box.label(text=tr("Neue Revision aus Obsidian"), icon="IMPORT")
        for z in zeilen[:6]:
            box.label(text=z)
        if len(zeilen) > 6:
            box.label(text=tr("und %d weitere") % (len(zeilen) - 6))
        box.operator("plm.revision_uebernehmen", icon="CHECKMARK")


def zeichne_nummern(layout):
    paare = sorted({(str(i["teilenummer"]), n) for i, n in umgezogene()})
    if paare:
        box = layout.box(); box.label(text=tr("Umgezogen, neue Nummern"), icon="IMPORT")
        for a, n in paare[:6]:
            box.label(text="%s \u2192 %s" % (a, n))
        if len(paare) > 6:
            box.label(text=tr("und %d weitere") % (len(paare) - 6))
        box.operator("plm.nummern_uebernehmen", icon="CHECKMARK")


def zeichne_namen(layout):
    paare = umzubenennen()
    if paare:
        box = layout.box(); box.label(text=tr("Neue Namen aus Obsidian"), icon="IMPORT")
        for o, n in paare[:6]:
            box.label(text="%s \u2192 %s" % (o.name, n))
        if len(paare) > 6:
            box.label(text=tr("und %d weitere") % (len(paare) - 6))
        box.operator("plm.namen_uebernehmen", icon="CHECKMARK")
    elif stand["namen"]:
        layout.box().label(text=tr("Umbenannt, bitte speichern"), icon="CHECKMARK")


def zeichne(layout):
    """Wartende Nummern, Namen und Lagen im Reiter Blendwerk."""
    zeichne_nummern(layout)
    zeichne_revisionen(layout)
    zeichne_namen(layout)
    zahl = lambda v: "%g" % round(v, 2)
    for w in stand["wuensche"]:
        o, l = bpy.data.objects.get(w["objekt"]), w["lage"]
        box = layout.box(); box.label(text=tr("Neue Lage aus Obsidian"), icon="IMPORT")
        box.label(text="%s: %s" % (w["lo"], w["objekt"]))
        if not o:
            box.label(text=tr("Objekt nicht gefunden"))
        elif erreicht(o, l):
            box.label(text=tr("Verschoben, bitte speichern"), icon="CHECKMARK"); continue
        else:
            box.label(text=tr("Ort: %s mm") % " / ".join(zahl(l["lage_" + a]) for a in "xyz"))
            box.label(text=tr("Drehung: %s°") % " / ".join(zahl(l["dreh_" + a]) for a in "xyz"))
        z = box.row(align=True)
        if o:
            z.operator("plm.lage_uebernehmen", icon="CHECKMARK").lo = w["lo"]
        z.operator("plm.lage_verwerfen", icon="X").lo = w["lo"]


CLASSES = (PLM_OT_lage_uebernehmen, PLM_OT_lage_verwerfen, PLM_OT_namen_uebernehmen, PLM_OT_nummern_uebernehmen, PLM_OT_revision_uebernehmen)


def an(finder):
    global werkzeuge
    werkzeuge = finder
    for c in CLASSES:
        bpy.utils.register_class(c)
    if not bpy.app.background:
        atexit.register(weg)
        bpy.app.timers.register(takt, first_interval=0.5, persistent=True)


def aus():
    if bpy.app.timers.is_registered(takt):
        bpy.app.timers.unregister(takt)
    stand.update(blend=None, wuensche=[], namen=[], nummern={}, revisionen={}, lauf=None, aus=None)
    weg()
    for c in reversed(CLASSES):
        bpy.utils.unregister_class(c)
