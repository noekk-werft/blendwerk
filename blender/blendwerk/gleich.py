"""Gleiche Objekte erkennen und als Einbaustellen desselben Teils eintragen.

Zwei Objekte sind gleich, wenn sich ihre Netze durch Verschieben und Drehen zur Deckung bringen lassen. Die Lage kommt
aus der Geometrie, denn bei Objekten mit angewandter Lage liegen alle Ursprünge am selben Punkt. Danach teilen sich die
Objekte ein Netz: Wer die Form ändert, ändert sie an allen Einbaustellen."""
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.kdtree import KDTree
from .sprache import tr

NUMMER = ("teilenummer", "revision", "benennung")
EIGEN = "blendwerk_eigenes_teil"  # Merker: aus der Kopie soll ein eigenes Teil werden


def _punkte(me, m):
    """Ecken und Flächenmitten in Weltlage. Die Flächenmitten unterscheiden Netze mit gleichen Ecken, aber anderen Flächen."""
    def lies(liste, feld):
        a = np.empty(len(liste) * 3); liste.foreach_get(feld, a); return a.reshape(-1, 3)
    m = np.array(m); a = np.concatenate((lies(me.vertices, "co"), lies(me.polygons, "center")))
    return a @ m[:3, :3].T + m[:3, 3]


def _netz(o):
    """Ausgewertetes Netz, also mit Modifikatoren, in Weltlage"""
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh()
    try:
        return _punkte(me, e.matrix_world)
    finally:
        e.to_mesh_clear()


def _deckt(a, b, tol):
    """Liegt auf jedem Punkt von b genau ein Punkt von a?"""
    if len(a) != len(b):
        return False
    if np.abs(a - b).max() < tol:
        return True
    if np.abs(a.min(0) - b.min(0)).max() > tol or np.abs(a.max(0) - b.max(0)).max() > tol:
        return False
    kd = KDTree(len(a)); frei = set(range(len(a)))
    for i, p in enumerate(a):
        kd.insert(p, i)
    kd.balance()
    for p in b:
        i = next((i for _, i, _ in kd.find_range(p, tol) if i in frei), None)
        if i is None:
            return False
        frei.discard(i)
    return True


def _drehungen():
    """Alle 24 Drehungen eines Würfels, ohne Drehung zuerst"""
    q = [Quaternion((1, 0, 0, 0))]; achsen = [Quaternion(a, np.pi / 2) for a in ((1, 0, 0), (0, 1, 0), (0, 0, 1))]
    for x in q:
        for a in achsen:
            y = a @ x
            if all(abs(y.dot(z)) < 0.999 for z in q):
                q.append(y)
    return [np.array(x.to_matrix()) for x in q]


def bewegung(a, b, tol):
    """Drehung und Verschiebung, die a auf b legt, oder None. Reines Verschieben geht vor, gespiegelt zählt nicht als gleich."""
    if len(a) != len(b) or not len(a):
        return None
    ma, mb = a.mean(0), b.mean(0); pa, pb = a - ma, b - mb
    def fertig(r):
        m = np.eye(4); m[:3, :3] = r; m[:3, 3] = mb - r @ ma; return Matrix(m.tolist())
    if _deckt(pa, pb, tol):
        return fertig(np.eye(3))
    u, _, v = np.linalg.svd(pa.T @ pb)  # gleiche Reihenfolge der Ecken, beliebig gedreht
    r = v.T @ np.diag([1, 1, np.sign(np.linalg.det(v.T @ u.T)) or 1]) @ u.T
    if np.abs(pa @ r.T - pb).max() < tol:
        return fertig(r)
    if len(a) > 200000:  # andere Reihenfolge prüfen dauert bei sehr großen Netzen zu lange
        return None
    for r in _drehungen()[1:]:
        if _deckt(pa @ r.T, pb, tol):
            return fertig(r)
    return None


def _form(o):
    return (len(o.data.vertices), len(o.data.edges), len(o.data.polygons))


def _toleranz(p):
    return max(1e-4 * float(np.linalg.norm(p.max(0) - p.min(0))), 1e-7)


def lage(ref, o):
    """Weltlage, die o mit dem Netz von ref braucht, um zu bleiben, wo es ist. None: nicht dasselbe Teil."""
    ziel = _grundlage(ref, o)
    if ziel is None or o.type != "MESH" or not (ref.modifiers or o.modifiers):
        return ziel
    a = _netz(ref); m = np.array(ziel @ ref.matrix_world.inverted())  # mit Modifikatoren muss auch das Ergebnis gleich sein
    return ziel if _deckt(a @ m[:3, :3].T + m[:3, 3], _netz(o), 2 * _toleranz(a)) else None


def _grundlage(ref, o):
    """Wie lage, aber nur nach dem Netz ohne Modifikatoren"""
    if o.type != "MESH" or ref.type != "MESH":
        return o.matrix_world.copy() if o.data is ref.data and o.data else None
    if _form(o) != _form(ref):
        return None
    eins = Matrix.Identity(4); skal = (o.matrix_world.to_scale() - ref.matrix_world.to_scale()).length < 1e-4
    if skal and (o.data is ref.data or np.abs(_punkte(o.data, eins) - _punkte(ref.data, eins)).max(initial=0) < 1e-6 * max(1, max(ref.dimensions))):
        return o.matrix_world.copy()  # einfache Kopie: Lage ist schon richtig
    a, b = _punkte(ref.data, ref.matrix_world), _punkte(o.data, o.matrix_world)
    t = bewegung(a, b, _toleranz(a))
    return t @ ref.matrix_world if t is not None else None


def moeglich(o):
    return o.library is None and o.override_library is None and o.data is not None and not o.get("teilenummer")


def sortiere(ref, objekte):
    """(gleiche, abweichende) Objekte ohne Teilenummer"""
    gleich, anders = [], []
    for o in objekte:
        if o is not ref and moeglich(o):
            (gleich if lage(ref, o) is not None else anders).append(o)
    return gleich, anders


def bekannt(o):
    """Ein schon nummeriertes Objekt dieser Datei mit derselben Form, sonst None"""
    geprueft = set()
    for x in bpy.data.objects:
        nr = x.get("teilenummer")
        if nr and x is not o and x.library is None and x.users_scene and x.type == o.type and (nr, x.data) not in geprueft:
            geprueft.add((nr, x.data))
            if lage(x, o) is not None:
                return x
    return None


def verbinde(ref, o):
    """o wird zur Einbaustelle des Teils von ref und bleibt dabei an seinem Ort. False: ging nicht, nichts geändert."""
    ziel = lage(ref, o)
    if ziel is None:
        return False
    if o.data is not ref.data:
        vorher = _netz(o); tol = _toleranz(vorher)
        netz, basis, stoffe = o.data, o.matrix_basis.copy(), [(s.link, s.material) for s in o.material_slots]
        kinder = [(k, k.matrix_world.copy()) for k in o.children]
        o.data = ref.data; o.matrix_world = ziel; bpy.context.view_layer.update()
        if not _deckt(_netz(o), vorher, 2 * tol):  # Bedingung oder verzerrtes Elternobjekt
            o.data = netz; o.matrix_basis = basis
            bpy.context.view_layer.update(); return False
        for s, (_, m) in zip(o.material_slots, stoffe):  # eigene Farbe behalten
            if s.material is not m:
                s.link = "OBJECT"; s.material = m
        for k, m in kinder:
            k.matrix_world = m
    for k in NUMMER:
        if k in ref:
            o[k] = ref[k]
    if EIGEN in o:
        del o[EIGEN]
    return True


def verbinde_alle(ref, objekte):
    """(Zahl der neuen Einbaustellen, Namen der abweichenden Objekte)"""
    n, anders = 0, []
    for o in objekte:
        if o is ref or not moeglich(o):
            continue
        if verbinde(ref, o):
            n += 1
        else:
            anders.append(o.name)
    return n, anders


def namen(liste):
    return ", ".join(liste[:4]) + (" …" if len(liste) > 4 else "")


def vorbild(context):
    """Das nummerierte Objekt der Auswahl, wenn dort genau ein Teil vorkommt und dazu Objekte ohne Nummer"""
    wahl = context.selected_objects; mit = [o for o in wahl if o.get("teilenummer")]
    if len({o["teilenummer"] for o in mit}) != 1 or not any(moeglich(o) for o in wahl):
        return None
    return context.active_object if context.active_object in mit else mit[0]


class PLM_OT_einbaustelle(bpy.types.Operator):
    bl_idname = "plm.einbaustelle"
    bl_label = tr("Als weitere Einbaustelle eintragen")
    bl_description = tr("Die gewählten Objekte ohne Nummer werden Einbaustellen des nummerierten Teils. Sie müssen dieselbe Form haben und teilen sich danach ein Netz")
    bl_options = {"REGISTER", "UNDO"}

    @classmethod
    def poll(cls, context):
        return context.mode == "OBJECT" and vorbild(context) is not None

    def execute(self, context):
        ref = vorbild(context); n, anders = verbinde_alle(ref, context.selected_objects)
        if anders:
            self.report({"WARNING"}, tr("Andere Form, bleibt ohne Nummer: %s") % namen(anders))
        if n:
            self.report({"INFO"}, tr("%s: %d neue Einbaustellen. Beim Speichern folgt der Abgleich.") % (ref["teilenummer"], n))
        return {"FINISHED"} if n else {"CANCELLED"}
