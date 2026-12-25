import { App, Modal, Notice, Setting, TFile, normalizePath, FileSystemAdapter } from "obsidian";
import * as path from "path";
import { BomSettings } from "./bom";
import { tr, wert } from "./i18n";
import { starte } from "./python";
import { loNotizen } from "./lo";
import { fm, linkName, tags, text, skriptfehler, shell } from "./util";

/** PLM-12 in Obsidian: Stand einfrieren und zwei Stände vergleichen, über tools/plm_baseline.py. */

function run(app: App, s: BomSettings, args: string[], busyText: string, done: (out: string) => void) {
  const busy = new Notice(busyText, 0);
  starte(s, "plm_baseline.py", args, 180,
    (err, stdout, stderr) => {
      busy.hide();
      if (err) { new Notice(tr("Fehlgeschlagen: ") + skriptfehler(err, stdout, stderr), 10000); return; }
      done(stdout);
    });
}

async function openAbs(app: App, abs: string) {
  const ad = app.vault.adapter;
  if (ad instanceof FileSystemAdapter) {
    const rel = normalizePath(path.relative(ad.getBasePath(), abs));
    for (let i = 0; i < 20; i++) {  // die Datei ist neu, Obsidian braucht einen Moment, bis es sie kennt
      const f = app.vault.getAbstractFileByPath(rel);
      if (f instanceof TFile) { await app.workspace.getLeaf("tab").openFile(f); return; }
      await new Promise((r) => window.setTimeout(r, 150));
    }
  }
  void shell().openPath(abs);
}

export class FreezeModal extends Modal {
  name = ""; wahl = new Map<string, boolean>();
  constructor(app: App, private s: BomSettings, private ci: TFile) { super(app); }
  onOpen() {
    const c = this.contentEl; c.empty();
    c.createEl("h3", { text: tr("Stand einfrieren: {0}", this.ci.basename) });
    new Setting(c).setName(tr("Name")).setDesc(tr("z. B. „Druck 20.12.“ oder „Variante rund“")).addText((t) => { t.onChange((v) => (this.name = v)); window.setTimeout(() => t.inputEl.focus(), 0); });
    c.createEl("p", { text: tr("Positionen (Haken = gehört zu diesem Stand). Offene Zuordnungen sind abgewählt, ein Haken nimmt sie als Variante auf."), cls: "setting-item-description" });
    const los = loNotizen(this.app).filter((f) => linkName(fm(this.app, f).ci) === this.ci.basename
      && text(fm(this.app, f).status).trim().toLowerCase() !== "entfallen");
    const seen = new Set<string>();
    for (const lo of los) {
      const m = fm(this.app, lo), ds = linkName(m.ds); if (!ds || seen.has(ds)) continue; seen.add(ds);
      const offen = text(m.status).trim().toLowerCase() === "offen";
      this.wahl.set(ds, !offen);
      new Setting(c).setName(ds).setDesc(wert(offen ? "offen" : text(m.status))).addToggle((t) => t.setValue(!offen).onChange((v) => this.wahl.set(ds, v)));
    }
    const offenSet = new Set(los.filter((f) => text(fm(this.app, f).status).trim().toLowerCase() === "offen").map((f) => linkName(fm(this.app, f).ds)));
    new Setting(c).addButton((b) => b.setButtonText(tr("Einfrieren")).setCta().onClick(() => {
      if (!this.name.trim()) { new Notice(tr("Bitte einen Namen eingeben.")); return; }
      const mit = [...this.wahl].filter(([d, v]) => v && offenSet.has(d)).map(([d]) => d);
      const ohne = [...this.wahl].filter(([d, v]) => !v && !offenSet.has(d)).map(([d]) => d);
      const args = ["einfrieren", (text(fm(this.app, this.ci).teilenummer) || this.ci.basename), "--name=" + this.name.trim()];
      if (mit.length) args.push("--mit", JSON.stringify(mit));
      if (ohne.length) args.push("--ohne", JSON.stringify(ohne));
      this.close();
      run(this.app, this.s, args, tr("Stand wird eingefroren …"), (out) => {
        const p = /^Baseline:\s*(.+)$/m.exec(out)?.[1]?.trim();
        const hinweis = /^Hinweis:\s*(.+)$/m.exec(out)?.[1];
        new Notice(tr("Stand eingefroren") + (hinweis ? ". " + hinweis : ""), hinweis ? 10000 : 4000);
        if (p) void openAbs(this.app, p);
      });
    }));
  }
  onClose() { this.contentEl.empty(); }
}

export class CompareModal extends Modal {
  a = ""; b = "aktuell";
  constructor(app: App, private s: BomSettings, private ci: TFile) { super(app); }
  onOpen() {
    const c = this.contentEl; c.empty();
    c.createEl("h3", { text: tr("Stände vergleichen: {0}", this.ci.basename) });
    const m = fm(this.app, this.ci), nr = new Set([text(m.teilenummer), ...text(m.alte_nummer).split(/[,;\s]+/)].filter(Boolean));  // Stände von vor einem Umzug tragen die alte Nummer
    const bl = this.app.vault.getMarkdownFiles().filter((f) => tags(this.app, f).includes("plm-baseline") && nr.has(text(fm(this.app, f).teilenummer)))
      .sort((x, y) => text(fm(this.app, x).datum).localeCompare(text(fm(this.app, y).datum)) || x.basename.localeCompare(y.basename));
    if (!bl.length) { c.createEl("p", { text: tr("Für diese Baugruppe gibt es noch keinen eingefrorenen Stand.") }); return; }
    this.a = bl[0].basename; this.b = bl.length > 1 ? bl[bl.length - 1].basename : "aktuell";
    const label = (f: TFile) => `${text(fm(this.app, f).name) || f.basename} (${text(fm(this.app, f).datum)})`;
    new Setting(c).setName(tr("A (alt)")).addDropdown((d) => { for (const f of bl) d.addOption(f.basename, label(f)); d.setValue(this.a).onChange((v) => (this.a = v)); });
    new Setting(c).setName(tr("B (neu)")).addDropdown((d) => { for (const f of bl) d.addOption(f.basename, label(f)); d.addOption("aktuell", tr("aktueller Stand")); d.setValue(this.b).onChange((v) => (this.b = v)); });
    new Setting(c).addButton((b) => b.setButtonText(tr("Vergleichen")).setCta().onClick(() => {
      if (this.a === this.b) { new Notice(tr("A und B sind gleich.")); return; }
      this.close();
      run(this.app, this.s, ["vergleich", this.a, this.b], tr("Stände werden verglichen …"), (out) => {
        const p = /^Vergleich:\s*(.+)$/m.exec(out)?.[1]?.trim(), x = /^Excel:\s*(.+)$/m.exec(out)?.[1]?.trim();
        new Notice((/^Ergebnis:\s*(.+)$/m.exec(out)?.[1]?.trim() ?? tr("Vergleich fertig")) + (x ? tr(" · Excel liegt daneben") : ""), 6000);
        if (p) void openAbs(this.app, p);
      });
    }));
  }
  onClose() { this.contentEl.empty(); }
}
