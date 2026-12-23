"""PLM-29: Neues Projekt aufnehmen: Kürzel eintragen, Ordner sichern (Git mit LFS), Baugruppe anlegen.

  python plm_projekt.py --pruefen "G:\\...\\Regal"          was liegt im Ordner (Anzahl, Größe, Unterordner)
  python plm_projekt.py --kuerzel RE --name Regal --ordner "G:\\...\\Regal"
         [--sichern] [--github] [--ohne Fotos --ohne Renders] [--baugruppe "Regal"]
  python plm_projekt.py --github-nachholen RE [--anmelden]  Sicherung eines Projekts nachträglich auch zu GitHub

--sichern legt den Git-Speicher außerhalb des Projektordners an (plm_config.json "repos_dir"), im Ordner selbst
liegt nur ein Verweis. --github legt dazu ein PRIVATES Repository plm-<name> an und überträgt den Stand.
Ausgabe ist eine JSON-Zeile. Geht nach dem Eintragen etwas schief, bleibt das Projekt nutzbar und "hinweise" nennt es.
"""
import argparse, json, os, re, subprocess, sys
from plm_sprache import tr

HERE = os.path.dirname(os.path.abspath(__file__))
CFG = os.path.join(HERE, "plm_config.json")
cfg = json.load(open(CFG, encoding="utf-8"))
LFS = ("blend", "stl", "glb", "3mf", "step", "png", "jpg", "jpeg", "webp", "avif", "hdr", "exr", "pdf", "dxf")
IGNORIEREN = ("*.blend[0-9]*", "*.bak-*", "*_PLM-Vorschlag.blend", "Thumbs.db", "desktop.ini")


def out(obj, code=0):
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(obj, ensure_ascii=False)); sys.exit(code)


def ruf(*args, cwd=None, timeout=60):
    try:
        r = subprocess.run(args, cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout,
                           env=dict(os.environ, GIT_TERMINAL_PROMPT="0"), creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        return r.returncode, r.stdout.strip(), r.stderr.strip()
    except FileNotFoundError:
        return 127, "", tr("%s ist nicht installiert") % args[0]
    except subprocess.TimeoutExpired:
        return 124, "", tr("Zeitüberschreitung")


def slug(s):
    for a, b in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss")):
        s = s.lower().replace(a, b)
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def norm(p):
    return os.path.normcase(os.path.abspath(p)).rstrip(os.sep)


def mailadresse():
    """GitHub lehnt Pushes mit privater Mailadresse ab, deshalb die noreply-Adresse des angemeldeten Kontos"""
    rc, mail, _ = ruf("gh", "api", "user", "--jq", '"\\(.id)+\\(.login)@users.noreply.github.com"')
    return "" if rc else mail


def anmelden():
    """Anmeldung in einem eigenen Fenster, wartet, bis es zu ist"""
    subprocess.run([sys.executable, "-X", "utf8", os.path.abspath(__file__), "--anmeldefenster"], creationflags=getattr(subprocess, "CREATE_NEW_CONSOLE", 0))


def anmeldefenster():
    kopiert = "--clipboard" in ruf("gh", "auth", "login", "--help")[1]
    print("\n  " + tr("Bei GitHub anmelden") + "\n\n  " + "\n  ".join((
        tr("1. Bei jeder Frage hier unten einfach Enter drücken. Danach geht der Browser auf."),
        tr("2. Im Browser den Code mit Strg+V einfügen, er ist schon kopiert.") if kopiert else tr("2. Im Browser den Code eintippen, der hier unten steht."),
        tr("3. Die grüne Schaltfläche „Authorize“ anklicken."),
        tr("Danach schließt sich dieses Fenster von selbst."))) + "\n", flush=True)
    if subprocess.run(["gh", "auth", "login", "--hostname", "github.com", "--git-protocol", "https", "--web", "--skip-ssh-key"] + ["--clipboard"] * kopiert).returncode:
        input("\n  " + tr("Die Anmeldung hat nicht geklappt. Enter schließt das Fenster."))


def zu_github(g, sl):
    """Privates Repository anlegen, falls noch keins verbunden ist, und den Stand übertragen. „anmelden“ heißt: Die Anmeldung fehlt."""
    def nur_lokal(text, fehlt=False):
        return {"repo": "", "hinweise": [tr("Die Sicherung liegt vorerst nur auf diesem Rechner.") + " " + text], "anmelden": fehlt}
    rc, _, err = ruf("gh", "api", "user")
    if rc == 127:
        return nur_lokal(tr("Für die Kopie bei GitHub fehlt das GitHub-Programm. Starte „Installieren“ aus dem Blendwerk-Paket noch einmal und setz dort den Haken dafür."))
    if rc == 4 or "HTTP 401" in err:  # 4 heißt bei gh: nicht angemeldet
        return nur_lokal(tr("Für die Kopie bei GitHub fehlt noch die Anmeldung."), True)
    rc, url, _ = ruf(*g, "remote", "get-url", "origin")
    if rc:
        ruf(*g, "config", "user.email", mailadresse() or "plm@localhost")
        rc, url, err = ruf("gh", "repo", "create", "plm-" + sl, "--private")
        if rc:
            return nur_lokal(tr("Bei GitHub gibt es schon ein Repository „%s“.") % ("plm-" + sl) if "already exists" in err else tr("GitHub meldet: ") + err[-200:])
        url = url.splitlines()[-1].strip() + ".git"
        ruf(*g, "remote", "add", "origin", url)
    rc, _, err = ruf(*g, "push", "-q", "-u", "origin", "HEAD", timeout=1800)
    if not rc:
        rc, _, err = ruf(*g, "push", "-q", "origin", "--tags", timeout=1800)
    if rc:
        return {"repo": "", "hinweise": [tr("Repository angelegt, Übertragung fehlgeschlagen: ") + err[-200:]], "anmelden": False}
    return {"repo": url[:-4] if url.endswith(".git") else url, "hinweise": [], "anmelden": False}


def pruefen(ordner):
    n = groesse = 0; blends = []
    for dp, ds, fs in os.walk(ordner):
        ds[:] = [d for d in ds if d != ".git"]
        for f in fs:
            n += 1
            try:
                groesse += os.path.getsize(os.path.join(dp, f))
            except OSError:
                pass
            if f.lower().endswith(".blend"):
                blends.append(os.path.relpath(os.path.join(dp, f), ordner))
    return {"dateien": n, "mb": round(groesse / 1e6, 1), "blend": sorted(blends),
            "unterordner": sorted(d for d in os.listdir(ordner) if os.path.isdir(os.path.join(ordner, d)) and not d.startswith(".")),
            "git": ruf("git", "-C", ordner, "rev-parse", "--git-dir")[0] == 0}


def sichern(ordner, sl, ohne):
    """Git-Speicher anlegen und ersten Stand einchecken. Liefert (git_dir oder None, Hinweise)."""
    if ruf("git", "lfs", "version")[0]:
        return None, [tr("Sicherung nicht eingerichtet: Git oder Git LFS ist nicht installiert.")]
    if ruf("git", "-C", ordner, "rev-parse", "--git-dir")[0] == 0:
        return None, [tr("Sicherung nicht eingerichtet: Der Ordner gehört schon zu einem Git-Speicher.")]
    gd = os.path.join(os.path.abspath(cfg.get("repos_dir") or os.path.join(HERE, "..", "repos")), sl + ".git")
    if os.path.exists(gd):
        return None, [tr("Sicherung nicht eingerichtet: %s gibt es schon.") % gd]
    os.makedirs(os.path.dirname(gd), exist_ok=True)
    rc, _, err = ruf("git", "init", "-q", "-b", "main", "--separate-git-dir", gd, ordner)
    if rc:
        return None, [tr("Sicherung nicht eingerichtet: ") + err[-200:]]
    g = ("git", "-C", ordner)
    ruf(*g, "lfs", "install", "--local")
    ruf(*g, "config", "user.email", mailadresse() or ruf("git", "-C", HERE, "config", "user.email")[1] or "plm@localhost")
    if not ruf(*g, "config", "user.name")[1]:
        ruf(*g, "config", "user.name", cfg.get("schriftfeld", {}).get("ersteller") or "PLM")
    for datei, zeilen in ((".gitignore", list(IGNORIEREN) + ["/%s/" % o for o in ohne]),
                          (".gitattributes", ["*.%s filter=lfs diff=lfs merge=lfs -text" % e for e in LFS])):
        p = os.path.join(ordner, datei)
        alt = open(p, encoding="utf-8-sig").read() if os.path.exists(p) else ""
        neu = [z for z in zeilen if z not in alt.splitlines()]
        if neu:
            with open(p, "a", encoding="utf-8", newline="\n") as fh:
                fh.write(("\n" if alt and not alt.endswith("\n") else "") + "\n".join(neu) + "\n")
    rc, _, err = ruf(*g, "add", "-A", timeout=900)
    if not rc:
        rc, _, err = ruf(*g, "commit", "-q", "-m", tr("Erster Stand"), timeout=300)
    if rc:
        return gd, [tr("Erster Stand nicht eingecheckt: ") + err[-200:]]
    return gd, []


ap = argparse.ArgumentParser()
ap.add_argument("--pruefen"); ap.add_argument("--kuerzel"); ap.add_argument("--name"); ap.add_argument("--ordner")
ap.add_argument("--sichern", action="store_true"); ap.add_argument("--github", action="store_true")
ap.add_argument("--ohne", action="append", default=[]); ap.add_argument("--baugruppe", default="")
ap.add_argument("--github-nachholen", dest="nachholen"); ap.add_argument("--anmelden", action="store_true"); ap.add_argument("--anmeldefenster", action="store_true")
a = ap.parse_args()

if a.anmeldefenster:
    sys.exit(anmeldefenster())

if a.pruefen:
    out(pruefen(a.pruefen) if os.path.isdir(a.pruefen) else {"fehler": tr("Ordner nicht gefunden")})

projekte = cfg.setdefault("projekte", {})
if a.nachholen:
    p = projekte.get(a.nachholen.upper(), {})
    if not p.get("git_dir") or not os.path.isdir(p["git_dir"]):
        out({"fehler": tr("Dieses Projekt hat noch keine Sicherung auf diesem Rechner.")}, 1)
    if a.anmelden:
        anmelden()
    out(zu_github(("git", "-C", p["ordner"]), slug(p.get("name", a.nachholen))))
k, name, ordner = (a.kuerzel or "").strip().upper(), (a.name or "").strip(), (a.ordner or "").strip().rstrip("\\/")
if not re.fullmatch(r"[A-Z]{2,4}", k):
    out({"fehler": tr("Das Kürzel braucht 2 bis 4 Buchstaben ohne Umlaute.")}, 1)
if k in projekte or k == "NK":
    out({"fehler": tr("Das Kürzel %s ist schon vergeben.") % k}, 1)
if not slug(name):
    out({"fehler": tr("Bitte einen Namen eintragen.")}, 1)
if slug(name) in {slug(p.get("name", "")) for p in projekte.values()}:
    out({"fehler": tr("Ein Projekt „%s“ gibt es schon.") % name}, 1)
if not os.path.isabs(ordner) or not os.path.isdir(ordner):
    out({"fehler": tr("Ordner nicht gefunden: %s") % ordner}, 1)
ordner = os.path.abspath(ordner)
if os.path.dirname(ordner) == ordner or norm(ordner) == norm(os.path.expanduser("~")):
    out({"fehler": tr("Bitte einen eigenen Projektordner wählen, kein ganzes Laufwerk.")}, 1)
for p in projekte.values():
    if p.get("ordner") and (norm(ordner) + os.sep).startswith(norm(p["ordner"]) + os.sep) or \
            p.get("ordner") and (norm(p["ordner"]) + os.sep).startswith(norm(ordner) + os.sep):
        out({"fehler": tr("Der Ordner überschneidet sich mit dem Projekt %s.") % p.get("name")}, 1)

eintrag = {"name": name, "tag": slug(name), "ordner": ordner}
hinweise, hub = [], None
if a.sichern:
    gd, hinweise = sichern(ordner, slug(name), a.ohne)
    if gd:
        eintrag["git_dir"] = gd
        if a.github and not hinweise:
            hub = zu_github(("git", "-C", ordner), slug(name))
projekte[k] = eintrag
with open(CFG + ".neu", "w", encoding="utf-8") as fh:
    json.dump(cfg, fh, ensure_ascii=False, indent=2)
os.replace(CFG + ".neu", CFG)
res = {"projekt": k, **eintrag, "github": hub, "hinweise": hinweise}
if a.baugruppe.strip():
    _, o, err = ruf(sys.executable, os.path.join(HERE, "plm_neu.py"), "--projekt", k, "--art", "CI", "--name", a.baugruppe.strip())
    try:
        ci = json.loads(o.splitlines()[-1])
    except (ValueError, IndexError):
        ci = {"fehler": err[-200:]}
    if "fehler" in ci:
        hinweise.append(tr("Baugruppe nicht angelegt: ") + ci["fehler"])
    else:
        res["baugruppe"] = ci
out(res)
