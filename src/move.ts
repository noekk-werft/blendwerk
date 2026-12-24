import { App, ButtonComponent, Modal, Setting } from "obsidian";
import { ASSY_VIEW, AssemblyView } from "./assembly";
import { BomSettings } from "./bom";
import { tr } from "./i18n";
import { projekte } from "./new-project";
import { starte } from "./python";
import { json, skriptfehler } from "./util";

interface Umzug { projekt: string; teile: { alt: string; neu: string; name: string; blend: string; ort: string }[]; bleiben: { nummer: string; name: string; in: string[] }[]; fehler?: string }
export interface Umzugsteil { nummer: string; name: string; ci: boolean }

/** PLM-56: Teile und Baugruppen in ein anderes Projekt umziehen. Zeigt erst, was sich ändert, die Arbeit macht tools/plm_umzug.py. */
export class MoveModal extends Modal {
  private nach = ""; private mit = true; private lauf = 0;
  private vorschau!: HTMLElement; private knopf!: ButtonComponent;
  constructor(app: App, private s: BomSettings, private teile: Umzugsteil[]) { super(app); }

  private ruf(args: string[]) {
    return new Promise<Umzug>((ok) => starte(this.s, "plm_umzug.py", [...this.teile.flatMap((t) => ["--teil", t.nummer]), "--nach", this.nach, ...(this.mit && this.teile.some((t) => t.ci) ? ["--mit"] : []), ...args], 120,
      (err, stdout, stderr) => { try { ok(json<Umzug>(stdout.trim().split("\n").pop()!)); } catch { ok({ projekt: "", teile: [], bleiben: [], fehler: skriptfehler(err, "", stderr, tr("keine Antwort")) }); } }));
  }

  onOpen() {
    const c = this.contentEl, hier = new Set(this.teile.map((t) => t.nummer.split("-")[0]));
    const ziele = projekte(this.s.tools).filter((p) => !p.archiviert && (hier.size > 1 || !hier.has(p.kuerzel))).sort((a, b) => a.name.localeCompare(b.name));
    c.createEl("h3", { text: this.teile.length > 1 ? tr("{0} Teile in ein anderes Projekt umziehen", this.teile.length) : tr("„{0}“ in ein anderes Projekt umziehen", this.teile[0].name) });
    if (!ziele.length) { c.createEl("p", { text: tr("Es gibt noch kein anderes Projekt. Im Strukturbaum legst Du unter „Mehr“ eins an.") }); return; }
    new Setting(c).setName(tr("Umziehen nach")).addDropdown((d) => { d.addOption("", tr("Projekt wählen …")); for (const p of ziele) d.addOption(p.kuerzel, `${p.name} (${p.kuerzel})`); d.onChange((v) => { this.nach = v; void this.zeige(); }); });
    if (this.teile.some((t) => t.ci)) new Setting(c).setName(tr("Eigene Teile der Baugruppe mitnehmen")).setDesc(tr("Teile, die auch in einer anderen Baugruppe stecken, bleiben in ihrem Projekt."))
      .addToggle((t) => t.setValue(this.mit).onChange((v) => { this.mit = v; void this.zeige(); }));
    this.vorschau = c.createDiv();
    new Setting(c).addButton((b) => { this.knopf = b; b.setButtonText(tr("Umziehen")).setCta().setDisabled(true).onClick(() => void this.umziehen()); })
      .addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.close()));
  }

  private tabelle(c: HTMLElement, r: Umzug) {
    const t = c.createEl("table", { cls: "plm-umzug" });
    for (const x of r.teile) { const z = t.createEl("tr"); z.createEl("td", { text: x.name }); z.createEl("td", { text: x.alt }); z.createEl("td", { text: "→" }); z.createEl("td", { text: x.neu }); }
    const dateien = [...new Set(r.teile.filter((x) => x.blend).map((x) => x.blend + (x.ort ? ` (${x.ort})` : "")))];
    return { t, dateien };
  }

  /** Vorschau: Hier ist noch nichts geändert */
  private async zeige() {
    const c = this.vorschau, lauf = ++this.lauf; this.knopf.setDisabled(true); c.empty(); if (!this.nach) return;
    c.createEl("p", { text: tr("Wird geprüft …") });
    const r = await this.ruf(["--probe"]); if (lauf !== this.lauf) return;  // inzwischen anders gewählt
    c.empty(); if (r.fehler) { c.createEl("p", { cls: "mod-warning", text: r.fehler }); return; }
    const { dateien } = this.tabelle(c, r), ul = c.createEl("ul", { cls: "setting-item-description" }), punkt = (s: string) => ul.createEl("li", { text: s });
    punkt(tr("Die alten Nummern werden nicht neu vergeben und verweisen auf die neuen. Einbaustellen, Maße und eingefrorene Stände passen weiter."));
    if (dateien.length) punkt(tr("Die Blender-Dateien bleiben, wo sie sind: {0}. Dort bietet Blender beim nächsten Öffnen an, die neuen Nummern zu übernehmen.", dateien.join(", ")));
    for (const b of r.bleiben) punkt(tr("{0} ({1}) bleibt, es steckt auch in {2}.", b.name, b.nummer, b.in.join(", ")));
    this.knopf.setDisabled(false);
  }

  private async umziehen() {
    this.lauf++; this.knopf.setDisabled(true).setButtonText(tr("Wird umgezogen …"));
    const r = await this.ruf([]), c = this.contentEl;
    if (r.fehler) { this.knopf.setButtonText(tr("Umziehen")); this.vorschau.empty(); this.vorschau.createEl("p", { cls: "mod-warning", text: r.fehler }); return; }
    c.empty(); c.createEl("h3", { text: tr("Umgezogen nach {0}", r.projekt) }); this.tabelle(c, r);
    new Setting(c).addButton((b) => b.setButtonText(tr("Schließen")).setCta().onClick(() => this.close()));
    // Die offene 3D-Ansicht nennt noch die alten Nummern. Erst muss Obsidian die geänderten Notizen gelesen haben.
    window.setTimeout(() => { for (const l of this.app.workspace.getLeavesOfType(ASSY_VIEW)) if (l.view instanceof AssemblyView && l.view.ci) void l.view.zeige(l.view.ci); }, 1500);
  }
  onClose() { this.contentEl.empty(); }
}
