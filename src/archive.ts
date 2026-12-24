import { App, Modal, Setting } from "obsidian";
import { BomSettings } from "./bom";
import { LOKAL, tr } from "./i18n";
import { loNotizen } from "./lo";
import { Projekt, projekte, rufProjekt } from "./new-project";
import { fm, linkName, text } from "./util";

/** PLM-42: Alle Projekte in einem Fenster, archivieren und zurückholen. Es ist nur ein Vermerk in plm_config.json, Dateien und Notizen bleiben, wo sie sind. */
export class ArchiveModal extends Modal {
  constructor(app: App, private s: BomSettings, private geaendert: () => void) { super(app); }
  onOpen() { this.zeichne(); }

  /** Kürzel -> Namen der anderen Projekte, in denen etwas daraus eingebaut ist */
  private eingebaut(alle: Projekt[]) {
    const m = new Map<string, Set<string>>(), name = new Map(alle.map((p) => [p.kuerzel, p.name]));
    const kz = (v: unknown, von: string) => { const n = linkName(v), f = n ? this.app.metadataCache.getFirstLinkpathDest(n, von) : null; return f ? text(fm(this.app, f).teilenummer).split("-")[0] : ""; };
    for (const lo of loNotizen(this.app)) {
      const d = fm(this.app, lo); if (text(d.status).trim().toLowerCase() === "entfallen") continue;
      const ci = kz(d.ci, lo.path), ds = kz(d.ds, lo.path); if (!ci || !ds || ci === ds) continue;
      m.set(ds, (m.get(ds) ?? new Set()).add(name.get(ci) ?? ci));
    }
    return m;
  }

  private zeichne() {
    const c = this.contentEl, alle = projekte(this.s.tools).sort((a, b) => Number(!!a.archiviert) - Number(!!b.archiviert) || a.name.localeCompare(b.name)), wo = this.eingebaut(alle);
    c.empty(); c.createEl("h3", { text: tr("Projekte archivieren") });
    c.createEl("p", { cls: "setting-item-description", text: tr("Archivierte Projekte verschwinden aus den Listen in Obsidian und Blender. Dateien, Nummern, Notizen, Stände und die Sicherung bleiben, wie sie sind, und Du kannst sie jederzeit zurückholen.") });
    for (const p of alle) {
      const z = new Setting(c).setName(`${p.name} (${p.kuerzel})`), n = wo.get(p.kuerzel);
      z.setDesc([p.archiviert ? tr("Archiviert seit {0}", new Date(p.archiviert + "T12:00").toLocaleDateString(LOKAL)) : "", n ? tr("Eingebaut in {0}, das funktioniert auch mit archiviertem Projekt.", [...n].sort().join(", ")) : ""].filter(Boolean).join(". "));
      z.addButton((b) => b.setButtonText(p.archiviert ? tr("Zurückholen") : tr("Archivieren")).onClick(() => this.tu(p, z, p.archiviert ? ["--zurueckholen", p.kuerzel] : ["--archivieren", p.kuerzel])));
    }
    if (!alle.length) c.createEl("p", { text: tr("Noch kein Projekt angelegt") });
    new Setting(c).addButton((b) => b.setButtonText(tr("Schließen")).setCta().onClick(() => this.close()));
  }

  private async tu(p: Projekt, z: Setting, args: string[]) {
    z.clear(); z.setDesc(tr("Wird geprüft …"));
    const r = await rufProjekt<{ offen?: string[] }>(this.s, args);
    if (!r.fehler && !r.offen) { this.geaendert(); this.zeichne(); return; }
    z.setDesc((r.fehler ? [r.fehler] : r.offen!).join(" ")).descEl.addClass("mod-warning");
    if (r.offen) z.addButton((b) => b.setButtonText(tr("Trotzdem archivieren")).onClick(() => this.tu(p, z, [...args, "--trotzdem"])));
    z.addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.zeichne()));
  }
  onClose() { this.contentEl.empty(); }
}
