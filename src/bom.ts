import { App, Modal, Notice, TFile, normalizePath, FileSystemAdapter } from "obsidian";
import { execFile } from "child_process";
import * as path from "path";
import * as fs from "fs";
import { tr } from "./i18n";
import { text, json, skriptfehler, electron } from "./util";

export interface BomSettings { python: string; tools: string }

/** PLM-21: Stückliste aus Obsidian heraus erzeugen, dann öffnen, im Ordner zeigen oder als Mail-Entwurf. */
export function createBom(app: App, s: BomSettings, ci: TFile) {
  const fm = app.metadataCache.getFileCache(ci)?.frontmatter ?? {};
  const tags = ([] as any[]).concat(fm.tags ?? []).map(String);
  if (!tags.includes("plm-ci")) { new Notice(tr("{0} ist keine Baugruppe (Tag plm-ci).", ci.basename)); return; }
  const script = path.join(s.tools, "plm_stueckliste.py");
  if (!fs.existsSync(script)) { new Notice(tr("plm_stueckliste.py nicht gefunden: ") + script); return; }
  const busy = new Notice(tr("Stückliste {0} wird erstellt …", ci.basename), 0);
  execFile(s.python, [script, String(fm.teilenummer ?? ci.basename)], { cwd: s.tools, timeout: 120000, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: "utf-8" } },
    (err, stdout, stderr) => {
      busy.hide();
      const pdf = /^PDF:\s*(.+)$/m.exec(stdout)?.[1]?.trim(), csv = /^CSV:\s*(.+)$/m.exec(stdout)?.[1]?.trim();
      if (err || (!pdf && !csv)) { new Notice(tr("Stückliste fehlgeschlagen: ") + skriptfehler(err, stdout, stderr), 10000); return; }
      new BomModal(app, s.tools, ci.basename, pdf, csv).open();
    });
}

function vaultPath(app: App, abs: string): string | null {
  const ad = app.vault.adapter;
  if (!(ad instanceof FileSystemAdapter)) return null;
  const rel = path.relative(ad.getBasePath(), abs);
  return rel.startsWith("..") ? null : normalizePath(rel);
}

/** Fertiges Dokument: öffnen und drucken, als Mail-Entwurf, im Ordner zeigen. Auch für die Zeichnung (PLM-24). */
export class BomModal extends Modal {
  constructor(app: App, private tools: string, private name: string, private pdf?: string, private csv?: string, private art = tr("Stückliste")) { super(app); }
  onOpen() {
    const c = this.contentEl; c.empty();
    c.createEl("h3", { text: `${this.art} ${this.name}` });
    c.createEl("p", { text: path.basename(this.pdf ?? this.csv ?? ""), cls: "plm-bom-file" });
    const row = c.createDiv("plm-bom-buttons");
    const btn = (t: string, f: () => void, cta = false) => { const b = row.createEl("button", { text: t }); if (cta) b.addClass("mod-cta"); b.onclick = f; };
    if (this.pdf) {
      btn(tr("Öffnen und drucken"), () => void (async () => {
        const rel = vaultPath(this.app, this.pdf!);
        await this.app.vault.adapter.exists(rel ?? "");
        const f = rel ? this.app.vault.getAbstractFileByPath(rel) : null;
        if (f instanceof TFile) await this.app.workspace.getLeaf("tab").openFile(f);
        else void electron().shell.openPath(this.pdf!);
        new Notice(tr("Drucken: im PDF Strg+P oder das Drucksymbol, Skalierung „Tatsächliche Größe“"));
        this.close();
      })(), true);
      btn(tr("Per Mail (Entwurf)"), () => { mailDraft(this.tools, this.pdf!, this.name, this.art); this.close(); });
    }
    btn(tr("Im Ordner zeigen"), () => { electron().shell.showItemInFolder(this.pdf ?? this.csv!); this.close(); });
    if (this.csv) btn(tr("CSV öffnen"), () => { void electron().shell.openPath(this.csv!); this.close(); });
  }
  onClose() { this.contentEl.empty(); }
}

/** Name aus dem Schriftfeld (plm_config.json) für die Grußzeile */
function ersteller(tools: string): string {
  try { return json<{ schriftfeld?: { ersteller?: string } }>(fs.readFileSync(path.join(tools, "plm_config.json"), "utf-8")).schriftfeld?.ersteller ?? ""; } catch { return ""; }
}

/** Outlook-Entwurf mit Anhang anlegen und anzeigen (tools/outlook_entwurf.ps1). Verschickt wird nichts. */
function mailDraft(tools: string, pdf: string, name: string, art: string) {
  const ps1 = path.join(tools, "outlook_entwurf.ps1");
  const text = tr("Hallo,\r\n\r\nanbei {0} {1} {2}.\r\n\r\nGrüße\r\n{3}", art === "Handbuch" ? "das" : "die", art, name, ersteller(tools));
  execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", ps1, "-Datei", pdf, "-Betreff", `${art} ${name}`, "-Text", text],
    { windowsHide: true, timeout: 60000 }, (err) => {
      if (err) {
        new Notice(tr("Outlook-Entwurf ging nicht, der Ordner wird geöffnet. Bitte die Datei von Hand anhängen."), 8000);
        electron().shell.showItemInFolder(pdf);
      }
    });
}