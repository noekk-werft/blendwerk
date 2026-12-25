import { debounce, ItemView, Menu, Notice, setIcon, TFile, WorkspaceLeaf, App } from "obsidian";
import { lagetext, loNotizen, stellenname, WUNSCH, zahl as zahlOderNull } from "./lo";
import { BomSettings } from "./bom";
import { dateiOeffnen, inBlenderOeffnen, PropertiesModal } from "./properties";
import { RevisionModal } from "./revision";
import { LinkModal } from "./link";
import { beiAuswahl, beiSicht, glied, liegtIn, melde, sicht3d, Teil3d } from "./selection";
import { Ausbau, RemoveModal } from "./remove";
import { PartPicker } from "./part-picker";
import { ASSY_VIEW, assemblyView } from "./assembly";
import { ArchiveModal } from "./archive";
import { MoveModal } from "./move";
import { archivAnzeige, archivierte, FolderModal, GithubModal, nurLokal, ordnerOeffnen, projekte, projektTitel, projektVon, versteckt } from "./new-project";
import { tr, KOMMA, wert } from "./i18n";
import { fm, linkName, tags, text } from "./util";

export const TREE_VIEW = "plm-navigator-tree";

interface Lo { file: TFile; ci: TFile | null; ds: TFile | null; dsName: string; menge: number | null; einheit: string; revision: string; status: string; hinweis: string; nummer: string; lage: string; objekt: string; /** selbst vergebener Name der Einbaustelle */ eigen: string; /** der, sonst der Objektname */ name: string; /** neue Lage wartet in Blender */ wartet: boolean }
interface Knoten { file: TFile | null; name: string; lo?: Lo; menge: number | null; einheit: string; kinder: Knoten[]; /** Einbaustellen, wenn dasselbe Teil mehrfach vorkommt */ stellen: Lo[] }
/** Zeile im Baum. wege: alle Einbaustellen, für die sie steht, siehe selection.ts */
interface Zeile { el: HTMLElement; wege: string[]; los: Lo[]; haken?: HTMLInputElement; teile?: Teil3d[] }
interface Teil { nummer: string; name: string }

const zahl = (v: unknown) => { const n = parseFloat(text(v).replace(",", ".")); return isFinite(n) ? n : null; };
const fmt = (v: number | null) => (v === null ? "–" : String(+v.toFixed(3)).replace(".", KOMMA));

/** Einstellungen gleich auf der Seite von Blendwerk. Dafür hat Obsidian keine öffentliche Schnittstelle, deshalb mit Netz. */
function einstellungen(app: App) {
  const e = (app as unknown as { setting?: { open?: () => void; openTabById?: (id: string) => unknown } }).setting;
  if (!e?.open || !e.openTabById) { new Notice(tr("Bitte in den Einstellungen von Obsidian unter „Blendwerk“ nachsehen.")); return; }
  e.open(); e.openTabById("blendwerk");
}

/** PLM-18: Strukturbaum einer Baugruppe aus den Verknüpfungen (LO), mit Tiefenbegrenzung. */
export class TreeView extends ItemView {
  ci: TFile | null = null; tiefe = 2; offen = true; los: Lo[] = []; /** Pfade aller Teile mit einem LO, auch einem entfallenen */ eingehaengt = new Set<string>();
  auswahl = new Set<string>(); zeilen: Zeile[] = []; anker = ""; /** von Hand auf- oder zugeklappt, überlebt das Neuzeichnen */ klapp = new Map<string, boolean>(); /** „Alles auf-/zuklappen“, gilt bis zur nächsten Tiefe */ alles: "auf" | "zu" | null = null; gezeigt = "";
  kopf!: HTMLElement; alleBox?: HTMLInputElement; body!: HTMLElement; sel!: HTMLSelectElement;
  constructor(leaf: WorkspaceLeaf, private onBom?: (ci: TFile) => void, private onFreeze?: (ci: TFile) => void, private onCompare?: (ci: TFile) => void, private onNew?: (ci: TFile | null) => void, private onProject?: () => void, private onHelp?: () => void, private s?: BomSettings, private onStaende?: (f: TFile) => void) { super(leaf); }
  getViewType() { return TREE_VIEW; }
  getDisplayText() { return tr("Strukturbaum"); }
  getIcon() { return "list-tree"; }

  fm(f: TFile) { return fm(this.app, f); }
  tags(f: TFile) { return tags(this.app, f); }
  resolve(name: string | null, from: TFile) { return name ? this.app.metadataCache.getFirstLinkpathDest(name, from.path) : null; }

  async onOpen() {
    const root = this.contentEl; root.empty(); root.addClass("plm-tree");
    const bar = root.createDiv("plm-nav-bar"), oben = bar.createDiv("plm-tree-oben");
    oben.createSpan({ text: tr("Baugruppe") });
    this.sel = oben.createEl("select");
    this.sel.onchange = () => { const f = this.app.vault.getAbstractFileByPath(this.sel.value); this.ci = f instanceof TFile ? f : null; this.render(); };
    const paar = oben.createDiv("plm-tree-paar"); paar.createSpan({ text: tr("Tiefe") });
    const t = paar.createEl("input", { type: "number", attr: { min: "1", max: "20", value: String(this.tiefe), title: tr("Bis zu dieser Ebene aufgeklappt (Depth expand limit)") } });
    t.addClass("plm-nav-scale");
    t.onchange = () => { this.tiefe = Math.max(1, parseInt(t.value) || 1); this.klapp.clear(); this.alles = null; this.render(); };
    const rad = oben.createEl("button", { cls: "clickable-icon plm-tree-rad", attr: { "aria-label": tr("Einstellungen von Blendwerk") } }); setIcon(rad, "settings"); rad.onclick = () => einstellungen(this.app);
    const knopf = (name: string, hinweis: string, tu: (e: MouseEvent) => void) => { const b = bar.createEl("button", { text: name, attr: { title: hinweis } }); b.onclick = tu; return b; };
    knopf(tr("Teil hinzufügen"), tr("Teil oder Unterbaugruppe dieser Baugruppe zuordnen (legt eine Verknüpfung an)"), () => { if (this.ci) new PartPicker(this.app, this.ci, this.s?.tools).open(); });
    knopf(tr("In Blender öffnen"), tr("Diese Baugruppe in Blender öffnen, auch wenn sie aus mehreren Dateien besteht"), () => { if (this.ci && this.s) inBlenderOeffnen(this.app, this.s, this.ci.basename, text(this.fm(this.ci).teilenummer)); });
    knopf(tr("3D-Ansicht"), tr("Ganze Baugruppe in 3D. Hier im Baum bekommt dann jede Zeile einen Haken zum Ein- und Ausblenden."), () => { if (this.ci) void open3d(this.app, this.ci); });
    knopf(tr("Stückliste"), tr("Stückliste der Baugruppe erstellen (PDF, CSV)"), () => { if (this.ci && this.onBom) this.onBom(this.ci); });
    knopf(tr("Mehr") + " ▾", tr("Anlegen, Stände, Projektordner, Anzeige, Handbuch"), (e) => this.mehr(e));
    this.kopf = root.createDiv("plm-tree-kopf");
    this.body = root.createDiv("plm-tree-body"); this.body.tabIndex = 0;
    this.body.onkeydown = (e) => {
      if (e.key === "Delete" && this.auswahl.size) { e.preventDefault(); this.entfernen(); }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "c" && this.auswahl.size && !window.getSelection()?.toString()) { e.preventDefault(); this.kopiere(this.gewaehlteTeile()); }
      if (e.key === "Escape" && this.auswahl.size) { e.preventDefault(); this.setzeAuswahl([]); }
    };
    this.register(beiAuswahl((ci, wege, von) => { if (von !== "baum" && ci === this.ci?.path) this.zeigeAuswahl(wege); }));
    this.register(beiSicht((neu) => { if (neu) this.render(); else this.hakenStand(); }));
    const spaeter = debounce(() => this.render(), 150);  // ein Abgleich ändert viele Notizen kurz nacheinander
    this.registerEvent(this.app.metadataCache.on("resolved", spaeter)); this.registerEvent(this.app.metadataCache.on("changed", spaeter));
    this.register(() => spaeter.cancel());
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
        menge: zahl(m.menge), einheit: (text(m.einheit) || "Stück"), revision: text(m.revision), status: text(m.status), hinweis: text(m.hinweis), nummer: text(m.lo_nummer), lage: lagetext(m), objekt: text(m.objekt), eigen: text(m.name).trim(), name: stellenname(m), wartet: WUNSCH.some((k) => zahlOderNull(m[k]) !== null) });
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
  /** Blender-Dateien, auf die sich die Teile einer Baugruppe verteilen */
  blender(f: TFile, aus = new Set<string>(), pfad = new Set<string>()): Set<string> {
    if (pfad.has(f.path)) return aus;
    pfad.add(f.path);
    const datei = this.tags(f).includes("plm-ci") ? null : /^\s*(.+?\.blend)/i.exec(text(this.fm(f).blender)); if (datei) aus.add(datei[1]);
    for (const l of this.los) if (l.ci?.path === f.path && l.ds) this.blender(l.ds, aus, pfad);
    return aus;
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
    if (this.ci) { const f = this.app.vault.getAbstractFileByPath(this.ci.path); if (f !== this.ci) this.ci = f instanceof TFile ? f : null; }  // gelöscht oder neu angelegt
    this.load();
    const archiv = archivierte(this.s?.tools), kz = (f: TFile) => text(this.fm(f).teilenummer).split("-")[0];
    const cis = this.app.vault.getMarkdownFiles().filter((f) => this.tags(f).includes("plm-ci") && !/(^|\/)templates\//.test(f.path) && (archivAnzeige.an || f === this.ci || !archiv.has(kz(f)))).sort((a, b) => a.basename.localeCompare(b.basename));
    this.sel.empty();
    for (const f of cis) this.sel.createEl("option", { value: f.path, text: `${f.basename} (${text(this.fm(f).teilenummer) || "–"})` + (archiv.has(kz(f)) ? " · " + tr("archiviert") : "") });
    if (!this.ci && cis.length) this.ci = cis[0];
    if (this.ci) this.sel.value = this.ci.path;
    const oben = this.body.scrollTop; this.body.empty(); this.kopf.empty(); this.alleBox = undefined; this.zeilen = [];
    if (this.gezeigt !== (this.ci?.path ?? "")) { this.gezeigt = this.ci?.path ?? ""; this.auswahl.clear(); this.klapp.clear(); this.alles = null; this.anker = ""; }
    if (!this.ci) {
      this.body.setText(archiv.size ? tr("Alle Baugruppen gehören zu archivierten Projekten. Unter „Mehr“ lassen sie sich zeigen und zurückholen.") : tr("Noch keine Baugruppe da. Ein neues Projekt bringt gleich eine mit."));
      if (!archiv.size) this.body.createDiv().createEl("button", { cls: "mod-cta", text: tr("Neues Projekt") }).onclick = () => this.onProject?.();
      return;
    }
    const m = this.fm(this.ci);
    const tree = this.build(this.ci, this.ci.basename, 1, "Stück", new Set());
    this.kopfzeile(this.ci, tree);
    const ul = this.body.createEl("ul", { cls: "plm-tree-list" });
    this.node(ul, tree, 0, "", [""]);
    this.loseTeile(this.ci);
    this.body.createDiv({ cls: "plm-tree-foot", text: tr("{0} {1} · Mengen je Zweig mit der übergeordneten Menge multipliziert · Klick wählt aus, mit Strg oder Umschalt mehrere. Doppelklick öffnet die Notiz. Rechtsklick: in Blender öffnen, Eigenschaften, ausblenden, kopieren, entfernen.", m.teilenummer ?? "", m.revision ?? "") });
    this.markiere(); this.hakenStand(); this.body.scrollTop = oben;
  }

  /** PLM-42: Ein Projekt kam ins Archiv oder zurück, oder der Schalter wurde umgelegt */
  archivGeaendert() {
    if (this.ci && versteckt(this.s?.tools).has(text(this.fm(this.ci).teilenummer).split("-")[0])) this.ci = null;
    this.render();
  }

  /** PLM-53: Was die 3D-Ansicht zeigt, wenn es dieselbe Baugruppe ist. Sonst hätten die Haken nichts zu schalten. */
  sicht() { const s = sicht3d(); return s && s.baugruppe === this.ci?.path ? s : null; }

  /** Über dem Baum, bleibt beim Blättern stehen: links alle Teile ein- und ausblenden, rechts auf- und zuklappen */
  kopfzeile(ci: TFile, baum: Knoten) {
    const s = this.sicht(), andere = s ? null : sicht3d(), links = this.kopf.createSpan("plm-tree-kopf-links");
    if (s?.teile.length) {
      const l = links.createEl("label", { attr: { title: tr("Alle Teile ein- oder ausblenden") } });
      const box = this.alleBox = l.createEl("input", { type: "checkbox" }); l.createSpan({ text: tr("Alle Teile") });
      box.onchange = () => s.schalte([""], box.checked);
    } else if (andere) {
      links.createSpan({ text: tr("Die 3D-Ansicht zeigt {0}.", andere.name) + " " });
      links.createEl("a", { text: tr("{0} in 3D zeigen", ci.basename) }).onclick = () => void open3d(this.app, ci);
    }
    const rechts = this.kopf.createSpan("plm-tree-kopf-rechts"), klappt = baum.kinder.some((k) => k.kinder.length || k.stellen.length > 1);
    if (klappt) for (const [name, wie] of [[tr("Alles aufklappen"), "auf"], [tr("Alles zuklappen"), "zu"]] as const)
      rechts.createEl("a", { text: name }).onclick = () => { this.alles = wie; this.klapp.clear(); this.render(); };
    this.kopf.toggle(!!andere || !!s?.teile.length || klappt);
  }

  /** Haken und Farbe aus der 3D-Ansicht. Eine Baugruppe oder ein mehrfach verbautes Teil schaltet alles darin. */
  haken(z: Zeile) {
    const s = this.sicht(); if (!s?.teile.length) return;
    const teile = s.teile.filter((t) => z.wege.some((w) => liegtIn(t.weg, w))), farben = new Set(teile.map((t) => t.farbe));
    if (teile.length && z.wege[0]) {
      const h = z.haken = z.el.createEl("input", { type: "checkbox", cls: "plm-tree-haken", attr: { title: [tr("In der 3D-Ansicht zeigen"), ...new Set(teile.length === 1 ? [teile[0].hinweis] : [])].filter(Boolean).join("\n") } }); z.teile = teile;
      h.onclick = (e) => e.stopPropagation(); h.ondblclick = (e) => e.stopPropagation(); h.onchange = () => s.schalte(z.wege, h.checked);
    } else {
      const leer = z.el.createSpan("plm-tree-haken");
      if (z.wege[0]) leer.setAttr("title", s.ohne.some((o) => z.wege.some((w) => liegtIn(o, w))) ? tr("Kein 3D-Modell gefunden (Teilenummer nicht in einer Blender-Datei)") : tr("Noch nicht in der 3D-Ansicht. Dort „Neu erzeugen“ anklicken."));
    }
    const punkt = z.el.createSpan("plm-tree-farbe");
    const farbe = farben.size === 1 && z.wege[0] ? [...farben][0] : null;
    if (farbe !== null) { punkt.addClass("is-da"); punkt.style.background = "#" + farbe.toString(16).padStart(6, "0"); }
  }

  hakenStand() {
    const setze = (h: HTMLInputElement, teile: Teil3d[]) => { const an = teile.filter((t) => t.an).length; h.checked = an > 0 && an === teile.length; h.indeterminate = an > 0 && an < teile.length; };
    for (const z of this.zeilen) if (z.haken) setze(z.haken, z.teile!);
    if (this.alleBox) setze(this.alleBox, this.sicht()?.teile ?? []);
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

  /** PLM-56: Teile der Auswahl, die eine Nummer haben */
  umzugsteile() { return [...new Map(this.zeilen.filter((z) => z.los.length && z.wege.some((w) => this.auswahl.has(w))).map((z) => z.los[0].ds).filter((f): f is TFile => !!f && !!text(this.fm(f).teilenummer)).map((f) => [f.path, f])).values()]; }
  umziehen(menu: Menu, teile: TFile[]) {
    const s = this.s; if (!s || !teile.length) return;
    menu.addItem((i) => i.setTitle(teile.length > 1 ? tr("{0} Teile in ein anderes Projekt umziehen …", teile.length) : tr("In ein anderes Projekt umziehen …")).setIcon("folder-output")
      .onClick(() => new MoveModal(this.app, s, teile.map((f) => ({ nummer: text(this.fm(f).teilenummer), name: f.basename, ci: this.tags(f).includes("plm-ci") }))).open()));
  }

  entfernen() {
    const los: Ausbau[] = this.gewaehlte().map((l) => ({ file: l.file, teil: l.ds?.basename ?? l.dsName, stelle: l.eigen, nummer: l.nummer, baugruppe: l.ci?.basename ?? "?" }));
    if (los.length) new RemoveModal(this.app, los, () => this.setzeAuswahl([])).open();
  }

  node(parent: HTMLElement, n: Knoten, ebene: number, pos: string, wege: string[]) {
    const li = parent.createEl("li");
    const row = li.createDiv("plm-tree-row");
    const hatKinder = n.kinder.length > 0;
    const auto = this.alles ? this.alles === "auf" || !ebene : ebene < this.tiefe; let auf = wege.map((w) => this.klapp.get(w)).find((x) => x !== undefined) ?? auto;
    const z: Zeile = { el: row, wege, los: n.stellen }; this.waehlbar(z, n.file);
    const tog = row.createSpan({ cls: "plm-tree-tog", text: hatKinder ? (auf ? "▾" : "›››") : "" });
    this.haken(z);
    if (pos) row.createSpan({ cls: "plm-tree-pos", text: pos });
    if (ebene > 0) row.createSpan({ cls: "plm-tree-qty", text: `${fmt(n.menge)} ${wert(n.einheit)}` });
    const fm = n.file ? this.fm(n.file) : {};
    row.createSpan({ cls: "plm-tree-num", text: text(fm.teilenummer) });
    const a = row.createEl("a", { cls: "plm-tree-name", text: n.name });
    if (!n.file) a.addClass("is-unresolved");
    const eigen = n.stellen.length === 1 ? n.stellen[0].eigen : ""; if (eigen && eigen !== n.name) row.createSpan({ cls: "plm-tree-rev", text: eigen });
    row.oncontextmenu = (e) => this.kontext(wege, e, n.file, n.name, n.stellen.length === 1 ? n.stellen[0] : undefined, n.stellen.length);
    const status = n.lo?.status || text(fm.status);
    if (status) row.createSpan({ cls: "plm-tree-status " + this.statusCls(status), text: wert(status) });
    if (n.lo?.revision || fm.revision) row.createSpan({ cls: "plm-tree-rev", text: n.lo?.revision || String(fm.revision) });
    const tip = [n.stellen.length === 1 && n.lo ? [n.lo.nummer, n.lo.name, n.lo.lage && tr("Lage {0}", n.lo.lage)].filter(Boolean).join(" · ") : "", n.lo?.hinweis ?? ""].filter(Boolean).join("\n");
    if (tip) row.setAttr("title", tip);
    a.onmouseenter = () => a.setAttr("title", a.scrollWidth > a.clientWidth ? [n.name, tip].filter(Boolean).join("\n") : tip);  // gekürzt: den ganzen Namen zeigen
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
    tog.onclick = (e) => { e.stopPropagation(); auf = !auf; for (const w of wege) this.klapp.set(w, auf); if (auf) { fuelle(); this.markiere(); this.hakenStand(); } zeige(); };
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
    const neu = () => { for (const l of this.app.workspace.getLeavesOfType(TREE_VIEW)) if (l.view instanceof TreeView) l.view.archivGeaendert(); }, s = this.s;
    if (s) punkt(tr("Projekte archivieren") + " …", "archive", () => new ArchiveModal(this.app, s, neu).open());
    if (archivierte(s?.tools).size) punkt(tr("Archivierte Projekte zeigen"), "archive-restore", () => { archivAnzeige.an = !archivAnzeige.an; neu(); }, archivAnzeige.an);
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
    const weg = versteckt(this.s?.tools);
    for (const p of alle.filter((p) => p.kuerzel === hier || !weg.has(p.kuerzel)).sort((a, b) => Number(b.kuerzel === hier) - Number(a.kuerzel === hier) || a.name.localeCompare(b.name)))
      menu.addItem((i) => i.setTitle(projektTitel(p)).setIcon("folder-open").onClick(() => ordnerOeffnen(p)));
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
      const menu = new Menu(); this.sichtMenue(menu); this.kopierMenue(menu, this.gewaehlteTeile()); menu.addSeparator(); this.umziehen(menu, this.umzugsteile());
      menu.addSeparator().addItem((i) => i.setTitle(tr("{0} Einbaustellen entfernen", this.gewaehlte().length)).setIcon("trash-2").onClick(() => this.entfernen())).showAtMouseEvent(e);
    } else this.menue(e, f, name, lo, anzahl, true);
  }

  /** Auswahl in der 3D-Ansicht aus- oder wieder einblenden */
  sichtMenue(menu: Menu) {
    const s = this.sicht(), wege = [...this.auswahl], teile = s?.teile.filter((t) => wege.some((w) => liegtIn(t.weg, w))) ?? []; if (!s || !teile.length) return;
    const an = teile.some((t) => t.an);
    menu.addItem((i) => i.setTitle(an ? tr("In 3D ausblenden") : tr("In 3D einblenden")).setIcon(an ? "eye-off" : "eye").onClick(() => s.schalte(wege, !an))).addSeparator();
  }

  /** PLM-33/34/40: Rechtsklick auf ein Teil, eine Baugruppe oder eine Einbaustelle */
  menue(e: MouseEvent, f: TFile | null, name: string, lo: Lo | undefined, anzahl: number, ausbau = false) {
    const s = this.s, m = f ? this.fm(f) : {}, nr = text(m.teilenummer), menu = new Menu(); if (!s) return;
    e.preventDefault(); if (ausbau) this.sichtMenue(menu);
    const ci = !!f && this.tags(f).includes("plm-ci"), projekt = nr ? projektVon(s.tools, nr) : undefined;
    if (nr && (ci || text(m.blender))) menu.addItem((i) => i.setTitle(tr("„{0}“ in Blender öffnen", name)).setIcon("box").onClick(() => inBlenderOeffnen(this.app, s, name, nr, ci ? "" : lo?.objekt ?? "")));
    if (nr && ci && f && this.blender(f).size > 1) menu.addItem((i) => i.setTitle(tr("Einzelne Blender-Datei öffnen …")).setIcon("file-box").onClick(() => dateiOeffnen(this.app, s, name, nr)));
    if (f && nr && !ci && text(m.blender)) menu.addItem((i) => i.setTitle(tr("Stände vergleichen (3D)")).setIcon("boxes").onClick(() => this.onStaende?.(f)));
    if (projekt) menu.addItem((i) => i.setTitle(tr("Projektordner öffnen ({0})", projekt.name)).setIcon("folder-open").onClick(() => ordnerOeffnen(projekt)));
    if (projekt && nurLokal(projekt)) menu.addItem((i) => i.setTitle(tr("Auch zu GitHub sichern ({0})", projekt.name)).setIcon("upload-cloud").onClick(() => new GithubModal(this.app, s, projekt).open()));
    if (f || lo) menu.addItem((i) => i.setTitle(tr("Eigenschaften ändern")).setIcon("pencil").onClick(() => new PropertiesModal(this.app, s, f, lo?.file ?? null, anzahl).open()));
    if (f && nr) menu.addItem((i) => i.setTitle(tr("Neue Revision …")).setIcon("git-commit-vertical").onClick(() => new RevisionModal(this.app, s, nr, name).open()));
    if (f && nr) this.umziehen(menu, [f]);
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
      const zeile: Zeile = { el: z, wege, los: [l] }, lage = l.lage ? tr("Lage {0}", l.lage) : tr("ohne Lage"); this.waehlbar(zeile, l.file);
      z.createSpan({ cls: "plm-tree-tog" }); this.haken(zeile); z.createSpan({ cls: "plm-tree-num", text: l.nummer || "LO" });
      z.createEl("a", { cls: "plm-tree-name", text: l.name || lage }); if (l.name) z.createSpan({ cls: "plm-tree-rev", text: lage });
      if (l.hinweis) z.setAttr("title", l.hinweis);
      if (l.wartet) this.wartet(z);
      z.oncontextmenu = (e) => this.kontext(wege, e, l.ds, l.ds?.basename ?? l.dsName, l, 1);
    }
    // eine einzelne Einbaustelle ist gewählt: Liste zeigen, sonst sieht man nicht, welche
    const teilweise = alle.some((w) => this.auswahl.has(w)) && !alle.every((w) => this.auswahl.has(w));
    let auf = teilweise || (this.klapp.get(merker) ?? this.alles === "auf");
    const zeige = () => { ul.toggle(auf); knopf.setText(tr("{0} Einbaustellen", los.length) + (auf ? " ▾" : " ›")); }; zeige();
    knopf.onclick = (e) => { e.stopPropagation(); auf = !auf; this.klapp.set(merker, auf); zeige(); }; knopf.ondblclick = (e) => e.stopPropagation();
  }
}

/** ci: diese Baugruppe zeigen, sonst die der offenen Notiz */
export async function openTree(app: App, ci?: TFile | null) {
  const w = app.workspace, belegt = ci ? w.getLeavesOfType(ASSY_VIEW).map((l) => l.parent) : [];
  let leaf = w.getLeavesOfType(TREE_VIEW).find((l) => !belegt.includes(l.parent));  // im selben Reiter würde der Baum die 3D-Ansicht verdecken
  if (!leaf) { leaf = w.getRightLeaf(false) ?? w.getLeaf("tab"); await leaf.setViewState({ type: TREE_VIEW, active: !ci }); }
  await w.revealLeaf(leaf);
  if (!(leaf.view instanceof TreeView)) return;
  if (!ci) leaf.view.fromActive(); else if (leaf.view.ci?.path !== ci.path) { leaf.view.ci = ci; leaf.view.render(); }
}

/** 3D-Ansicht mit dem Strukturbaum daneben, denn der ist ihre Teileliste */
export async function open3d(app: App, ci: TFile) {
  const v = await assemblyView(app);
  await openTree(app, ci); await v.zeige(ci);
}
