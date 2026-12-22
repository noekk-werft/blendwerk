import { DREH, LAGE, naechsteLo } from "./lo";
import { App, FuzzySuggestModal, Modal, Notice, Setting, TFile, normalizePath } from "obsidian";
import { tr, KOMMA, LOKAL } from "./i18n";
import { text } from "./util";

/** Teil oder Unterbaugruppe per Knopf einer Baugruppe zuordnen: legt eine Verknüpfung (LO-Notiz) an. */
const fm = (app: App, f: TFile): Record<string, any> => app.metadataCache.getFileCache(f)?.frontmatter ?? {};
const tags = (app: App, f: TFile) => ([] as any[]).concat(fm(app, f).tags ?? []).map(String);
const linkName = (v: unknown) => { const m = /\[\[([^\]|#]+)/.exec(text(v)); return m ? m[1].trim() : null; };
const zahlAus = (v: string) => (v.trim() ? Number(v.trim().replace(",", ".")) : 0);
const yamlStr = (s: string) => JSON.stringify(s);

export class PartPicker extends FuzzySuggestModal<TFile> {
  constructor(app: App, private ci: TFile) {
    super(app);
    this.setPlaceholder(tr("Welches Teil kommt in {0}? Name oder Teilenummer tippen", ci.basename));
  }
  getItems() {
    return this.app.vault.getMarkdownFiles().filter((f) => f.path !== this.ci.path && !/(^|\/)(Baselines|Stücklisten|templates)\//.test(f.path)
      && (tags(this.app, f).includes("plm-ds") || tags(this.app, f).includes("plm-ci")))
      .sort((a, b) => a.basename.localeCompare(b.basename));
  }
  getItemText(f: TFile) {
    const m = fm(this.app, f);
    return `${m.teilenummer ?? "–"}  ${f.basename}${tags(this.app, f).includes("plm-ci") ? tr("  (Baugruppe)") : ""}`;
  }
  onChooseItem(f: TFile) { new LinkModal(this.app, this.ci, f).open(); }
}

export class LinkModal extends Modal {
  menge = "1"; einheit = "Stück"; status = "aktiv"; hinweis = ""; lage: Record<string, string> = {};
  constructor(app: App, private ci: TFile, private teil: TFile) { super(app); }

  vorhanden(): TFile | undefined {
    return this.app.vault.getMarkdownFiles().find((f) => tags(this.app, f).includes("plm-lo")
      && String(fm(this.app, f).status ?? "").trim().toLowerCase() !== "entfallen"
      && linkName(fm(this.app, f).ci) === this.ci.basename && linkName(fm(this.app, f).ds) === this.teil.basename);
  }

  onOpen() {
    const c = this.contentEl; c.empty();
    const m = fm(this.app, this.teil);
    c.createEl("h3", { text: `${this.teil.basename} in ${this.ci.basename}` });
    c.createEl("p", { cls: "setting-item-description", text: tr("{0} {1} · legt eine Verknüpfung (LO) an, die Stückliste und Strukturbaum lesen.", m.teilenummer ?? "", m.revision ?? "") });
    const alt = this.vorhanden();
    if (alt) c.createEl("p", { cls: "mod-warning", text: tr("Das Teil hängt schon in dieser Baugruppe ({0}). Hier kommt eine weitere Einbaustelle dazu. Steht das Teil in Blender, setze dort lieber eine verknüpfte Kopie (Alt+D), dann entsteht das LO beim Speichern von selbst.", alt.basename) });
    new Setting(c).setName(tr("Menge")).addText((t) => { t.setValue(this.menge).onChange((v) => (this.menge = v)); window.setTimeout(() => t.inputEl.select(), 0); });
    new Setting(c).setName(tr("Einheit")).addDropdown((d) => d.addOptions({ "Stück": tr("Stück"), "mm": "mm", "cm": "cm", "m": "m", "g": "g", "ml": "ml" }).setValue(this.einheit).onChange((v) => (this.einheit = v)));
    new Setting(c).setName("Status").setDesc(tr("offen = noch nicht entschieden, erscheint in der Stückliste getrennt"))
      .addDropdown((d) => d.addOptions({ aktiv: tr("aktiv"), offen: tr("offen") }).setValue(this.status).onChange((v) => (this.status = v)));
    const d = c.createEl("details"); d.createEl("summary", { text: tr("Einbaulage von Hand eintragen") });
    d.createEl("p", { cls: "setting-item-description", text: tr("Nur nötig, wenn die Lage nicht aus Blender kommt. Werte wie in Blender im Reiter Element: Ort in mm, Drehung in Grad. Leer heißt: am Ort des Modells.") });
    for (const [titel, felder] of [[tr("Ort X, Y, Z (mm)"), LAGE], [tr("Drehung X, Y, Z (°)"), DREH]] as const) {
      const s = new Setting(d).setName(titel);
      for (const k of felder) s.addText((t) => { t.inputEl.addClass("plm-nav-scale"); t.setPlaceholder(k.slice(-1).toUpperCase()).onChange((v) => (this.lage[k] = v)); });
    }
    new Setting(c).setName(tr("Hinweis")).setDesc(tr("z. B. Einbaulage, optional")).addTextArea((t) => t.onChange((v) => (this.hinweis = v)));
    new Setting(c).addButton((b) => b.setButtonText(tr("Hinzufügen")).setCta().onClick(() => this.anlegen()))
      .addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.close()));
  }

  async anlegen() {
    const menge = parseFloat(this.menge.replace(",", "."));
    if (!isFinite(menge) || menge <= 0) { new Notice(tr("Bitte eine Menge größer 0 eintragen.")); return; }
    const felder = [...LAGE, ...DREH], mitLage = felder.some((k) => this.lage[k]?.trim());
    if (mitLage && felder.some((k) => !isFinite(zahlAus(this.lage[k] ?? "")))) { new Notice(tr("Die Einbaulage bitte nur mit Zahlen eintragen.")); return; }
    if (mitLage && (menge !== 1 || this.einheit !== "Stück")) { new Notice(tr("Mit Einbaulage gilt ein LO für genau ein Stück. Bitte Menge 1 eintragen.")); return; }
    const ordnerVon = this.app.vault.getMarkdownFiles().find((f) => tags(this.app, f).includes("plm-lo"))?.parent?.path ?? "Projekte/PLM/Verknüpfungen";
    const sauber = (s: string) => s.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim();
    let name = `LO ${sauber(this.ci.basename)} - ${sauber(this.teil.basename)}`, pfad = normalizePath(`${ordnerVon}/${name}.md`);
    for (let i = 2; this.app.vault.getAbstractFileByPath(pfad); i++) pfad = normalizePath(`${ordnerVon}/${name} ${i}.md`);
    const rev = String(fm(this.app, this.teil).revision ?? "");
    const nummer = naechsteLo(this.app, String(fm(this.app, this.ci).teilenummer ?? ""));
    const heute = new Date().toLocaleDateString(LOKAL);
    const text = [
      "---", "tags: [plm-lo]", `ci: "[[${this.ci.basename}]]"`, `ds: "[[${this.teil.basename}]]"`,
      `menge: ${String(+menge.toFixed(3))}`, `einheit: ${this.einheit}`, `revision: ${yamlStr(rev)}`, `status: ${this.status}`,
      `hinweis: ${yamlStr(this.hinweis.trim())}`,
      ...(nummer ? [`lo_nummer: ${nummer}`] : []), ...(mitLage ? felder.map((k) => `${k}: ${zahlAus(this.lage[k] ?? "")}`) : []), "---", "", `# ${name}`, "",
      tr("[[{0}]] enthält [[{1}]], {2} {3}. Angelegt am {4} im Strukturbaum.", this.ci.basename, this.teil.basename, String(menge).replace(".", KOMMA), this.einheit, heute), "",
    ].join("\n");
    await this.app.vault.create(pfad, text);
    new Notice(tr("{0} hängt jetzt in {1}.", this.teil.basename, this.ci.basename));
    this.close();
  }
  onClose() { this.contentEl.empty(); }
}
