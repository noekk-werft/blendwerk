import { ItemView, Menu, Plugin, PluginSettingTab, Setting, SettingDefinitionItem, WorkspaceLeaf, App, Notice } from "obsidian";
import * as THREE from "three";
import { materialien, Zeile } from "./material";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { worldGeometry, signedDeviation, devColor } from "./deviation";
import { TreeView, TREE_VIEW, open3d, openTree } from "./tree";
import { NewPartModal } from "./new-part";
import { NewProjectModal, projektOrdner, versteckt } from "./new-project";
import { createBom } from "./bom";
import { FreezeModal, CompareModal } from "./baseline";
import { loZurueckholen } from "./lo";
import { AssemblyView, ASSY_VIEW, setAssySettings } from "./assembly";
import { Kompass, ANSICHTEN, bodenraster } from "./compass";
import { Marken, MarkenText, AnsichtSpeichern } from "./snapshot";
import { PruefModal, eingerichtet, handbuchDrucken, handbuchOeffnen, werkzeugeDa } from "./setup";
import { TFile } from "obsidian";
import * as fs from "fs";
import * as path from "path";
import { tr, KOMMA, SPRACHEN, sprache, spracheSetzen } from "./i18n";
import { netze, freigeben, treffbar } from "./meshes";
import { fm, tags, text } from "./util";
import { ausrichten } from "./align";
import { GRAU, Koerper, koerperVon, Schnittflaechen, schnittpunkt } from "./section-cap";
import { aufruf, frage, istStand, schluessel, standText, TeilWahl, Version } from "./versions";

const VIEW = "plm-navigator-compare";
interface Settings { folders: string[]; python: string; tools: string }
/** Skripte und Python stehen nur in den Einstellungen, wenn jemand sie von Hand ändert. Sonst gilt, was die Installation hinterlegt hat. */
const DEFAULTS = (): Settings => ({ folders: [], ...eingerichtet() });

function scan(dir: string, out: string[], depth = 0) {
  if (depth > 4) return;
  let names: string[] = [];
  try { names = fs.readdirSync(dir); } catch { return; }
  for (const n of names) {
    const p = path.join(dir, n);
    let st: fs.Stats;
    try { st = fs.statSync(p); } catch { continue; }
    if (st.isDirectory()) scan(p, out, depth + 1);
    else if (/\.(stl|glb)$/i.test(n)) out.push(p);
  }
}

/** STL liegt in mm mit Z oben vor, GLB nach Norm in Metern mit Y oben */
async function loadObject(file: string): Promise<THREE.Object3D> {
  const buf = fs.readFileSync(file);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  if (/\.stl$/i.test(file)) {
    const geo = new STLLoader().parse(ab);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
  }
  const innen = (await new GLTFLoader().parseAsync(ab, "")).scene, root = new THREE.Group();
  innen.rotation.x = Math.PI / 2; innen.scale.setScalar(1000); root.add(innen);
  return root;
}

const FARBE = { A: 0xe8833a, B: 0x4a9eed };

class CompareView extends ItemView {
  plugin: PlmNavigator;
  renderer?: THREE.WebGLRenderer;
  camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100000);
  controls?: OrbitControls;
  sceneA = new THREE.Scene(); sceneB = new THREE.Scene(); sceneO = new THREE.Scene(); sceneD = new THREE.Scene();
  mode: "side" | "overlay" | "deviation" = "side";
  devMesh?: THREE.Mesh; devGhost?: THREE.Mesh; devValues?: Float32Array; devScale = 0; devKey = "";
  legend!: HTMLElement; scaleInput!: HTMLInputElement; fileA = ""; fileB = "";
  blend = 0.5; blendWrap!: HTMLElement;
  selA!: HTMLSelectElement; selB!: HTMLSelectElement; clipAxis: "" | "x" | "y" | "z" = ""; clipPos = 0.5; clipFlip = false; clipPlane = new THREE.Plane(); clipWrap!: HTMLElement;
  measuring = false; measurePts: THREE.Vector3[] = []; sceneM = new THREE.Scene(); measureBox!: HTMLElement; measureBtn!: HTMLButtonElement;
  objA?: THREE.Object3D; objB?: THREE.Object3D; overA?: THREE.Object3D; overB?: THREE.Object3D;
  info!: HTMLElement; stage!: HTMLElement; raf = 0; ro?: ResizeObserver; files: string[] = [];
  /** Schnittflächen je Szene und die Körper dazu; berechnet wird erst, wenn wirklich geschnitten wird */
  flaechen = { side: [new Schnittflaechen(this.sceneA, [FARBE.A]), new Schnittflaechen(this.sceneB, [FARBE.B])], overlay: new Schnittflaechen(this.sceneO, [FARBE.A, FARBE.B]), deviation: new Schnittflaechen(this.sceneD, [GRAU]) };
  koerper: { A?: Koerper; B?: Koerper } = {}; koerperStand = "";
  /** PLM-51: gewähltes Teil und seine Stände, der neueste zuerst. titel: was zu einer geholten STL angezeigt wird */
  teil: TFile | null = null; teilBtn!: HTMLButtonElement; versionen: Version[] = []; titel = new Map<string, { text: string; teil: TFile }>(); versatz = "";
  constructor(leaf: WorkspaceLeaf, plugin: PlmNavigator) { super(leaf); this.plugin = plugin; }
  getViewType() { return VIEW; }
  getDisplayText() { return tr("Revisionen vergleichen"); }
  getIcon() { return "boxes"; }

  async onOpen() {
    const root = this.contentEl; root.empty(); root.addClass("plm-nav");
    const bar = root.createDiv("plm-nav-bar");
    this.teilBtn = bar.createEl("button", { text: tr("Teil wählen"), attr: { title: tr("Ein Teil aussuchen und seine Stände aus der Sicherung vergleichen") } });
    this.teilBtn.onclick = () => new TeilWahl(this.app, (f) => void this.zeigeTeil(f), versteckt(this.plugin.settings.tools)).open();
    const mk = (cls: string, label: string) => { bar.createSpan({ text: label, cls }); return bar.createEl("select"); };
    const selA = mk("plm-nav-a", "A"), selB = mk("plm-nav-b", "B");
    const selMode = bar.createEl("select");
    selMode.createEl("option", { value: "side", text: tr("Nebeneinander") });
    selMode.createEl("option", { value: "overlay", text: tr("Überlagert") });
    selMode.createEl("option", { value: "deviation", text: tr("Abweichung B gegen A") });
    const skala = bar.createSpan("plm-nav-group"); skala.createSpan({ text: tr("Skala ± mm") }); skala.hide();
    this.scaleInput = skala.createEl("input", { type: "number", attr: { min: "0", step: "0.1", placeholder: "auto", title: tr("Farbskala der Abweichung, leer = automatisch") } });
    this.scaleInput.addClass("plm-nav-scale");
    this.scaleInput.onchange = () => this.updateDeviation();
    for (const [name, dir] of ANSICHTEN) bar.createEl("button", { text: name }).onclick = () => this.preset(dir);
    // PLM-04: Überblenden A ↔ B im Modus "Überlagert"
    this.blendWrap = bar.createSpan("plm-nav-group");
    this.blendWrap.createSpan({ text: "A", cls: "plm-nav-a" });
    const blendIn = this.blendWrap.createEl("input", { type: "range", attr: { min: "0", max: "1", step: "0.01", value: "0.5", title: tr("Überblenden von A nach B") } });
    this.blendWrap.createSpan({ text: "B", cls: "plm-nav-b" });
    blendIn.oninput = () => { this.blend = parseFloat(blendIn.value); this.applyBlend(); };
    // PLM-05: Schnittebene
    this.clipWrap = bar.createSpan("plm-nav-group");
    this.clipWrap.createSpan({ text: tr("Schnitt") });
    const clipSel = this.clipWrap.createEl("select");
    for (const [v, t] of [["", tr("aus")], ["x", "X"], ["y", "Y"], ["z", "Z"]]) clipSel.createEl("option", { value: v, text: t });
    const clipIn = this.clipWrap.createEl("input", { type: "range", attr: { min: "0", max: "1", step: "0.002", value: "0.5", title: tr("Lage der Schnittebene") } });
    const flipLbl = this.clipWrap.createEl("label", { text: tr(" umkehren") });
    const flipIn = createEl("input", { type: "checkbox" }); flipLbl.prepend(flipIn);
    clipSel.onchange = () => {
      this.clipAxis = clipSel.value as typeof this.clipAxis;
      if (this.clipAxis) this.clipFlip = flipIn.checked = this.camera.position[this.clipAxis] < this.controls!.target[this.clipAxis] - 1e-3;  // die Schnittfläche zeigt zum Betrachter
      this.updateClip();
    };
    clipIn.oninput = () => { this.clipPos = parseFloat(clipIn.value); this.updateClip(); };
    flipIn.onchange = () => { this.clipFlip = flipIn.checked; this.updateClip(); };
    // PLM-06: Abstandsmessung
    this.measureBtn = bar.createEl("button", { text: tr("Messen") });
    this.measureBtn.onclick = () => this.toggleMeasure();
    // PLM-17: Marken und Ansicht in die Notiz
    this.markBtn = bar.createEl("button", { text: tr("Marke"), attr: { title: tr("Auf das Modell klicken und einen Text eingeben") } });
    this.markBtn.onclick = () => { this.marking = !this.marking; if (this.marking && this.measuring) this.toggleMeasure(); this.markBtn.toggleClass("mod-cta", this.marking); this.renderer!.domElement.style.cursor = this.marking ? "crosshair" : ""; };
    bar.createEl("button", { text: tr("Ansicht speichern"), attr: { title: tr("Aktuelles Bild mit Marken in eine Teil-Notiz übernehmen") } }).onclick = () => this.ansichtSpeichern();
    bar.createEl("button", { text: tr("Mehr") + " ▾" }).onclick = (e) => new Menu().addItem((i) => i.setTitle(tr("Marken löschen")).setIcon("eraser").setDisabled(!this.marken.liste.length).onClick(() => this.marken.leeren()))
      .addItem((i) => i.setTitle(tr("Dateien neu suchen")).setIcon("refresh-cw").onClick(() => { fill(); if (this.teil) void this.zeigeTeil(this.teil); })).showAtMouseEvent(e);
    this.sceneM.add(this.marken.gruppe);
    this.stage = root.createDiv("plm-nav-stage");
    this.measureBox = this.stage.createDiv("plm-nav-measure");
    this.measureBox.hide();
    this.legend = this.stage.createDiv("plm-nav-legend");
    this.legend.hide();
    this.info = root.createDiv("plm-nav-info");
    this.renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.stage.appendChild(this.renderer.domElement);
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.renderer.autoClear = false; // draw() löscht selbst je Ansicht, Messpunkte werden darübergelegt
    let down: { x: number; y: number } | null = null;
    this.renderer.domElement.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
    this.renderer.domElement.addEventListener("pointerup", (e) => {
      if (down && e.button === 0 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) {
        const r = this.renderer!.domElement.getBoundingClientRect();
        const d = this.kompass.treffer(e.clientX - r.left, e.clientY - r.top, r.height);
        if (d) { if (d.lengthSq()) this.preset(d.toArray()); down = null; return; }
      }
      if (this.measuring && down && e.button === 0 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) this.pick(e);
      else if (this.marking && down && e.button === 0 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) this.markeSetzen(e);
      down = null;
    });
    for (const s of [this.sceneA, this.sceneB, this.sceneO, this.sceneD]) {
      s.add(new THREE.HemisphereLight(0xffffff, 0x404050, 1.6));
      const d = new THREE.DirectionalLight(0xffffff, 1.8); d.position.set(1, -1.2, 1.5); s.add(d);
    }
    this.selA = selA; this.selB = selB;
    const fill = () => {
      this.files = []; for (const f of this.ordner()) scan(f, this.files);
      this.files.sort(); this.fuelle();
      this.info.setText(this.files.length + tr(" Dateien (STL, GLB) gefunden"));
    };
    fill();
    selA.onchange = () => this.waehle("A");
    selB.onchange = () => this.waehle("B");
    selMode.onchange = () => {
      this.mode = selMode.value as "side" | "overlay" | "deviation";
      this.blendWrap.toggle(this.mode === "overlay"); skala.toggle(this.mode === "deviation");
      this.updateDeviation();
    };
    this.blendWrap.hide();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(this.stage);
    this.resize();
    const loop = () => { this.raf = window.requestAnimationFrame(loop); this.draw(); };
    loop();
  }

  /** Ordner aus den Einstellungen plus alle Projektordner, jeder nur einmal. */
  ordner() { return [...new Set([...this.plugin.settings.folders, ...projektOrdner(this.plugin.settings.tools)])]; }

  /** Beide Auswahllisten: oben die Stände des gewählten Teils, darunter die STL- und GLB-Dateien */
  fuelle() {
    for (const sel of [this.selA, this.selB]) {
      const alt = sel.value; sel.empty();
      sel.createEl("option", { value: "", text: this.teil ? tr("(Stand oder Datei wählen)") : tr("(Datei wählen)") });
      let in_: HTMLElement = sel;
      if (this.teil) {
        const nr = text(fm(this.app, this.teil).teilenummer), g = sel.createEl("optgroup", { attr: { label: tr("Stände von {0}", this.teil.basename) } });
        for (const v of this.versionen) g.createEl("option", { value: schluessel(v), text: standText(v, nr) });
        in_ = sel.createEl("optgroup", { attr: { label: tr("Dateien (STL, GLB)") } });
      }
      for (const f of this.files) in_.createEl("option", { value: f, text: this.short(f) });
      sel.value = alt; if (sel.value !== alt) sel.value = "";
    }
  }

  waehle(w: "A" | "B") { const v = (w === "A" ? this.selA : this.selB).value; if (istStand(v)) void this.hole(w); else void this.setFile(w, v); }

  /** PLM-51: Stände eines Teils aus der Sicherung lesen und die letzten zwei zeigen */
  async zeigeTeil(f: TFile) {
    const nr = text(fm(this.app, f).teilenummer);
    this.teil = f; this.versionen = []; this.fuelle(); this.teilBtn.setText(`${nr} ${f.basename}`);
    for (const w of ["A", "B"] as const) if (this.titel.has(w === "A" ? this.fileA : this.fileB)) void this.setFile(w, "");
    this.info.setText(tr("Die Stände von {0} werden aus der Sicherung gelesen. Beim ersten Mal dauert das etwas …", f.basename));
    const r = await frage<{ versionen: Version[]; unlesbar: string[]; sicherung: boolean }>(this.plugin.settings, ["--teil", nr]);
    if (this.teil !== f) return;  // inzwischen ein anderes gewählt
    if (r.fehler) { this.info.setText(tr("Fehlgeschlagen: ") + r.fehler); return; }
    this.versionen = (r.versionen ?? []).reverse(); this.fuelle();
    const [neu, davor] = this.versionen, hinweis = r.unlesbar?.length ? " " + tr("Nicht lesbar: {0}", r.unlesbar.join(", ")) : "";
    if (!neu) { this.info.setText(tr("Von {0} liegt in den Blender-Dateien des Projekts kein 3D-Modell.", f.basename) + hinweis); return; }
    this.selB.value = schluessel(neu);
    if (davor) { this.selA.value = schluessel(davor); await this.hole("A", "B"); return; }
    if (await this.hole("B")) this.info.setText((r.sicherung ? tr("Von {0} gibt es bisher nur diesen einen Stand. Sobald sich die Form in Blender ändert und gespeichert ist, steht hier der nächste.", f.basename)
      : tr("Das Projekt von {0} hat keine Sicherung, deshalb kennt Blendwerk nur den Stand von jetzt.", f.basename)) + hinweis);
  }

  /** Die in A und B gewählten Stände als Modell holen */
  async hole(...welche: ("A" | "B")[]) {
    const wahl = welche.map((w) => ({ w, sel: w === "A" ? this.selA : this.selB })).map((x) => ({ ...x, wert: x.sel.value, text: x.sel.selectedOptions[0].text })), teil = this.teil!;
    this.info.setText(tr("Das Modell wird aus der Sicherung geholt …"));
    const r = await frage<{ stl: string[] }>(this.plugin.settings, ["--holen", ...wahl.flatMap((x) => aufruf(x.wert))]);
    if (this.teil !== teil || wahl.some((x) => x.sel.value !== x.wert)) return false;
    if (!r.stl) { this.info.setText(tr("Fehlgeschlagen: ") + (r.fehler ?? "")); return false; }
    for (const [i, x] of wahl.entries()) { this.titel.set(r.stl[i], { text: x.text, teil }); await this.setFile(x.w, r.stl[i]); }
    return true;
  }

  /** Zwei Stände übereinanderlegen, wenn dazwischen der Ursprung gewandert ist. Dateien bleiben, wo sie sind. */
  richteAus() {
    const b = [this.objB, this.overB].filter((o) => !!o); this.versatz = "";
    for (const o of b) { o.position.set(0, 0, 0); o.quaternion.identity(); }
    if (!this.objA || !this.objB || !this.titel.has(this.fileA) || !this.titel.has(this.fileB)) return;
    const ecken = (o: THREE.Object3D) => { let p: ArrayLike<number> = []; netze(o, (m) => { p = m.geometry.attributes.position.array; }); return p; };
    const l = ausrichten(ecken(this.objA), ecken(this.objB)); if (!l) return;
    const [x, y, z] = l.dreh, m = new THREE.Matrix4().set(x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, 0, 0, 0, 1);
    for (const o of b) { o.quaternion.setFromRotationMatrix(m); o.position.fromArray(l.schub); }
    const mm = l.schub.map((v) => (+v.toFixed(2)).toString().replace(".", KOMMA));
    this.versatz = "   |   " + (l.gedreht ? tr("B zum Vergleich gedreht und verschoben, damit es auf A liegt") : tr("B zum Vergleich um {0} / {1} / {2} mm verschoben, damit es auf A liegt", ...mm));
  }

  short(f: string) {
    const t = this.titel.get(f); if (t) return t.text;
    for (const r of this.ordner()) if (f.startsWith(r)) return path.relative(r, f);
    return f;
  }

  /** Von außen: zwei Dateien setzen (Befehl "aus Notiz"). */
  select(a?: string, b?: string) {
    const sa = this.selA, sb = this.selB;
    if (a) { sa.value = a; void this.setFile("A", a); }
    if (b) { sb.value = b; void this.setFile("B", b); }
  }

  async setFile(which: "A" | "B", file: string) {
    const [scene, over] = which === "A" ? [this.sceneA, this.sceneO] : [this.sceneB, this.sceneO];
    const prev = which === "A" ? this.objA : this.objB; const prevO = which === "A" ? this.overA : this.overB;
    if (prev) scene.remove(prev); if (prevO) over.remove(prevO);
    if (which === "A") { this.objA = this.overA = undefined; this.fileA = file; } else { this.objB = this.overB = undefined; this.fileB = file; }
    if (!file) { this.richteAus(); this.refit(); this.updateClip(); this.updateInfo(); this.updateDeviation(); return; }
    try {
      const color = FARBE[which];
      const o = await loadObject(file); if ((which === "A" ? this.fileA : this.fileB) !== file) return;  // inzwischen ein anderes gewählt
      const o2 = o.clone();
      const tint = (obj: THREE.Object3D, opacity: number) => netze(obj, (m) => {
        m.material = new THREE.MeshStandardMaterial({ color, roughness: 0.6, transparent: opacity < 1, opacity, side: THREE.DoubleSide });
      });
      tint(o, 1); tint(o2, 0.55);
      scene.add(o); over.add(o2);
      if (which === "A") { this.objA = o; this.overA = o2; } else { this.objB = o; this.overB = o2; }
      this.richteAus(); this.refit();
      this.applyBlend(); this.updateClip(); this.clearMeasure();
      this.updateInfo(`${which}: ${this.short(file)}`);
      this.updateDeviation();
    } catch (e) { new Notice(tr("Datei nicht lesbar: ") + (e as Error).message); }
  }

  modelBox() {
    const box = new THREE.Box3();
    for (const o of [this.objA, this.objB]) if (o) box.expandByObject(o);
    return box;
  }

  /** PLM-04: Deckkraft der überlagerten Modelle, 0 = nur A, 1 = nur B, Mitte = beide halb. */
  applyBlend() {
    const set = (o: THREE.Object3D | undefined, op: number) => o && netze(o, (m) => {
      m.visible = op > 0.01;
      m.material.opacity = op; m.material.transparent = op < 0.99; m.material.depthWrite = op >= 0.99;
    });
    const t = this.blend, a = Math.min(1, 2 * (1 - t)), b = Math.min(1, 2 * t);
    set(this.overA, a * (t > 0.02 && t < 0.98 ? 0.7 : 1));
    set(this.overB, b * (t > 0.02 && t < 0.98 ? 0.7 : 1));
    this.flaechen.overlay.deckkraft(a, b);
  }

  /** PLM-05: Schnittebene quer zur gewählten Achse, Lage relativ zur gemeinsamen Hülle von A und B. */
  updateClip() {
    const r = this.renderer; if (!r) return;
    const box = this.modelBox();
    const alle = [...this.flaechen.side, this.flaechen.overlay, this.flaechen.deviation], an = !!this.clipAxis && !box.isEmpty();
    for (const f of alle) f.gruppe.visible = an;
    if (!an) { r.clippingPlanes = []; this.schnittLegende(); return; }
    const i = { x: 0, y: 1, z: 2 }[this.clipAxis as "x" | "y" | "z"];
    const n = new THREE.Vector3(); n.setComponent(i, this.clipFlip ? 1 : -1);
    const pos = box.min.getComponent(i) + (box.max.getComponent(i) - box.min.getComponent(i)) * this.clipPos;
    // sichtbar bleibt, was auf der Seite liegt, in die n zeigt: n·p + c ≥ 0
    this.clipPlane.set(n, this.clipFlip ? -pos : pos);
    r.clippingPlanes = [this.clipPlane];
    this.ladeKoerper(); for (const f of alle) f.lage(this.clipPlane, box);
    this.schnittLegende();
  }

  /** Geschlossene Körper für die Schnittflächen, neu nur bei einem anderen Modell oder einer anderen Lage */
  ladeKoerper() {
    const wo = (o?: THREE.Object3D) => (o ? [o.uuid, ...o.position.toArray(), ...o.quaternion.toArray()].join() : ""), stand = wo(this.objA) + "|" + wo(this.objB);
    if (stand === this.koerperStand) return;
    this.koerper.A?.geo?.dispose(); this.koerper.B?.geo?.dispose();
    const a = this.objA && koerperVon(this.objA), b = this.objB && koerperVon(this.objB);
    this.koerper = { A: a, B: b }; this.koerperStand = stand;
    this.flaechen.side[0].setze(a?.geo); this.flaechen.side[1].setze(b?.geo); this.flaechen.overlay.setze(a?.geo, b?.geo); this.flaechen.deviation.setze(b?.geo);
    this.applyBlend();
  }

  /** Unten links: was die Farben der Schnittfläche heißen und welches Modell nicht geschlossen ist */
  schnittLegende() {
    this.legend.querySelector(".is-schnitt")?.remove();
    const abweichung = this.mode === "deviation" && this.legend.childElementCount > 0, zeilen: string[] = [];
    if (this.clipAxis && this.mode === "overlay" && this.koerper.A?.geo && this.koerper.B?.geo) zeilen.push(tr("Schnittfläche: grau in A und B, orange nur in A, blau nur in B."));
    if (this.clipAxis) for (const w of ["A", "B"] as const) if (this.koerper[w]?.offen && !(w === "A" && this.mode === "deviation")) zeilen.push(tr("{0} ist nicht überall geschlossen, dort bleibt der Schnitt offen.", w));
    if (zeilen.length) { const d = this.legend.createDiv("is-schnitt"); for (const z of zeilen) d.createDiv({ text: z }); }
    this.legend.toggle(abweichung || zeilen.length > 0);
  }

  /** PLM-06: Zwei Punkte auf dem Modell anklicken, Abstand und Achsanteile in mm. */
  toggleMeasure() {
    this.measuring = !this.measuring;
    this.measureBtn.toggleClass("mod-cta", this.measuring);
    this.renderer!.domElement.style.cursor = this.measuring ? "crosshair" : "";
    if (!this.measuring) this.clearMeasure();
    else { this.measureBox.show(); this.measureBox.setText(tr("Ersten Punkt anklicken")); }
  }

  clearMeasure() {
    this.measurePts = [];
    for (const c of [...this.sceneM.children]) { if (c === this.marken.gruppe) continue; this.sceneM.remove(c); freigeben(c); }
    if (!this.measuring) this.measureBox?.hide(); else this.measureBox.setText(tr("Ersten Punkt anklicken"));
  }

  marken = new Marken(1); marking = false; markBtn!: HTMLButtonElement;

  /** Treffer unter dem Mauszeiger in der passenden Hälfte bzw. Szene (ohne Drahtgitter, mit Schnittebene und Schnittfläche). */
  punktUnter(e: PointerEvent) {
    const el = this.renderer!.domElement, rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top, w = rect.width, h = rect.height;
    let scene: THREE.Scene, vx = 0, vw = w;
    if (this.mode === "side") { const half = Math.floor(w / 2); const left = x < half; scene = left ? this.sceneA : this.sceneB; vx = left ? 0 : half; vw = left ? half : w - half; }
    else scene = this.mode === "deviation" ? this.sceneD : this.sceneO;
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((x - vx) / vw) * 2 - 1, -(y / h) * 2 + 1), this.camera);
    const clip = this.clipAxis ? this.clipPlane : null, { A, B } = this.koerper;
    const p = ray.intersectObjects(scene.children, true).find((it) => treffbar(it.object) && (!clip || clip.distanceToPoint(it.point) >= 0))?.point;
    const s = clip && schnittpunkt(ray, clip, [scene === this.sceneA || (scene === this.sceneO && this.blend < 0.995) ? A?.geo : null, scene !== this.sceneA && (scene !== this.sceneO || this.blend > 0.005) ? B?.geo : null]);
    return s && (!p || s.distanceTo(ray.ray.origin) < p.distanceTo(ray.ray.origin)) ? s : p;
  }

  markeSetzen(e: PointerEvent) {
    const p = this.punktUnter(e); if (!p) return;
    const groesse = Math.max(this.modelBox().getSize(new THREE.Vector3()).length(), 1);
    new MarkenText(this.app, this.marken.liste.length + 1, (t) => this.marken.add(p, t, groesse)).open();
  }

  /** Teil-Notiz zur Datei raten: „Fels_Gehaeuse_v2.stl“ passt zu „Deckel rund“. */
  notizZu(datei: string): TFile | null {
    const norm = (s: string) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "");
    const name = norm(path.basename(datei).replace(/_v\d+.*$/i, "").replace(/\.[^.]+$/, ""));
    if (!name) return null;
    const kandidaten = this.app.vault.getMarkdownFiles().filter((f) => !/(^|\/)(Baselines|Stücklisten|templates)\//.test(f.path)
      && tags(this.app, f).includes("plm-ds"));
    return kandidaten.map((f) => ({ f, n: norm(f.basename) })).filter((x) => x.n && name.startsWith(x.n)).sort((a, b) => b.n.length - a.n.length)[0]?.f ?? null;  // der längste passende Name
  }

  ansichtSpeichern() {
    const datei = this.fileB || this.fileA;
    const name = (f: string) => this.titel.get(f)?.text ?? path.basename(f), stand = this.titel.get(datei);
    const titel = (stand ? stand.teil.basename + " " : "") + (this.fileA && this.fileB ? `${name(this.fileA)} ↔ ${name(this.fileB)}` : datei ? name(datei) : tr("Ansicht"));
    new AnsichtSpeichern(this.app, stand?.teil ?? (datei ? this.notizZu(datei) : null), titel, this.marken,
      () => { this.draw(); return this.renderer!.domElement.toDataURL("image/png"); }).open();
  }

  pick(e: PointerEvent) {
    const hit = this.punktUnter(e); if (!hit) return;
    if (this.measurePts.length >= 2) this.clearMeasure();
    this.measurePts.push(hit.clone());
    const size = Math.max(this.modelBox().getSize(new THREE.Vector3()).length(), 1);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(size * 0.006, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd400, depthTest: false }));
    dot.position.copy(hit); dot.renderOrder = 10; this.sceneM.add(dot);
    const f = (v: number) => v.toFixed(2).replace(".", KOMMA);
    if (this.measurePts.length === 1) { this.measureBox.setText(tr("P1 {0} / {1} / {2} mm, zweiten Punkt anklicken", f(hit.x), f(hit.y), f(hit.z))); return; }
    const [a, b] = this.measurePts, d = b.clone().sub(a);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: 0xffd400, depthTest: false }));
    line.renderOrder = 10; this.sceneM.add(line);
    this.measureBox.setText(tr("Abstand {0} mm   ΔX {1}  ΔY {2}  ΔZ {3} mm", f(d.length()), f(d.x), f(d.y), f(d.z)));
  }

  /** Abweichungsfarben: B wird nach dem Abstand zur Oberfläche von A eingefärbt. Rechnet nur neu, wenn A oder B wechseln. */
  updateDeviation() {
    const active = this.mode === "deviation";
    if (!active || !this.objA || !this.objB) {
      this.legend.empty(); this.schnittLegende();
      if (active) this.info.setText(tr("Für die Abweichung A und B wählen (STL; GLB erst nach dem Laden)."));
      return;
    }
    const key = this.fileA + "|" + this.fileB;
    if (key !== this.devKey) {
      for (const m of [this.devMesh, this.devGhost]) if (m) { this.sceneD.remove(m); m.geometry.dispose(); }
      this.devMesh = this.devGhost = undefined; this.devValues = undefined;
      const ga = worldGeometry(this.objA), gb = worldGeometry(this.objB);
      if (!ga || !gb) { this.info.setText(tr("Abweichung: Geometrie noch nicht geladen, bitte Modus erneut wählen.")); return; }
      this.devValues = signedDeviation(ga, gb);
      gb.computeVertexNormals();
      gb.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(gb.attributes.position.count * 3), 3));
      this.devMesh = new THREE.Mesh(gb, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }));
      ga.computeVertexNormals();
      this.devGhost = new THREE.Mesh(ga, new THREE.MeshBasicMaterial({ color: 0xe8833a, wireframe: true, transparent: true, opacity: 0.08 }));
      this.sceneD.add(this.devMesh, this.devGhost);
      this.devKey = key;
    }
    const d = this.devValues!;
    let maxP = 0, maxM = 0, sumAbs = 0;
    const abs = new Float32Array(d.length);
    for (let i = 0; i < d.length; i++) { const v = d[i]; if (v > maxP) maxP = v; if (v < maxM) maxM = v; abs[i] = Math.abs(v); sumAbs += abs[i]; }
    abs.sort();
    const auto = Math.max(0.05, abs[Math.floor(abs.length * 0.98)] || 0);
    const manual = parseFloat(this.scaleInput.value);
    const scale = manual > 0 ? manual : auto, tol = Math.min(0.02, scale / 20);
    const col = this.devMesh!.geometry.attributes.color as THREE.BufferAttribute, c = new THREE.Color();
    for (let i = 0; i < d.length; i++) { devColor(d[i], scale, tol, c); col.setXYZ(i, c.r, c.g, c.b); }
    col.needsUpdate = true;
    const f = (v: number) => v.toFixed(2).replace(".", KOMMA);
    this.legend.empty(); this.legend.show();
    this.legend.createDiv({ cls: "plm-nav-legend-bar" });
    const lab = this.legend.createDiv("plm-nav-legend-labels");
    lab.createSpan({ text: `−${f(scale)} mm` }); lab.createSpan({ text: "0" }); lab.createSpan({ text: `+${f(scale)} mm` });
    this.legend.createDiv({ cls: "plm-nav-legend-hint", text: tr("Blau: B liegt innerhalb von A (kleiner, dünner). Rot: B liegt außerhalb (größer, dicker).") });
    this.schnittLegende();
    this.info.setText(tr("Abweichung B gegen A: größte +{0} mm, größte −{1} mm, Mittel |Δ| {2} mm, {3} Punkte. Farbskala ±{4} mm{5}.", f(maxP), f(-maxM), f(sumAbs / Math.max(1, d.length)), d.length, f(scale), manual > 0 ? "" : tr(" (automatisch, 98 % der Punkte)")) + this.versatz);
  }

  refit() {
    const box = new THREE.Box3();
    for (const o of [this.objA, this.objB]) if (o) box.expandByObject(o);
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
    this.camera.position.copy(c).add(new THREE.Vector3(1, -1.2, 0.9).normalize().multiplyScalar(size * 1.6));
    this.camera.up.set(0, 0, 1); this.camera.near = size / 1000; this.camera.far = size * 50; this.camera.updateProjectionMatrix();
    this.controls!.target.copy(c); this.controls!.update();
    this.raster(box);
  }

  /** Bodenraster 10 mm unter A und B, in jeder Szene ein eigenes (ein Objekt kann nur in einer Szene hängen). */
  raster(box: THREE.Box3) {
    for (const s of [this.sceneA, this.sceneB, this.sceneO, this.sceneD]) {
      const alt = s.children.find((o) => o.userData.plmRaster); if (alt) { s.remove(alt); (alt as THREE.GridHelper).dispose(); }
      const g = bodenraster(box, 1, false); g.userData.plmRaster = true; s.add(g);
    }
  }

  kompass = new Kompass();
  preset(dir: [number, number, number]) {
    const box = new THREE.Box3();
    for (const o of [this.objA, this.objB]) if (o) box.expandByObject(o);
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
    this.camera.position.copy(c).add(new THREE.Vector3(...dir).normalize().multiplyScalar(size * 1.6));
    this.controls!.target.copy(c); this.controls!.update();
  }

  dims(o?: THREE.Object3D) {
    if (!o) return "–";
    const s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    return `${s.x.toFixed(1)} × ${s.y.toFixed(1)} × ${s.z.toFixed(1)}`;
  }

  updateInfo(msg?: string) {
    const a = this.objA ? this.new3(this.objA) : null, b = this.objB ? this.new3(this.objB) : null;
    let t = `A ${this.dims(this.objA)} mm   B ${this.dims(this.objB)} mm`;
    if (a && b) t += tr("   Unterschied B−A: {0} × {1} × {2} mm", (b.x - a.x).toFixed(1), (b.y - a.y).toFixed(1), (b.z - a.z).toFixed(1));
    this.info.setText((msg ? msg + "   |   " : "") + t + this.versatz);
  }
  new3(o: THREE.Object3D) { return new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); }

  resize() {
    if (!this.renderer) return;
    const w = this.stage.clientWidth, h = this.stage.clientHeight;
    this.renderer.setSize(w, h, false);
  }

  draw() {
    const r = this.renderer!; const w = this.stage.clientWidth, h = this.stage.clientHeight;
    if (!w || !h) return;
    r.setScissorTest(true); r.setClearColor(0x1b1d22);
    if (this.mode !== "side") {
      r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h); r.clear();
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      r.render(this.mode === "deviation" ? this.sceneD : this.sceneO, this.camera); r.render(this.sceneM, this.camera);
      this.kompass.beginne(); this.kompass.zeichne(r, this.camera, this.controls!.target, 0, w);
    } else {
      const half = Math.floor(w / 2);
      this.camera.aspect = half / h; this.camera.updateProjectionMatrix();
      r.setViewport(0, 0, half, h); r.setScissor(0, 0, half, h); r.clear(); r.render(this.sceneA, this.camera); r.render(this.sceneM, this.camera);
      r.setViewport(half, 0, w - half, h); r.setScissor(half, 0, w - half, h); r.clear(); r.render(this.sceneB, this.camera); r.render(this.sceneM, this.camera);
      this.kompass.beginne(); this.kompass.zeichne(r, this.camera, this.controls!.target, 0, half); this.kompass.zeichne(r, this.camera, this.controls!.target, half, w - half);
    }
  }

  async onClose() { window.cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.renderer?.dispose(); this.renderer?.forceContextLoss(); }
}

export default class PlmNavigator extends Plugin {
  settings: Settings = DEFAULTS();
  async onload() {
    this.settings = { ...DEFAULTS(), ...((await this.loadData()) as Partial<Settings> | null) };
    if (!werkzeugeDa(this.settings)) new Notice(tr("Blendwerk: Die Blendwerk-Skripte sind auf diesem Rechner noch nicht eingerichtet. Bitte Installieren.cmd aus dem Installationspaket starten."), 15000);
    this.registerView(VIEW, (leaf) => new CompareView(leaf, this));
    setAssySettings(this.settings);
    this.registerView(ASSY_VIEW, (leaf) => new AssemblyView(leaf, (ci) => void openTree(this.app, ci)));
    this.registerView(TREE_VIEW, (leaf) => new TreeView(leaf, (f) => createBom(this.app, this.settings, f),
      (f) => new FreezeModal(this.app, this.settings, f).open(), (f) => new CompareModal(this.app, this.settings, f).open(), (f) => new NewPartModal(this.app, this.settings, f).open(), () => new NewProjectModal(this.app, this.settings).open(), () => handbuchOeffnen(this.app), this.settings, (f) => void this.vergleiche(f)));
    this.addCommand({ id: "handbook", name: tr("Handbuch öffnen"), callback: () => handbuchOeffnen(this.app) });
    this.addCommand({ id: "handbook-pdf", name: tr("Handbuch als PDF"), callback: () => handbuchDrucken(this.app, this.settings) });
    this.addCommand({ id: "check-setup", name: tr("Einrichtung prüfen"), callback: () => new PruefModal(this.app, this.settings).open() });
    this.addCommand({ id: "new-project", name: tr("Neues Projekt aufnehmen"), callback: () => new NewProjectModal(this.app, this.settings).open() });
    this.addCommand({ id: "new-part", name: tr("Neues Teil anlegen (Kaufteil)"), callback: () => new NewPartModal(this.app, this.settings, null).open() });
    const ciCmd = (id: string, name: string, run: (f: TFile) => void) => this.addCommand({
      id, name, checkCallback: (checking) => {
        const f = this.app.workspace.getActiveFile();
        if (!f || !tags(this.app, f).includes("plm-ci")) return false;
        if (!checking) run(f);
        return true;
      },
    });
    ciCmd("freeze-baseline", tr("Stand der Baugruppe einfrieren"), (f) => new FreezeModal(this.app, this.settings, f).open());
    ciCmd("compare-baselines", tr("Stände der Baugruppe vergleichen"), (f) => new CompareModal(this.app, this.settings, f).open());
    ciCmd("open-assembly", tr("Baugruppe in 3D zeigen"), (f) => void open3d(this.app, f));
    this.addCommand({
      id: "create-bom", name: tr("Stückliste der Baugruppe erstellen (PDF, CSV)"),
      checkCallback: (checking) => {
        const f = this.app.workspace.getActiveFile();
        if (!f || !tags(this.app, f).includes("plm-ci")) return false;
        if (!checking) createBom(this.app, this.settings, f);
        return true;
      },
    });
    this.addRibbonIcon("list-tree", tr("Strukturbaum"), () => openTree(this.app));
    this.addCommand({ id: "open-tree", name: tr("Strukturbaum der Baugruppe"), callback: () => openTree(this.app) });
    this.addRibbonIcon("boxes", tr("Revisionen vergleichen (3D)"), () => this.open());
    this.addCommand({ id: "open-compare", name: tr("Revisionen vergleichen"), callback: () => this.open() });
    this.addCommand({
      id: "compare-part", name: tr("Stände dieses Teils vergleichen (3D)"),
      checkCallback: (checking) => {
        const f = this.app.workspace.getActiveFile();
        if (!f || !tags(this.app, f).includes("plm-ds") || !text(fm(this.app, f).teilenummer)) return false;
        if (!checking) void this.vergleiche(f);
        return true;
      },
    });
    this.addCommand({
      id: "compare-from-note", name: tr("Revisionen aus dieser Notiz vergleichen (letzte zwei STL-Links)"),
      callback: async () => {
        const f = this.app.workspace.getActiveFile(); if (!f) return;
        const text = await this.app.vault.read(f);
        const links = [...text.matchAll(/\(file:\/\/\/([^)]+\.(?:stl|glb))\)/gi)].map((m) => decodeURIComponent(m[1]).replace(/\//g, "\\"));
        const uniq = [...new Set(links)];
        if (uniq.length < 2) { new Notice(tr("Weniger als zwei STL/GLB-Links in der Notiz.")); return; }
        const v = await this.open(); v.select(uniq[uniq.length - 2], uniq[uniq.length - 1]);
      },
    });
    this.addSettingTab(new Tab(this.app, this));
    this.app.workspace.onLayoutReady(() => window.setTimeout(() => void loZurueckholen(this.app), 5000));  // erst muss Obsidian die Notizen gelesen haben
  }
  /** PLM-51: Stände eines Teils vergleichen */
  async vergleiche(f: TFile) { const v = await this.open(); await v.zeigeTeil(f); }
  async sichere() {
    const auto = eingerichtet(), d: Partial<Settings> = { ...this.settings };
    for (const k of ["tools", "python"] as const) if (d[k] === auto[k]) delete d[k];
    await this.saveData(d);
  }
  async open(): Promise<CompareView> {
    let leaf = this.app.workspace.getLeavesOfType(VIEW)[0];
    if (!leaf) { leaf = this.app.workspace.getLeaf("tab"); await leaf.setViewState({ type: VIEW, active: true }); }
    await this.app.workspace.revealLeaf(leaf);  // lädt den Reiter erst, wenn er seit dem Start von Obsidian noch nicht zu sehen war
    return leaf.view as CompareView;
  }
}

class Tab extends PluginSettingTab {
  constructor(app: App, private p: PlmNavigator) { super(app, p); }
  /** Eine Liste für beide Wege: ab Obsidian 1.13 findet die Suche der Einstellungen jede Zeile, ältere Fassungen zeichnen sie über display(). */
  zeilen(): Zeile[] {
    const p = this.p, s = p.settings;
    return [
      { name: "Sprache / Language", desc: tr("Gilt für Obsidian, Blender und die Ausgaben (Stückliste, Zeichnung). Obsidian wird dafür neu geladen, Blender bitte neu starten."),
        bau: (z) => z.addDropdown((d) => d.addOptions(SPRACHEN).setValue(sprache).onChange((v) => { spracheSetzen(v); window.location.reload(); })) },
      { name: tr("Handbuch"), bau: (z) => z.addButton((b) => b.setButtonText(tr("Öffnen")).onClick(() => handbuchOeffnen(this.app)))
        .addButton((b) => b.setButtonText(tr("Als PDF")).onClick(() => handbuchDrucken(this.app, s))) },
      { name: tr("Einrichtung"), desc: tr("Zeigt, ob Blender, Python und die Sicherung bereit sind."),
        bau: (z) => z.addButton((b) => b.setButtonText(tr("Prüfen")).onClick(() => new PruefModal(this.app, s).open())) },
      ...materialien(this.app, s),
      { name: tr("Erweitert"), bau: (z) => z.setHeading() },
      { name: tr("Weitere Suchordner"), desc: tr("Für den Vergleich zweier Revisionen. Die Projektordner sind immer dabei. Ein Pfad pro Zeile, es werden STL- und GLB-Dateien bis vier Ebenen tief gesucht."),
        bau: (z) => z.addTextArea((t) => t.setValue(s.folders.join("\n")).onChange(async (v) => { s.folders = v.split("\n").map((x) => x.trim()).filter(Boolean); await p.sichere(); })) },
      { name: tr("Ordner der Skripte"), desc: tr("Ordner mit den Blendwerk-Skripten, von der Installation eingetragen. Leeren stellt das wieder her."),
        bau: (z) => z.addText((t) => t.setValue(s.tools).onChange(async (v) => { s.tools = v.trim() || eingerichtet().tools; await p.sichere(); })) },
      { name: "Python", desc: tr("Befehl oder Pfad, mit dem die Blendwerk-Skripte laufen."),
        bau: (z) => z.addText((t) => t.setValue(s.python).onChange(async (v) => { s.python = v.trim() || eingerichtet().python; await p.sichere(); })) },
    ];
  }
  getSettingDefinitions(): SettingDefinitionItem[] {
    return this.zeilen().map((z) => ({ name: z.name, desc: z.desc, render: (s: Setting) => { z.bau(s); } }));
  }
  display() {
    this.containerEl.empty();
    for (const z of this.zeilen()) z.bau(new Setting(this.containerEl).setName(z.name).setDesc(z.desc ?? ""));
  }
}
