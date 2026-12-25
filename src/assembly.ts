import { App, debounce, ItemView, Menu, Notice, TFile, WorkspaceLeaf, normalizePath } from "obsidian";
import * as fs from "fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Kompass, ANSICHTEN, bodenraster } from "./compass";
import { pruefe, markierung, Paar } from "./collision";
import { Marken, MarkenText, AnsichtSpeichern } from "./snapshot";
import { starte } from "./python";
import { BomSettings } from "./bom";
import { explosionslage, type ExplosionsArt } from "./explosion";
import { ZeichnungModal } from "./drawing-modal";
import { Masse } from "./measure";
import { einbauen } from "./placement";
import { masstext } from "./snap";
import { tr, KOMMA } from "./i18n";
import { netze, freigeben } from "./meshes";
import { deckend, entsorge, ersterFester, faerbe, hatEchte, leuchte, raumlicht, stoffeAnlegen } from "./colors";
import { DREH, LAGE, loNotizen, stellenname, zahl } from "./lo";
import { beiAuswahl, glied, liegtIn, melde, meldeSicht, Sicht, sicht3d } from "./selection";
import { fm, linkName, text, skriptfehler } from "./util";

/** PLM-07: Baugruppe in 3D (DMU-Navigator-Stil). Liest Projekte/PLM/Export/<Nummer>/baugruppe.json + GLB je Teil,
 *  erzeugt mit tools/plm_glb.py. Die Teileliste dazu ist der Strukturbaum (PLM-53), dort sitzen Haken und Farben. */
export const ASSY_VIEW = "plm-navigator-assembly";
let settings: BomSettings | null = null;
export const setAssySettings = (s: BomSettings) => (settings = s);

interface Knoten { pos: string; ebene: number; name: string; nummer: string; revision: string; menge: unknown; einheit: string; offen: boolean; baugruppe: boolean; art: string; glb: string | null; lo?: string; mehrfach?: boolean; matrix?: number[]; /** Lage laut LO beim Erzeugen */ lage?: number[] | null }
interface Daten { baugruppe: string; nummer: string; revision: string; erzeugt: string; /** Blender-Dateien, aus denen die Modelle stammen */ dateien?: string[]; /** Dateien, die Blender nicht lesen konnte */ fehler?: string[]; /** Materialien sind für die Ansicht vereinfacht, fehlt bei älteren Exporten */ farben?: number; knoten: Knoten[] }

const ECHT = "blendwerk-echte-farben";  // merkt sich Obsidian auf diesem Rechner
const FARBEN = [0x7fa7d9, 0xe0a458, 0x8cc084, 0xd98c8c, 0xb39ddb, 0x80cbc4, 0xc5b358, 0xf48fb1, 0x90a4ae, 0xa1887f];

export class AssemblyView extends ItemView {
  ci: TFile | null = null; daten: Daten | null = null;
  leer!: HTMLElement; bild!: HTMLElement; info!: HTMLElement; hinweis!: HTMLElement;
  renderer!: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(40, 1, 0.0001, 1000);
  controls!: OrbitControls; teile = new Map<string, THREE.Object3D>();
  sichtbar = new Map<string, boolean>(); auswahl: string | null = null; /** alles Gewählte, aus dem Strukturbaum können es mehrere sein */ gewaehlt = new Set<string>(); wege = new Map<string, string>(); sicht: Sicht | null = null; stand = new Map<string, Sicht["teile"][number]>(); frame = 0; ro?: ResizeObserver;
  kompass = new Kompass(); raster: THREE.GridHelper | null = null;
  koll!: HTMLElement; kollLauf = 0; bisMm = 2; marke: THREE.Object3D | null = null;
  marken = new Marken(0.001); markieren = false; markBtn!: HTMLButtonElement;
  explosion = 0; explArt: ExplosionsArt = "stecken"; explRegler!: HTMLInputElement;
  masse = new Masse(this.app); massBtn!: HTMLButtonElement; massFeld!: HTMLElement; massHinweis = "";
  echt = false; himmel = new THREE.HemisphereLight(0xffffff, 0x8890a0, 1.6); sonne = new THREE.DirectionalLight(0xffffff, 1.4); raum: THREE.Texture | null = null;

  constructor(leaf: WorkspaceLeaf, private onTree?: (ci: TFile | null) => void) { super(leaf); }
  getViewType() { return ASSY_VIEW; }
  getDisplayText() { return this.daten ? `3D: ${this.daten.baugruppe}` : tr("Baugruppe 3D"); }
  getIcon() { return "box"; }

  async onOpen() {
    const root = this.contentEl; root.empty(); root.addClass("plm-assy");
    const bar = root.createDiv("plm-nav-bar");
    bar.createEl("button", { text: tr("Nur Auswahl"), attr: { title: tr("Alle anderen Teile ausblenden") } }).onclick = () => this.isolieren();
    bar.createEl("button", { text: tr("Blick") + " ▾", attr: { title: tr("Blickrichtung wählen. Das geht auch mit dem Achsenkreuz unten rechts.") } }).onclick = (e) => {
      const menu = new Menu().setUseNativeMenu(false);
      for (const [n, d] of ANSICHTEN) menu.addItem((i) => i.setTitle(n).onClick(() => this.einpassen(new THREE.Vector3(...d))));
      menu.showAtMouseEvent(e);
    };
    bar.createEl("button", { text: tr("Einpassen"), attr: { title: tr("Sichtbare Teile ins Bild holen, Blickrichtung bleibt") } }).onclick = () => this.einpassen();
    // PLM-16: Explosionsansicht
    const ex = bar.createSpan("plm-nav-group"); ex.createSpan({ text: tr("Explosion") });
    this.explRegler = ex.createEl("input", { type: "range", attr: { min: "0", max: "1", step: "0.01", value: "0", title: tr("Teile auseinanderziehen") } });
    this.explRegler.oninput = () => { this.explosion = parseFloat(this.explRegler.value); if (this.explosion && this.masse.an) void this.massModus(false); this.explodieren(); };
    const art = ex.createEl("select");
    art.createEl("option", { value: "stecken", text: tr("Automatisch (Steckrichtung)") }); art.createEl("option", { value: "montage", text: tr("Montage (nach oben)") }); art.createEl("option", { value: "radial", text: tr("Radial (von der Mitte)") });
    art.onchange = () => { this.explArt = art.value as ExplosionsArt; this.explodieren(); };
    this.markBtn = bar.createEl("button", { text: tr("Marken setzen beenden"), cls: "mod-cta" }); this.markBtn.hide();
    this.markBtn.onclick = () => this.markenModus(false);
    this.massBtn = bar.createEl("button", { text: tr("Maß setzen"), attr: { title: tr("Ecken oder runde Kanten anklicken: Abstand, Durchmesser, Radius, Lochabstand. Die Maße erscheinen in der Dreitafelprojektion.") } });
    this.massBtn.onclick = () => this.massModus(!this.masse.an);
    bar.createEl("button", { text: tr("Zeichnung (DIN)"), attr: { title: tr("Explosionszeichnung mit Stückliste oder Dreitafelprojektion eines Teils als PDF, mit Rahmen und Schriftfeld") } }).onclick = () => this.zeichnung();
    bar.createEl("button", { text: tr("Neu erzeugen"), attr: { title: tr("Teile neu aus den Blender-Dateien exportieren (dauert etwas)") } }).onclick = () => this.erzeugen();
    bar.createEl("button", { text: tr("Mehr") + " ▾", attr: { title: tr("Strukturbaum, Kollision prüfen, Marken, Ansicht speichern") } }).onclick = (e) => this.mehr(e);
    this.info = bar.createSpan({ cls: "plm-assy-info" });
    this.hinweis = root.createDiv("plm-assy-hinweis"); this.hinweis.hide();
    this.register(beiAuswahl((ci, wege, von) => { if (von !== "3d" && ci === this.ci?.path) this.markiere([...this.wege].filter(([, w]) => wege.includes(w)).map(([pos]) => pos)); }));
    const spaeter = debounce(() => this.pruefeStand(), 600);
    this.registerEvent(this.app.metadataCache.on("changed", spaeter)); this.registerEvent(this.app.metadataCache.on("resolved", spaeter));
    this.bild = root.createDiv("plm-assy-bild");
    this.leer = this.bild.createDiv("plm-assy-leer");
    this.koll = this.bild.createDiv("plm-assy-koll"); this.koll.hide();
    this.massFeld = this.bild.createDiv("plm-assy-koll"); this.massFeld.hide();
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio); this.renderer.autoClear = false;
    this.bild.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color(0xf2f3f5);
    this.scene.add(this.himmel); this.scene.add(this.marken.gruppe); this.scene.add(this.masse.gruppe);
    this.sonne.position.set(1, 2, 1.5); this.camera.add(this.sonne); this.scene.add(this.camera);
    this.camera.up.set(0, 0, 1);  // Z oben wie in Blender
    this.scene.environmentRotation.set(Math.PI / 2, 0, 0);  // auch das Raumlicht kommt von oben
    this.echt = !!this.app.loadLocalStorage(ECHT); this.licht();
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.ro = new ResizeObserver(() => this.groesse()); this.ro.observe(this.bild);
    let down = { x: 0, y: 0 };
    this.renderer.domElement.addEventListener("pointerdown", (e) => (down = { x: e.clientX, y: e.clientY }));
    this.renderer.domElement.addEventListener("pointerup", (e) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) >= 4) return;
      const r = this.renderer.domElement.getBoundingClientRect();
      const d = this.kompass.treffer(e.clientX - r.left, e.clientY - r.top, r.height);
      if (d) { if (d.lengthSq()) this.einpassen(d); return; }
      if (this.masse.an) { this.massKlick(e); return; }
      if (this.markieren) { this.markeSetzen(e); return; }
      this.pick(e);
    });
    const loop = () => {
      this.frame = window.requestAnimationFrame(loop);
      this.controls.update();
      this.zeichnen();
    };
    loop();
    this.meldung(tr("Baugruppe im Strukturbaum wählen und dort „3D-Ansicht“ klicken."));
  }

  /** Text mitten im Bild, solange es noch nichts zu sehen gibt */
  meldung(t: string) { this.leer.setText(t); this.leer.toggle(!!t); }

  /** Seltener gebraucht, damit die Leiste kurz bleibt */
  mehr(e: MouseEvent) {
    const menu = new Menu().setUseNativeMenu(false), punkt = (name: string, bild: string, tu: () => void, haken = false) => menu.addItem((i) => i.setTitle(name).setIcon(bild).setChecked(haken).onClick(tu));
    punkt(tr("Strukturbaum zeigen"), "list-tree", () => this.onTree?.(this.ci));
    punkt(tr("Echte Farben"), "palette", () => this.echteFarben(!this.echt), this.echt);
    punkt(tr("Kollision prüfen"), "scan-search", () => this.kollision());
    menu.addSeparator();
    punkt(tr("Marke setzen"), "map-pin", () => { this.markenModus(true); new Notice(tr("Auf das Modell klicken und einen Text eingeben (z. B. „hier Wand zu dünn“)")); });
    if (this.marken.liste.length) punkt(tr("Marken löschen"), "eraser", () => this.marken.leeren());
    punkt(tr("Ansicht speichern"), "image", () => this.ansichtSpeichern());
    menu.showAtMouseEvent(e);
  }

  /** PLM-54: Materialien aus Blender statt einer Farbe je Teil */
  echteFarben(an: boolean) {
    this.echt = an; this.app.saveLocalStorage(ECHT, an ? true : null); this.licht();
    for (const g of this.teile.values()) netze(g, (o) => faerbe(o, an));
    for (const [pos, s] of this.stand) s.farbe = this.punktfarbe(this.teile.get(pos)!);
    this.markiere([...this.gewaehlt]); this.pruefeStand();
    if (this.sicht && sicht3d() === this.sicht) meldeSicht(this.sicht, true);
  }
  licht() {
    if (this.echt) this.raum ??= raumlicht(this.renderer);
    this.scene.environment = this.echt ? this.raum : null; this.scene.environmentIntensity = 0.45;
    this.himmel.intensity = this.echt ? 0.45 : 1.6; this.sonne.intensity = this.echt ? 1.3 : 1.4;
  }
  /** Farbpunkt im Strukturbaum. Mit echten Farben gibt es keinen, er zeigte sonst eine Farbe, die im Bild fehlt. */
  punktfarbe(g: THREE.Object3D) { return this.echt && hatEchte(g) ? null : (g.userData.farbe as number); }

  markenModus(an: boolean) {
    if (an && this.masse.an) void this.massModus(false);
    this.markieren = an; this.markBtn.toggle(an); this.renderer.domElement.style.cursor = an ? "crosshair" : "";
  }

  zeichnen() {
    const w = this.bild.clientWidth, h = this.bild.clientHeight;
    this.renderer.setViewport(0, 0, w, h); this.renderer.clear(); this.renderer.render(this.scene, this.camera);
    this.kompass.beginne(); this.kompass.zeichne(this.renderer, this.camera, this.controls.target, 0, w);
  }

  treffer(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    return ersterFester(ray.intersectObjects([...this.teile.values()].filter((g) => g.visible), true));
  }

  markeSetzen(e: PointerEvent) {
    const hit = this.treffer(e); if (!hit) return;
    const box = new THREE.Box3(); for (const g of this.teile.values()) if (g.visible) box.expandByObject(g);
    const groesse = box.getSize(new THREE.Vector3()).length();
    new MarkenText(this.app, this.marken.liste.length + 1, (t) => this.marken.add(hit.point, t, groesse)).open();
  }

  ansichtSpeichern() {
    if (!this.ci) return;
    const pos = this.auswahl, k = pos ? this.daten?.knoten.find((x) => x.pos === pos) : null;
    const teil = k ? this.app.metadataCache.getFirstLinkpathDest(k.name, "") : null;
    new AnsichtSpeichern(this.app, teil ?? this.ci, `3D ${k ? k.name : this.ci.basename}`, this.marken,
      () => { this.zeichnen(); return this.renderer.domElement.toDataURL("image/png"); }).open();
  }

  massTeile() { return (this.daten?.knoten ?? []).filter((k) => this.teile.get(k.pos)?.visible).map((k) => ({ nummer: k.nummer, obj: this.teile.get(k.pos)! })); }
  massCi() { return this.daten?.nummer || this.ci?.basename || ""; }

  async massModus(an: boolean) {
    if (an && !this.daten) { new Notice(tr("Erst eine Baugruppe laden.")); return; }
    if (an && this.markieren) this.markenModus(false);
    if (an && this.explosion) { this.explosion = 0; this.explRegler.value = "0"; this.explodieren(); new Notice(tr("Explosion zurückgesetzt, gemessen wird in Einbaulage.")); }
    this.masse.an = an; this.masse.start = null; this.masse.gruppe.visible = an; this.massHinweis = tr("Ecke, runde Kante oder Rundung anklicken.");
    this.massBtn.toggleClass("mod-cta", an); this.renderer.domElement.style.cursor = an ? "crosshair" : ""; this.massFeld.toggle(an);
    if (an) { this.koll.hide(); this.setzeMarke(null); this.waehle(null); await this.masse.laden([...this.massTeile().map((t) => t.nummer), this.massCi()]); this.massZeigen(); }
  }

  massKlick(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect(), teile = this.massTeile();
    this.massHinweis = this.masse.klick(this.masse.suche([e.clientX - r.left, e.clientY - r.top], r.width, r.height, this.camera, teile), this.massCi(),
      () => { this.massHinweis = tr("Gesetzt. Nächstes Maß: Ecke, runde Kante oder Rundung anklicken."); this.massZeigen(); });
    this.massZeigen();
  }

  massZeigen() {
    const teile = this.massTeile(), box = new THREE.Box3(); for (const t of teile) box.expandByObject(t.obj);
    if (!box.isEmpty()) this.masse.groesse = box.getSize(new THREE.Vector3()).length();
    this.masse.zeichne(teile, this.massCi());
    this.massFeld.empty();
    const kopf = this.massFeld.createDiv("plm-assy-koll-kopf"), liste = this.masse.liste(teile, this.massCi());
    kopf.createSpan({ text: tr("Maße ({0})", liste.length) });
    kopf.createEl("a", { text: tr("schließen"), cls: "plm-assy-koll-zu" }).onclick = () => this.massModus(false);
    this.massFeld.createDiv({ text: this.massHinweis });
    for (const { nr, m } of liste) {
      const ok = this.masse.passt(m, teile), row = this.massFeld.createDiv("plm-assy-koll-row " + (ok ? "" : "is-kollision"));
      row.createSpan({ text: `${masstext(m)} mm · ${nr}${m.richtung && m.richtung !== "direkt" ? " · " + m.richtung.toUpperCase() : ""}${ok ? "" : tr(" · passt nicht mehr zum Teil")} ` });
      row.createEl("a", { text: tr("löschen") }).onclick = () => this.masse.weg(nr, m).then(() => this.massZeigen());
    }
  }

  async zeichnung() {
    if (!this.ci || !settings || !this.daten) { new Notice(tr("Erst eine Baugruppe laden.")); return; }
    const teile = this.daten.knoten.filter((k) => this.teile.get(k.pos)?.visible)
      .map((k) => ({ pos: k.pos, name: k.name, nummer: k.nummer, farbe: this.teile.get(k.pos)!.userData.farbe as number, obj: this.teile.get(k.pos)! }));
    if (!teile.length) { new Notice(tr("Kein sichtbares Teil mit 3D-Modell.")); return; }
    await this.masse.laden([...teile.map((t) => t.nummer), this.massCi()]);
    new ZeichnungModal(this.app, settings, { name: this.ci.basename, nummer: this.daten.nummer || this.ci.basename, teile, explosion: this.explosion > 0,
      richtung: this.camera.position.clone().sub(this.controls.target), auswahl: this.auswahl,
      masse: (pos) => {
        // Baugruppe: ihre eigenen Maße und die aller sichtbaren Teile
        const l = pos === null ? this.masse.liste(teile, this.massCi()) : (this.masse.daten.get(teile.find((t) => t.pos === pos)!.nummer) ?? []).map((m) => ({ m, w: m }));
        return { gut: l.filter((x) => this.masse.passt(x.m, teile)).map((x) => x.w), alt: l.filter((x) => !this.masse.passt(x.m, teile)).map((x) => x.m) };
      },
      objekt: (pos) => {
        const k = pos === null ? null : this.daten!.knoten.find((x) => x.pos === pos)!;
        const f = k ? this.app.metadataCache.getFirstLinkpathDest(k.name, "") : this.ci, m = f ? fm(this.app, f) : {};
        return { teil: !!k, name: k?.name ?? this.ci!.basename, nummer: k?.nummer ?? this.daten!.nummer, revision: k?.revision ?? this.daten!.revision,
          status: m.status ?? "", material: m.material ?? "", masse_g: m.masse_g ?? null };
      } }).open();
  }

  async onClose() { if (this.sicht && sicht3d() === this.sicht) meldeSicht(null, true); window.cancelAnimationFrame(this.frame); this.ro?.disconnect(); this.raum?.dispose(); this.renderer?.dispose(); this.renderer?.forceContextLoss(); }

  groesse() {
    const w = this.bild.clientWidth, h = this.bild.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  ordner(ci: TFile) { return normalizePath(`Projekte/PLM/Export/${text(fm(this.app, ci).teilenummer) || ci.basename}`); }

  /** Einbaustellen laut Notizen: Name des Teils, offen ja/nein, LO-Nummer mit Lage und wann zuletzt eine Notiz geändert wurde */
  soll(ci: TFile) {
    const los = new Map<string, { ds: string; offen: boolean; zeit: number; lo: string; lage: number[] | null }[]>(), namen: string[] = [], lagen = new Map<string, number[] | null>(); let zeit = 0;
    for (const f of loNotizen(this.app)) {
      const m = fm(this.app, f), c = linkName(m.ci), ds = linkName(m.ds), status = text(m.status).trim().toLowerCase();
      if (c && ds && status !== "entfallen") los.set(c, [...(los.get(c) ?? []), { ds, offen: status === "offen", zeit: f.stat.mtime, lo: text(m.lo_nummer), lage: [...LAGE, ...DREH].some((k) => zahl(m[k]) !== null) ? [...LAGE, ...DREH].map((k) => zahl(m[k]) ?? 0) : null }]);
    }
    const sammle = (name: string, pfad: string[], offen: boolean) => {
      for (const l of los.get(name) ?? []) {
        namen.push(`${l.ds}|${offen || l.offen}`); zeit = Math.max(zeit, l.zeit); lagen.set(l.lo, l.lage);
        if (!pfad.includes(l.ds)) sammle(l.ds, [...pfad, l.ds], offen || l.offen);
      }
    };
    sammle(ci.basename, [ci.basename], false);
    return { namen: namen.sort(), zeit, lagen };
  }

  /** PLM-45: sagen, wenn die Ansicht leer ist oder nicht mehr zu Notizen und Blender-Dateien passt */
  pruefeStand() {
    const d = this.daten, h = this.hinweis; h.empty(); h.hide();
    if (!this.ci || !d || this.exportiert) return;
    const { namen, zeit, lagen } = this.soll(this.ci), seit = new Date(d.erzeugt).getTime() + 1000;
    const datei = (p: string) => { try { return fs.statSync(p).mtimeMs; } catch { return 0; } };
    // Ein neuer Name oder Hinweis am LO macht das Bild nicht alt, eine neue Lage schon. Ältere Exporte kennen die Lage noch nicht.
    const verschoben = d.knoten.every((k) => k.lage !== undefined) ? d.knoten.some((k) => { const l = k.lo ? lagen.get(k.lo) : undefined; return l !== undefined && (l === null ? k.lage !== null : !k.lage || l.some((v, i) => Math.abs(v - k.lage![i]) > 0.01)); }) : zeit > seit;
    const alt = namen.join("\n") !== d.knoten.map((k) => `${k.name}|${k.offen}`).sort().join("\n") || verschoben || (d.dateien ?? []).some((p) => datei(p) > seit);
    const was = !namen.length ? tr("In dieser Baugruppe hängt noch kein Teil. Im Strukturbaum auf „Teil hinzufügen“ klicken.")
      : alt ? tr("Diese Ansicht ist nicht mehr aktuell: Seit dem letzten Erzeugen hat sich etwas geändert.")
      : d.fehler?.length ? tr("Blender konnte nicht alles lesen: {0}. Bitte noch einmal neu erzeugen.", d.fehler.join(", "))
      : !this.teile.size ? tr("Keins der Teile hat ein 3D-Modell. Dafür muss die Teilenummer in Blender am Objekt vergeben sein.")
      : this.echt && !d.farben ? tr("Für alle echten Farben einmal neu erzeugen, diese Ansicht stammt noch aus einer älteren Version.") : "";
    if (!was) return;
    h.show(); h.createSpan({ text: was });
    if ((alt || d.fehler?.length || (this.echt && !d.farben)) && namen.length) h.createEl("button", { cls: "mod-cta", text: tr("Neu erzeugen") }).onclick = () => this.erzeugen();
  }

  lauf = 0; exportiert = false;
  async zeige(ci: TFile, frisch = false) {
    this.ci = ci; const meinLauf = ++this.lauf;
    const json = this.ordner(ci) + "/baugruppe.json";
    const da = await this.app.vault.adapter.exists(json), inhalt = da ? await this.app.vault.adapter.read(json) : "";
    if (meinLauf !== this.lauf) return;  // inzwischen eine andere Baugruppe gewählt
    if (!da) { this.leeren(); await this.erzeugen(); return; }
    this.meldung("");
    this.daten = JSON.parse(inhalt) as typeof this.daten;
    if (!frisch && !this.daten!.knoten.length && this.soll(ci).namen.length) { await this.erzeugen(); return; }  // leer angelegt, inzwischen hängen Teile darin
    (this.leaf as unknown as { updateHeader?: () => void }).updateHeader?.();
    this.raeumen();
    const loader = new GLTFLoader();
    const farben = new Map<string, number>(), modelle = new Map<string, THREE.Group>();
    for (const k of this.daten!.knoten) {
      this.sichtbar.set(k.pos, !k.offen);
      if (!k.glb) continue;
      const farbe = farben.get(k.nummer) ?? FARBEN[farben.size % FARBEN.length]; farben.set(k.nummer, farbe);  // gleiches Teil, gleiche Farbe
      try {
        let modell = modelle.get(k.glb);
        if (!modell) {
          const ab = await this.app.vault.adapter.readBinary(this.ordner(ci) + "/" + k.glb);
          modell = await new Promise<THREE.Group>((ok, err) => loader.parse(ab, "", (r) => ok(r.scene), err));
          if (meinLauf !== this.lauf) return;
          modelle.set(k.glb, modell);
        }
        const g = einbauen(modell.clone(), k.matrix);
        netze(g, (o) => { stoffeAnlegen(o, farbe); faerbe(o, this.echt); o.userData.pos = k.pos; });
        g.userData.farbe = farbe; g.userData.nummer = k.nummer;
        this.teile.set(k.pos, g); this.scene.add(g);
      } catch (e) { console.error("PLM 3D", k.glb, e); }
    }
    this.teileliste(ci); this.anwenden(); this.einpassen(new THREE.Vector3(1, -1.2, 0.9));
    const ohne = this.daten!.knoten.filter((k) => !k.baugruppe && !k.glb).length;
    this.info.setText(`${this.daten!.nummer} ${this.daten!.revision}${tr(" · erzeugt {0}", this.daten!.erzeugt.replace("T", " ").slice(0, 16))}${ohne ? tr(" · {0} ohne 3D-Modell", ohne) : ""}`);
    this.pruefeStand();
  }

  /** Alte Teile aus dem Bild nehmen */
  raeumen() {
    for (const o of this.teile.values()) { this.scene.remove(o); entsorge(o); }
    if (this.masse.an) void this.massModus(false);
    this.masse.neu(); this.teile.clear(); this.sichtbar.clear(); this.auswahl = null; this.gewaehlt.clear();
  }
  /** Nichts mehr zeigen, auch keine Haken im Strukturbaum */
  leeren() { this.raeumen(); this.daten = null; this.wege.clear(); this.stand.clear(); this.info.setText(""); this.hinweis.hide(); if (this.sicht && sicht3d() === this.sicht) meldeSicht(null, true); this.sicht = null; }

  /** Meldet dem Strukturbaum, welche Teile hier zu sehen sind. Er zeigt dazu Haken und Farben. */
  teileliste(ci: TFile) {
    this.wege.clear(); const teile = new Map<string, Sicht["teile"][number]>(), ohne: string[] = [];
    for (const k of this.daten!.knoten) {
      const vater = this.wege.get(k.pos.split(".").slice(0, -1).join(".")), weg = (vater ? vater + "/" : "") + glied(k.lo ?? "", k.name);
      this.wege.set(k.pos, weg);
      const g = this.teile.get(k.pos), menge = zahl(k.menge) ?? 1;
      if (!g) { if (!k.baugruppe) ohne.push(weg); continue; }
      teile.set(k.pos, { weg, an: !k.offen, farbe: this.punktfarbe(g), hinweis: k.offen ? tr("Zuordnung offen, deshalb anfangs ausgeblendet")
        : k.einheit === "Stück" && menge > 1 ? tr("Menge {0}, einmal gezeigt. Für jede Einbaustelle in Blender eine verknüpfte Kopie setzen (Alt+D) und speichern, dann erscheinen alle.", menge) : "" });
    }
    this.stand = teile;
    this.sicht = { baugruppe: ci.path, name: this.daten!.baugruppe, teile: [...teile.values()], ohne,
      schalte: (wege, an) => { for (const [pos, weg] of this.wege) if (wege.some((w) => liegtIn(weg, w))) this.sichtbar.set(pos, an); this.anwenden(); } };
    meldeSicht(this.sicht, true);
  }

  explodieren() {
    for (const g of this.teile.values()) g.position.set(0, 0, 0);
    explosionslage([...this.teile.values()].filter((g) => g.visible && g.userData.huelle), this.explArt, this.explosion);
  }

  anwenden() {
    for (const [pos, g] of this.teile) g.visible = this.sichtbar.get(pos) ?? true;
    for (const [pos, s] of this.stand) s.an = this.sichtbar.get(pos) ?? true;
    if (this.sicht && sicht3d() === this.sicht) meldeSicht(this.sicht, false);
    if (this.explosion) this.explodieren();
    if (this.masse.an) void this.masse.laden(this.massTeile().map((t) => t.nummer)).then(() => this.massZeigen());
  }

  waehle(pos: string | null) {
    this.markiere(pos ? [pos] : []);
    if (this.ci) melde(this.ci.path, pos ? [this.wege.get(pos)!] : [], "3d");
  }

  /** Gewählte Teile hervorheben, bei einer Baugruppe alles darin */
  markiere(pos: string[]) {
    this.gewaehlt = new Set(pos); this.auswahl = pos[0] ?? null; this.undurchsichtig();
    for (const [p, g] of this.teile) { const an = this.inAuswahl(p); netze(g, (o) => { leuchte(o.material, an ? 0x664400 : 0); }); }
  }
  inAuswahl(pos: string) { return [...this.gewaehlt].some((a) => pos === a || pos.startsWith(a + ".")); }

  pick(e: PointerEvent) {
    const hit = this.treffer(e);
    this.waehle(hit ? (hit.object.userData.pos as string) : null);
  }

  /** Bei mehreren Einbaustellen mit deren Namen, heißen sie gleich, mit der LO-Nummer, damit man sie auseinanderhält */
  name(pos: string) {
    const k = this.daten?.knoten.find((x) => x.pos === pos); if (!k) return pos;
    if (!k.mehrfach || !k.lo) return k.name;
    const namen = new Map(loNotizen(this.app).map((f) => { const m = fm(this.app, f); return [text(m.lo_nummer), stellenname(m)]; })), n = namen.get(k.lo);
    const gleiche = this.daten!.knoten.filter((x) => x.name === k.name && x.lo !== k.lo && namen.get(x.lo ?? "") === n);
    return `${k.name} (${n && !gleiche.length ? n : k.lo.replace(/^[A-Z]+-/, "")})`;
  }

  kollision() {
    if (this.masse.an) void this.massModus(false);
    if (this.explosion) { this.explosion = 0; this.explRegler.value = "0"; this.explodieren(); new Notice(tr("Explosion zurückgesetzt, geprüft wird in Einbaulage.")); }
    const teile = [...this.teile].filter(([, g]) => g.visible).map(([pos, obj]) => ({ pos, obj }));
    if (teile.length < 2) { new Notice(tr("Mindestens zwei sichtbare Teile nötig.")); return; }
    this.koll.show(); this.koll.empty(); const nr = ++this.kollLauf, laufend = () => nr === this.kollLauf && this.koll.isShown() && meinLauf === this.lauf;
    const meinLauf = this.lauf, stand = this.koll.createSpan({ text: tr("Prüfe {0} Teile …", teile.length) }); let halt = false, luft = 0;
    this.koll.createEl("a", { text: tr("Abbrechen"), cls: "plm-assy-koll-zu" }).onclick = () => (halt = true);
    window.setTimeout(() => void (async () => {
      const t0 = performance.now();
      const res = await pruefe(teile, this.bisMm, async (i, von) => {
        if (performance.now() - luft > 100) { stand.setText(tr("Prüfe Paar {0} von {1} …", i, von)); await new Promise((ok) => window.setTimeout(ok, 0)); luft = performance.now(); }
        return !halt && laufend();
      });
      if (!laufend()) return;
      const f = (v: number) => v.toFixed(2).replace(".", KOMMA);
      this.koll.empty();
      const kopf = this.koll.createDiv("plm-assy-koll-kopf");
      kopf.createSpan({ text: tr("Raumanalyse: {0} Teile, {1} Befund(e), {2} s", teile.length, res.length, ((performance.now() - t0) / 1000).toFixed(1).replace(".", KOMMA)) });
      kopf.createEl("a", { text: tr("schließen"), cls: "plm-assy-koll-zu" }).onclick = () => { this.koll.hide(); this.setzeMarke(null); this.waehle(null); };
      const zeile = this.koll.createEl("label", { cls: "plm-assy-koll-bis", text: tr("Abstände zeigen bis (mm)") + " " }), bis = zeile.createEl("input", { type: "number", cls: "plm-nav-scale", attr: { min: "0", step: "0.5", value: String(this.bisMm) } });
      bis.onchange = () => { this.bisMm = Math.max(0, parseFloat(bis.value) || 0); this.setzeMarke(null); this.waehle(null); this.kollision(); };
      if (halt) this.koll.createDiv({ text: tr("Abgebrochen, geprüft ist nur ein Teil der Paare.") });
      else if (!res.length) this.koll.createDiv({ text: tr("Keine Überschneidung, kein Abstand unter {0} mm.", f(this.bisMm)) });
      for (const p of res) {
        const row = this.koll.createDiv("plm-assy-koll-row " + (p.art === "Abstand" ? "is-abstand" : p.art === "Berührung" ? "is-kontakt" : "is-kollision"));
        const was = p.art === "Überschneidung" ? tr("Überschneidung, bis {0} mm tief", f(p.tiefe ?? 0)) : p.art === "Einschluss" ? tr("liegt ganz im anderen Teil") : p.art === "Berührung" ? tr("Flächen liegen aufeinander (Spiel 0)") : tr("Abstand {0} mm", f(p.mm));
        row.setText(`${this.name(p.a)} ↔ ${this.name(p.b)}: ${was}`);
        row.onclick = () => { this.koll.querySelectorAll(".is-selected").forEach((e) => e.removeClass("is-selected")); row.addClass("is-selected"); this.zeigePaar(p); };
      }
      this.koll.createDiv({ cls: "plm-tree-foot", text: tr("Klick auf eine Zeile zeigt die Stelle: rot = Schnittlinien, orange = Flächen liegen aufeinander, gelb = kleinster Abstand.") });
    })(), 30);
  }

  setzeMarke(m: THREE.Object3D | null) {
    if (this.marke) { this.scene.remove(this.marke); freigeben(this.marke); }
    this.marke = m; if (m) this.scene.add(m);
  }

  zeigePaar(p: Paar) {
    const box = new THREE.Box3(); for (const pos of [p.a, p.b]) { const g = this.teile.get(pos); if (g) box.expandByObject(g); }
    const groesse = box.getSize(new THREE.Vector3()).length();
    this.setzeMarke(markierung(p, groesse));
    for (const [pos, g] of this.teile) netze(g, (o) => { leuchte(o.material, pos === p.a || pos === p.b ? 0x332200 : 0); o.material.transparent = true; o.material.opacity = pos === p.a || pos === p.b ? 0.45 : 0.12; o.material.depthWrite = false; });
    const ziel = new THREE.Box3();
    if (p.linien.length) ziel.setFromPoints(p.linien); else if (p.p1 && p.p2) ziel.setFromPoints([p.p1, p.p2]); else ziel.copy(box);
    const c = ziel.getCenter(new THREE.Vector3()), r = Math.max(ziel.getSize(new THREE.Vector3()).length() / 2, groesse * 0.08);
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    const d = r / this.oeffnung() * 1.3;
    this.controls.target.copy(c); this.camera.position.copy(c).add(dir.multiplyScalar(d)); this.controls.update();
  }

  undurchsichtig() { for (const g of this.teile.values()) netze(g, (o) => deckend(o.material)); }

  alle(an: boolean) { for (const k of this.daten?.knoten ?? []) this.sichtbar.set(k.pos, an); this.anwenden(); }
  isolieren() {
    if (!this.auswahl) { new Notice(tr("Erst ein Teil auswählen.")); return; }
    for (const k of this.daten?.knoten ?? []) this.sichtbar.set(k.pos, this.inAuswahl(k.pos) || [...this.gewaehlt].some((a) => a.startsWith(k.pos + ".")));
    this.anwenden(); this.einpassen();
  }

  /** Sinus des halben Blickwinkels an der schmaleren Seite, damit das Modell auch in ein hohes, schmales Fenster passt */
  private oeffnung() { const t = Math.tan((this.camera.fov * Math.PI) / 360); return Math.sin(Math.atan(t * Math.min(1, this.camera.aspect))); }

  einpassen(richtung?: THREE.Vector3) {
    const box = new THREE.Box3();
    for (const g of this.teile.values()) if (g.visible) box.expandByObject(g);
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
    if (this.raster) { this.scene.remove(this.raster); this.raster.dispose(); }
    this.raster = bodenraster(box, 0.001, true); this.scene.add(this.raster);
    const alt = this.camera.position.clone().sub(this.controls.target);
    const dir = (richtung ?? (alt.lengthSq() > 1e-12 ? alt : new THREE.Vector3(1, -1.2, 0.9))).clone().normalize();
    const d = r / this.oeffnung() * 1.1;
    this.camera.near = d / 1000; this.camera.far = d * 100; this.camera.updateProjectionMatrix();
    this.camera.position.copy(c).add(dir.multiplyScalar(d));
    this.controls.target.copy(c); this.controls.update();
  }

  async erzeugen() {
    if (!this.ci || !settings || this.exportiert) return;
    this.exportiert = true; this.hinweis.hide();
    const ci = this.ci, s = settings, nr = text(fm(this.app, ci).teilenummer) || ci.basename;
    const busy = new Notice(tr("3D-Modelle für {0} werden aus Blender exportiert …", ci.basename), 0);
    if (!this.teile.size) this.meldung(tr("Export läuft …"));
    await new Promise<void>((ok) => starte(s, "plm_glb.py", [nr], 900,
      (err, stdout, stderr) => {
        busy.hide();
        if (err) new Notice(tr("Export fehlgeschlagen: ") + skriptfehler(err, stdout, stderr), 10000);
        else new Notice(stdout.split("\n").filter((z) => z.trim() && !z.startsWith("JSON:")).join("\n"), 8000);
        ok();
      }));
    this.exportiert = false;
    if (this.ci !== ci) { if (this.daten) this.pruefeStand(); else await this.zeige(this.ci); return; }  // inzwischen eine andere Baugruppe gewählt
    if (await this.app.vault.adapter.exists(this.ordner(ci) + "/baugruppe.json")) await this.zeige(ci, true);
    else this.meldung(tr("Von {0} gibt es noch keine 3D-Ansicht. Oben auf „Neu erzeugen“ klicken.", ci.basename));
  }
}

/** Reiter mit der 3D-Ansicht, bei Bedarf neu */
export async function assemblyView(app: App): Promise<AssemblyView> {
  let leaf = app.workspace.getLeavesOfType(ASSY_VIEW)[0];
  if (!leaf) { leaf = app.workspace.getLeaf("tab"); await leaf.setViewState({ type: ASSY_VIEW, active: true }); }
  await app.workspace.revealLeaf(leaf);
  return leaf.view as AssemblyView;
}
