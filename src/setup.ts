import { App, Modal, Notice, TFile } from "obsidian";
import * as fs from "fs";
import * as path from "path";
import { BomModal, BomSettings } from "./bom";
import { ORT, grund, tr } from "./i18n";
import { starte } from "./python";
import { json, skriptfehler } from "./util";

const HANDBUCH: Record<string, string> = { de: "Blendwerk-Handbuch", en: "Blendwerk-Handbook", fr: "Blendwerk-Manuel", nl: "Blendwerk-Handleiding" };

/** PLM-30: Ort der Skripte, wie ihn plm_einrichten.py hinterlegt. Die Blender-Erweiterung liest dieselbe Datei. */
export function eingerichtet(): BomSettings {
  try {
    const o = json<{ tools?: string; python?: string }>(fs.readFileSync(ORT, "utf-8"));
    return { tools: o.tools ?? "", python: o.python || "python" };
  } catch { return { tools: "", python: "python" }; }
}

export const werkzeugeDa = (s: BomSettings) => !!s.tools && fs.existsSync(path.join(s.tools, "plm_config.json"));

const skript = (s: BomSettings, name: string, args: string[]) => new Promise<string>((ok) =>
  starte(s, name, args, 180,
    (err, stdout, stderr) => ok(stdout.trim() || "FEHLER|" + skriptfehler(err, "", stderr, tr("keine Antwort")))));

export function handbuchOeffnen(app: App) {
  const namen = [HANDBUCH[grund], HANDBUCH.en, HANDBUCH.de];  // fehlt die Fassung der Sprache, dann die englische, dann die deutsche
  const f = namen.map((n) => app.metadataCache.getFirstLinkpathDest(n, "")).find((x) => x);
  if (f instanceof TFile) void app.workspace.getLeaf("tab").openFile(f); else new Notice(tr("Die Notiz „{0}“ fehlt im Vault.", namen[0]));
}

export async function handbuchDrucken(app: App, s: BomSettings) {
  const busy = new Notice(tr("Handbuch wird als PDF erzeugt …"), 0);
  const aus = await skript(s, "plm_handbuch.py", []);
  busy.hide();
  const pdf = /^PDF:\s*(.+)$/m.exec(aus)?.[1]?.trim();
  if (pdf) new BomModal(app, s.tools, "Blendwerk", pdf, undefined, tr("Handbuch")).open();
  else new Notice(tr("Handbuch nicht erzeugt: ") + aus.replace("FEHLER|", ""), 10000);
}

/** Zeigt, was auf diesem Rechner eingerichtet ist und was fehlt (plm_einrichten.py --pruefen). */
export class PruefModal extends Modal {
  constructor(app: App, private s: BomSettings) { super(app); }
  async onOpen() {
    const c = this.contentEl; c.createEl("h3", { text: tr("Einrichtung prüfen") });
    if (!werkzeugeDa(this.s)) { c.createEl("p", { text: tr("Die Blendwerk-Skripte wurden nicht gefunden. Bitte Installieren.cmd aus dem Installationspaket starten und Obsidian danach neu öffnen.") }); return; }
    const warte = c.createEl("p", { text: tr("Wird geprüft …") });
    const aus = await skript(this.s, "plm_einrichten.py", ["--pruefen"]);
    warte.remove();
    for (const z of aus.split(/\r?\n/)) {
      const [art, text] = z.split("|", 2);
      if (text) c.createEl("p", { text: `${{ OK: "✓", HINWEIS: tr("Hinweis:"), FEHLER: tr("Fehlt:") }[art] ?? art} ${text}` });
    }
  }
  onClose() { this.contentEl.empty(); }
}
