import { ItemView, Menu, Notice, TFile, WorkspaceLeaf, App } from "obsidian";
import { lagetext, loNotizen, WUNSCH, zahl as zahlOderNull } from "./lo";
import { BomSettings } from "./bom";
import { inBlenderOeffnen, PropertiesModal } from "./properties";
import { LinkModal } from "./link";
import { beiAuswahl, glied, melde } from "./selection";
import { Ausbau, RemoveModal } from "./remove";
import { PartPicker } from "./part-picker";
import { openAssembly } from "./assembly";
import { FolderModal, GithubModal, nurLokal, ordnerOeffnen, projekte, projektVon } from "./new-project";
import { tr, KOMMA, wert } from "./i18n";
import { fm, linkName, tags, text } from "./util";

export const TREE_VIEW = "plm-navigator-tree";

interface Lo { file: TFile; ci: TFile | null; ds: TFile | null; dsName: string; menge: number | null; einheit: string; revision: string; status: string; hinweis: string; nummer: string; lage: string; objekt: string; /** neue Lage wartet in Blender */ wartet: boolean }
interface Knoten { file: TFile | null; name: string; lo?: Lo; menge: number | null; einheit: string; kinder: Knoten[]; /** Einbaustellen, wenn dasselbe Teil mehrfach vorkommt */ stellen: Lo[] }
/** Zeile im Baum. wege: alle Einbaustellen, für die sie steht, siehe selection.ts */
interface Zeile { el: HTMLElement; wege: string[]; los: Lo[] }
interface Teil { nummer: string; name: string }

const zahl = (v: unknown) => { const n = parseFloat(text(v).replace(",", ".")); return isFinite(n) ? n : null; };
const fmt = (v: number | null) => (v === null ? "–" : String(+v.toFixed(3)).replace(".", KOMMA));

/** PLM-18: Strukturbaum einer Baugruppe aus den Verknüpfungen (LO), mit Tiefenbegrenzung. */
export class TreeView extends ItemView {
  ci: TFile | null = null; tiefe = 2; offen = true; los: Lo[] = []; /** Pfade aller Teile mit einem LO, auch einem entfallenen */ eingehaengt = new Set<string>();
  auswahl = new Set<string>(); zeilen: Zeile[] = []; anker = ""; /** von Hand auf- oder zugeklappt, überlebt das Neuzeichnen */ klapp = new Map<string, boolean>(); gezeigt = "";
  body!: HTMLElement; sel!: HTMLSelectElement;
  constructor(leaf: WorkspaceLeaf, private onBom?: (ci: TFile) => void, private onFreeze?: (ci: TFile) => void, private onCompare?: (ci: TFile) => void, private onNew?: (ci: TFile | null) => void, private onProject?: () => void, private onHelp?: () => void, private s?: BomSettings) { super(leaf); }
  getViewType() { return TREE_VIEW; }
  getDisplayText() { return tr("Strukturbaum"); }
  getIcon() { return "list-tree"; }

  fm(f: TFile) { return fm(this.app, f); }
  tags(f: TFile) { return tags(this.app, f); }
  resolve(name: string | null, from: TFile) { return name ? this.app.metadataCache.getFirstLinkpathDest(name, from.path) : null; }

  async onOpen() {
    const root = this.contentEl; root.empty(); root.addClass("plm-tree");
    const bar = root.createDiv("plm-nav-bar");
    bar.createSpan({ text: tr("Baugruppe") });
    this.sel = bar.createEl("select");
    this.sel.onchange = () => { const f = this.app.vault.getAbstractFileByPath(this.sel.value); this.ci = f instanceof TFile ? f : null; this.render(); };
    bar.createSpan({ text: tr("Tiefe") });
    const t = bar.createEl("input", { type: "number", attr: { min: "1", max: "20", value: String(this.tiefe), title: tr("Bis zu dieser Ebene aufgeklappt (Depth expand limit)") } });
    t.addClass("plm-nav-scale");
    t.onchange = () => { this.tiefe = Math.max(1, parseInt(t.value) || 1); this.klapp.clear(); this.render(); };
    bar.createDiv("plm-nav-umbruch");
    const knopf = (name: string, hinweis: string, tu: (e: MouseEvent) => void) => { const b = bar.createEl("button", { text: name, attr: { title: hinweis } }); b.onclick = tu; return b; };
    knopf(tr("Teil hinzufügen"), tr("Teil oder Unterbaugruppe dieser Baugruppe zuordnen (legt eine Verknüpfung an)"), () => { if (this.ci) new PartPicker(this.app, this.ci, this.s?.tools).open(); });
    knopf(tr("In Blender öffnen"), tr("Blender-Datei dieser Baugruppe öffnen"), () => { if (this.ci && this.s) inBlenderOeffnen(this.app, this.s, this.ci.basename, text(this.fm(this.ci).teilenummer)); });
    knopf(tr("3D-Ansicht"), tr("Ganze Baugruppe in 3D, Teile ein- und ausblenden"), () => { if (this.ci) void openAssembly(this.app, this.ci); });
    knopf(tr("Stückliste"), tr("Stückliste der Baugruppe erstellen (PDF, CSV)"), () => { if (this.ci && this.onBom) this.onBom(this.ci); });
    knopf(tr("Mehr") + " ▾", tr("Anlegen, Stände, Projektordner, Anzeige, Handbuch"), (e) => this.mehr(e));
    this.body = root.createDiv("plm-tree-body"); this.body.tabIndex = 0;
    this.body.onkeydown = (e) => {
      if (e.key === "Delete" && this.auswahl.size) { e.preventDefault(); this.entfernen(); }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "c" && this.auswahl.size && !window.getSelection()?.toString()) { e.preventDefault(); this.kopiere(this.gewaehlteTeile()); }
      if (e.key === "Escape" && this.auswahl.size) { e.preventDefault(); this.setzeAuswahl([]); }
    };
    this.register(beiAuswahl((ci, wege, von) => { if (von !== "baum" && ci === this.ci?.path) this.zeigeAuswahl(wege); }));
    this.registerEvent(this.app.metadataCache.on("resolved", () => this.render()));
    this.registerEvent(this.app.metadataCache.on("changed", () => this.render()));
    this.fromActive();
  }

  fromActive() {
    const f = this.app.workspace.getActiveFile();
    if (f && this.tags(f).includes("plm-ci")) this.ci = f;
    this.render();
  }

  load() {
    this.los = []; this.eingehaengt.clear();
    for (const f of loNotizen(this.app)) {  // dieselben wie die Skripte, sonst zeigt der Baum mehr als Stückliste und 3D-Ansicht
      const m = this.fm(f), dsName = linkName(m.ds), ds = this.resolve(dsName, f);
      if (ds) this.eingehaengt.add(ds.path);
      if (text(m.status).trim().toLowerCase() === "entfallen") continue;  // Kopie in Blender gelöscht
      this.los.push({ file: f, ci: this.resolve(linkName(m.ci), f), ds, dsName: dsName ?? "?",
        menge: zahl(m.menge), einheit: (text(m.einheit) || "Stück"), revision: text(m.revision), status: text(m.status), hinweis: text(m.hinweis), nummer: text(m.lo_nummer), lage: lagetext(m), objekt: text(m.objekt), wartet: WUNSCH.some((k) => zahlOderNull(m[k]) !== null) });
    }
    this.los.sort((a, b) => a.nummer.localeCompare(b.nummer));
  }

  build(file: TFile | null, name: string, menge: number | null, einheit: string, pfad: Set<string>, lo?: Lo): Knoten {
    const n: Knoten = { file, name, lo, menge, einheit, kinder: [], stellen: lo ? [lo] : [] };
    if (!file || pfad.has(file.path)) return n;
    const gruppen = new Map<string, Knoten>();
    for (const c of this.los.filter((l) => l.ci?.path === file.path)) {
      const isOpen = c.status.trim().toLowerCase() === "offen";
      if (isOpen && !this.offen) continue;
      const ges = menge === null || c.menge === null ? null : menge * c.menge;
      // Wie in der Stückliste: gleiche Teile sind eine Zeile, die Einbaustellen hängen darunter
      const key = [c.ds?.path ?? c.dsName, c.revision, c.status.trim().toLowerCase()].join("|"), da = c.einheit === "Stück" ? gruppen.get(key) : undefined;
      if (da) { da.stellen.push(c); da.menge = da.menge === null || ges === null ? null : da.menge + ges; continue; }
      const k: Knoten = { file: c.ds, name: c.ds?.basename ?? c.dsName, lo: c, menge: ges, einheit: c.einheit, kinder: [], stellen: [c] };
      n.kinder.push(k); if (c.einheit === "Stück") gruppen.set(key, k);
    }
    // Unterbaugruppen erst jetzt auflösen, wenn die Gesamtmenge feststeht
    n.kinder = n.kinder.map((k) => ({ ...this.build(k.file, k.name, k.menge, k.einheit, new Set([...pfad, file.path]), k.lo), stellen: k.stellen }));
    n.kinder.sort((a, b) => String(this.num(a)).localeCompare(String(this.num(b))) || a.name.localeCompare(b.name));
    return n;
  }
  num(n: Knoten) { return n.file ? (text(this.fm(n.file).teilenummer) || "~") : "~"; }

  statusCls(s: string) {
    s = s.toLowerCase();
    if (/offen|fehlt|unklar/.test(s)) return "st-offen";
    if (/veraltet|verworfen|ersetzt|archiv/.test(s)) return "st-alt";
    if (/aktiv|aktuell|freigegeben|gekauft|fertig/.test(s)) return "st-ok";
    return "st-sonst";
  }

  render() {
    if (!this.body) return;
    this.load();
    const cis = this.app.vault.getMarkdownFiles().filter((f) => this.tags(f).includes("plm-ci") && !/(^|\/)templates\//.test(f.path)).sort((a, b) => a.basename.localeCompare(b.basename));
    this.sel.empty();
    for (const f of cis) this.sel.createEl("option", { value: f.path, text: `${f.basename} (${text(this.fm(f).teilenummer) || "–"})` });
    if (!this.ci && cis.length) this.ci = cis[0];
    if (this.ci) this.sel.value = this.ci.path;
    const oben = this.body.scrollTop; this.body.empty(); this.zeilen = [];
    if (this.gezeigt !== (this.ci?.path ?? "")) { this.gezeigt = this.ci?.path ?? ""; this.auswahl.clear(); this.klapp.clear(); this.anker = ""; }
    if (!this.ci) { this.body.setText(tr("Keine Baugruppe (Tag plm-ci) gefunden.")); return; }
    const m = this.fm(this.ci);
    const tree = this.build(this.ci, this.ci.basename, 1, "Stück", new Set());
    const ul = this.body.createEl("ul", { cls: "plm-tree-list" });
    this.node(ul, tree, 0, "", [""]);
    this.loseTeile(this.ci);
    this.body.createDiv({ cls: "plm-tree-foot", text: tr("{0} {1} · Mengen je Zweig mit der übergeordneten Menge multipliziert · Klick wählt aus, mit Strg oder Umschalt mehrere. Doppelklick öffnet die Notiz. Rechtsklick: in Blender öffnen, Eigenschaften, kopieren, entfernen.", m.teilenummer ?? "", m.revision ?? "") });
    this.markiere(); this.body.scrollTop = oben;
  }

  /** PLM-45: Teile des Projekts, die noch in keiner Baugruppe hängen */
  loseTeile(ci: TFile) {
    const kz = text(this.fm(ci).teilenummer).split("-")[0]; if (!kz) return;
    const lose = this.app.vault.getMarkdownFiles().filter((f) => this.tags(f).includes("plm-ds") && text(this.fm(f).teilenummer).startsWith(kz + "-") && !this.eingehaengt.has(f.path)
      && !/(^|\/)(Baselines|Stücklisten|templates)\//.test(f.path) && this.statusCls(text(this.fm(f).status)) !== "st-alt")
      .sort((a, b) => text(this.fm(a).teilenummer).localeCompare(text(this.fm(b).teilenummer)));
    if (!lose.length) return;
    const d = this.body.createDiv("plm-tree-lose");
    d.createDiv({ cls: "plm-tree-lose-titel", text: tr("Noch in keiner Baugruppe:") });
    for (const f of lose) {
      const row = d.createDiv("plm-tree-row");
      row.createSpan({ cls: "plm-tree-num", text: text(this.fm(f).teilenummer) });
      const a = row.createEl("a", { cls: "plm-tree-name", text: f.basename }); a.onclick = (e) => this.app.workspace.getLeaf(e.ctrlKey || e.metaKey ? "tab" : false).openFile(f);
      row.createEl("button", { text: tr("Einhängen"), attr: { title: tr("In {0} einhängen", ci.basename) } }).onclick = () => new LinkModal(this.app, ci, f).open();
      row.oncontextmenu = (e) => this.menue(e, f, f.basename, undefined, 0);
    }
  }

  /** Klick wählt aus, Strg nimmt dazu oder weg, Umschalt wählt bis hierher, Doppelklick öffnet die Notiz */
  waehlbar(z: Zeile, notiz: TFile | null) {
    this.zeilen.push(z); z.el.addClass("plm-tree-wahl");
    z.el.onmousedown = (e) => { if (e.shiftKey) e.preventDefault(); };  // sonst markiert der Browser Text
    z.el.onclick = (e) => {
      this.body.focus({ preventScroll: true });
      if (e.shiftKey && this.anker) {
        const sicht = this.zeilen.filter((x) => x.el.isShown()).sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
        const a = sicht.findIndex((x) => x.wege[0] === this.anker), b = sicht.indexOf(z);
        if (a >= 0) { this.setzeAuswahl([...(e.ctrlKey || e.metaKey ? this.auswahl : []), ...sicht.slice(Math.min(a, b), Math.max(a, b) + 1).flatMap((x) => x.wege)]); return; }
      }
      this.anker = z.wege[0];
      if (!e.ctrlKey && !e.metaKey) { this.setzeAuswahl(z.wege); return; }
      const an = z.wege.every((w) => this.auswahl.has(w)), neu = new Set(this.auswahl);
      for (const w of z.wege) if (an) neu.delete(w); else neu.add(w);
      this.setzeAuswahl([...neu]);
    };
    if (notiz) z.el.ondblclick = () => void this.app.workspace.getLeaf("tab").openFile(notiz);
  }

  setzeAuswahl(wege: string[]) {
    this.auswahl = new Set(wege.filter(Boolean)); this.markiere();
    if (this.ci) melde(this.ci.path, [...this.auswahl], "baum");
  }

  markiere() {
    const da = new Set(this.zeilen.flatMap((z) => z.wege)); for (const w of this.auswahl) if (!da.has(w)) this.auswahl.delete(w);  // inzwischen ausgebaut
    for (const z of this.zeilen) z.el.toggleClass("is-selected", z.wege.some((w) => this.auswahl.has(w)));
  }

  /** Auswahl aus der 3D-Ansicht: Zweige bis dorthin aufklappen und hinblättern */
  zeigeAuswahl(wege: string[]) {
    for (const w of wege) for (let i = w.indexOf("/"); i > 0; i = w.indexOf("/", i + 1)) this.klapp.set(w.slice(0, i), true);
    this.auswahl = new Set(wege); this.anker = wege[0] ?? ""; this.render();
    this.zeilen.filter((z) => z.el.hasClass("is-selected") && z.el.isShown()).pop()?.el.scrollIntoView({ block: "nearest" });
  }

  /** Einbaustellen der Auswahl, jede nur einmal */
  gewaehlte(): Lo[] {
    const aus = new Map<string, Lo>();
    for (const z of this.zeilen) z.wege.forEach((w) => { if (this.auswahl.has(w)) for (const l of z.los) if (w.endsWith(glied(l.nummer, l.dsName))) aus.set(l.file.path, l); });
    return [...aus.values()];
  }

  teil(f: TFile | null, name: string): Teil { return { nummer: f ? text(this.fm(f).teilenummer) : "", name }; }

  /** PLM-50: Teile der Auswahl in der Reihenfolge des Baums, mehrfach verbaute nur einmal */
  gewaehlteTeile(): Teil[] {
    const aus = new Map<string, Teil>();
    const sicht = this.zeilen.filter((z) => z.los.length && z.wege.some((w) => this.auswahl.has(w))).sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    for (const z of sicht) { const l = z.los[0], k = l.ds?.path ?? l.dsName; if (!aus.has(k)) aus.set(k, this.teil(l.ds, l.ds?.basename ?? l.dsName)); }
    return [...aus.values()];
  }

  /** Ein Teil je Zeile. Beides ist mit Tabulator getrennt, das gibt in Excel zwei Spalten. */
  kopiere(teile: Teil[], was?: keyof Teil) {
    const zeilen = teile.map((t) => (was ? t[was] : [t.nummer, t.name].filter(Boolean).join("\t"))).filter(Boolean); if (!zeilen.length) return;
    navigator.clipboard.writeText(zeilen.join("\n")).then(() => new Notice(zeilen.length > 1 ? tr("{0} Zeilen kopiert", zeilen.length) : tr("Kopiert: {0}", zeilen[0].replace("\t", " "))), () => new Notice(tr("Kopieren hat nicht geklappt.")));
  }

  kopierMenue(menu: Menu, teile: Teil[]) {
    const punkt = (name: string, was?: keyof Teil) => menu.addItem((i) => i.setTitle(name).setIcon("copy").onClick(() => this.kopiere(teile, was)));
    if (teile.some((t) => t.nummer)) { punkt(tr("Teilenummer kopieren"), "nummer"); punkt(tr("Benennung kopieren"), "name"); punkt(tr("Teilenummer und Benennung kopieren")); }
    else punkt(tr("Benennung kopieren"), "name");
  }

  entfernen() {
    const los: Ausbau[] = this.gewaehlte().map((l) => ({ file: l.file, teil: l.ds?.basename ?? l.dsName, nummer: l.nummer, baugruppe: l.ci?.basename ?? "?" }));
    if (los.length) new RemoveModal(this.app, los, () => this.setzeAuswahl([])).open();
  }

  node(parent: HTMLElement, n: Knoten, ebene: number, pos: string, wege: string[]) {
    const li = parent.createEl("li");
    const row = li.createDiv("plm-tree-row");
    const hatKinder = n.kinder.length > 0;
    const auto = ebene < this.tiefe; let auf = wege.map((w) => this.klapp.get(w)).find((x) => x !== undefined) ?? auto;
    this.waehlbar({ el: row, wege, los: n.stellen }, n.file);
    const tog = row.createSpan({ cls: "plm-tree-tog", text: hatKinder ? (auf ? "▾" : "›››") : "" });
    if (pos) row.createSpan({ cls: "plm-tree-pos", text: pos });
    if (ebene > 0) row.createSpan({ cls: "plm-tree-qty", text: `${fmt(n.menge)} ${wert(n.einheit)}` });
    const fm = n.file ? this.fm(n.file) : {};
    row.createSpan({ cls: "plm-tree-num", text: text(fm.teilenummer) });
    const a = row.createEl("a", { cls: "plm-tree-name", text: n.name });
    if (!n.file) a.addClass("is-unresolved");
    row.oncontextmenu = (e) => this.kontext(wege, e, n.file, n.name, n.stellen.length === 1 ? n.stellen[0] : undefined, n.stellen.length);
    const status = n.lo?.status || text(fm.status);
    if (status) row.createSpan({ cls: "plm-tree-status " + this.statusCls(status), text: wert(status) });
    if (n.lo?.revision || fm.revision) row.createSpan({ cls: "plm-tree-rev", text: n.lo?.revision || String(fm.revision) });
    const tip = [n.stellen.length === 1 && n.lo ? [n.lo.nummer, n.lo.lage && tr("Lage {0}", n.lo.lage)].filter(Boolean).join(" · ") : "", n.lo?.hinweis ?? ""].filter(Boolean).join("\n");
    if (tip) row.setAttr("title", tip);
    if (n.stellen.some((l) => l.wartet)) this.wartet(row);
    if (n.stellen.length > 1) this.stellen(li, row, n.stellen, wege);
    if (n.lo?.status.trim().toLowerCase() === "offen") row.addClass("is-offen");
    if (!hatKinder) return;
    const ul = li.createEl("ul", { cls: "plm-tree-list" });
    const zeige = () => { ul.toggle(auf); tog.setText(auf ? "▾" : "›››"); };
    let gebaut = false;
    const fuelle = () => { if (gebaut) return; gebaut = true; n.kinder.forEach((k, i) => this.node(ul, k, ebene + 1, (pos ? pos + "." : "") + (i + 1), wege.flatMap((w) => k.stellen.map((l) => (w ? w + "/" : "") + glied(l.nummer, l.dsName))))); };
    if (auf) fuelle();
    zeige();
    tog.onclick = (e) => { e.stopPropagation(); auf = !auf; for (const w of wege) this.klapp.set(w, auf); if (auf) { fuelle(); this.markiere(); } zeige(); };
    tog.ondblclick = (e) => e.stopPropagation();
  }

  wartet(row: HTMLElement) { row.createSpan({ cls: "plm-tree-status st-offen", text: tr("neue Lage"), attr: { title: tr("Wartet in Blender auf „Übernehmen“ (Taste N, Reiter Blendwerk)") } }); }

  /** Alles, was man seltener braucht. Neue Funktionen kommen hierher oder in den Rechtsklick, nicht in die Leiste. */
  mehr(e: MouseEvent) {
    const menu = new Menu().setUseNativeMenu(false), punkt = (name: string, bild: string, tu: () => void, an?: boolean) => menu.addItem((i) => { i.setTitle(name).setIcon(bild).onClick(tu); if (an !== undefined) i.setChecked(an); });
    punkt(tr("Neues Teil"), "plus", () => this.onNew?.(this.ci));
    punkt(tr("Neues Projekt"), "folder-plus", () => this.onProject?.());
    menu.addSeparator();
    punkt(tr("Stand einfrieren"), "snowflake", () => { if (this.ci) this.onFreeze?.(this.ci); });
    punkt(tr("Stände vergleichen"), "git-compare", () => { if (this.ci) this.onCompare?.(this.ci); });
    menu.addSeparator();
    punkt(tr("Projektordner") + " …", "folder-open", () => window.setTimeout(() => this.ordnerMenue(e), 50));  // erst muss dieses Menü zu sein
    menu.addSeparator();
    punkt(tr("Baugruppe der offenen Notiz zeigen"), "locate", () => this.fromActive());
    punkt(tr("Offene Zuordnungen zeigen"), "circle-help", () => { this.offen = !this.offen; this.render(); }, this.offen);
    menu.addSeparator();
    punkt(tr("Handbuch"), "book-open", () => this.onHelp?.());
    menu.showAtMouseEvent(e);
  }

  /** PLM-40: alle Projekte, das der gewählten Baugruppe zuerst */
  ordnerMenue(e: MouseEvent) {
    const alle = this.s ? projekte(this.s.tools) : [], hier = this.ci && this.s ? projektVon(this.s.tools, text(this.fm(this.ci).teilenummer))?.kuerzel : "", menu = new Menu().setUseNativeMenu(false);
    for (const p of alle.sort((a, b) => Number(b.kuerzel === hier) - Number(a.kuerzel === hier) || a.name.localeCompare(b.name)))
      menu.addItem((i) => i.setTitle(`${p.name} (${p.kuerzel})`).setIcon("folder-open").onClick(() => ordnerOeffnen(p)));
    if (alle.length) menu.addSeparator().addItem((i) => i.setTitle(tr("Projektordner ändern")).setIcon("folder-input").onClick(() => new FolderModal(this.app, this.s!, hier || "").open()));
    if (!alle.length) menu.addItem((i) => i.setTitle(tr("Noch kein Projekt angelegt")).setDisabled(true));
    menu.showAtMouseEvent(e);
  }

  /** Rechtsklick auf eine Zeile außerhalb der Auswahl wählt sie, sonst gilt das Menü für die ganze Auswahl */
  kontext(wege: string[], e: MouseEvent, f: TFile | null, name: string, lo: Lo | undefined, anzahl: number) {
    if (!wege.some((w) => this.auswahl.has(w))) this.setzeAuswahl(wege);
    const teile = this.zeilen.filter((z) => z.los.length && z.wege.some((w) => this.auswahl.has(w)) && !z.el.hasClass("plm-tree-stelle")).length;
    if (teile > 1) {
      e.preventDefault();
      const menu = new Menu(); this.kopierMenue(menu, this.gewaehlteTeile());
      menu.addSeparator().addItem((i) => i.setTitle(tr("{0} Einbaustellen entfernen", this.gewaehlte().length)).setIcon("trash-2").onClick(() => this.entfernen())).showAtMouseEvent(e);
    } else this.menue(e, f, name, lo, anzahl, true);
  }

  /** PLM-33/34/40: Rechtsklick auf ein Teil, eine Baugruppe oder eine Einbaustelle */
  menue(e: MouseEvent, f: TFile | null, name: string, lo: Lo | undefined, anzahl: number, ausbau = false) {
    const s = this.s, m = f ? this.fm(f) : {}, nr = text(m.teilenummer), menu = new Menu(); if (!s) return;
    e.preventDefault();
    const ci = !!f && this.tags(f).includes("plm-ci"), projekt = nr ? projektVon(s.tools, nr) : undefined;
    if (nr && (ci || text(m.blender))) menu.addItem((i) => i.setTitle(tr("„{0}“ in Blender öffnen", name)).setIcon("box").onClick(() => inBlenderOeffnen(this.app, s, name, nr, ci ? "" : lo?.objekt ?? "")));
    if (projekt) menu.addItem((i) => i.setTitle(tr("Projektordner öffnen ({0})", projekt.name)).setIcon("folder-open").onClick(() => ordnerOeffnen(projekt)));
    if (projekt && nurLokal(projekt)) menu.addItem((i) => i.setTitle(tr("Auch zu GitHub sichern ({0})", projekt.name)).setIcon("upload-cloud").onClick(() => new GithubModal(this.app, s, projekt).open()));
    if (f || lo) menu.addItem((i) => i.setTitle(tr("Eigenschaften ändern")).setIcon("pencil").onClick(() => new PropertiesModal(this.app, s, f, lo?.file ?? null, anzahl).open()));
    if (f) menu.addItem((i) => i.setTitle(tr("Notiz öffnen")).setIcon("file-text").onClick(() => void this.app.workspace.getLeaf("tab").openFile(f)));
    if (lo) menu.addItem((i) => i.setTitle(tr("Notiz der Einbaustelle öffnen")).setIcon("link").onClick(() => void this.app.workspace.getLeaf("tab").openFile(lo.file)));
    menu.addSeparator(); this.kopierMenue(menu, [this.teil(f, name)]);
    const weg = ausbau ? this.gewaehlte() : [];
    if (weg.length) menu.addSeparator().addItem((i) => i.setTitle(weg.length > 1 ? tr("{0} Einbaustellen entfernen", weg.length) : tr("Aus {0} entfernen", weg[0].ci?.basename ?? "")).setIcon("trash-2").onClick(() => this.entfernen()));
    menu.showAtMouseEvent(e);
  }

  /** PLM-31: Liste der Einbaustellen (LO mit Lage), zugeklappt hinter „4 Einbaustellen“ */
  stellen(li: HTMLElement, row: HTMLElement, los: Lo[], alle: string[]) {
    const knopf = row.createEl("a", { cls: "plm-tree-status st-sonst", text: tr("{0} Einbaustellen", los.length) + " ›" });
    const ul = li.createEl("ul", { cls: "plm-tree-list" }), merker = "stellen:" + alle[0];
    for (const l of los) {
      const z = ul.createEl("li").createDiv("plm-tree-row plm-tree-stelle"), wege = alle.filter((w) => w.endsWith(glied(l.nummer, l.dsName)));
      this.waehlbar({ el: z, wege, los: [l] }, l.file);
      z.createSpan({ cls: "plm-tree-tog" }); z.createSpan({ cls: "plm-tree-num", text: l.nummer || "LO" });
      z.createEl("a", { cls: "plm-tree-name", text: l.lage ? tr("Lage {0}", l.lage) : tr("ohne Lage") });
      if (l.hinweis) z.setAttr("title", l.hinweis);
      if (l.wartet) this.wartet(z);
      z.oncontextmenu = (e) => this.kontext(wege, e, l.ds, l.ds?.basename ?? l.dsName, l, 1);
    }
    // eine einzelne Einbaustelle ist gewählt: Liste zeigen, sonst sieht man nicht, welche
    const teilweise = alle.some((w) => this.auswahl.has(w)) && !alle.every((w) => this.auswahl.has(w));
    let auf = teilweise || (this.klapp.get(merker) ?? false);
    const zeige = () => { ul.toggle(auf); knopf.setText(tr("{0} Einbaustellen", los.length) + (auf ? " ▾" : " ›")); }; zeige();
    knopf.onclick = (e) => { e.stopPropagation(); auf = !auf; this.klapp.set(merker, auf); zeige(); }; knopf.ondblclick = (e) => e.stopPropagation();
  }
}

export async function openTree(app: App) {
  let leaf = app.workspace.getLeavesOfType(TREE_VIEW)[0];
  if (!leaf) { leaf = app.workspace.getRightLeaf(false) ?? app.workspace.getLeaf("tab"); await leaf.setViewState({ type: TREE_VIEW, active: true }); }
  void app.workspace.revealLeaf(leaf);
  (leaf.view as TreeView).fromActive();
}
