import { App, Modal, Notice, Setting, normalizePath } from "obsidian";
import * as THREE from "three";
import { anEinbau, aufsTeil, inLage, lageVon, nurVerschoben } from "./placement";
import { alsRadius, Fang, Mass, Merkmale, P3, Rundung, fange, gueltig, kanteBei, kreismass, masstext, merkmale, wert, zahl } from "./snap";
import { bogenAnKante } from "./surface";
import { tr } from "./i18n";
import { freigeben } from "./meshes";
import { json } from "./util";

/** PLM-26: Maße in der 3D-Ansicht setzen und je Teil (oder Baugruppe, wenn zwei Teile beteiligt sind) ablegen. */
const ORDNER = "Projekte/PLM/Zeichnungen/Masse";
export interface MassTeil { nummer: string; obj: THREE.Object3D }
interface Treffer { fang: Fang | Rundung; teil: MassTeil }
const NAMEN = { x: tr("Breite (X)"), y: tr("Tiefe (Y)"), z: tr("Höhe (Z)"), direkt: tr("Direkter Abstand") };
const v3 = (p: P3) => new THREE.Vector3(...p).multiplyScalar(0.001);

function schild(text: string, farbe: string, hoehe: number) {
  const c = createEl("canvas"), g = c.getContext("2d")!; g.font = "bold 44px sans-serif";
  c.width = Math.ceil(g.measureText(text).width) + 24; c.height = 60;
  g.font = "bold 44px sans-serif"; g.fillStyle = "rgba(255,255,255,0.9)"; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = farbe; g.lineWidth = 3; g.strokeRect(1.5, 1.5, c.width - 3, c.height - 3);
  g.fillStyle = farbe; g.textBaseline = "middle"; g.fillText(text, 12, 32);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  s.scale.set((hoehe * c.width) / c.height, hoehe, 1); s.renderOrder = 32; return s;
}

export class Masse {
  gruppe = new THREE.Group(); an = false; daten = new Map<string, Mass[]>(); start: Treffer | null = null;
  private cache = new Map<THREE.Object3D, Merkmale>(); private eigen = new Map<string, Merkmale>(); groesse = 0.1;
  constructor(private app: App) { this.gruppe.visible = false; }

  datei(nr: string) { return normalizePath(`${ORDNER}/${nr}.json`); }
  neu() { this.cache.clear(); this.eigen.clear(); this.daten.clear(); this.start = null; }
  merk(t: MassTeil) { let m = this.cache.get(t.obj); if (!m) { m = inLage([t.obj], false, () => merkmale(t.obj)); this.cache.set(t.obj, m); } return m; }
  /** Ecken und Kanten am Teil selbst, unabhängig von der Einbaustelle */
  merkEigen(t: MassTeil) { let m = this.eigen.get(t.nummer); if (!m) { m = inLage([t.obj], true, () => merkmale(t.obj)); this.eigen.set(t.nummer, m); } return m; }

  async laden(nummern: string[]) {
    for (const nr of nummern) {
      if (this.daten.has(nr)) continue;
      let l: Mass[] = [];
      if (await this.app.vault.adapter.exists(this.datei(nr))) {
        const roh = await this.app.vault.adapter.read(this.datei(nr));
        try { l = json<{ masse?: Mass[] }>(roh).masse ?? []; }
        catch {  // beim Abgleich mit einer Cloud beschädigt: aufheben, bevor das nächste Maß die Datei neu schreibt
          const rest = this.datei(nr) + ".defekt"; await this.app.vault.adapter.write(rest, roh);
          new Notice(tr("Die gespeicherten Maße von {0} sind nicht lesbar. Die Datei bleibt als {1} erhalten.", nr, rest), 10000);
        }
      }
      this.daten.set(nr, l);
    }
  }
  async speichern(nr: string) {
    const a = this.app.vault.adapter;
    for (const o of ["Projekte/PLM/Zeichnungen", ORDNER]) if (!(await a.exists(o))) await a.mkdir(o);
    await a.write(this.datei(nr), JSON.stringify({ teilenummer: nr, masse: this.daten.get(nr) ?? [] }, null, 1));
  }

  /** Maße an einem Teil liegen in dessen eigenen Koordinaten, Maße zwischen zwei Teilen (tb) in Einbaulage. */
  passt(m: Mass, teile: MassTeil[]) {
    return gueltig(m, (nr) => { const l = teile.filter((t) => t.nummer === nr); return m.tb ? l.map((t) => this.merk(t)) : l.slice(0, 1).map((t) => this.merkEigen(t)); });
  }

  /** Ecke oder runde Kante am Mauszeiger, zuerst genau darunter, dann knapp daneben. Sonst eine Rundung ohne scharfe Kante. */
  suche(maus: [number, number], b: number, h: number, kamera: THREE.PerspectiveCamera, teile: MassTeil[]): Treffer | null {
    const rund: (() => Treffer | null)[] = [];
    const ray = new THREE.Raycaster(), zeige = (p: P3): [number, number] => { const v = v3(p).project(kamera); return [((v.x + 1) / 2) * b, ((1 - v.y) / 2) * h]; };
    for (const [ox, oy] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6], [5, 5], [-5, 5], [5, -5], [-5, -5]]) {
      ray.setFromCamera(new THREE.Vector2(((maus[0] + ox) / b) * 2 - 1, -((maus[1] + oy) / h) * 2 + 1), kamera);
      const hit = ray.intersectObjects(teile.map((t) => t.obj), true)[0]; if (!hit) continue;
      const teil = teile.find((t) => { let o: THREE.Object3D | null = hit.object; while (o) { if (o === t.obj) return true; o = o.parent; } return false; })!;
      const jePx = (2 * hit.distance * Math.tan((kamera.fov * Math.PI) / 360) * 1000) / h;
      const f = fange(this.merk(teil), hit.point.clone().multiplyScalar(1000).toArray(), zeige, maus, jePx);
      if (f) return { fang: f, teil };
      if (rund.length) continue;
      const p: P3 = hit.point.clone().multiplyScalar(1000).toArray(), lage = lageVon(teil.obj), eigen = (q: P3) => aufsTeil({ art: "abstand", a: q, ta: "" }, lage).a;
      rund.push(() => {
        const kante = kanteBei(this.merk(teil), p, zeige, maus, jePx), k = kante && bogenAnKante(kante.linie, kante.i, kante.p);
        const masse = k ? [aufsTeil(kreismass(k, teil.nummer), lage)] : this.merkEigen(teil).flaeche.rundungen(eigen(p)).map((x) => kreismass(x, teil.nummer));
        return masse.length ? { fang: { typ: "rund", p, masse: masse.map((m) => ({ ...m, weich: true })) }, teil } : null;
      });
    }
    return rund[0]?.() ?? null;
  }

  zeichne(teile: MassTeil[], baugruppe: string) {
    for (const c of [...this.gruppe.children]) { this.gruppe.remove(c); freigeben(c); }
    const linie = (pk: THREE.Vector3[], farbe: number) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pk), new THREE.LineBasicMaterial({ color: farbe, depthTest: false, transparent: true })); l.renderOrder = 31; this.gruppe.add(l); };
    const punkt = (p: P3, farbe: number) => { const s = new THREE.Mesh(new THREE.SphereGeometry(this.groesse * 0.005, 10, 8), new THREE.MeshBasicMaterial({ color: farbe, depthTest: false, transparent: true })); s.position.copy(v3(p)); s.renderOrder = 31; this.gruppe.add(s); };
    // Kreis, mit mitte und w (Grad) nur der Bogen
    const ring = (m: P3, r: number, n: P3, farbe: number, mitte?: P3, w = 360) => {
      const N = new THREE.Vector3(...n), U = mitte ? v3(mitte).sub(v3(m)).normalize() : new THREE.Vector3(Math.abs(n[0]) > 0.9 ? 0 : 1, Math.abs(n[0]) > 0.9 ? 1 : 0, 0).cross(N).normalize(), V = N.clone().cross(U);
      linie(Array.from({ length: 49 }, (_, i) => { const t = ((i / 48 - 0.5) * w * Math.PI) / 180; return v3(m).addScaledVector(U, (Math.cos(t) * r) / 1000).addScaledVector(V, (Math.sin(t) * r) / 1000); }), farbe);
    };
    const rundes = (m: Mass, farbe: number, s: THREE.Sprite) => {
      ring(m.a, m.r!, m.n!, farbe, m.b, m.w); s.position.copy(v3(m.a));
      if (m.art === "radius") { const c = v3(m.a), b = v3(m.b!); linie([c, b], farbe); s.position.copy(b).addScaledVector(b.clone().sub(c).normalize(), this.groesse * 0.035); }
    };
    for (const { m: roh, w: m } of this.liste(teile, baugruppe)) {
      const ok = this.passt(roh, teile), farbe = ok ? 0x0b57d0 : 0xd32f2f, s = schild(masstext(m) + (ok ? "" : " ?"), ok ? "#0b57d0" : "#d32f2f", this.groesse * 0.035);
      if (m.art !== "abstand") rundes(m, farbe, s);
      else {
        const a = v3(m.a), b = v3(m.b!), k = a.clone();
        if (m.richtung === "direkt") k.copy(b); else k.setComponent({ x: 0, y: 1, z: 2 }[m.richtung!], b.getComponent({ x: 0, y: 1, z: 2 }[m.richtung!]));
        linie([a, k, b], farbe); punkt(m.a, farbe); punkt(m.b!, farbe); s.position.copy(a.add(k).multiplyScalar(0.5));
      }
      this.gruppe.add(s);
    }
    if (this.start) { const f = this.start.fang; punkt(f.p, 0xff6d00); if (f.typ === "kreis") ring(f.kreis.m, f.kreis.r, f.kreis.n, 0xff6d00, f.kreis.mitte, f.kreis.w);
      if (f.typ === "rund") for (const m of f.masse) { const w = anEinbau(m, lageVon(this.start.teil.obj)), s = schild(masstext(w), "#c43e00", this.groesse * 0.035); rundes(w, 0xff6d00, s); this.gruppe.add(s); }
    }
  }

  /** Maße der sichtbaren Teile und der Baugruppe. w = Maß im Bild; bei mehreren Einbaustellen an einer davon, möglichst einer ungedrehten. */
  liste(teile: MassTeil[], baugruppe: string) {
    return [...new Set([...teile.map((t) => t.nummer), baugruppe])].flatMap((nr) => {
      const l = teile.filter((t) => t.nummer === nr), t = l.find((x) => nurVerschoben(lageVon(x.obj))) ?? l[0];
      return (this.daten.get(nr) ?? []).map((m) => ({ nr, m, w: m.tb || !t ? m : anEinbau(m, lageVon(t.obj)) }));
    });
  }

  async dazu(m: Mass, baugruppe: string) {
    const nr = m.tb ? baugruppe : m.ta;
    await this.laden([nr]); this.daten.get(nr)!.push(m); await this.speichern(nr);
  }
  async weg(nr: string, m: Mass) { this.daten.set(nr, (this.daten.get(nr) ?? []).filter((x) => x !== m)); await this.speichern(nr); }

  /** Klick verarbeiten. Gibt den Hinweistext zurück, fertig wird nach dem Setzen aufgerufen. */
  klick(t: Treffer | null, baugruppe: string, fertig: () => void): string {
    const nichts = tr("Hier ist keine Ecke, keine runde Kante und keine gleichmäßige Rundung. Etwas näher heranzoomen hilft."); if (!t) return nichts;
    if (this.start?.fang.typ === "rund") {  // Rundung ohne scharfe Kante: zweiter Klick übernimmt sie, eine Ecke oder Kante fängt neu an
      const a = this.start; this.start = null;
      const masse = (a.fang as Rundung).masse, zweite = t.fang.typ === "rund" ? t.fang.masse : [];
      if (t.teil.obj === a.teil.obj && masse.some((m) => zweite.some((z) => Math.abs(m.r! - z.r!) < m.r! * 0.01))) {
        const setze = (m: Mass) => void this.dazu(m, baugruppe).then(fertig);
        if (masse.length > 1) { new RundungWahl(this.app, masse, setze).open(); return tr("Rundung wählen."); }
        setze(masse[0]); return masse[0].art === "radius" ? tr("Radius gesetzt.") : tr("Durchmesser gesetzt.");
      }
    }
    if (t.fang.typ === "rund") { if (this.start) return nichts; this.start = t; return tr("Rundung gewählt: {0}. Nochmal anklicken = übernehmen.", t.fang.masse.map(masstext).join(", ")); }
    if (!this.start) { this.start = t; return t.fang.typ === "kreis" ? alsRadius(t.fang.kreis) ? tr("Bogen gewählt. Nochmal anklicken = Radius, andere Stelle = Abstand ab Mitte.") : tr("Runde Kante gewählt. Nochmal anklicken = Durchmesser, andere Stelle = Abstand ab Mitte.") : tr("Erster Punkt gesetzt, jetzt den zweiten anklicken."); }
    const a = this.start; this.start = null;
    if (a.fang.typ === "kreis" && t.fang.typ === "kreis" && a.fang.kreis === t.fang.kreis) {
      const k = a.fang.kreis; void this.dazu(aufsTeil(kreismass(k, a.teil.nummer), lageVon(a.teil.obj)), baugruppe).then(fertig);
      return alsRadius(k) ? tr("Radius gesetzt.") : tr("Durchmesser gesetzt.");
    }
    const welt: Mass = { art: "abstand", richtung: "direkt", a: a.fang.p, b: t.fang.p, ta: a.teil.nummer };
    // Auch zwei Einbaustellen desselben Teils sind ein Maß der Baugruppe
    const m: Mass = a.teil.obj === t.teil.obj ? aufsTeil(welt, lageVon(a.teil.obj)) : { ...welt, tb: t.teil.nummer };
    if (wert(m) < 0.005) return tr("Beide Punkte liegen aufeinander, kein Maß gesetzt.");
    new RichtungWahl(this.app, m, (r) => void this.dazu({ ...m, richtung: r }, baugruppe).then(fertig)).open();
    return tr("Richtung des Maßes wählen.");
  }
}

/** Mehrere Rundungen an einer Stelle, zum Beispiel die Außenkontur und die Verrundung quer dazu */
class RundungWahl extends Modal {
  constructor(app: App, private masse: Mass[], private ok: (m: Mass) => void) { super(app); }
  onOpen() {
    const c = this.contentEl; c.createEl("h3", { text: tr("Welche Rundung?") });
    const sicht = (n: P3) => (Math.abs(n[0]) > 0.9995 ? tr("In der Seitenansicht") : Math.abs(n[1]) > 0.9995 ? tr("In der Vorderansicht") : Math.abs(n[2]) > 0.9995 ? tr("In der Draufsicht") : tr("Schräg im Raum, kommt nicht auf die Zeichnung"));
    for (const m of this.masse) { const s = new Setting(c).setName(sicht(m.n!)).addButton((b) => b.setButtonText(`${masstext(m)} mm`).onClick(() => { this.close(); this.ok(m); })); if (m.w && m.art === "durchmesser") s.setDesc(tr("Radius {0} mm", zahl(m.r!))); }
  }
  onClose() { this.contentEl.empty(); }
}

class RichtungWahl extends Modal {
  constructor(app: App, private m: Mass, private ok: (r: Mass["richtung"]) => void) { super(app); }
  onOpen() {
    const c = this.contentEl; c.createEl("h3", { text: tr("Welches Maß?") });
    const alle = (["x", "y", "z", "direkt"] as const).map((r) => ({ r, w: wert({ ...this.m, richtung: r }) }));
    const achsen = alle.filter((k) => k.r !== "direkt" && k.w >= 0.005), wahl = achsen.length === 1 ? achsen : [...achsen, alle[3]];
    for (const { r, w } of wahl) new Setting(c).setName(NAMEN[r]).addButton((b) => { b.setButtonText(`${zahl(w)} mm`).onClick(() => { this.close(); this.ok(r); }); if (wahl.length === 1) b.setCta(); });
  }
  onClose() { this.contentEl.empty(); }
}
