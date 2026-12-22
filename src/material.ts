import { App, Notice, Setting } from "obsidian";
import * as fs from "fs";
import * as path from "path";
import { BomSettings } from "./bom";
import { KOMMA, tr } from "./i18n";
import { json, text } from "./util";

interface Config { dichten?: Record<string, number>; materialpreise?: Record<string, number> }

/** Eine Zeile der Einstellungen */
export interface Zeile { name: string; desc?: string; bau: (s: Setting) => unknown }

/** PLM-14: Preis je kg. Daraus rechnet die Stückliste den Materialpreis der Druckteile. Steht in plm_config.json wie die Dichten. */
export function materialpreise(app: App, s: BomSettings): Zeile[] {
  const datei = path.join(s.tools, "plm_config.json");
  let c: Config; try { c = json<Config>(fs.readFileSync(datei, "utf-8")); } catch { return []; }
  const da = new Set<string>();
  for (const f of app.vault.getMarkdownFiles()) {
    const m = text(app.metadataCache.getFileCache(f)?.frontmatter?.material).toUpperCase();
    const k = m && Object.keys(c.dichten ?? {}).sort((a, b) => b.length - a.length).find((x) => m.startsWith(x.toUpperCase()));
    if (k) da.add(k);
  }
  if (!da.size) return [];
  return [{ name: tr("Materialpreise"), bau: (z) => z.setHeading(), desc: tr("Damit rechnet die Stückliste den Preis der Druckteile aus dem Gewicht. Ein eigener Preis in der Teilenotiz geht vor. Leer heißt: noch nicht bekannt.") },
    ...[...da].sort().map((k): Zeile => ({ name: tr("{0} in € je kg", k), bau: (z) => z.addText((t) => {
      const alt = c.materialpreise?.[k];
      t.setPlaceholder(tr("z. B. 20")).setValue(alt === undefined ? "" : String(alt).replace(".", KOMMA));
      t.inputEl.addEventListener("change", () => {
        const roh = t.getValue().trim().replace(",", "."), v = Number(roh);
        if (roh && !(v >= 0)) { new Notice(tr("Bitte nur eine Zahl eintragen.")); return; }
        const neu = json<Config>(fs.readFileSync(datei, "utf-8")), p = { ...neu.materialpreise };  // frisch lesen, Blender kann inzwischen geschrieben haben
        if (roh) p[k] = v; else delete p[k];
        fs.writeFileSync(datei + ".neu", JSON.stringify({ ...neu, materialpreise: p }, null, 2), "utf-8"); fs.renameSync(datei + ".neu", datei);
      });
    }) }))];
}
