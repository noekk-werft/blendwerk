import { gewicht, werkstoffWahl } from "./material";
import { App, FuzzySuggestModal, Modal, Notice, Setting, TFile } from "obsidian";
import * as fs from "fs";
import * as path from "path";
import { BomSettings } from "./bom";
import { DREH, LAGE, sauber, WUNSCH, zahl } from "./lo";
import { KOMMA, tr } from "./i18n";
import { starte } from "./python";
import { fm, json, skriptfehler, tags, text } from "./util";

interface Datei { blend: string; teile: string[] }
/** PLM-40: Eine Baugruppe kann aus mehreren Blender-Dateien bestehen, welche soll es sein? */
class DateiWahl extends FuzzySuggestModal<Datei> {
  constructor(app: App, name: string, private dateien: Datei[], private weiter: (d: Datei) => void) { super(app); this.setPlaceholder(tr("„{0}“ besteht aus mehreren Blender-Dateien. Welche öffnen?", name)); }
  getItems() { return this.dateien; }
  getItemText(d: Datei) {
    const t = d.teile, rest = t.length - 3;
    return path.basename(d.blend) + (t.length ? "  ·  " + t.slice(0, 3).join(", ") + (rest > 0 ? tr(" und {0} weitere", rest) : "") : "");
  }
  onChooseItem(d: Datei) { this.weiter(d); }
}

/** PLM-33/40: Blender-Datei des Teils oder der Baugruppe öffnen, die Teile sind dort ausgewählt. Ist sie schon offen, wird das laufende Blender benutzt.
 *  PLM-63: Eine Baugruppe aus mehreren Dateien geht als Ganzes auf, dafür setzt das Skript sie erst zusammen. */
export function inBlenderOeffnen(app: App, s: BomSettings, name: string, nummer: string, objekt = "", datei = "") {
  const busy = new Notice(tr("„{0}“ wird in Blender geöffnet …", name), 0);
  starte(s, "plm_blender.py", ["--oeffnen", nummer, ...(objekt ? ["--objekt=" + objekt] : []), ...(datei ? ["--datei", datei] : [])], 600, (err, stdout, stderr) => {
    busy.hide();
    let r: { ergebnis?: string; datei?: string; fehlt?: string[]; aufgehoben?: string; fehler?: string };
    try { r = json(stdout.trim().split("\n").pop()!); } catch { r = { fehler: skriptfehler(err, "", stderr, tr("keine Antwort")) }; }
    if (r.fehler) { new Notice(r.fehler, 10000); return; }
    if (r.ergebnis === "neu") new Notice(tr("Blender startet mit {0}.", r.datei), 5000);
    if (r.fehlt?.length) new Notice(tr("Nicht dabei, weil Blender die Datei nicht lesen konnte: {0}", r.fehlt.join(", ")), 10000);
    if (r.aufgehoben) new Notice(tr("Deine selbst gespeicherte Fassung ist aufgehoben als {0}.", r.aufgehoben), 10000);
  });
}

/** PLM-40: eine einzelne Blender-Datei der Baugruppe aussuchen */
export function dateiOeffnen(app: App, s: BomSettings, name: string, nummer: string) {
  starte(s, "plm_blender.py", ["--dateien", nummer], 60, (err, stdout, stderr) => {
    let d: Datei[] = [];
    try { d = json<{ dateien: Datei[] }>(stdout.trim().split("\n").pop()!).dateien; } catch { new Notice(skriptfehler(err, "", stderr, tr("keine Antwort")), 10000); return; }
    if (d.length > 1) new DateiWahl(app, name, d, (x) => inBlenderOeffnen(app, s, name, nummer, "", x.blend)).open();
    else inBlenderOeffnen(app, s, name, nummer);
  });
}

interface Config { dichten?: Record<string, number>; jobs?: { items: { key?: string; collection?: string }[] }[] }
const kommaZahl = (v: unknown) => { const n = zahl(v); return n === null ? "" : String(+n.toFixed(4)).replace(".", KOMMA); };

/** PLM-34: Eigenschaften der Einbaustelle (LO) und des Teils (DS) oder der Baugruppe ändern.
 *  Steht die Einbaustelle in Blender, ist eine neue Lage nur ein Wunsch, der dort übernommen oder verworfen wird. */
export class PropertiesModal extends Modal {
  private lo: Record<string, string> = {}; private teil: Record<string, string> = {}; private lage: Record<string, string> = {};
  private loAlt: Record<string, string> = {}; private teilAlt: Record<string, string> = {}; private lageAlt: Record<string, string> = {};
  private config: Config = {}; private objekt = "";
  constructor(app: App, private s: BomSettings, private teilNotiz: TFile | null, private loNotiz: TFile | null, private weitere = 0) { super(app); }

  onOpen() {
    try { this.config = json<Config>(fs.readFileSync(path.join(this.s.tools, "plm_config.json"), "utf-8")); } catch { /* ohne Skripte geht nur die Notiz */ }
    const c = this.contentEl; c.empty();
    c.createEl("h3", { text: tr("Eigenschaften: {0}", this.teilNotiz?.basename ?? this.loNotiz?.basename ?? "") });
    if (this.teilNotiz) this.kopf(c, this.teilNotiz);
    if (this.loNotiz) this.einbaustelle(c, this.loNotiz);
    if (this.teilNotiz) this.teilFelder(c, this.teilNotiz);
    new Setting(c).addButton((b) => b.setButtonText(tr("Speichern")).setCta().onClick(() => this.speichern())).addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.close()));
  }

  /** Nummer und Messwerte, nur zur Ansicht */
  private kopf(c: HTMLElement, f: TFile) {
    const m = fm(this.app, f), p = c.createEl("p", { cls: "setting-item-description" });
    const werte = [text(m.teilenummer), text(m.revision), zahl(m.volumen_cm3) !== null ? kommaZahl(m.volumen_cm3) + " cm³" : "", zahl(m.masse_g) !== null ? kommaZahl(m.masse_g) + " g" : ""];
    p.setText(werte.filter(Boolean).join(" · "));
    void this.app.vault.cachedRead(f).then((t) => {
      const mass = /^\| [^|]+ \| ([\d.,]+ × [\d.,]+ × [\d.,]+ mm) \|\r?$/m.exec(t)?.[1];
      if (mass) p.setText([...werte.slice(0, 2), mass, ...werte.slice(2)].filter(Boolean).join(" · "));
    });
  }

  private feld(c: HTMLElement, ziel: Record<string, string>, key: string, name: string, desc = "", vorschlaege: string[] = []) {
    new Setting(c).setName(name).setDesc(desc).addText((t) => {
      t.setValue(ziel[key]).onChange((v) => (ziel[key] = v));
      if (!vorschlaege.length) return;
      const l = c.createEl("datalist", { attr: { id: "plm-vorschlag-" + key } });
      for (const v of vorschlaege) l.createEl("option", { value: v });
      t.inputEl.setAttr("list", l.id);
    });
  }

  private einbaustelle(c: HTMLElement, f: TFile) {
    const m = fm(this.app, f), wartet = WUNSCH.some((k) => zahl(m[k]) !== null);
    this.objekt = text(m.objekt);
    for (const k of ["name", "menge", "einheit", "status", "hinweis"]) this.lo[k] = text(m[k]);
    this.lo.einheit ||= "Stück"; this.lo.status ||= "aktiv"; this.lo.menge = this.lo.menge.replace(".", KOMMA);
    [...LAGE, ...DREH].forEach((k, i) => (this.lage[k] = kommaZahl(m[wartet ? WUNSCH[i] : k])));
    this.loAlt = { ...this.lo }; this.lageAlt = { ...this.lage };
    new Setting(c).setName(tr("Einbaustelle {0}", text(m.lo_nummer))).setHeading();
    this.feld(c, this.lo, "name", tr("Name"), this.objekt ? tr("Zum Beispiel „Scheibe links“. Ohne Eintrag heißt sie wie das Objekt in Blender: {0}.", sauber(this.objekt)) : tr("Zum Beispiel „Scheibe links“. Der Name gilt nur für diese Einbaustelle, das Teil behält seinen."));
    this.feld(c, this.lo, "menge", tr("Menge"));
    const einheiten: Record<string, string> = { "Stück": tr("Stück"), mm: "mm", cm: "cm", m: "m", g: "g", ml: "ml" }; einheiten[this.lo.einheit] ??= this.lo.einheit;
    new Setting(c).setName(tr("Einheit")).addDropdown((d) => d.addOptions(einheiten).setValue(this.lo.einheit).onChange((v) => (this.lo.einheit = v)));
    const status: Record<string, string> = { aktiv: tr("aktiv"), offen: tr("offen"), entfallen: tr("entfallen") }; status[this.lo.status] ??= this.lo.status;
    new Setting(c).setName(tr("Status")).setDesc(tr("offen = noch nicht entschieden, erscheint in der Stückliste getrennt") + tr("; entfallen = ausgebaut, zählt nirgends mehr mit")).addDropdown((d) => d.addOptions(status).setValue(this.lo.status).onChange((v) => (this.lo.status = v)));
    this.feld(c, this.lo, "hinweis", tr("Hinweis"));
    const nr = this.teilNotiz ? text(fm(this.app, this.teilNotiz).teilenummer) : "";
    const sammlung = !!this.objekt && (this.config.jobs ?? []).some((j) => j.items.some((i) => i.key === nr && i.collection));
    const desc = sammlung ? tr("Das Teil ist in Blender eine Sammlung und liegt am Ursprung. Die Lage änderst Du dort an den Objekten.")
      : wartet ? tr("Diese Lage wartet in Blender auf „Übernehmen“ (Taste N, Reiter Blendwerk).")
      : this.objekt ? tr("Die neue Lage wartet in Blender, bis Du sie im Reiter Blendwerk übernimmst.") : tr("Das Teil steht nicht in Blender, die Lage gilt sofort. Leer heißt: ohne Lage.");
    for (const [i, name, felder] of [[0, tr("Ort X, Y, Z (mm)"), LAGE], [1, tr("Drehung X, Y, Z (°)"), DREH]] as const) {
      const z = new Setting(c).setName(name).setDesc(i ? "" : desc);
      for (const k of felder) z.addText((t) => { t.inputEl.addClass("plm-nav-scale"); t.setPlaceholder(k.slice(-1).toUpperCase()).setValue(this.lage[k]).setDisabled(sammlung).onChange((v) => (this.lage[k] = v)); });
    }
  }

  private teilFelder(c: HTMLElement, f: TFile) {
    const m = fm(this.app, f), ci = tags(this.app, f).includes("plm-ci"), kauf = text(m.art) === "Kaufteil";
    const keys = ["status", ...(ci ? [] : ["material"]), ...(kauf ? ["hersteller", "lieferant", "artikelnummer", "preis", "preis_je"] : [])];
    for (const k of keys) this.teil[k] = text(m[k]);
    this.teil.preis &&= this.teil.preis.replace(/[.,]/, KOMMA);
    this.teilAlt = { ...this.teil };
    new Setting(c).setName(ci ? tr("Baugruppe") : tr("Teil")).setHeading().setDesc(this.weitere > 1 ? tr("Gilt für alle {0} Einbaustellen. Menge und Lage änderst Du an der einzelnen Einbaustelle, sie steht aufgeklappt darunter.", this.weitere) : this.loNotiz ? tr("Gilt überall, wo das Teil vorkommt.") : "");
    const alle = (k: string) => [...new Set(this.app.vault.getMarkdownFiles().filter((x) => tags(this.app, x).includes(ci ? "plm-ci" : "plm-ds")).map((x) => text(fm(this.app, x)[k]).trim()).filter(Boolean))].sort();
    this.feld(c, this.teil, "status", tr("Status"), tr("Freier Text, zum Beispiel in Arbeit, aktuell oder veraltet"), alle("status"));
    if (!ci) werkstoffWahl(c, this.app, this.s, this.teil.material, (v) => (this.teil.material = v));
    if (!kauf) return;
    this.feld(c, this.teil, "hersteller", tr("Hersteller")); this.feld(c, this.teil, "lieferant", tr("Lieferant")); this.feld(c, this.teil, "artikelnummer", tr("Artikelnummer"));
    this.feld(c, this.teil, "preis", tr("Preis in €"), tr("z. B. 9,99"));
    const je: Record<string, string> = { "": tr("Stück"), m: tr("Meter") }; je[this.teil.preis_je] ??= this.teil.preis_je;
    new Setting(c).setName(tr("Preis gilt je")).addDropdown((d) => d.addOptions(je).setValue(this.teil.preis_je).onChange((v) => (this.teil.preis_je = v)));
  }

  async speichern() {
    const neu = (w: Record<string, string>, alt: Record<string, string>) => Object.keys(w).filter((k) => w[k].trim() !== alt[k].trim());
    const lo = neu(this.lo, this.loAlt), teil = neu(this.teil, this.teilAlt), felder = [...LAGE, ...DREH];
    const mitLage = felder.some((k) => this.lage[k]?.trim()), lageNeu = !!this.loNotiz && neu(this.lage, this.lageAlt).length > 0;
    const menge = Number((this.lo.menge ?? "1").trim().replace(",", "."));
    if (this.loNotiz && !(menge > 0 && isFinite(menge))) { new Notice(tr("Bitte eine Menge größer 0 eintragen.")); return; }
    if (lageNeu && felder.some((k) => this.lage[k].trim() && zahl(this.lage[k].trim()) === null)) { new Notice(tr("Die Einbaulage bitte nur mit Zahlen eintragen.")); return; }
    if (lageNeu && mitLage && (menge !== 1 || this.lo.einheit !== "Stück")) { new Notice(tr("Mit Einbaulage gilt ein LO für genau ein Stück. Bitte Menge 1 eintragen.")); return; }
    const preis = (this.teil.preis ?? "").trim();
    if (teil.includes("preis") && preis && !/^\d+([.,]\d+)?$/.test(preis)) { new Notice(tr("Den Preis bitte nur als Zahl eintragen, z. B. 9,99.")); return; }
    let wartet = false;
    if (this.loNotiz && (lo.length || lageNeu)) await this.app.fileManager.processFrontMatter(this.loNotiz, (m: Record<string, unknown>) => {
      for (const k of lo) if (k === "name" && !this.lo.name.trim()) delete m.name; else m[k] = k === "menge" ? menge : this.lo[k].trim();
      if (lo.includes("status")) delete m.status_vorher;  // von Hand gesetzt, der Abgleich soll es nicht zurückdrehen
      if (!lageNeu) return;
      const werte = felder.map((k) => zahl(this.lage[k].trim()) ?? 0);
      if (!this.objekt) { felder.forEach((k, i) => { if (mitLage) m[k] = werte[i]; else delete m[k]; }); return; }
      wartet = felder.some((k, i) => Math.abs((zahl(m[k]) ?? 0) - werte[i]) > 0.0005);  // zurück auf die gemessene Lage: nichts mehr zu tun
      WUNSCH.forEach((k, i) => { if (wartet) m[k] = werte[i]; else delete m[k]; });
    });
    if (this.teilNotiz && teil.length) await this.app.fileManager.processFrontMatter(this.teilNotiz, (m: Record<string, unknown>) => {
      for (const k of teil) m[k] = k === "preis" ? preis.replace(".", ",") : this.teil[k].trim();
      if (!teil.includes("material")) return;
      let dichten = this.config.dichten ?? {};
      try { dichten = json<Config>(fs.readFileSync(path.join(this.s.tools, "plm_config.json"), "utf-8")).dichten ?? {}; } catch { /* dann gilt der Stand vom Öffnen */ }  // ein neues Material kann eben erst dazugekommen sein
      gewicht(m, dichten);
    });
    this.close();
    if (!(lageNeu || lo.includes("name")) || !this.objekt || !this.teilNotiz) return;
    if (wartet) new Notice(tr("Die neue Lage wartet in Blender: Taste N, Reiter Blendwerk, „Übernehmen“."), 10000);
    starte(this.s, "plm_blender.py", ["--melden", text(fm(this.app, this.teilNotiz).teilenummer)], 30, () => { /* ohne offenes Blender liest es die Lage beim nächsten Öffnen */ });
  }
  onClose() { this.contentEl.empty(); }
}
