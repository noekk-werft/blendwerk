import { tr, KOMMA } from "./i18n";
import { App } from "obsidian";
import { text } from "./util";

/** PLM-31: Felder der Verknüpfung (LO), wie in tools/plm_lo.py. Lage in mm, Drehung in Grad (XYZ wie in Blender). */
export const LAGE = ["lage_x", "lage_y", "lage_z"] as const, DREH = ["dreh_x", "dreh_y", "dreh_z"] as const;
/** Lage, die in Blender noch übernommen werden muss (PLM-34), gleiche Reihenfolge wie LAGE und DREH */
export const WUNSCH = ["wunsch_x", "wunsch_y", "wunsch_z", "wunsch_dreh_x", "wunsch_dreh_y", "wunsch_dreh_z"] as const;
export const zahl = (v: unknown) => { const n = v === null || v === undefined || v === "" ? NaN : Number(text(v).replace(",", ".")); return isFinite(n) ? n : null; };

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
