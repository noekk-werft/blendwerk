import { App, Modal, Notice, Setting, TFile, normalizePath } from "obsidian";
import { execFile } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { BomSettings } from "./bom";
import { tr, KOMMA } from "./i18n";

/** Projektordner aus plm_config.json, damit neue Projekte ohne Plugin-Einstellung gefunden werden. */
export function projektOrdner(tools: string): string[] {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(tools, "plm_config.json"), "utf-8"));
    return Object.values(c.projekte ?? {}).map((p: any) => p.ordner).filter(Boolean);
  } catch { return []; }
}

const kuerzelAus = (name: string) => name.toUpperCase().replace(/Ä/g, "A").replace(/Ö/g, "O").replace(/Ü/g, "U").replace(/[^A-Z]/g, "").slice(0, 2);

/** PLM-29: Neues Projekt aufnehmen, ohne PowerShell. Die Arbeit macht tools/plm_projekt.py. */
export class NewProjectModal extends Modal {
  name = ""; kuerzel = ""; kuerzelEigen = false; ordner = ""; sichern = true; github = false; baugruppe = true;
  ohne = new Set<string>(); laeuft = false;
  private inhalt!: HTMLElement; private knopf!: HTMLButtonElement; private kuerzelFeld!: HTMLInputElement; private beispiel!: Setting;
  constructor(app: App, private s: BomSettings) { super(app); }

  ruf(args: string[]): Promise<any> {
    return new Promise((ok) => execFile(this.s.python, [path.join(this.s.tools, "plm_projekt.py"), ...args],
      { cwd: this.s.tools, windowsHide: true, maxBuffer: 1 << 24, env: { ...process.env, PYTHONIOENCODING: "utf-8" } },
      (err, stdout, stderr) => { try { ok(JSON.parse(stdout.trim().split("\n").pop()!)); } catch { ok({ fehler: (stderr || String(err ?? tr("keine Antwort"))).trim().slice(-300) }); } }));
  }

  onOpen() {
    const c = this.contentEl; c.createEl("h3", { text: tr("Neues Projekt") });
    let ordnerFeld: HTMLInputElement;
    new Setting(c).setName(tr("Ordner")).setDesc(tr("Wo die Blender-Dateien des Projekts liegen"))
      .addText((t) => { ordnerFeld = t.inputEl; t.setPlaceholder(tr("C:\\Projekte\\…")); t.inputEl.onchange = () => this.ordnerGewaehlt(t.getValue()); })
      .addButton((b) => b.setButtonText(tr("Auswählen")).onClick(async () => {
        try {
          const r = await (window as any).require("electron").remote.dialog.showOpenDialog({ title: tr("Projektordner wählen"), properties: ["openDirectory"] });
          if (!r.canceled && r.filePaths[0]) { ordnerFeld.value = r.filePaths[0]; this.ordnerGewaehlt(r.filePaths[0]); }
        } catch { new Notice(tr("Das Auswahlfenster geht hier nicht auf. Bitte den Pfad aus dem Explorer einfügen.")); }
      }));
    this.inhalt = c.createDiv();
    new Setting(c).setName("Name").addText((t) => { this.nameFeld = t.inputEl; t.onChange((v) => this.setzeName(v)); });
    this.beispiel = new Setting(c).setName(tr("Kürzel")).addText((t) => { this.kuerzelFeld = t.inputEl; t.inputEl.maxLength = 4; t.onChange((v) => { this.kuerzelEigen = !!v; this.kuerzel = v.toUpperCase(); this.zeigeBeispiel(); }); });
    this.zeigeBeispiel();
    new Setting(c).setName(tr("Baugruppe anlegen")).setDesc(tr("Eine Baugruppe mit dem Projektnamen, in die Du die Teile hängst")).addToggle((t) => t.setValue(true).onChange((v) => (this.baugruppe = v)));
    const git = new Setting(c).setName(tr("Bei jedem Speichern in Blender sichern")).setDesc(tr("Hebt alle Stände auf (Git)"));
    const hub = new Setting(c).setName(tr("Sicherung auch zu GitHub übertragen")).setDesc(tr("Freiwillig. Ohne GitHub bleibt alles auf diesem Rechner, mit GitHub liegt zusätzlich eine Kopie in einem privaten Repository."));
    git.addToggle((t) => t.setValue(true).onChange((v) => { this.sichern = v; hub.settingEl.toggle(v); this.ordnerInhalt(); }));
    hub.addToggle((t) => t.setValue(false).onChange((v) => (this.github = v)));
    new Setting(c).addButton((b) => { this.knopf = b.buttonEl; b.setButtonText(tr("Projekt anlegen")).setCta().onClick(() => this.anlegen()); })
      .addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.close()));
  }

  private nameFeld!: HTMLInputElement; private befund: any = null;
  setzeName(v: string) {
    this.name = v;
    if (!this.kuerzelEigen) { this.kuerzel = kuerzelAus(v); this.kuerzelFeld.value = this.kuerzel; }
    this.zeigeBeispiel();
  }
  zeigeBeispiel() { this.beispiel.setDesc(tr("2 bis 4 Buchstaben, stehen vorn in jeder Teilenummer: {0}-DS-0001", this.kuerzel || "XY")); }

  async ordnerGewaehlt(o: string) {
    this.ordner = o.trim().replace(/^"|"$/g, ""); this.befund = null; this.ohne.clear();
    if (!this.name && this.ordner) { const n = path.basename(this.ordner); this.nameFeld.value = n; this.setzeName(n); }
    this.inhalt.setText(tr("Ordner wird gelesen …"));
    const gefragt = this.ordner, b = gefragt ? await this.ruf(["--pruefen", gefragt]) : null;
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
    for (const u of b.unterordner as string[]) new Setting(d).setName(u).addToggle((t) => t.setValue(!this.ohne.has(u)).onChange((v) => { if (v) this.ohne.delete(u); else this.ohne.add(u); }));
  }

  async anlegen() {
    if (this.laeuft) return;
    if (!this.ordner || !this.name.trim() || !this.kuerzel.trim()) { new Notice(tr("Bitte Ordner, Name und Kürzel eintragen.")); return; }
    if (!this.befund) { new Notice(tr("Der Ordner wird noch gelesen, bitte einen Moment.")); return; }
    this.laeuft = true; this.knopf.disabled = true; this.knopf.setText(tr("Wird angelegt …"));
    const args = ["--kuerzel", this.kuerzel, "--name", this.name.trim(), "--ordner", this.ordner];
    if (this.baugruppe) args.push("--baugruppe", this.name.trim());
    if (this.sichern && !this.befund.git) { args.push("--sichern"); if (this.github) args.push("--github"); for (const o of this.ohne) args.push("--ohne", o); }
    const r = await this.ruf(args);
    this.laeuft = false; this.knopf.disabled = false; this.knopf.setText(tr("Projekt anlegen"));
    if (r.fehler) { new Notice(r.fehler, 10000); return; }
    this.fertig(r);
  }

  fertig(r: any) {
    const c = this.contentEl; c.empty();
    c.createEl("h3", { text: tr("Projekt {0} ({1}) ist angelegt", r.name, r.projekt) });
    const ul = c.createEl("ul");
    if (r.baugruppe) ul.createEl("li", { text: tr("Baugruppe {0} {1}", r.baugruppe.teilenummer, r.baugruppe.benennung) });
    if (r.git_dir) ul.createEl("li", { text: r.repo ? tr("Sicherung läuft, auch zu GitHub (privat)") : tr("Sicherung auf diesem Rechner läuft") });
    for (const h of r.hinweise ?? []) ul.createEl("li", { cls: "mod-warning", text: h });
    c.createEl("p", { text: tr("So geht es weiter: Blender-Datei öffnen, Objekt auswählen, Taste N, Reiter Blendwerk, „Teilenummer vergeben“. Das neue Projekt steht dort schon zur Auswahl.") });
    const s = new Setting(c);
    if (r.baugruppe) s.addButton((b) => b.setButtonText(tr("Baugruppe öffnen")).setCta().onClick(async () => {
      const f = this.app.vault.getAbstractFileByPath(normalizePath(path.relative((this.app.vault.adapter as any).getBasePath(), r.baugruppe.notiz).replace(/\\/g, "/")));
      if (f instanceof TFile) { this.close(); await this.app.workspace.getLeaf("tab").openFile(f); } else new Notice(tr("Obsidian zeigt die Notiz noch nicht, bitte kurz warten."));
    }));
    s.addButton((b) => b.setButtonText(tr("Schließen")).onClick(() => this.close()));
  }
  onClose() { this.contentEl.empty(); }
}
