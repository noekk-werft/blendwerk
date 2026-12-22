import { App, Modal, Notice, TFile } from "obsidian";
import { execFile } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { BomModal, BomSettings } from "./bom";
import { tr } from "./i18n";

const NOTIZ = "Blendwerk-Handbuch";

/** PLM-30: Ort der Skripte, wie ihn plm_einrichten.py hinterlegt. Die Blender-Erweiterung liest dieselbe Datei. */
export function eingerichtet(): BomSettings {
  try {
    const o = JSON.parse(fs.readFileSync(path.join(process.env.USERPROFILE ?? "", "Blendwerk", "ort.json"), "utf-8"));
    return { tools: String(o.tools ?? ""), python: String(o.python || "python") };
  } catch { return { tools: "", python: "python" }; }
}

export const werkzeugeDa = (s: BomSettings) => !!s.tools && fs.existsSync(path.join(s.tools, "plm_config.json"));

const skript = (s: BomSettings, name: string, args: string[]) => new Promise<string>((ok) =>
  execFile(s.python, [path.join(s.tools, name), ...args], { cwd: s.tools, timeout: 180000, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: "utf-8" } },
    (err, stdout, stderr) => ok(stdout.trim() || "FEHLER|" + (stderr || String(err ?? tr("keine Antwort"))).trim().slice(-300))));

export function handbuchOeffnen(app: App) {
  const f = app.metadataCache.getFirstLinkpathDest(NOTIZ, "");
  if (f instanceof TFile) app.workspace.getLeaf("tab").openFile(f); else new Notice(tr("Die Notiz „{0}“ fehlt im Vault.", NOTIZ));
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
