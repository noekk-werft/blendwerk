import { App, Modal, Notice, Setting, TFile, normalizePath } from "obsidian";
import * as path from "path";
import { BomSettings } from "./bom";
import { LinkModal } from "./link";
import { tr } from "./i18n";
import { werkstoffWahl } from "./material";
import { versteckt } from "./new-project";
import { starte } from "./python";
import { json, skriptfehler, vaultOrdner } from "./util";

/** PLM-28: Teil ohne Blender-Modell anlegen (Pumpe, Schlauch, Schrauben). Nummer und Notiz kommen aus tools/plm_neu.py. */
export class NewPartModal extends Modal {
  projekt = ""; name = ""; art = "Kaufteil"; revision = "Serie"; felder: Record<string, string> = {}; haengen = true; laeuft = false;
  constructor(app: App, private s: BomSettings, private ci: TFile | null) { super(app); }

  ruf<T>(args: string[]): Promise<T & { fehler?: string }> {
    return new Promise((ok) => starte(this.s, "plm_neu.py", args, 60,
      (err, stdout, stderr) => { try { ok(json<T & { fehler?: string }>(stdout.trim().split("\n").pop()!)); } catch { ok({ fehler: skriptfehler(err, "", stderr, tr("keine Antwort")) } as T & { fehler?: string }); } }));
  }

  async onOpen() {
    const c = this.contentEl; c.createEl("h3", { text: tr("Neues Teil") });
    const projekte = await this.ruf<Record<string, { name?: string }>>(["--projekte"]), weg = versteckt(this.s.tools);
    if (projekte.fehler) { c.createEl("p", { cls: "mod-warning", text: tr("Projekte nicht lesbar: ") + projekte.fehler }); return; }
    if (!Object.keys(projekte).length) { c.createEl("p", { text: tr("Jedes Teil gehört zu einem Projekt, und es gibt noch keins. Im Strukturbaum unter „Mehr“ auf „Neues Projekt“ klicken.") }); return; }
    const nr = this.ci ? String(this.app.metadataCache.getFileCache(this.ci)?.frontmatter?.teilenummer ?? "") : "", kuerzel = Object.keys(projekte).filter((k) => nr.startsWith(k + "-") || !weg.has(k));
    this.projekt = kuerzel.find((k) => nr.startsWith(k + "-")) ?? kuerzel[0] ?? "";
    this.formular(Object.fromEntries(kuerzel.map((k) => [k, projekte[k]])));
  }

  formular(projekte: Record<string, { name?: string }>) {
    const c = this.contentEl; c.empty(); c.createEl("h3", { text: tr("Neues Teil") });
    c.createEl("p", { cls: "setting-item-description", text: tr("Für Teile ohne Blender-Modell. Konstruierte Teile bekommen ihre Nummer in Blender, Reiter Blendwerk.") });
    const feld = (titel: string, key: string, hinweis = "") => new Setting(c).setName(titel).setDesc(hinweis).addText((t) => t.setValue(this.felder[key] ?? "").onChange((v) => (this.felder[key] = v)));
    new Setting(c).setName(tr("Projekt")).addDropdown((d) => { for (const k in projekte) d.addOption(k, `${projekte[k].name ?? k} (${k})`); d.setValue(this.projekt).onChange((v) => (this.projekt = v)); });
    new Setting(c).setName(tr("Benennung")).addText((t) => { t.setValue(this.name).onChange((v) => (this.name = v)); window.setTimeout(() => t.inputEl.focus(), 0); });
    new Setting(c).setName(tr("Art")).addDropdown((d) => d.addOptions({ Kaufteil: tr("Kaufteil"), Konstruktionsteil: tr("Konstruktionsteil (Modell folgt später)") }).setValue(this.art)
      .onChange((v) => { this.art = v; this.revision = v === "Kaufteil" ? "Serie" : "v1"; this.formular(projekte); }));
    new Setting(c).setName(tr("Revision")).addText((t) => t.setValue(this.revision).onChange((v) => (this.revision = v)));
    if (this.art === "Kaufteil") {
      feld(tr("Hersteller"), "hersteller"); feld(tr("Lieferant"), "lieferant"); feld(tr("Artikelnummer"), "artikelnummer"); feld(tr("Preis in €"), "preis", tr("z. B. 9,99"));
      new Setting(c).setName(tr("Preis gilt je")).addDropdown((d) => d.addOptions({ "": tr("Stück"), m: tr("Meter") }).setValue(this.felder.preis_je ?? "").onChange((v) => (this.felder.preis_je = v)));
    } else werkstoffWahl(c, this.app, this.s, this.felder.material ?? "", (v) => (this.felder.material = v));
    if (this.ci) new Setting(c).setName(tr("Gleich in {0} einhängen", this.ci.basename)).setDesc(tr("Danach werden Menge und Einheit abgefragt")).addToggle((t) => t.setValue(this.haengen).onChange((v) => (this.haengen = v)));
    new Setting(c).addButton((b) => b.setButtonText(tr("Anlegen")).setCta().onClick(() => this.anlegen())).addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.close()));
  }

  async anlegen() {
    if (this.laeuft) return;
    if (!this.name.trim()) { new Notice(tr("Bitte eine Benennung eintragen.")); return; }
    const preis = this.art === "Kaufteil" ? (this.felder.preis ?? "").trim() : "";
    if (preis && !/^\d+([.,]\d+)?$/.test(preis)) { new Notice(tr("Den Preis bitte nur als Zahl eintragen, z. B. 9,99.")); return; }
    this.laeuft = true;
    const erlaubt = this.art === "Kaufteil" ? ["hersteller", "lieferant", "artikelnummer", "preis", "preis_je"] : ["material"];
    if (preis) this.felder.preis = preis.replace(".", ",");
    const werte: Record<string, string> = {};
    for (const k of erlaubt) { const v = (this.felder[k] ?? "").trim(); if (v) werte[k] = v; }
    const r = await this.ruf<{ teilenummer: string; benennung: string; notiz: string; wieder_aktiv?: string }>(["--projekt", this.projekt, "--art", "DS", "--name=" + this.name.trim(), "--revision=" + (this.revision.trim() || "v1"), "--felder", JSON.stringify({ art: this.art, ...werte })]);
    this.laeuft = false;
    if (r.fehler) { new Notice(tr("Nicht angelegt: ") + r.fehler, 10000); return; }
    new Notice(tr("{0} {1} angelegt.", r.teilenummer, r.benennung) + (r.wieder_aktiv ? " " + tr("Das Projekt {0} ist damit wieder aktiv.", r.wieder_aktiv) : ""));
    this.close();
    // Obsidian bemerkt die neue Datei erst nach einem Augenblick
    const basis = vaultOrdner(this.app), rel = normalizePath(path.relative(basis, r.notiz).replace(/\\/g, "/"));
    for (let i = 0; i < 40; i++) {
      const f = this.app.vault.getAbstractFileByPath(rel);
      if (f instanceof TFile && this.app.metadataCache.getFileCache(f)?.frontmatter?.teilenummer) {
        if (this.ci && this.haengen) new LinkModal(this.app, this.ci, f).open(); else await this.app.workspace.getLeaf("tab").openFile(f);
        return;
      }
      await new Promise((ok) => window.setTimeout(ok, 250));
    }
    new Notice(tr("Die Notiz ist angelegt, Obsidian zeigt sie noch nicht. Bitte gleich über „Teil hinzufügen“ einhängen."), 10000);
  }
  onClose() { this.contentEl.empty(); }
}
