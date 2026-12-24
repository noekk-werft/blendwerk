import { App, Modal, Notice, Setting, TFile } from "obsidian";
import { tr } from "./i18n";
import { WUNSCH } from "./lo";

export interface Ausbau { file: TFile; teil: string; /** Name der Einbaustelle */ stelle: string; nummer: string; baugruppe: string }

/** Teile aus ihrer Baugruppe nehmen: Die Einbaustellen (LO) bekommen den Status „entfallen“, gelöscht wird nichts. */
export class RemoveModal extends Modal {
  constructor(app: App, private los: Ausbau[], private fertig: () => void) { super(app); }

  onOpen() {
    const c = this.contentEl, n = this.los.length;
    this.titleEl.setText(n === 1 ? tr("„{0}“ aus {1} entfernen?", this.los[0].stelle || this.los[0].teil, this.los[0].baugruppe) : tr("{0} Einbaustellen entfernen?", n));
    if (n > 1) {
      const gruppen = new Map<string, number>();
      for (const l of this.los) { const k = tr("{0} aus {1}", l.teil, l.baugruppe); gruppen.set(k, (gruppen.get(k) ?? 0) + 1); }
      const ul = c.createEl("ul", { cls: "plm-weg-liste" });
      for (const [k, anzahl] of gruppen) ul.createEl("li", { text: anzahl > 1 ? tr("{0} ({1} Einbaustellen)", k, anzahl) : k });
    }
    c.createEl("p", { cls: "setting-item-description", text: tr("Die Teile, ihre Notizen und die Blender-Dateien bleiben. Wieder einbauen geht über „Teil hinzufügen“.") });
    new Setting(c).addButton((b) => { b.setButtonText(tr("Entfernen")).onClick(() => void this.entfernen()); b.buttonEl.addClass("mod-warning"); window.setTimeout(() => b.buttonEl.focus(), 0); })
      .addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.close()));
  }

  async entfernen() {
    this.close();
    for (const l of this.los) await this.app.fileManager.processFrontMatter(l.file, (m: Record<string, unknown>) => {
      m.status = "entfallen"; delete m.status_vorher;  // ohne status_vorher weiß der Abgleich, dass es Absicht war
      for (const k of WUNSCH) delete m[k];
    });
    this.fertig();
    new Notice(this.los.length === 1 ? tr("„{0}“ ist aus {1} entfernt.", this.los[0].stelle || this.los[0].teil, this.los[0].baugruppe) : tr("{0} Einbaustellen entfernt.", this.los.length));
  }
  onClose() { this.contentEl.empty(); }
}
