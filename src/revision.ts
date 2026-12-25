import { App, Modal, Notice, Setting } from "obsidian";
import { BomSettings } from "./bom";
import { tr } from "./i18n";
import { starte } from "./python";
import { json, skriptfehler } from "./util";

interface Auskunft { name: string; alt: string; vorschlag: string; blend: string; orte: { nummer: string; name: string; stellen: number; revision: string }[]; neu?: string; fehler?: string }

/** PLM-64: Neue Revision für ein Teil oder eine Baugruppe. Die Arbeit macht tools/plm_revision.py. */
export class RevisionModal extends Modal {
  private neu = ""; private grund = ""; private ohne = new Set<string>();
  constructor(app: App, private s: BomSettings, private nummer: string, private name: string) { super(app); }

  private ruf(args: string[]) {
    return new Promise<Auskunft>((ok) => starte(this.s, "plm_revision.py", ["--teil", this.nummer, ...args], 60, (err, stdout, stderr) => {
      try { ok(json<Auskunft>(stdout.trim().split("\n").pop()!)); } catch { ok({ name: "", alt: "", vorschlag: "", blend: "", orte: [], fehler: skriptfehler(err, "", stderr, tr("keine Antwort")) }); }
    }));
  }

  async onOpen() {
    const c = this.contentEl; c.createEl("h3", { text: tr("Neue Revision: {0}", this.name) });
    const r = await this.ruf([]);
    if (r.fehler) { c.createEl("p", { cls: "mod-warning", text: r.fehler }); return; }
    this.neu = r.vorschlag;
    new Setting(c).setName(tr("Neue Revision")).setDesc(tr("Bisher: {0}", r.alt || "–")).addText((t) => { t.setValue(this.neu).onChange((v) => (this.neu = v)); t.inputEl.focus(); t.inputEl.select(); });
    new Setting(c).setName(tr("Grund")).setDesc(tr("Steht mit dem Datum in der Notiz unter „Revisionen“")).addText((t) => t.setPlaceholder(tr("z. B. Wand 2 mm dicker")).onChange((v) => (this.grund = v)));
    if (r.orte.length) new Setting(c).setName(tr("Eingebaut in")).setHeading().setDesc(tr("Mit Haken gilt dort gleich die neue Revision. Ohne bleibt die bisherige eingetragen."));
    for (const o of r.orte) new Setting(c).setName(o.name).setDesc([o.nummer, o.revision, o.stellen > 1 ? tr("{0} Einbaustellen", o.stellen) : ""].filter(Boolean).join(" · "))
      .addToggle((t) => t.setValue(true).onChange((v) => { if (v) this.ohne.delete(o.nummer); else this.ohne.add(o.nummer); }));
    if (r.blend) c.createEl("p", { cls: "setting-item-description", text: tr("In {0} wartet die neue Revision danach im Reiter Blendwerk auf „Revision übernehmen“.", r.blend) });
    const fehler = c.createEl("p", { cls: "mod-warning" });
    new Setting(c).addButton((b) => b.setButtonText(tr("Übernehmen")).setCta().onClick(async () => {
      b.setDisabled(true);
      const e = await this.ruf(["--neu=" + this.neu, "--grund=" + this.grund, ...[...this.ohne].map((n) => "--ohne=" + n)]);
      if (e.fehler) { fehler.setText(e.fehler); b.setDisabled(false); return; }
      new Notice(tr("{0} hat jetzt die Revision {1}.", e.name, e.neu)); this.close();
    })).addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.close()));
  }
  onClose() { this.contentEl.empty(); }
}
