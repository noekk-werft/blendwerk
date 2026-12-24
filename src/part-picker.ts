import { App, Modal, prepareFuzzySearch, TFile } from "obsidian";
import { tr, wert } from "./i18n";
import { LinkModal } from "./link";
import { loNotizen } from "./lo";
import { projekte, versteckt } from "./new-project";
import { fm, linkName, tags, text } from "./util";

interface Zeile { key: string; el: HTMLElement; /** Klick oder Eingabetaste */ wahl?: () => void; /** nur bei Zeilen zum Aufklappen */ offen?: boolean }

/** Auswahl bei „Teil hinzufügen“: Projekte, darin Baugruppen mit ihren Teilen zum Aufklappen. Beim Suchen eine flache Liste. */
export class PartPicker extends Modal {
  private teile: TFile[] = []; private kinder = new Map<string, TFile[]>(); private eltern = new Map<string, TFile[]>(); private ausgebaut = new Set<string>();
  private darueber = new Set<string>(); private auf = new Set<string>(); private zeilen: Zeile[] = []; private aktiv = "";
  private suche!: HTMLInputElement; private liste!: HTMLElement;
  constructor(app: App, private ci: TFile, private tools?: string) { super(app); }

  private nr(f: TFile) { return text(fm(this.app, f).teilenummer); }
  private kuerzel(f: TFile) { return this.nr(f).split("-")[0]; }
  private istCi(f: TFile) { return tags(this.app, f).includes("plm-ci"); }
  /** Baugruppen zuerst, dann nach Teilenummer */
  private ordne = (a: TFile, b: TFile) => Number(this.istCi(b)) - Number(this.istCi(a)) || (this.nr(a) || "~").localeCompare(this.nr(b) || "~") || a.basename.localeCompare(b.basename);

  private lade() {
    const weg = versteckt(this.tools); weg.delete(this.kuerzel(this.ci));
    this.teile = this.app.vault.getMarkdownFiles().filter((f) => !/(^|\/)(Baselines|Stücklisten|templates)\//.test(f.path) && tags(this.app, f).some((t) => t === "plm-ds" || t === "plm-ci") && !weg.has(this.kuerzel(f))).sort(this.ordne);
    const ziel = (v: unknown, von: TFile) => { const n = linkName(v); return n ? this.app.metadataCache.getFirstLinkpathDest(n, von.path) : null; };
    const dazu = (m: Map<string, TFile[]>, k: TFile, f: TFile) => { const l = m.get(k.path) ?? []; if (!l.includes(f)) l.push(f); m.set(k.path, l); };
    for (const lo of loNotizen(this.app)) {
      const m = fm(this.app, lo), ci = ziel(m.ci, lo), ds = ziel(m.ds, lo); if (!ci || !ds) continue;
      if (text(m.status).trim().toLowerCase() === "entfallen") { this.ausgebaut.add(ds.path); continue; }
      dazu(this.kinder, ci, ds); dazu(this.eltern, ds, ci);
    }
    for (const l of this.kinder.values()) l.sort(this.ordne);
    const hoch = (f: TFile) => { for (const e of this.eltern.get(f.path) ?? []) if (!this.darueber.has(e.path)) { this.darueber.add(e.path); hoch(e); } };
    hoch(this.ci);
  }

  onOpen() {
    this.lade(); this.modalEl.addClass("plm-wahl"); this.titleEl.setText(tr("Was kommt in {0}?", this.ci.basename));
    this.suche = this.contentEl.createEl("input", { type: "search", cls: "plm-wahl-suche", attr: { placeholder: tr("Name oder Teilenummer suchen") } });
    this.suche.oninput = () => { this.aktiv = ""; this.zeichne(); };
    this.liste = this.contentEl.createDiv("plm-wahl-liste");
    this.contentEl.createDiv({ cls: "plm-tree-foot", text: tr("Klick auf den Namen hängt das Teil ein, der Pfeil davor klappt eine Baugruppe auf.") + (versteckt(this.tools).size ? " " + tr("Archivierte Projekte fehlen hier, im Strukturbaum lassen sie sich unter „Mehr“ zeigen.") : "") });
    for (const f of this.teile) this.auf.add(this.kuerzel(f));  // Projekte offen, Baugruppen zu
    const taste = (k: string, tu: (z: Zeile | undefined, i: number) => void, nurOhneSuche = false) => this.scope.register([], k, () => {
      if (nurOhneSuche && this.suche.value) return;
      const i = this.zeilen.findIndex((z) => z.key === this.aktiv); tu(this.zeilen[i], i); return false;
    });
    taste("ArrowDown", (_, i) => this.markiere(Math.min(i + 1, this.zeilen.length - 1)));
    taste("ArrowUp", (_, i) => this.markiere(Math.max(i - 1, 0)));
    taste("ArrowRight", (z) => { if (z?.offen === false) this.klappe(z.key); }, true);
    taste("ArrowLeft", (z) => { if (z?.offen) this.klappe(z.key); }, true);
    taste("Enter", (z) => z?.wahl?.());
    this.zeichne(); this.suche.focus();
  }

  private klappe(key: string) { if (!this.auf.delete(key)) this.auf.add(key); this.aktiv = key; this.zeichne(); }
  private markiere(i: number) {
    const z = this.zeilen[i]; if (!z) return;
    this.aktiv = z.key; this.zeilen.forEach((x) => x.el.toggleClass("is-aktiv", x === z)); z.el.scrollIntoView({ block: "nearest" });
  }

  private zeichne() {
    const q = this.suche.value.trim(), oben = this.liste.scrollTop; this.liste.empty(); this.zeilen = [];
    if (q) this.treffer(q); else this.baum();
    if (!this.zeilen.length) this.liste.createDiv({ cls: "plm-tree-foot", text: tr("Nichts gefunden.") });
    if (q) this.markiere(0); else { this.liste.scrollTop = oben; this.markiere(this.zeilen.findIndex((z) => z.key === this.aktiv)); }
  }

  private treffer(q: string) {
    const passt = prepareFuzzySearch(q);
    this.teile.map((f) => ({ f, t: passt(`${this.nr(f)} ${f.basename}`) })).filter((x) => x.t).sort((a, b) => b.t!.score - a.t!.score || this.ordne(a.f, b.f))
      .forEach(({ f }) => this.teil(f, 0, f.path, new Set(), true));
  }

  private baum() {
    const namen = new Map((this.tools ? projekte(this.tools) : []).map((p) => [p.kuerzel, p.name])), hier = this.kuerzel(this.ci), name = (k: string) => namen.get(k) ?? k;
    const alle = [...new Set(this.teile.map((f) => this.kuerzel(f)))].sort((a, b) => Number(!a) - Number(!b) || Number(b === hier) - Number(a === hier) || name(a).localeCompare(name(b)));
    for (const kz of alle) {
      const offen = this.auf.has(kz), el = this.reihe(0, offen, () => this.klappe(kz));
      el.addClass("plm-wahl-projekt"); el.createSpan({ cls: "plm-tree-name", text: kz ? name(kz) : tr("Ohne Teilenummer") }); if (kz && name(kz) !== kz) el.createSpan({ cls: "plm-tree-rev", text: kz });
      el.onclick = () => this.klappe(kz); this.zeilen.push({ key: kz, el, offen, wahl: () => this.klappe(kz) });
      if (!offen) continue;
      // Oben die Baugruppen, die in keiner anderen des Projekts stecken, danach alles, was darin nicht vorkommt
      const eigen = this.teile.filter((f) => this.kuerzel(f) === kz), da = new Set<string>();
      const sammle = (f: TFile) => { if (da.has(f.path)) return; da.add(f.path); (this.kinder.get(f.path) ?? []).forEach(sammle); };
      const spitzen = eigen.filter((f) => this.istCi(f) && !(this.eltern.get(f.path) ?? []).some((e) => this.kuerzel(e) === kz)); spitzen.forEach(sammle);
      for (const f of [...spitzen, ...eigen.filter((f) => !da.has(f.path))]) this.teil(f, 1, `${kz}/${f.path}`, new Set());
    }
  }

  private reihe(ebene: number, offen: boolean | undefined, klappe: () => void) {
    const el = this.liste.createDiv("plm-tree-row plm-wahl-zeile"); el.setCssProps({ "--ebene": String(ebene) });
    const tog = el.createSpan({ cls: "plm-tree-tog", text: offen === undefined ? "" : offen ? "▾" : "▸" });
    if (offen !== undefined) tog.onclick = (e) => { e.stopPropagation(); klappe(); };
    return el;
  }

  private teil(f: TFile, ebene: number, key: string, pfad: Set<string>, flach = false) {
    const kinder = flach || pfad.has(f.path) ? [] : this.kinder.get(f.path) ?? [], offen = kinder.length ? this.auf.has(key) : undefined;
    const el = this.reihe(ebene, offen, () => this.klappe(key)), ci = this.istCi(f), eltern = this.eltern.get(f.path) ?? [];
    el.createSpan({ cls: "plm-tree-num", text: this.nr(f) || "–" }); el.createSpan({ cls: "plm-tree-name", text: f.basename });
    const marke = (t: string, cls = "st-sonst") => el.createSpan({ cls: "plm-tree-status " + cls, text: t }), status = text(fm(this.app, f).status);
    if (ci) marke(tr("Baugruppe"));
    if (/entfallen|veraltet|verworfen|ersetzt|archiv/i.test(status)) marke(wert(status), "st-alt");
    const gesperrt = f === this.ci || this.darueber.has(f.path);
    if (f === this.ci) marke(tr("diese hier")); else if (gesperrt) marke(tr("enthält {0}", this.ci.basename));
    else if (eltern.includes(this.ci)) marke(tr("schon eingebaut"), "st-ok");
    else if (!eltern.length && this.ausgebaut.has(f.path)) marke(tr("ausgebaut"), "st-alt");
    else if (!eltern.length && !ci) marke(tr("noch nicht eingebaut"), "st-offen");
    if (flach && eltern.length) el.createSpan({ cls: "plm-tree-rev", text: tr("in {0}", eltern.map((e) => e.basename).join(", ")) });
    const wahl = gesperrt ? undefined : () => { this.close(); new LinkModal(this.app, this.ci, f).open(); };
    if (wahl) el.onclick = wahl; else el.addClass("is-gesperrt");
    this.zeilen.push({ key, el, offen, wahl });
    if (offen) for (const k of kinder) this.teil(k, ebene + 1, `${key}/${k.path}`, new Set([...pfad, f.path]));
  }

  onClose() { this.contentEl.empty(); }
}
