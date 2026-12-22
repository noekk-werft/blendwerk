import { App, Modal, Notice, Setting, TFile, normalizePath, FileSystemAdapter } from "obsidian";
import { execFile } from "child_process";
import * as path from "path";
import { BomSettings } from "./bom";
import { tr, wert } from "./i18n";
import { text, skriptfehler, electron } from "./util";

/** PLM-12 in Obsidian: Stand einfrieren und zwei Stände vergleichen, über tools/plm_baseline.py. */
const fm = (app: App, f: TFile): Record<string, any> => app.metadataCache.getFileCache(f)?.frontmatter ?? {};
const tags = (app: App, f: TFile) => ([] as any[]).concat(fm(app, f).tags ?? []).map(String);
const linkName = (v: unknown) => { const m = /\[\[([^\]|#]+)/.exec(text(v)); return m ? m[1].trim() : null; };

function run(app: App, s: BomSettings, args: string[], busyText: string, done: (out: string) => void) {
  const busy = new Notice(busyText, 0);
  execFile(s.python, [path.join(s.tools, "plm_baseline.py"), ...args], { cwd: s.tools, timeout: 180000, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: "utf-8" } },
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
  void electron().shell.openPath(abs);
}

export class FreezeModal extends Modal {
  name = ""; wahl = new Map<string, boolean>();
  constructor(app: App, private s: BomSettings, private ci: TFile) { super(app); }
  onOpen() {
    const c = this.contentEl; c.empty();
    c.createEl("h3", { text: tr("Stand einfrieren: {0}", this.ci.basename) });
    new Setting(c).setName("Name").setDesc(tr("z. B. „Druck 20.12.“ oder „Variante rund“")).addText((t) => { t.onChange((v) => (this.name = v)); window.setTimeout(() => t.inputEl.focus(), 0); });
    c.createEl("p", { text: tr("Positionen (Haken = gehört zu diesem Stand). Offene Zuordnungen sind abgewählt, ein Haken nimmt sie als Variante auf."), cls: "setting-item-description" });
    const los = this.app.vault.getMarkdownFiles().filter((f) => tags(this.app, f).includes("plm-lo") && linkName(fm(this.app, f).ci) === this.ci.basename
      && String(fm(this.app, f).status ?? "").trim().toLowerCase() !== "entfallen");
    const seen = new Set<string>();
    for (const lo of los) {
      const m = fm(this.app, lo), ds = linkName(m.ds); if (!ds || seen.has(ds)) continue; seen.add(ds);
      const offen = String(m.status ?? "").trim().toLowerCase() === "offen";
      this.wahl.set(ds, !offen);
      new Setting(c).setName(ds).setDesc(wert(offen ? "offen" : String(m.status ?? ""))).addToggle((t) => t.setValue(!offen).onChange((v) => this.wahl.set(ds, v)));
    }
    const offenSet = new Set(los.filter((f) => String(fm(this.app, f).status ?? "").trim().toLowerCase() === "offen").map((f) => linkName(fm(this.app, f).ds)));
    new Setting(c).addButton((b) => b.setButtonText(tr("Einfrieren")).setCta().onClick(() => {
      if (!this.name.trim()) { new Notice(tr("Bitte einen Namen eingeben.")); return; }
      const mit = [...this.wahl].filter(([d, v]) => v && offenSet.has(d)).map(([d]) => d);
      const ohne = [...this.wahl].filter(([d, v]) => !v && !offenSet.has(d)).map(([d]) => d);
      const args = ["einfrieren", String(fm(this.app, this.ci).teilenummer ?? this.ci.basename), "--name", this.name.trim()];
      if (mit.length) args.push("--mit", mit.join(","));
      if (ohne.length) args.push("--ohne", ohne.join(","));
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
    const nr = String(fm(this.app, this.ci).teilenummer ?? "");
    const bl = this.app.vault.getMarkdownFiles().filter((f) => tags(this.app, f).includes("plm-baseline") && String(fm(this.app, f).teilenummer) === nr)
      .sort((x, y) => String(fm(this.app, x).datum ?? "").localeCompare(String(fm(this.app, y).datum ?? "")) || x.basename.localeCompare(y.basename));
    if (!bl.length) { c.createEl("p", { text: tr("Für diese Baugruppe gibt es noch keinen eingefrorenen Stand.") }); return; }
    this.a = bl[0].basename; this.b = bl.length > 1 ? bl[bl.length - 1].basename : "aktuell";
    const label = (f: TFile) => `${fm(this.app, f).name ?? f.basename} (${fm(this.app, f).datum ?? ""})`;
    new Setting(c).setName(tr("A (alt)")).addDropdown((d) => { bl.forEach((f) => d.addOption(f.basename, label(f))); d.setValue(this.a).onChange((v) => (this.a = v)); });
    new Setting(c).setName(tr("B (neu)")).addDropdown((d) => { bl.forEach((f) => d.addOption(f.basename, label(f))); d.addOption("aktuell", tr("aktueller Stand")); d.setValue(this.b).onChange((v) => (this.b = v)); });
    new Setting(c).addButton((b) => b.setButtonText(tr("Vergleichen")).setCta().onClick(() => {
      if (this.a === this.b) { new Notice(tr("A und B sind gleich.")); return; }
      this.close();
      run(this.app, this.s, ["vergleich", this.a, this.b], tr("Stände werden verglichen …"), (out) => {
        const p = /^Vergleich:\s*(.+)$/m.exec(out)?.[1]?.trim(), x = /^Excel:\s*(.+)$/m.exec(out)?.[1]?.trim();
        new Notice((/^Neu .*$/m.exec(out)?.[0] ?? tr("Vergleich fertig")) + (x ? tr(" · Excel liegt daneben") : ""), 6000);
        if (p) void openAbs(this.app, p);
      });
    }));
  }
  onClose() { this.contentEl.empty(); }
}
