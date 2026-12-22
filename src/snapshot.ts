import { App, Modal, Notice, Setting, TFile, normalizePath } from "obsidian";
import * as THREE from "three";
import { tr, KOMMA, LOKAL, inAllen } from "./i18n";
import { freigeben } from "./meshes";
import { text } from "./util";

/** PLM-17: Textmarken an Punkten und die aktuelle Ansicht als Bild in eine Notiz übernehmen.
 *  Marken stehen danach als Text in der Notiz, nicht in einer Datenbank. */
export interface Marke { nr: number; punkt: THREE.Vector3; text: string }

const fm = (app: App, f: TFile): Record<string, any> => app.metadataCache.getFileCache(f)?.frontmatter ?? {};
const tags = (app: App, f: TFile) => ([] as any[]).concat(fm(app, f).tags ?? []).map(String);

function etikett(nr: number) {
  const c = createEl("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.beginPath(); g.arc(32, 32, 27, 0, Math.PI * 2); g.fillStyle = "#ffd400"; g.fill();
  g.lineWidth = 4; g.strokeStyle = "#222"; g.stroke();
  g.fillStyle = "#111"; g.font = "bold 32px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(nr), 32, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  s.renderOrder = 30;
  return s;
}

export class Marken {
  gruppe = new THREE.Group(); liste: Marke[] = [];
  /** groesse: Modellgröße in Szenen-Einheiten (für die Etikettgröße), mm: Länge von 1 mm in Szenen-Einheiten. */
  constructor(public mm: number) {}
  add(punkt: THREE.Vector3, text: string, groesse: number) {
    const nr = this.liste.length + 1;
    this.liste.push({ nr, punkt: punkt.clone(), text });
    const s = etikett(nr); const k = groesse * 0.035;
    s.scale.set(k, k, 1); s.position.copy(punkt); s.center.set(0.5, 0); this.gruppe.add(s);
    const p = new THREE.Mesh(new THREE.SphereGeometry(groesse * 0.004, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd400, depthTest: false }));
    p.position.copy(punkt); p.renderOrder = 29; this.gruppe.add(p);
  }
  leeren() {
    this.liste = [];
    for (const c of [...this.gruppe.children]) { this.gruppe.remove(c); freigeben(c); }
  }
  text() {
    const f = (v: number) => (v / this.mm).toFixed(1).replace(".", KOMMA);
    return this.liste.map((m) => `${m.nr}. ${m.text} ` + tr("(bei {0} mm)", [m.punkt.x, m.punkt.y, m.punkt.z].map(f).join(" / "))).join("\n");
  }
}

/** Kleines Eingabefenster für den Text einer Marke. */
export class MarkenText extends Modal {
  text = "";
  constructor(app: App, private nr: number, private fertig: (t: string) => void) { super(app); }
  onOpen() {
    this.contentEl.createEl("h3", { text: tr("Marke {0}", this.nr) });
    const ok = () => { if (this.text.trim()) { this.fertig(this.text.trim()); } this.close(); };
    new Setting(this.contentEl).setName("Text").setDesc(tr("z. B. „hier Wand zu dünn“")).addText((t) => {
      t.onChange((v) => (this.text = v)); window.setTimeout(() => t.inputEl.focus(), 0);
      t.inputEl.addEventListener("keydown", (e) => { if (e.key === "Enter") ok(); });
    });
    new Setting(this.contentEl).addButton((b) => b.setButtonText(tr("Setzen")).setCta().onClick(ok)).addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.close()));
  }
  onClose() { this.contentEl.empty(); }
}

/** Fenster „Ansicht speichern“: Titel, Ziel-Notiz, Kommentar. Bild kommt nach Projekte/PLM/Vorschau/Ansichten. */
export class AnsichtSpeichern extends Modal {
  titel = ""; kommentar = ""; ziel: TFile | null;
  constructor(app: App, vorschlag: TFile | null, private titelVorschlag: string, private marken: Marken, private bild: () => string) {
    super(app); this.ziel = vorschlag; this.titel = titelVorschlag;
  }
  onOpen() {
    const c = this.contentEl; c.empty();
    c.createEl("h3", { text: tr("Ansicht in Notiz übernehmen") });
    const notizen = this.app.vault.getMarkdownFiles().filter((f) => (tags(this.app, f).includes("plm-ds") || tags(this.app, f).includes("plm-ci"))
      && !/(^|\/)(Baselines|Stücklisten|templates)\//.test(f.path)).sort((a, b) => a.basename.localeCompare(b.basename));
    new Setting(c).setName(tr("Notiz")).setDesc(tr("Teil oder Baugruppe, in die das Bild kommt")).addDropdown((d) => {
      d.addOption("", tr("(wählen)"));
      for (const f of notizen) d.addOption(f.path, `${fm(this.app, f).teilenummer ?? ""} ${f.basename}`);
      d.setValue(this.ziel?.path ?? ""); d.onChange((v) => { const f = this.app.vault.getAbstractFileByPath(v); this.ziel = f instanceof TFile ? f : null; });
    });
    new Setting(c).setName(tr("Titel")).addText((t) => { t.setValue(this.titel).onChange((v) => (this.titel = v)); window.setTimeout(() => t.inputEl.select(), 0); });
    new Setting(c).setName(tr("Kommentar")).setDesc(tr("optional, steht unter dem Bild")).addTextArea((t) => t.onChange((v) => (this.kommentar = v)));
    if (this.marken.liste.length) c.createEl("pre", { cls: "plm-ansicht-marken", text: this.marken.text() });
    new Setting(c).addButton((b) => b.setButtonText(tr("Übernehmen")).setCta().onClick(() => this.speichern()))
      .addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.close()));
  }

  async speichern() {
    if (!this.ziel) { new Notice(tr("Bitte eine Notiz wählen.")); return; }
    const daten = this.bild();  // PNG als data-URL, direkt nach dem Zeichnen gelesen
    const bytes = Uint8Array.from(atob(daten.split(",")[1]), (ch) => ch.charCodeAt(0));
    const jetzt = new Date(), z = (n: number) => String(n).padStart(2, "0");
    const stempel = `${jetzt.getFullYear()}${z(jetzt.getMonth() + 1)}${z(jetzt.getDate())}_${z(jetzt.getHours())}${z(jetzt.getMinutes())}${z(jetzt.getSeconds())}`;
    const m = fm(this.app, this.ziel);
    const ordner = normalizePath("Projekte/PLM/Vorschau/Ansichten");
    if (!(await this.app.vault.adapter.exists(ordner))) await this.app.vault.createFolder(ordner);
    const name = `${m.teilenummer ?? this.ziel.basename}_${m.revision ?? ""}_${stempel}.png`.replace(/[\\/:*?"<>|]/g, "-");
    await this.app.vault.createBinary(`${ordner}/${name}`, bytes.buffer);
    const datum = jetzt.toLocaleString(LOKAL, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    const teile = [`### ${this.titel.trim() || tr("Ansicht")} (${datum})`, "", `![[${name}|640]]`];
    if (this.marken.liste.length) teile.push("", tr("Marken:"), "", this.marken.text());
    if (this.kommentar.trim()) teile.push("", this.kommentar.trim());
    const block = teile.join("\n") + "\n";
    await this.app.vault.process(this.ziel, (t) => {
      const kopf = new RegExp(`^## (${inAllen("Ansichten").join("|")})\\s*$`, "m"); if (kopf.test(t)) {  // ans Ende des vorhandenen Abschnitts
        const start = t.search(kopf), rest = t.slice(start + 1), naechste = rest.search(/^## /m);
        const pos = naechste < 0 ? t.length : start + 1 + naechste;
        return t.slice(0, pos).replace(/\s*$/, "\n\n") + block + (naechste < 0 ? "" : "\n" + t.slice(pos));
      }
      const sek = `\n## ${tr("Ansichten")}\n\n` + block;
      for (const marker of ["Änderungsprotokoll", "Abgleich mit Blender", "Verwendet in"].flatMap(inAllen).map((u) => "\n## " + u)) if (t.includes(marker)) return t.replace(marker, sek + marker);
      return t.replace(/\s*$/, "\n") + sek;
    });
    new Notice(tr("Ansicht in „{0}“ übernommen.", this.ziel.basename));
    this.close();
    await this.app.workspace.getLeaf("tab").openFile(this.ziel);
  }
  onClose() { this.contentEl.empty(); }
}
