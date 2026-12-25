import { App, Modal, Notice, Setting, TFile, normalizePath } from "obsidian";
import * as fs from "fs";
import * as path from "path";
import { BomSettings } from "./bom";
import { tr, KOMMA } from "./i18n";
import { starte } from "./python";
import { fm, json, skriptfehler, electron, shell, text, vaultOrdner } from "./util";

export interface Projekt { kuerzel: string; name: string; ordner: string; gitDir: string; /** Tag, an dem es ins Archiv kam, sonst leer */ archiviert: string }
/** Projekte aus plm_config.json, damit neue ohne Plugin-Einstellung gefunden werden. */
export function projekte(tools: string): Projekt[] {
  try {
    const c = json<{ projekte?: Record<string, { name?: string; ordner?: string; git_dir?: string; archiviert?: string }> }>(fs.readFileSync(path.join(tools, "plm_config.json"), "utf-8"));
    return Object.entries(c.projekte ?? {}).map(([k, p]) => ({ kuerzel: k, name: p.name || k, ordner: p.ordner ?? "", gitDir: p.git_dir ?? "", archiviert: p.archiviert ?? "" })).filter((p) => p.ordner);
  } catch { return []; }
}
/** PLM-42: Schalter „Archivierte Projekte zeigen“, gilt für alle Listen, bis Obsidian neu startet */
export const archivAnzeige = { an: false };
export const archivierte = (tools?: string) => new Set((tools ? projekte(tools) : []).filter((p) => p.archiviert).map((p) => p.kuerzel));
/** Kürzel, die in Listen fehlen sollen */
export const versteckt = (tools?: string) => (archivAnzeige.an ? new Set<string>() : archivierte(tools));
export const projektOrdner = (tools: string) => projekte(tools).filter((p) => archivAnzeige.an || !p.archiviert).map((p) => p.ordner);
export const projektTitel = (p: Projekt) => `${p.name} (${p.kuerzel})` + (p.archiviert ? " · " + tr("archiviert") : "");
export const projektVon = (tools: string, nummer: string) => projekte(tools).find((p) => p.kuerzel === nummer.split("-")[0]);

/** PLM-40: Projektordner im Explorer zeigen */
export function ordnerOeffnen(p: Projekt) {
  if (fs.existsSync(p.ordner)) window.setTimeout(() => void shell().openPath(p.ordner).then(() => window.setTimeout(() => {  // erst muss das Menü zu sein
    if (activeDocument.hasFocus()) electron().remote.getCurrentWindow().blur();  // Explorer ist dahinter aufgegangen: das nächste Fenster nach vorn
  }, 800)), 100);
  else new Notice(tr("Der Ordner ist nicht erreichbar: {0}", p.ordner) + "\n" + tr("Verschoben? Im Strukturbaum: Mehr, Projektordner, „Projektordner ändern“."), 10000);
}

/** Feld für einen Ordner mit Auswahlfenster */
function ordnerFeld(c: HTMLElement, name: string, desc: string, gewaehlt: (o: string) => void) {
  let feld: HTMLInputElement;
  new Setting(c).setName(name).setDesc(desc)
    .addText((t) => { feld = t.inputEl; t.setPlaceholder(tr("C:\\Projekte\\…")); t.inputEl.onchange = () => gewaehlt(t.getValue()); })
    .addButton((b) => b.setButtonText(tr("Auswählen")).onClick(async () => {
      try {
        const r = await electron().remote.dialog.showOpenDialog({ title: tr("Projektordner wählen"), properties: ["openDirectory"] });
        if (!r.canceled && r.filePaths[0]) { feld.value = r.filePaths[0]; gewaehlt(r.filePaths[0]); }
      } catch { new Notice(tr("Das Auswahlfenster geht hier nicht auf. Bitte den Pfad aus dem Explorer einfügen.")); }
    }));
}

/** Gesichert wird auf dem Rechner, aber nicht zu GitHub */
export function nurLokal(p: Projekt): boolean {
  try { return !!p.gitDir && !fs.readFileSync(path.join(p.gitDir, "config"), "utf-8").includes('[remote "origin"]'); } catch { return false; }
}

export const rufProjekt = <T>(s: BomSettings, args: string[]) => new Promise<T & { fehler?: string }>((ok) => starte(s, "plm_projekt.py", args, 0,
  (err, stdout, stderr) => { try { ok(json<T & { fehler?: string }>(stdout.trim().split("\n").pop()!)); } catch { ok({ fehler: skriptfehler(err, "", stderr, tr("keine Antwort")) } as T & { fehler?: string }); } }));

interface Github { repo?: string; hinweise?: string[]; anmelden?: boolean; fehler?: string }
/** Stand der Kopie bei GitHub zeigen, bei Bedarf anmelden und nachholen */
function githubStand(d: HTMLElement, s: BomSettings, kuerzel: string, r: Github) {
  d.empty();
  if (r.repo) { d.createEl("p", { text: tr("Sicherung läuft, auch zu GitHub (privat)") + ": " }).createEl("a", { text: r.repo.replace("https://", ""), href: r.repo }); return; }
  for (const h of r.fehler ? [r.fehler] : r.hinweise ?? []) d.createEl("p", { cls: "mod-warning", text: h });
  new Setting(d).setDesc(r.anmelden ? tr("Die Anmeldung ist nur einmal nötig. Danach legt Blendwerk das private Repository an und überträgt die Sicherung.") : "")
    .addButton((b) => b.setButtonText(r.anmelden ? tr("Bei GitHub anmelden") : tr("Noch einmal versuchen")).onClick(() => githubNachholen(d, s, kuerzel, !!r.anmelden)));
}
function githubNachholen(d: HTMLElement, s: BomSettings, kuerzel: string, anmelden: boolean) {
  d.setText(anmelden ? tr("Die Anmeldung läuft in einem eigenen Fenster. Dort steht, was zu tun ist.") : tr("Wird zu GitHub übertragen …"));
  void rufProjekt<Github>(s, ["--github-nachholen", kuerzel, ...(anmelden ? ["--anmelden"] : [])]).then((r) => githubStand(d, s, kuerzel, r));
}

/** Sicherung eines Projekts nachträglich auch zu GitHub übertragen */
export class GithubModal extends Modal {
  constructor(app: App, private s: BomSettings, private p: Projekt) { super(app); }
  onOpen() {
    this.contentEl.createEl("h3", { text: tr("{0} zu GitHub sichern", this.p.name) });
    githubNachholen(this.contentEl.createDiv(), this.s, this.p.kuerzel, false);
  }
  onClose() { this.contentEl.empty(); }
}

/** Issue 2: Der Projektordner liegt jetzt woanders. Geprüft und nachgezogen wird in tools/plm_projekt.py. */
export class FolderModal extends Modal {
  private ziel = "";
  constructor(app: App, private s: BomSettings, private kuerzel: string) { super(app); }
  onOpen() {
    const c = this.contentEl, alle = projekte(this.s.tools); c.createEl("h3", { text: tr("Projektordner ändern") });
    c.createEl("p", { cls: "setting-item-description", text: tr("Blendwerk verschiebt keine Dateien. Verschiebe zuerst den ganzen Ordner im Explorer und wähle ihn dann hier aus.") });
    const wahl = new Setting(c).setName(tr("Projekt")), zeige = () => wahl.setDesc(tr("Bisher: {0}", alle.find((p) => p.kuerzel === this.kuerzel)?.ordner ?? ""));
    if (!alle.some((p) => p.kuerzel === this.kuerzel)) this.kuerzel = alle[0]?.kuerzel ?? "";
    wahl.addDropdown((d) => { for (const p of alle) d.addOption(p.kuerzel, projektTitel(p)); d.setValue(this.kuerzel).onChange((v) => { this.kuerzel = v; zeige(); }); }); zeige();
    ordnerFeld(c, tr("Neuer Ordner"), tr("Wo die Blender-Dateien des Projekts jetzt liegen"), (o) => (this.ziel = o.trim().replace(/^"|"$/g, "")));
    const meldung = c.createEl("p", { cls: "mod-warning" });
    new Setting(c).addButton((b) => b.setButtonText(tr("Ordner übernehmen")).setCta().onClick(async () => {
      if (!this.ziel) { meldung.setText(tr("Bitte den neuen Ordner auswählen.")); return; }
      meldung.setText(""); b.setDisabled(true).setButtonText(tr("Wird geprüft …"));
      const r = await rufProjekt<{ name: string; ordner: string; notizen: number; hinweise?: string[] }>(this.s, ["--umzug", this.kuerzel, "--ordner", this.ziel]);
      if (r.fehler) { b.setDisabled(false).setButtonText(tr("Ordner übernehmen")); meldung.setText(r.fehler); return; }
      c.empty(); c.createEl("h3", { text: tr("{0} liegt jetzt am neuen Ort", r.name) }); c.createEl("p", { text: r.ordner });
      c.createEl("p", { text: tr("Verweise angepasst in Notizen: {0}", r.notizen) });
      for (const h of r.hinweise ?? []) c.createEl("p", { cls: "mod-warning", text: h });
      new Setting(c).addButton((x) => x.setButtonText(tr("Schließen")).setCta().onClick(() => this.close()));
    })).addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.close()));
  }
  onClose() { this.contentEl.empty(); }
}

const kuerzelAus = (name: string) => name.toUpperCase().replace(/Ä/g, "A").replace(/Ö/g, "O").replace(/Ü/g, "U").replace(/[^A-Z]/g, "").slice(0, 2);

/** PLM-29: Neues Projekt aufnehmen, ohne PowerShell. Die Arbeit macht tools/plm_projekt.py. */
interface Befund { dateien: number; mb: number; blend: string[]; unterordner: string[]; git: boolean }
interface Angelegt { projekt: string; name: string; git_dir?: string; github?: Github | null; hinweise?: string[]; baugruppe?: { teilenummer: string; benennung: string; notiz: string } }

export class NewProjectModal extends Modal {
  name = ""; kuerzel = ""; kuerzelEigen = false; ordner = ""; sichern = true; github = false; baugruppe = true; bgName = ""; bgEigen = false;
  ohne = new Set<string>(); laeuft = false;
  private inhalt!: HTMLElement; private knopf!: HTMLButtonElement; private kuerzelFeld!: HTMLInputElement; private bgFeld!: HTMLInputElement; private beispiel!: Setting;
  constructor(app: App, private s: BomSettings) { super(app); }

  onOpen() {
    const c = this.contentEl; c.createEl("h3", { text: tr("Neues Projekt") });
    ordnerFeld(c, tr("Ordner"), tr("Wo die Blender-Dateien des Projekts liegen"), (o) => void this.ordnerGewaehlt(o));
    this.inhalt = c.createDiv();
    new Setting(c).setName(tr("Name")).addText((t) => { this.nameFeld = t.inputEl; t.onChange((v) => this.setzeName(v)); });
    this.beispiel = new Setting(c).setName(tr("Kürzel")).addText((t) => { this.kuerzelFeld = t.inputEl; t.inputEl.maxLength = 4; t.onChange((v) => { this.kuerzelEigen = !!v; this.kuerzel = v.toUpperCase(); this.zeigeBeispiel(); }); });
    this.zeigeBeispiel();
    new Setting(c).setName(tr("Baugruppe anlegen")).setDesc(tr("In sie hängst Du die Teile. Den Namen darf es in keinem Projekt schon geben."))
      .addText((t) => { this.bgFeld = t.inputEl; t.onChange((v) => { this.bgEigen = !!v; this.bgName = v; }); })
      .addToggle((t) => t.setValue(true).onChange((v) => (this.baugruppe = v)));
    const git = new Setting(c).setName(tr("Bei jedem Speichern in Blender sichern")).setDesc(tr("Hebt alle Stände auf (Git)"));
    const hub = new Setting(c).setName(tr("Sicherung auch zu GitHub übertragen")).setDesc(tr("Freiwillig. Ohne GitHub bleibt alles auf diesem Rechner, mit GitHub liegt zusätzlich eine Kopie in einem privaten Repository."));
    git.addToggle((t) => t.setValue(true).onChange((v) => { this.sichern = v; hub.settingEl.toggle(v); this.ordnerInhalt(); }));
    hub.addToggle((t) => t.setValue(false).onChange((v) => (this.github = v)));
    new Setting(c).addButton((b) => { this.knopf = b.buttonEl; b.setButtonText(tr("Projekt anlegen")).setCta().onClick(() => this.anlegen()); })
      .addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.close()));
  }

  private nameFeld!: HTMLInputElement; private befund: (Befund & { fehler?: string }) | null = null;
  setzeName(v: string) {
    this.name = v;
    if (!this.kuerzelEigen) { this.kuerzel = kuerzelAus(v); this.kuerzelFeld.value = this.kuerzel; }
    if (!this.bgEigen) { this.bgName = v; this.bgFeld.value = v; }
    this.zeigeBeispiel();
  }
  zeigeBeispiel() { this.beispiel.setDesc(tr("2 bis 4 Buchstaben, stehen vorn in jeder Teilenummer: {0}-DS-0001", this.kuerzel || "XY")); }

  async ordnerGewaehlt(o: string) {
    this.ordner = o.trim().replace(/^"|"$/g, ""); this.befund = null; this.ohne.clear();
    if (!this.name && this.ordner) { const n = path.basename(this.ordner); this.nameFeld.value = n; this.setzeName(n); }
    this.inhalt.setText(tr("Ordner wird gelesen …"));
    const gefragt = this.ordner, b = gefragt ? await rufProjekt<Befund>(this.s, ["--pruefen", gefragt]) : null;
    if (gefragt !== this.ordner) return; // inzwischen anderer Ordner
    this.befund = b; this.ordnerInhalt();
  }

  /** Was im Ordner liegt, und welche Unterordner von der Sicherung ausgenommen werden. */
  ordnerInhalt() {
    const d = this.inhalt, b = this.befund; d.empty(); if (!b) return;
    if (b.fehler) { d.createEl("p", { cls: "mod-warning", text: b.fehler }); return; }
    const n = b.blend.length;
    d.createEl("p", { cls: "setting-item-description", text: tr("Gefunden: {0}, insgesamt {1} Dateien mit {2} MB.", n === 1 ? tr("eine Blender-Datei") : n + tr(" Blender-Dateien"), b.dateien, String(b.mb).replace(".", KOMMA)) });
    if (this.sichern && b.git) d.createEl("p", { cls: "setting-item-description", text: tr("Der Ordner hat schon eine eigene Git-Sicherung, sie bleibt unverändert.") });
    if (!this.sichern || b.git || !b.unterordner.length) return;
    d.createEl("p", { cls: "setting-item-description", text: tr("Diese Unterordner mitsichern (private Fotos zum Beispiel abwählen):") });
    for (const u of b.unterordner) new Setting(d).setName(u).addToggle((t) => t.setValue(!this.ohne.has(u)).onChange((v) => { if (v) this.ohne.delete(u); else this.ohne.add(u); }));
  }

  async anlegen() {
    if (this.laeuft) return;
    if (!this.ordner || !this.name.trim() || !this.kuerzel.trim()) { new Notice(tr("Bitte Ordner, Name und Kürzel eintragen.")); return; }
    if (!this.befund) { new Notice(tr("Der Ordner wird noch gelesen, bitte einen Moment.")); return; }
    const bg = this.baugruppe ? this.bgName.trim() || this.name.trim() : "";
    const alt = bg ? this.app.vault.getMarkdownFiles().find((f) => f.basename.toLowerCase() === bg.toLowerCase() && text(fm(this.app, f).teilenummer)) : undefined;
    if (alt) { new Notice(tr("Den Namen „{0}“ gibt es schon ({1}). Bitte der Baugruppe einen anderen Namen geben.", alt.basename, text(fm(this.app, alt).teilenummer)), 8000); this.bgFeld.focus(); return; }
    this.laeuft = true; this.knopf.disabled = true; this.knopf.setText(tr("Wird angelegt …"));
    const args = ["--kuerzel", this.kuerzel, "--name=" + this.name.trim(), "--ordner", this.ordner];
    if (bg) args.push("--baugruppe", bg);
    if (this.sichern && !this.befund?.git) { args.push("--sichern"); if (this.github) args.push("--github"); for (const o of this.ohne) args.push("--ohne", o); }
    const r = await rufProjekt<Angelegt>(this.s, args);
    this.laeuft = false; this.knopf.disabled = false; this.knopf.setText(tr("Projekt anlegen"));
    if (r.fehler) { new Notice(r.fehler, 10000); return; }
    this.fertig(r);
  }

  fertig(r: Angelegt) {
    const c = this.contentEl; c.empty();
    c.createEl("h3", { text: tr("Projekt {0} ({1}) ist angelegt", r.name, r.projekt) });
    const ul = c.createEl("ul");
    if (r.baugruppe) ul.createEl("li", { text: tr("Baugruppe {0} {1}", r.baugruppe.teilenummer, r.baugruppe.benennung) });
    if (r.git_dir) ul.createEl("li", { text: tr("Sicherung auf diesem Rechner läuft") });
    for (const h of r.hinweise ?? []) ul.createEl("li", { cls: "mod-warning", text: h });
    if (r.github) githubStand(c.createDiv(), this.s, r.projekt, r.github);
    c.createEl("p", { text: tr("So geht es weiter: Blender-Datei öffnen, Objekt auswählen, Taste N, Reiter Blendwerk, „Teilenummer vergeben“. Das neue Projekt steht dort schon zur Auswahl.") });
    const s = new Setting(c);
    if (r.baugruppe) s.addButton((b) => b.setButtonText(tr("Baugruppe öffnen")).setCta().onClick(async () => {
      const f = this.app.vault.getAbstractFileByPath(normalizePath(path.relative(vaultOrdner(this.app), r.baugruppe!.notiz).replace(/\\/g, "/")));
      if (f instanceof TFile) { this.close(); await this.app.workspace.getLeaf("tab").openFile(f); } else new Notice(tr("Obsidian zeigt die Notiz noch nicht, bitte kurz warten."));
    }));
    s.addButton((b) => b.setButtonText(tr("Schließen")).onClick(() => this.close()));
  }
  onClose() { this.contentEl.empty(); }
}
