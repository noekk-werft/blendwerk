import type { App, FileSystemAdapter, TFile } from "obsidian";

/** Wert aus einer Notiz als Text. Listen mit Komma, alles andere (leer, Objekt) wird leer. */
export function text(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return Array.isArray(v) ? v.map(text).join(",") : "";
}

/** Name der verlinkten Notiz aus „[[Name]]“ */
export const linkName = (v: unknown) => { const m = /\[\[([^\]|#]+)/.exec(text(v)); return m ? m[1].trim() : null; };

/** Eigenschaften und Schlagwörter einer Notiz */
export const fm = (app: App, f: TFile): Record<string, unknown> => app.metadataCache.getFileCache(f)?.frontmatter ?? {};
export const tags = (app: App, f: TFile): string[] => { const t = fm(app, f).tags; return (Array.isArray(t) ? (t as unknown[]) : [t]).filter(Boolean).map(String); };

export const json = <T>(s: string) => JSON.parse(s.replace(/^\uFEFF/, "")) as T;

/** Letzte Zeichen dessen, was ein Skript zum Fehler gesagt hat */
export const skriptfehler = (err: Error | null, stdout: string, stderr: string, sonst = "") => (stderr || stdout || err?.message || sonst).trim().slice(-300);

interface Electron {
  remote: { getCurrentWindow(): { blur(): void }; shell: { openPath(p: string): Promise<string>; showItemInFolder(p: string): void }; dialog: { showOpenDialog(o: { title: string; properties: string[] }): Promise<{ canceled: boolean; filePaths: string[] }> } };
}
export const electron = () => (window as unknown as { require(n: string): Electron }).require("electron");

/** Dateien und Ordner im Hauptprozess öffnen: Ihm gehört das Fenster, nur er darf unter Windows ein anderes nach vorn holen. */
export const shell = () => electron().remote.shell;

/** Ordner des Vaults auf der Festplatte (das Plugin läuft nur am Rechner) */
export const vaultOrdner = (app: App) => (app.vault.adapter as FileSystemAdapter).getBasePath();
