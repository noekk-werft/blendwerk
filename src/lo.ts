import { tr, KOMMA } from "./i18n";
import { App, normalizePath, Notice, TFile } from "obsidian";
import { fm, linkName, tags, text } from "./util";

/** Hier suchen die Skripte die Verknüpfungen, alles außerhalb von Projekte/PLM sehen sie nicht. */
export const LO_ORDNER = "Projekte/PLM/Verknüpfungen";
/** Alle Verknüpfungen, ohne Vorlagen und eingefrorene Stände */
export const loNotizen = (app: App) => app.vault.getMarkdownFiles().filter((f) => f.path.startsWith("Projekte/PLM/") && !/\/(Baselines|templates)\//.test(f.path) && tags(app, f).includes("plm-lo"));

export async function loOrdner(app: App) {
  if (!(await app.vault.adapter.exists(LO_ORDNER))) await app.vault.createFolder(LO_ORDNER);
  return LO_ORDNER;
}

/** Bis 0.6.0 konnten Verknüpfungen im Ordner der Vorlagen landen. Ausgefüllte von dort zurückholen, die Vorlage selbst hat keine Links. */
export async function loZurueckholen(app: App) {
  const da = (f: TFile, v: unknown) => { const n = linkName(v); return !!n && !!app.metadataCache.getFirstLinkpathDest(n, f.path)?.path.startsWith("Projekte/PLM/"); };
  const falsch = app.vault.getMarkdownFiles().filter((f) => /(^|\/)templates\/[^/]+$/.test(f.path) && tags(app, f).includes("plm-lo") && da(f, fm(app, f).ci) && da(f, fm(app, f).ds));
  if (!falsch.length) return;
  const ordner = await loOrdner(app); let n = 0;
  for (const f of falsch) {
    let ziel = normalizePath(`${ordner}/${f.name}`);
    for (let i = 2; app.vault.getAbstractFileByPath(ziel); i++) ziel = normalizePath(`${ordner}/${f.basename} ${i}.md`);
    try { await app.vault.rename(f, ziel); n++; } catch (e) { console.error("Blendwerk", f.path, e); }
  }
  if (n) new Notice(tr("Verknüpfungen aus dem Ordner der Vorlagen an den richtigen Platz geholt: {0}. Bitte in der 3D-Ansicht „Neu erzeugen“ anklicken.", n), 15000);
}

/** PLM-31: Felder der Verknüpfung (LO), wie in tools/plm_lo.py. Lage in mm, Drehung in Grad (XYZ wie in Blender). */
export const LAGE = ["lage_x", "lage_y", "lage_z"] as const, DREH = ["dreh_x", "dreh_y", "dreh_z"] as const;
/** Lage, die in Blender noch übernommen werden muss (PLM-34), gleiche Reihenfolge wie LAGE und DREH */
export const WUNSCH = ["wunsch_x", "wunsch_y", "wunsch_z", "wunsch_dreh_x", "wunsch_dreh_y", "wunsch_dreh_z"] as const;
export const zahl = (v: unknown) => { const n = v === null || v === undefined || v === "" ? NaN : Number(text(v).replace(",", ".")); return isFinite(n) ? n : null; };

/** PLM-52: Objektname aus Blender lesbar, „Glas_Links.001“ wird „Glas Links“. Wie in tools/plm_lo.py. */
export const sauber = (s: string) => s.replace(/\.\d{3,}$/, "").replace(/[_\s]+/g, " ").trim();
/** Name der Einbaustelle: der eigene, sonst der des Objekts in Blender */
export const stellenname = (m: Record<string, unknown>) => text(m.name).trim() || sauber(text(m.objekt));

export function lagetext(m: Record<string, unknown>): string {
  if (![...LAGE, ...DREH].some((k) => zahl(m[k]) !== null)) return "";
  const f = (k: string) => String(+(zahl(m[k]) ?? 0).toFixed(2) + 0).replace(".", KOMMA), gedreht = DREH.some((k) => Math.abs(zahl(m[k]) ?? 0) >= 0.005);
  return LAGE.map(f).join(" / ") + " mm" + (gedreht ? tr(", gedreht {0}°", DREH.map(f).join(" / ")) : "");
}

/** Nächste freie LO-Nummer im Projekt der Baugruppe (KI-CI-0001 → KI-LO-0007), leer ohne Projektkürzel */
export function naechsteLo(app: App, ciNummer: string): string {
  const p = /^([A-Z]{2,4})-/.exec(ciNummer)?.[1]; if (!p) return "";
  let hoch = 0;
  for (const f of app.vault.getMarkdownFiles()) {
    const m = new RegExp(`^${p}-LO-(\\d{4})$`).exec(String(app.metadataCache.getFileCache(f)?.frontmatter?.lo_nummer ?? ""));
    if (m) hoch = Math.max(hoch, parseInt(m[1]));
  }
  return `${p}-LO-${String(hoch + 1).padStart(4, "0")}`;
}
