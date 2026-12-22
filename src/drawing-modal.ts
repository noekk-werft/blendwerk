import { App, Modal, Notice, Setting } from "obsidian";
import * as THREE from "three";
import { execFile } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { BomModal, BomSettings } from "./bom";
import { zeichne, ZeichenTeil } from "./drawing";
import { dreitafel, FRONT, Schnitt } from "./threeview";
import { Mass, masstext } from "./snap";
import { inLage } from "./placement";
import { offeneRaender } from "./hidden";
import { tr } from "./i18n";
import { text, json, skriptfehler } from "./util";

export interface ZeichnungAuftrag { name: string; nummer: string; teile: ZeichenTeil[]; explosion: boolean; richtung: THREE.Vector3; auswahl: string | null;
  /** Angaben fürs Schriftfeld aus der Notiz des Teils (pos) oder der Baugruppe (null) */ objekt: (pos: string | null) => Record<string, unknown>;
  /** Eigene Maße des Teils bzw. der Baugruppe; alt = hängen nach einer Änderung am Teil in der Luft */ masse: (pos: string | null) => { gut: Mass[]; alt: Mass[] } }

/** PLM-24/25: Format und Darstellung wählen, dann PDF über tools/plm_zeichnung.py. Blickrichtung und Explosion wie in der 3D-Ansicht. */
export class ZeichnungModal extends Modal {
  format: "A4" | "A3"; farbig = false; tafel = false; front = "vorne"; verdeckt = false; eigene = true; schnitt: "" | Schnitt["art"] = ""; lage = 50; pos: string | null;
  constructor(app: App, private s: BomSettings, private z: ZeichnungAuftrag) { super(app); this.format = z.teile.length > 8 ? "A3" : "A4"; this.pos = this.erste(z.auswahl); this.tafel = this.pos !== null; }

  /** Einbaustellen desselben Teils haben dieselbe Teilezeichnung: immer die erste nehmen */
  erste(pos: string | null) { const t = this.z.teile.find((x) => x.pos === pos); return t ? this.z.teile.find((x) => x.nummer === t.nummer && x.name === t.name)!.pos : null; }

  onOpen() {
    const c = this.contentEl; c.empty();
    const art = this.z.explosion ? tr("Explosionszeichnung") : tr("Zusammenbauzeichnung");
    c.createEl("h3", { text: tr("Zeichnung {0}", this.z.name) });
    new Setting(c).setName(tr("Zeichnungsart")).addDropdown((d) => d.addOptions({ bild: art, tafel: tr("Dreitafelprojektion") }).setValue(this.tafel ? "tafel" : "bild").onChange((v) => { this.tafel = v === "tafel"; this.onOpen(); }));
    if (this.tafel) {
      const teile: Record<string, string> = { "": this.z.teile.length === 1 ? tr("Baugruppe") : tr("Baugruppe ({0} sichtbare Teile, in Einbaulage)", this.z.teile.length) };
      for (const t of this.z.teile) if (this.erste(t.pos) === t.pos) teile["p" + t.pos] = `${t.nummer} ${t.name}`;
      new Setting(c).setName(tr("Gezeichnet wird")).addDropdown((d) => d.addOptions(teile).setValue(this.pos === null ? "" : "p" + this.pos).onChange((v) => (this.pos = v ? v.slice(1) : null)));
      new Setting(c).setName(tr("Vorderansicht")).setDesc(tr("Seite, die als Hauptansicht oben links steht")).addDropdown((d) => { for (const k in FRONT) d.addOption(k, FRONT[k][0]); d.setValue(this.front).onChange((v) => (this.front = v)); });
      new Setting(c).setName(tr("Verdeckte Kanten")).setDesc(tr("Gestrichelt zeichnen")).addToggle((t) => t.setValue(this.verdeckt).onChange((v) => (this.verdeckt = v)));
      const sch = new Setting(c).setName(tr("Schnitt A-A")).setDesc(tr("Schnittfläche schraffiert, Verlauf in der Draufsicht. Verdeckte Kanten entfallen in der geschnittenen Ansicht."));
      sch.addDropdown((d) => d.addOptions({ "": tr("ohne"), laengs: tr("Vorderansicht geschnitten"), quer: tr("Seitenansicht geschnitten") }).setValue(this.schnitt).onChange((v) => { this.schnitt = v as typeof this.schnitt; this.onOpen(); }));
      if (this.schnitt) new Setting(c).setName(tr("Lage des Schnitts")).setDesc(this.schnitt === "laengs" ? tr("In Prozent der Tiefe, von vorn gezählt") : tr("In Prozent der Breite, von links gezählt"))
        .addSlider((s) => s.setLimits(1, 99, 1).setValue(this.lage).onChange((v) => (this.lage = v)));
      new Setting(c).setName(tr("Eigene Maße")).setDesc(tr("Mit „Maß setzen“ angelegte Maße eintragen, bei der Baugruppe die aller sichtbaren Teile")).addToggle((t) => t.setValue(this.eigene).onChange((v) => (this.eigene = v)));
    } else c.createEl("p", { cls: "setting-item-description", text: tr("{0} sichtbare(s) Teil(e), Blickrichtung und Abstand wie gerade eingestellt.{1}", this.z.teile.length, this.z.explosion ? "" : tr(" Der Regler Explosion steht auf 0, die Teile sind also zusammengebaut.")) });
    new Setting(c).setName(tr("Blatt")).addDropdown((d) => d.addOptions({ A4: tr("A4 hoch"), A3: tr("A3 quer") }).setValue(this.format).onChange((v) => (this.format = v as "A4" | "A3")));
    new Setting(c).setName(tr("Darstellung")).addDropdown((d) => d.addOptions({ linien: tr("Strichzeichnung"), farbig: tr("Farbig je Teil") }).setValue(this.farbig ? "farbig" : "linien").onChange((v) => (this.farbig = v === "farbig")));
    new Setting(c).addButton((b) => b.setButtonText(tr("Erstellen")).setCta().onClick(() => { this.close(); this.erstellen(this.tafel ? tr("Dreitafelprojektion") : art); }))
      .addButton((b) => b.setButtonText(tr("Abbrechen")).onClick(() => this.close()));
  }

  erstellen(art: string) {
    const busy = new Notice(tr("{0} {1} wird erstellt …", art, this.z.name), 0);
    window.setTimeout(() => {  // Hinweis erst anzeigen lassen, das Zeichnen rechnet kurz
      let tmp = "";
      const weg = () => { busy.hide(); if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); };
      try {
        if (this.tafel) { tmp = fs.mkdtempSync(path.join(os.tmpdir(), "plm_zng_")); this.python("plm_dreitafel.py", this.tafelJob(tmp), art, weg); return; }
        const b = zeichne(this.z.teile, this.z.richtung, new THREE.Vector3(0, 0, 1), this.farbig ? "farbig" : "linien", this.format === "A3" ? 3400 : 2600);
        tmp = fs.mkdtempSync(path.join(os.tmpdir(), "plm_zng_"));
        const png = path.join(tmp, "bild.png"), job = path.join(tmp, "job.json");
        fs.writeFileSync(png, Buffer.from(b.bild.split(",")[1], "base64"));
        fs.writeFileSync(job, JSON.stringify({ ci: this.z.nummer, format: this.format, explosion: this.z.explosion, bild: png, breite: b.breite, hoehe: b.hoehe, anker: b.anker }));
        const verdeckt = [...new Set(b.verdeckt)].filter((n) => !b.anker.some((a) => a.name === n));
        if (verdeckt.length) new Notice(tr("In dieser Ansicht ganz verdeckt, deshalb ohne Positionsnummer: ") + verdeckt.join(", "), 10000);
        this.python("plm_zeichnung.py", job, art, weg);
      } catch (e) { weg(); new Notice(tr("Zeichnung fehlgeschlagen: ") + (e as Error).message, 10000); }
    }, 50);
  }
  /** Ansichten rechnen und als Auftrag ablegen. Baugruppe in Einbaulage, ein einzelnes Teil so, wie es modelliert ist. */
  tafelJob(tmp: string) {
    const teile = this.z.teile.filter((t) => this.pos === null || t.pos === this.pos);
    return inLage(teile.map((t) => t.obj), this.pos !== null, () => {
      const m = this.eigene ? this.z.masse(this.pos) : { gut: [], alt: [] }, d = dreitafel(teile, this.front, this.format, this.farbig, this.verdeckt, m.gut, this.schnitt ? { art: this.schnitt, lage: this.lage / 100 } : null);
      const offen = this.schnitt ? teile.filter((t) => offeneRaender(t.obj)).map((t) => t.name) : [];
      if (offen.length) new Notice(tr("Die Oberfläche ist nicht geschlossen, die Schnittfläche kann dort falsch sein: {0}", offen.join(", ")), 12000);
      const t = (l: Mass[]) => l.map(masstext).join("; ");
      if (m.alt.length) new Notice(tr("Nicht eingetragen, weil sich das Teil dort geändert hat: {0}. Bitte neu setzen.", t(m.alt)), 12000);
      if (d.ohne.length) new Notice(tr("Nicht eingetragen, weil das Maß in keiner der drei Ansichten unverkürzt liegt oder weggeschnitten ist: {0}", t(d.ohne)), 12000);
      d.ansichten.forEach((a, i) => { const f = path.join(tmp, `a${i}.png`); fs.writeFileSync(f, Buffer.from(a.bild.split(",")[1], "base64")); a.bild = f; });
      const job = path.join(tmp, "job.json");
      fs.writeFileSync(job, JSON.stringify({ ...d, format: this.format, objekt: this.z.objekt(this.pos) }));
      return job;
    });
  }

  python(skript: string, job: string, art: string, weg: () => void) {
    execFile(this.s.python, [path.join(this.s.tools, skript), job], { cwd: this.s.tools, timeout: 180000, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: "utf-8" } },
      (err, stdout, stderr) => {
        weg();
        const pdf = /^PDF:\s*(.+)$/m.exec(stdout)?.[1]?.trim();
        if (err || !pdf) { new Notice(tr("Zeichnung fehlgeschlagen: ") + skriptfehler(err, stdout, stderr), 10000); return; }
        const name = this.tafel && this.pos !== null ? this.z.teile.find((t) => t.pos === this.pos)!.name : this.z.name;
        new BomModal(this.app, this.s.tools, name, pdf, undefined, art).open();
      });
  }

  onClose() { this.contentEl.empty(); }
}
