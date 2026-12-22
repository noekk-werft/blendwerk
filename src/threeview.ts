import * as THREE from "three";
import { zeichne, ZeichenTeil } from "./drawing";
import { Mass, P3 } from "./snap";
import { aufsBlatt, BlattMass, platz, platzRechts, Sicht, staffeln, verteile } from "./dimension";
import { tr } from "./i18n";

/** PLM-25: Dreitafelprojektion, Projektionsmethode 1 (DIN EN ISO 5456-2): Vorderansicht, darunter die Draufsicht,
 *  rechts daneben die Seitenansicht von links, dazu eine räumliche Ansicht ohne Maßstab. Maße in mm auf dem Blatt. */
export const FRONT: Record<string, [string, number[]]> = {
  vorne: [tr("Vorne (-Y)"), [0, -1, 0]], hinten: [tr("Hinten (+Y)"), [0, 1, 0]], links: [tr("Links (-X)"), [-1, 0, 0]], rechts: [tr("Rechts (+X)"), [1, 0, 0]],
};
export interface Blattansicht { name: string; bild: string; x: number; y: number; b: number; h: number; bildX: number; bildY: number; bildB: number; bildH: number; verdeckt: number[][] }
export interface Dreitafel { massstab: string; faktor: number; masse: [number, number, number]; ansichten: Blattansicht[]; eigene: BlattMass[]; ohne: Mass[]; schnitt: Schnittverlauf | null }
/** Schnitt A-A: längs = parallel zur Vorderansicht (ersetzt sie), quer = parallel zur Seitenansicht. lage 0..1 von der Blickseite aus. */
export interface Schnitt { art: "laengs" | "quer"; lage: number }
/** Linie in der Draufsicht mit Blickrichtung (Pfeile), Ansicht = Nummer der Schnittansicht */
export interface Schnittverlauf { p1: number[]; p2: number[]; blick: number[]; ansicht: number; lage_mm: number }

// Maßstäbe nach DIN ISO 5455, groß nach klein
const REIHE = [50, 20, 10, 5, 2, 1, 1 / 2, 1 / 5, 1 / 10, 1 / 20, 1 / 50, 1 / 100, 1 / 200, 1 / 500, 1 / 1000];
const PX = 12;           // Bildpunkte je mm auf dem Papier, rund 300 dpi
const RAND = 1;          // mm Luft um jede Ansicht im Bild
const LUFT = 12, OBEN = 20, LINKS = 17, STREIFEN = 9, FELD_H = 27;  // Platz für Maßlinien, Angabenstreifen und Schriftfeld

/** Größter genormter Maßstab, bei dem die drei Ansichten auf das Blatt passen. b, t, h = Hüllmaße in mm.
 *  raum: Platz für eigene Maße je Maßstab, je Ansicht (vorn, Seite, Draufsicht) unten und rechts. */
export function plane(format: "A4" | "A3", b: number, t: number, h: number, raum: (f: number) => { u: number; r: number }[] = () => [0, 0, 0].map(() => ({ u: 0, r: 0 })), kopf = OBEN) {
  const x0 = 20, y0 = 10, w = (format === "A3" ? 420 : 210) - 30, hoehe = 277, frei = hoehe - FELD_H - STREIFEN - 6;
  for (const f of REIHE) {
    const [v, s, d] = raum(f), nr = Math.max(v.r, d.r), nu = Math.max(v.u, s.u), lx = nr ? LUFT / 2 : LUFT;  // neben Maßlinien reicht weniger Abstand
    const breit = LINKS + (b + t) * f + nr + lx + s.r + 4, hoch = kopf + (h + t) * f + nu + LUFT + d.u + 4;
    // Auf A3 darf die linke Spalte neben dem Schriftfeld bis ganz nach unten reichen
    const platz = format === "A3" && LINKS + b * f + nr + 6 <= w - 180 ? hoehe - 4 : frei;
    if (breit > w || hoch > platz || kopf + h * f + nu + LUFT > frei) continue;
    const luftX = Math.min(18, (w - breit) / 3), luftY = Math.min(18, (platz - hoch) / 3);
    const vx = x0 + LINKS + luftX, vy = y0 + kopf + luftY, sx = vx + b * f + nr + lx + luftX, dy = vy + h * f + nu + LUFT + luftY;
    return { f, vorn: [vx, vy], seite: [sx, vy], drauf: [vx, dy], raum: [sx, dy - 4, x0 + w - 8, y0 + frei - 2] };
  }
  throw new Error(tr("Das Teil ist auch im Maßstab 1:1000 zu groß für das Blatt"));
}

export function dreitafel(teile: ZeichenTeil[], front: string, format: "A4" | "A3", farbig: boolean, mitVerdeckten: boolean, masse: Mass[] = [], schnitt: Schnitt | null = null): Dreitafel {
  const f = new THREE.Vector3(...(FRONT[front] ?? FRONT.vorne)[1]), oben = new THREE.Vector3(0, 0, 1);
  const rechts = oben.clone().cross(f).normalize();
  const box = new THREE.Box3(); for (const t of teile) { t.obj.updateWorldMatrix(true, true); box.expandByObject(t.obj, true); }
  if (box.isEmpty()) throw new Error(tr("keine sichtbare Geometrie"));
  const g = box.getSize(new THREE.Vector3()).multiplyScalar(1000);
  const [b, t] = f.x ? [g.y, g.x] : [g.x, g.y], h = g.z;
  // Eigene Maße: je Ansicht Bildachsen und Lage der Hülle, daraus Verteilung und Platzbedarf
  const eck = (v: THREE.Vector3, gross: boolean) => [0, 1, 2].reduce((x, i) => x + v.getComponent(i) * 1000 * ((v.getComponent(i) > 0) === gross ? box.max : box.min).getComponent(i), 0);
  const sicht = (zu: THREE.Vector3, auf: THREE.Vector3): Sicht => {
    const re = auf.clone().cross(zu), nah = eck(zu, true), li = eck(re, false), ho = eck(auf, true);
    return { rechts: re.toArray() as P3, oben: auf.toArray() as P3, zu: zu.toArray() as P3, links: li, hoch: ho, nah, tief: nah - eck(zu, false), b: eck(re, true) - li, h: ho - eck(auf, false) };
  };
  const sichten = [sicht(f, oben), sicht(rechts.clone().negate(), oben), sicht(oben, f.clone().negate())];
  if (schnitt) { const s = sichten[schnitt.art === "laengs" ? 0 : 1]; s.schnitt = s.nah - s.tief * schnitt.lage; sichten[2].frei = schnitt.art === "laengs" ? { u: 0, r: 2 } : { u: 2, r: 0 }; }
  const { belegung, ohne } = verteile(masse, sichten);
  const p = plane(format, b, t, h, (m) => belegung.map((z, i) => { staffeln(z, m); return { u: platz(z.unten, sichten[i].frei?.u), r: platzRechts(z, sichten[i], m) }; }), schnitt ? OBEN + 6 : OBEN);
  belegung.forEach((z) => staffeln(z, p.f));
  const stil = farbig ? "farbig" as const : "weiss" as const;
  const ansicht = (name: string, richtung: THREE.Vector3, auf: THREE.Vector3, [x, y]: number[], geschnitten = false): Blattansicht => {
    const z = zeichne(teile, richtung, auf, stil, 0, { pxProM: PX * 1000 * p.f, rand: RAND / (1000 * p.f), dick: 2, duenn: 1, verdeckt: mitVerdeckten ? 1.5 / (1000 * p.f) : 0, schnitt: geschnitten ? schnitt!.lage : undefined });
    const mm = 1000 * p.f;
    return { name, bild: z.bild, x, y, b: z.hx * mm, h: z.hy * mm, bildX: x - RAND, bildY: y - RAND, bildB: z.breite / PX, bildH: z.hoehe / PX,
      verdeckt: z.linien.map((l) => l.map((v, i) => +((i % 2 ? y : x) + v * mm).toFixed(2))) };
  };
  const ansichten = [ansicht(tr("Vorderansicht"), f, oben, p.vorn, schnitt?.art === "laengs"), ansicht(tr("Seitenansicht von links"), rechts.clone().negate(), oben, p.seite, schnitt?.art === "quer"), ansicht(tr("Draufsicht"), oben, f.clone().negate(), p.drauf)];
  const [rx, ry, rr, ru] = p.raum, rb = rr - rx, rh = ru - ry;
  if (rb > 30 && rh > 25) {  // räumliche Ansicht nur, wenn Platz bleibt
    const z = zeichne(teile, f.clone().multiplyScalar(1.2).addScaledVector(rechts, -1).addScaledVector(oben, 0.9), oben, farbig ? "farbig" : "linien", Math.round(Math.max(rb, rh) * PX), { dick: 2, duenn: 1 });
    const m = Math.min(rb / z.breite, rh / z.hoehe, 1 / PX) * 0.95, bb = z.breite * m, hh = z.hoehe * m, x = rx + (rb - bb) / 2, y = ry + (rh - hh) / 2;
    ansichten.push({ name: tr("Räumlich"), bild: z.bild, x, y, b: bb, h: hh, bildX: x, bildY: y, bildB: bb, bildH: hh, verdeckt: [] });
  }
  // Schnittverlauf in der Draufsicht: vorn ist dort unten, links ist links
  let verlauf: Schnittverlauf | null = null;
  if (schnitt) {
    const [x, y] = p.drauf, B = b * p.f, T = t * p.f, laengs = schnitt.art === "laengs", l = laengs ? y + T * (1 - schnitt.lage) : x + B * schnitt.lage;
    verlauf = laengs ? { p1: [x - 3.5, l], p2: [x + B + 3.5, l], blick: [0, -1], ansicht: 0, lage_mm: t * schnitt.lage } : { p1: [l, y - 3.5], p2: [l, y + T + 3.5], blick: [1, 0], ansicht: 1, lage_mm: b * schnitt.lage };
  }
  return { massstab: p.f >= 1 ? `${p.f}:1` : `1:${Math.round(1 / p.f)}`, faktor: p.f, masse: [b, t, h], ansichten, ohne, schnitt: verlauf,
    eigene: [p.vorn, p.seite, p.drauf].flatMap(([x, y], i) => aufsBlatt(belegung[i], sichten[i], x, y, p.f)) };
}
