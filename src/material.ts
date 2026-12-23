import { App, Modal, Notice, Setting, TFile } from "obsidian";
import * as fs from "fs";
import * as path from "path";
import { BomSettings } from "./bom";
import { zahl } from "./lo";
import { KOMMA, tr } from "./i18n";
import { fm, json, tags, text } from "./util";

interface Config { dichten?: Record<string, number>; materialpreise?: Record<string, number> }
interface Reihe { /** Name vor dem Bearbeiten, leer bei neuen */ alt: string; name: string; dichte: string; preis: string }

/** Eine Zeile der Einstellungen */
export interface Zeile { name: string; desc?: string; bau: (s: Setting) => unknown }

/** Übliche Dichten in g/cm³, als Vorschlag beim Anlegen */
const BEKANNT: Record<string, number> = { PETG: 1.27, PLA: 1.24, ABS: 1.04, ASA: 1.07, TPU: 1.21, PC: 1.2, Nylon: 1.14, Resin: 1.15, Aluminium: 2.7, [tr("Stahl")]: 7.85, [tr("Edelstahl")]: 7.9, [tr("Messing")]: 8.5, [tr("Acrylglas")]: 1.19, [tr("Glas")]: 2.5 };

const datei = (s: BomSettings) => path.join(s.tools, "plm_config.json");
const lies = (s: BomSettings): Config | null => { try { return json<Config>(fs.readFileSync(datei(s), "utf-8")); } catch { return null; } };
const komma = (v: number | undefined) => (v === undefined ? "" : String(v).replace(".", KOMMA));

/** Material der Liste, mit dem der Eintrag in der Notiz beginnt („PETG (FDM)“ gehört zu PETG), wie dichte() in plm_sync.py */
export const listenname = (material: string, namen: string[]) => [...namen].sort((a, b) => b.length - a.length).find((x) => material.trim().toUpperCase().startsWith(x.toUpperCase()));
export function gewicht(m: Record<string, unknown>, dichten: Record<string, number>) {
  const k = listenname(text(m.material), Object.keys(dichten)), vol = zahl(m.volumen_cm3);
  if (k && vol !== null) m.masse_g = Math.round(vol * dichten[k] * 10) / 10; else delete m.masse_g;
}

const teile = (app: App) => app.vault.getMarkdownFiles().filter((f) => tags(app, f).includes("plm-ds") && text(fm(app, f).material).trim());

/** PLM-14: Dichte und Preis je kg stehen in plm_config.json. Daraus rechnen Abgleich und Stückliste Gewicht und Preis. */
export function materialien(app: App, s: BomSettings): Zeile[] {
  if (!lies(s)) return [];
  return [{ name: tr("Materialien"), desc: tr("Dichte und Preis je kg. Daraus rechnet Blendwerk Gewicht und Materialpreis der Teile. Ein eigener Preis in der Teilenotiz geht vor."),
    bau: (z) => z.addButton((b) => b.setButtonText(tr("Bearbeiten")).onClick(() => new MaterialModal(app, s).open())) }];
}

/** Auswahl für das Feld „Werkstoff“: die Liste, was in Notizen schon steht, und der Weg zu einem neuen Material */
export function werkstoffWahl(c: HTMLElement, app: App, s: BomSettings, wert: string, setze: (v: string) => void) {
  const NEU = "\u0000neu";
  new Setting(c).setName(tr("Werkstoff")).addDropdown((d) => {
    const fuelle = (w: string) => {
      const da = teile(app).map((f) => text(fm(app, f).material).trim()), namen = Object.keys(lies(s)?.dichten ?? {});
      d.selectEl.empty(); d.addOption("", tr("nicht angegeben"));
      for (const n of [...new Set([...namen, ...da, ...(w ? [w] : [])])].sort((a, b) => a.localeCompare(b))) d.addOption(n, n);
      if (lies(s)) d.addOption(NEU, tr("Neues Material …"));
      d.setValue(w);
    };
    fuelle(wert);
    d.onChange((v) => {
      if (v !== NEU) { wert = v; setze(v); return; }
      d.setValue(wert);
      new MaterialModal(app, s, (n) => { if (n) { wert = n; setze(n); } fuelle(wert); }, true).open();
    });
  });
}

class MaterialModal extends Modal {
  private reihen: Reihe[] = []; private anzahl = new Map<string, number>(); private liste!: HTMLElement;
  constructor(app: App, private s: BomSettings, private fertig?: (neu: string) => void, private gleichNeu = false) { super(app); }

  onOpen() {
    const c = this.contentEl, cfg = lies(this.s) ?? {}, namen = [...new Set([...Object.keys(cfg.dichten ?? {}), ...Object.keys(cfg.materialpreise ?? {})])].sort((a, b) => a.localeCompare(b));
    this.reihen = namen.map((n) => ({ alt: n, name: n, dichte: komma(cfg.dichten?.[n]), preis: komma(cfg.materialpreise?.[n]) }));
    for (const f of teile(this.app)) { const n = listenname(text(fm(this.app, f).material), namen); if (n) this.anzahl.set(n, (this.anzahl.get(n) ?? 0) + 1); }
    c.createEl("h3", { text: tr("Materialien") });
    c.createEl("p", { cls: "setting-item-description", text: tr("Der Preis ist freiwillig. Leer heißt: noch nicht bekannt.") });
    const vor = c.createEl("datalist", { attr: { id: "plm-material-namen" } }); for (const n in BEKANNT) vor.createEl("option", { value: n });
    this.liste = c.createDiv("plm-material");
    if (this.gleichNeu) this.neu(); else this.zeige();
    new Setting(c).addButton((b) => b.setButtonText(tr("Material hinzufügen")).onClick(() => this.neu()));
    new Setting(c).addButton((b) => b.setButtonText(tr("Speichern")).setCta().onClick(() => this.speichern())).addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.close()));
  }
  private neu() { this.reihen.push({ alt: "", name: "", dichte: "", preis: "" }); this.zeige(); this.liste.querySelector<HTMLInputElement>(".plm-material-zeile:last-child input")?.focus(); }

  private zeige() {
    const l = this.liste; l.empty();
    const kopf = l.createDiv("plm-material-zeile"); for (const t of [tr("Name"), tr("Dichte g/cm³"), tr("Preis € je kg"), ""]) kopf.createSpan({ text: t });
    for (const r of this.reihen) {
      const z = l.createDiv("plm-material-zeile"), n = this.anzahl.get(r.alt) ?? 0;
      const feld = (k: "name" | "dichte" | "preis", hinweis: string) => { const i = z.createEl("input", { type: "text", value: r[k], placeholder: hinweis }); i.oninput = () => (r[k] = i.value); return i; };
      const name = feld("name", tr("z. B. PETG")), dichte = feld("dichte", tr("z. B. 1,27")); feld("preis", tr("z. B. 20"));
      if (!r.alt) { name.setAttr("list", "plm-material-namen"); name.onchange = () => { const k = Object.keys(BEKANNT).find((x) => x.toUpperCase() === r.name.trim().toUpperCase()); if (k && !r.dichte) { r.dichte = komma(BEKANNT[k]); dichte.value = r.dichte; } }; }
      const weg = z.createEl("button", { text: tr("Entfernen"), attr: { title: n ? tr("In {0} Teilen verwendet", n) : "" } }); weg.disabled = n > 0;
      weg.onclick = () => { this.reihen.remove(r); this.zeige(); };
    }
  }

  private async speichern() {
    const reihen = this.reihen.map((r) => ({ ...r, name: r.name.trim() })).filter((r) => r.alt || r.name || r.dichte.trim() || r.preis.trim());
    const wert = (v: string) => (v.trim() ? Number(v.trim().replace(",", ".")) : null);
    const dichten: Record<string, number> = {}, preise: Record<string, number> = {}, da = new Set<string>();
    for (const r of reihen) {
      const d = wert(r.dichte), p = wert(r.preis);
      if (!r.name) { new Notice(tr("Bitte jedem Material einen Namen geben.")); return; }
      if (da.has(r.name.toUpperCase())) { new Notice(tr("{0} steht zweimal in der Liste.", r.name)); return; }
      if (d === null || !(d > 0 && isFinite(d))) { new Notice(tr("Bitte bei {0} die Dichte als Zahl eintragen, sonst fehlt das Gewicht.", r.name)); return; }
      if (p !== null && !(p >= 0 && isFinite(p))) { new Notice(tr("Bitte bei {0} den Preis nur als Zahl eintragen.", r.name)); return; }
      da.add(r.name.toUpperCase()); dichten[r.name] = d; if (p !== null) preise[r.name] = p;
    }
    let vorher: Config;
    try {
      vorher = json<Config>(fs.readFileSync(datei(this.s), "utf-8"));  // frisch lesen, ein Skript kann inzwischen geschrieben haben
      fs.writeFileSync(datei(this.s) + ".neu", JSON.stringify({ ...vorher, dichten, materialpreise: preise }, null, 2), "utf-8"); fs.renameSync(datei(this.s) + ".neu", datei(this.s));
    } catch (e) { new Notice(tr("Nicht gespeichert: ") + String(e), 10000); return; }
    // Namen und Gewichte in den Teilenotizen nachziehen, ohne auf das nächste Speichern in Blender zu warten
    const namen = [...new Set([...Object.keys(vorher.dichten ?? {}), ...Object.keys(vorher.materialpreise ?? {})])], neuerName = new Map(reihen.filter((r) => r.alt).map((r) => [r.alt, r.name]));
    const betroffen: TFile[] = teile(this.app).filter((f) => {
      const mat = text(fm(this.app, f).material), a = listenname(mat, namen), b = a ? neuerName.get(a) ?? a : listenname(mat, Object.keys(dichten));
      return !!b && (a !== b || vorher.dichten?.[a] !== dichten[b]);
    });
    for (const f of betroffen) await this.app.fileManager.processFrontMatter(f, (m: Record<string, unknown>) => {
      const mat = text(m.material).trim(), a = listenname(mat, namen), b = a && neuerName.get(a);
      if (a && b && a !== b) m.material = b + mat.slice(a.length);
      if (zahl(m.volumen_cm3) !== null) gewicht(m, dichten);
    });
    const neu = reihen.filter((r) => !r.alt).pop()?.name ?? "";
    this.gespeichert = neu; new Notice(tr("Materialien gespeichert.")); this.close();
  }
  private gespeichert = "";
  onClose() { this.contentEl.empty(); this.fertig?.(this.gespeichert); }
}
