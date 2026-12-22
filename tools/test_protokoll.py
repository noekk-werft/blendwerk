import os, sys, subprocess, tempfile, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plm_protokoll as pp

td = tempfile.mkdtemp(); wt = os.path.join(td, "wt"); gd = os.path.join(td, "r.git"); os.makedirs(wt)
g = ["git", "--git-dir=" + gd, "--work-tree=" + wt]
subprocess.run(["git", "init", "-q", "--bare", gd]); blend = os.path.join(wt, "Teil.blend")
def commit(msg, inhalt):
    open(blend, "w").write(inhalt); subprocess.run(g + ["add", "Teil.blend"])
    subprocess.run(g + ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-F", "-"], input=msg, text=True, encoding="utf-8")
commit("Ausgangsstand", "1")
commit("Blender gespeichert: Teil.blend\n\nX-1 v2: Maße 10 × 10 × 10 → 10 × 10 × 12 mm; Volumen 1 → 1,2 cm³\nX-2 v1: Revision in Blender v1 → v2\n\nPLM-Teil: X-1 v2\nPLM-Teil: X-2 v1", "2")
commit("Blender gespeichert: Teil.blend\n\nX-2 v2: Netz geändert (10 → 12 Dreiecke)\n\nPLM-Teil: X-2 v2", "3")
pp.projekt_fuer = lambda p: (wt, gd)
pp.blend_fuer = lambda k, fm: blend
note = os.path.join(td, "X-1.md")
open(note, "w", encoding="utf-8").write("---\ntags: [plm-ds]\nteilenummer: X-1\n---\n\n# X-1\n\n## Verwendet in\n")
pp.schreibe(note, "X-1")
t = open(note, encoding="utf-8").read()
# Grund von Hand eintragen, neu schreiben, muss bleiben
zeilen = t.splitlines()
for i, z in enumerate(zeilen):
    if "Maße 10" in z:
        teile = z.split("|"); teile[4] = " Wand zu dünn "; zeilen[i] = "|".join(teile)
open(note, "w", encoding="utf-8").write("\n".join(zeilen) + "\n")
pp.schreibe(note, "X-1")
t = open(note, encoding="utf-8").read()
print(t)
ok = "Wand zu dünn" in t and "X-2" not in t.split("plm-log:start")[1] and t.count("| `") == 2 and "Datei geändert: Ausgangsstand" in t
print("OK" if ok else "FEHLER")
shutil.rmtree(td, ignore_errors=True)
