"""PLM-29: Neues Projekt aufnehmen: Kürzel eintragen, Ordner sichern (Git mit LFS), Baugruppe anlegen.

  python plm_projekt.py --pruefen "G:\\...\\Regal"          was liegt im Ordner (Anzahl, Größe, Unterordner)
  python plm_projekt.py --kuerzel RE --name Regal --ordner "G:\\...\\Regal"
         [--sichern] [--github] [--ohne Fotos --ohne Renders] [--baugruppe "Regal"]
  python plm_projekt.py --umzug RE --ordner "D:\\...\\Regal"  der Ordner liegt jetzt woanders (verschiebt selbst keine Dateien)
  python plm_projekt.py --archivieren RE [--trotzdem]      aus den Listen nehmen, --zurueckholen RE macht es rückgängig
  python plm_projekt.py --github-nachholen RE [--anmelden]  Sicherung eines Projekts nachträglich auch zu GitHub

--sichern legt den Git-Speicher außerhalb des Projektordners an (plm_config.json "repos_dir"), im Ordner selbst
liegt nur ein Verweis. --github legt dazu ein PRIVATES Repository plm-<name> an und überträgt den Stand.
Ausgabe ist eine JSON-Zeile. Geht nach dem Eintragen etwas schief, bleibt das Projekt nutzbar und "hinweise" nennt es.
"""
import argparse, datetime, json, os, re, subprocess, sys
from urllib.parse import quote
import plm_lo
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
    gd = os.path.join(os.path.abspath(cfg.get("repos_dir") or os.path.join(HERE, "..", "repos")), sl + ".git")
    rc, da, _ = ruf("git", "-C", ordner, "rev-parse", "--absolute-git-dir")
    if rc == 0 and norm(da) != norm(gd):
        return None, [tr("Sicherung nicht eingerichtet: Der Ordner gehört schon zu einem Git-Speicher.")]
    if rc and os.path.exists(gd):  # nur ein abgebrochener Versuch ohne Speicherstand darf weitergehen
        if ruf("git", "--git-dir", gd, "rev-parse", "--git-dir")[0] or not ruf("git", "--git-dir", gd, "rev-parse", "--verify", "-q", "HEAD")[0]:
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
        if rc and not ruf(*g, "diff", "--cached", "--quiet")[0]:  # nach einem Abbruch liegt der Stand schon in der Sicherung
            rc = ruf(*g, "rev-parse", "--verify", "-q", "HEAD")[0]
    if rc:
        return gd, [tr("Erster Stand nicht eingecheckt: ") + err[-200:]]
    return gd, []


def ordner_pruefen(ordner, projekte, selbst=None):
    if not os.path.isabs(ordner) or not os.path.isdir(ordner):
        out({"fehler": tr("Ordner nicht gefunden: %s") % ordner}, 1)
    ordner = os.path.abspath(ordner)
    if os.path.dirname(ordner) == ordner or norm(ordner) == norm(os.path.expanduser("~")):
        out({"fehler": tr("Bitte einen eigenen Projektordner wählen, kein ganzes Laufwerk.")}, 1)
    for k, p in projekte.items():
        if k != selbst and p.get("ordner") and ((norm(ordner) + os.sep).startswith(norm(p["ordner"]) + os.sep) or
                                                (norm(p["ordner"]) + os.sep).startswith(norm(ordner) + os.sep)):
            out({"fehler": tr("Der Ordner überschneidet sich mit dem Projekt %s.") % p.get("name")}, 1)
    return ordner


def ungesichert(p):
    """Was in der Sicherung noch fehlt, als Sätze"""
    gd, ordner = p.get("git_dir"), p.get("ordner") or ""
    if not gd:
        return [tr("Dieses Projekt hat keine Sicherung.")]
    g = ("git", "--git-dir=" + gd, "--work-tree=" + ordner)
    rc, t, _ = ruf(*g, "status", "--porcelain", "-z", "--untracked-files=all", timeout=150) if os.path.isdir(gd) and os.path.isdir(ordner) else (1, "", "")
    if rc:
        return [tr("Die Sicherung lässt sich gerade nicht prüfen: %s") % ordner]
    offen, namen = [], [re.sub(r"^\s*\S{1,2} ", "", z) for z in t.split("\0") if z.strip()]
    if namen:
        offen.append(tr("Nur im Projektordner, nicht in der Sicherung: %s.") % (", ".join(namen[:3]) + (tr(" und %d weitere") % (len(namen) - 3) if len(namen) > 3 else "")))
    if ruf(*g, "remote")[1]:  # sonst nur lokal, das ist so gewollt
        rc, t, _ = ruf(*g, "rev-list", "--count", "HEAD", "--not", "--remotes")
        if not rc and t.isdigit() and int(t):
            offen.append(tr("Noch nicht bei GitHub: die letzten %d Speicherstände.") % int(t))
    return offen


def archiv(k, wann, trotzdem=False):
    """PLM-42: Nur ein Vermerk für die Listen. Skripte und Sicherung arbeiten mit dem Projekt weiter wie bisher."""
    p = cfg["projekte"].get(k)
    if not p:
        out({"fehler": tr("Projekt %s nicht gefunden.") % k}, 1)
    offen = ungesichert(p) if wann and not trotzdem else []
    if offen:
        out({"projekt": k, "offen": offen})
    with open(CFG, encoding="utf-8") as fh:  # die Prüfung dauert, inzwischen kann ein anderer Lauf geschrieben haben
        neu = json.load(fh)
    neu["projekte"][k].pop("archiviert", None)
    if wann:
        neu["projekte"][k]["archiviert"] = wann
    plm_lo.schreibe_json(CFG, neu)
    out({"projekt": k, "name": p.get("name", k), "archiviert": wann})


def umziehen(k, ordner):
    """Der Projektordner liegt an einem neuen Ort: erst alles prüfen, dann Einstellungen, letzten Abgleich und Verweise nachziehen."""
    import plm_blender
    p = cfg["projekte"].get(k)
    if not p or not p.get("ordner"):
        out({"fehler": tr("Projekt %s nicht gefunden.") % k}, 1)
    alt, ordner = os.path.abspath(p["ordner"]), ordner_pruefen(ordner, cfg["projekte"], k)
    if norm(alt) == norm(ordner):
        out({"fehler": tr("Das ist schon der Ordner dieses Projekts.")}, 1)
    drin = lambda f: (norm(f) + os.sep).startswith(norm(alt) + os.sep)
    neu = lambda f: ordner + os.path.abspath(f)[len(alt):]
    for f in os.listdir(plm_blender.OFFEN) if os.path.isdir(plm_blender.OFFEN) else ():
        b = plm_blender.lies(os.path.join(plm_blender.OFFEN, f)).get("blend")
        if b and drin(b) and plm_blender.offene(b):
            out({"fehler": tr("%s ist noch in Blender offen. Bitte dort speichern und schließen.") % os.path.basename(b)}, 1)
    stand_pfad = os.path.join(HERE, "plm_stand.json")
    stand = plm_blender.lies(stand_pfad)
    blends = {norm(b): b for b in [s.get("blend") for s in stand.values() if isinstance(s, dict)] + [j["blend"] for j in cfg.get("jobs", [])] if b and drin(b)}
    fehlt = sorted(os.path.relpath(b, alt) for b in blends.values() if not os.path.isfile(neu(b)))
    if fehlt:
        out({"fehler": tr("Im neuen Ordner fehlt: %s. Bitte erst den ganzen Projektordner dorthin verschieben.") % ", ".join(fehlt[:5])}, 1)
    if not blends and not pruefen(ordner)["blend"]:
        out({"fehler": tr("Im neuen Ordner liegt keine Blender-Datei.")}, 1)
    hinweise, gd = [], p.get("git_dir")
    if gd and os.path.isdir(gd):  # im Ordner liegt nur der Verweis auf den Git-Speicher, er kommt beim Verschieben mit
        verweis = os.path.join(ordner, ".git")
        if not os.path.exists(verweis):
            with open(verweis, "w", encoding="utf-8", newline="\n") as fh:
                fh.write("gitdir: %s\n" % gd.replace("\\", "/"))
        elif norm(ruf("git", "-C", ordner, "rev-parse", "--absolute-git-dir")[1] or ".") != norm(gd):
            out({"fehler": tr("Der neue Ordner gehört schon zu einer anderen Git-Sicherung.")}, 1)
        if not ruf("git", "--git-dir", gd, "config", "core.worktree")[0]:
            ruf("git", "--git-dir", gd, "config", "core.worktree", ordner)
    elif gd:
        hinweise.append(tr("Der Git-Speicher ist nicht erreichbar: %s") % gd)

    p["ordner"] = ordner
    for j in cfg.get("jobs", []):
        if drin(j["blend"]):
            j["blend"] = neu(j["blend"])
    nc = cfg.get("name_check") or {}
    if nc.get("folders"):
        nc["folders"] = [neu(o) if os.path.isabs(o) and drin(o) else o for o in nc["folders"]]
    plm_lo.schreibe_json(CFG, cfg)
    for s in stand.values():
        if isinstance(s, dict) and s.get("blend") and drin(s["blend"]):
            s["blend"] = neu(s["blend"])
    if stand:
        plm_lo.schreibe_json(stand_pfad, stand, 1)

    # Verweise in den Notizen: als Pfad, mit Schrägstrichen, mit %20 und ganz kodiert. Danach muss der Pfad zu Ende sein
    # oder weitergehen, damit „Regal“ nicht auch „Regal2“ trifft.
    formen = [lambda s: s, lambda s: s.replace("\\", "/"), lambda s: s.replace("\\", "/").replace(" ", "%20"), lambda s: quote(s.replace("\\", "/"), safe="/:")]
    paare = {f(alt).lower(): f(ordner) for f in reversed(formen)}
    muster = re.compile("(?:%s)(?=[\\\\/`\"'()\\[\\]<>|]|[,;.]?(?:\\s*$|\\s*\\r))" % "|".join(sorted(map(re.escape, paare), key=len, reverse=True)), re.I | re.M)
    link = formen[2](ordner)  # in einem Verweis darf kein Leerzeichen stehen, auch wenn der alte Ordner keins hatte
    ersatz = lambda m: link if m.string[:m.start()].endswith("file:///") else paare[m.group(0).lower()]
    notizen = 0
    for dp, _, fs in os.walk(os.path.join(cfg["vault"], cfg["note_dir"])):
        for f in fs:
            if not f.endswith(".md"):
                continue
            pf = os.path.join(dp, f)
            try:
                with open(pf, encoding="utf-8", newline="") as fh:
                    t = fh.read()
                n = muster.sub(ersatz, t)
                if n != t:
                    with open(pf, "w", encoding="utf-8", newline="") as fh:
                        fh.write(n)
                    notizen += 1
            except (OSError, UnicodeDecodeError):
                hinweise.append(tr("Notiz nicht angepasst: %s") % f)
    out({"projekt": k, "name": p.get("name", k), "ordner": ordner, "blend": len(blends), "notizen": notizen, "hinweise": hinweise})


ap = argparse.ArgumentParser()
ap.add_argument("--pruefen"); ap.add_argument("--kuerzel"); ap.add_argument("--name"); ap.add_argument("--ordner")
ap.add_argument("--sichern", action="store_true"); ap.add_argument("--github", action="store_true")
ap.add_argument("--ohne", action="append", default=[]); ap.add_argument("--baugruppe", default="")
ap.add_argument("--archivieren"); ap.add_argument("--zurueckholen"); ap.add_argument("--trotzdem", action="store_true")
ap.add_argument("--umzug"); ap.add_argument("--github-nachholen", dest="nachholen"); ap.add_argument("--anmelden", action="store_true"); ap.add_argument("--anmeldefenster", action="store_true")
a = ap.parse_args()

if a.anmeldefenster:
    sys.exit(anmeldefenster())

if a.pruefen:
    out(pruefen(a.pruefen) if os.path.isdir(a.pruefen) else {"fehler": tr("Ordner nicht gefunden")})

projekte = cfg.setdefault("projekte", {})
if a.umzug:
    umziehen(a.umzug.strip().upper(), (a.ordner or "").strip().rstrip("\\/"))
if a.archivieren or a.zurueckholen:
    archiv((a.archivieren or a.zurueckholen).strip().upper(), datetime.date.today().isoformat() if a.archivieren else "", a.trotzdem)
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
ordner = ordner_pruefen(ordner, projekte)

eintrag = {"name": name, "tag": slug(name), "ordner": ordner}
hinweise, hub = [], None
if a.sichern:
    gd, hinweise = sichern(ordner, slug(name), a.ohne)
    if gd:
        eintrag["git_dir"] = gd
        if a.github and not hinweise:
            hub = zu_github(("git", "-C", ordner), slug(name))
with open(CFG, encoding="utf-8") as fh:  # die erste Sicherung dauert, inzwischen kann ein anderer Lauf geschrieben haben
    neu = json.load(fh)
neu.setdefault("projekte", {})[k] = eintrag
plm_lo.schreibe_json(CFG, neu)
res = {"projekt": k, **eintrag, "github": hub, "hinweise": hinweise}
if a.baugruppe.strip():
    _, o, err = ruf(sys.executable, os.path.join(HERE, "plm_neu.py"), "--projekt", k, "--art", "CI", "--name=" + a.baugruppe.strip())
    try:
        ci = json.loads(o.splitlines()[-1])
    except (ValueError, IndexError):
        ci = {"fehler": err[-200:]}
    if "fehler" in ci:
        hinweise.append(tr("Baugruppe nicht angelegt: ") + ci["fehler"])
    else:
        res["baugruppe"] = ci
out(res)
