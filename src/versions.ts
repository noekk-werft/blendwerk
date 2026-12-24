import { App, FuzzySuggestModal, TFile } from "obsidian";
import { BomSettings } from "./bom";
import { LOKAL, tr } from "./i18n";
import { starte } from "./python";
import { fm, json, skriptfehler, tags, text } from "./util";

/** PLM-51: Stand eines Teils aus der Sicherung, siehe tools/plm_version.py */
export interface Version { id: string; /** Teilenummer zu dieser Zeit */ nummer: string; revision: string; zeit: string; datei: string; /** nur wenn es ein anderes Projekt war */ projekt: string; gesichert: boolean }

/** Wert in der Auswahlliste, Dateien stehen dort mit ihrem Pfad */
const VOR = "stand:";
export const schluessel = (v: Version) => `${VOR}${v.id}|${v.nummer}`;
export const istStand = (wert: string) => wert.startsWith(VOR);
export const aufruf = (wert: string) => wert.slice(VOR.length).split("|");

export function standText(v: Version, nr: string): string {
  const wann = new Date(v.zeit).toLocaleString(LOKAL, { dateStyle: "medium", timeStyle: "short" });
  return [v.revision, wann, v.datei, v.nummer === nr ? "" : tr("damals {0}", v.nummer), v.projekt, v.gesichert ? "" : tr("noch nicht gesichert")].filter(Boolean).join(" · ");
}

export const frage = <T>(s: BomSettings, args: string[]) => new Promise<Partial<T> & { fehler?: string }>((ok) => starte(s, "plm_version.py", args, 1800,
  (err, stdout, stderr) => { try { ok(json<Partial<T> & { fehler?: string }>(stdout.trim().split("\n").pop()!)); } catch { ok({ fehler: skriptfehler(err, "", stderr, tr("keine Antwort")) } as Partial<T> & { fehler?: string }); } }));

/** Teil suchen, nach Name oder Teilenummer */
export class TeilWahl extends FuzzySuggestModal<TFile> {
  constructor(app: App, private gewaehlt: (f: TFile) => void, private weg: Set<string>) { super(app); this.setPlaceholder(tr("Name oder Teilenummer suchen")); }
  private nr(f: TFile) { return text(fm(this.app, f).teilenummer); }
  getItems() {
    return this.app.vault.getMarkdownFiles().filter((f) => !/(^|\/)(Baselines|Stücklisten|templates)\//.test(f.path) && tags(this.app, f).includes("plm-ds") && this.nr(f) && !this.weg.has(this.nr(f).split("-")[0]))
      .sort((a, b) => this.nr(a).localeCompare(this.nr(b)));
  }
  getItemText(f: TFile) { return `${this.nr(f)}  ${f.basename}`; }
  onChooseItem(f: TFile) { this.gewaehlt(f); }
}
