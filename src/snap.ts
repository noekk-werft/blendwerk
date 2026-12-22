import * as THREE from "three";
import { linienzuege } from "./hidden";
import { KOMMA } from "./i18n";

/** PLM-26: Ecken und runde Kanten eines Teils erkennen, Maße daran festmachen. Alles in mm, Einbaulage, Z oben. */
export type P3 = [number, number, number];
export interface Kreis { m: P3; r: number; n: P3; punkte: P3[] }
export interface Merkmale { ecken: P3[]; kreise: Kreis[] }
/** Abstand zweier Punkte (längs einer Achse oder direkt) oder Durchmesser. ta/tb: Teilenummern, an denen das Maß hängt. */
export interface Mass { art: "abstand" | "durchmesser"; richtung?: "x" | "y" | "z" | "direkt"; a: P3; b?: P3; r?: number; n?: P3; ta: string; tb?: string }
export type Fang = { typ: "ecke"; p: P3 } | { typ: "kreis"; p: P3; kreis: Kreis };

const ACHSEN: P3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export const abst = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Kreis durch eine geschlossene Kante, auch wenn sie auf einer gewölbten Fläche liegt (Bohrung längs einer Hauptachse). */
export function kreisAus(pk: P3[]): Kreis | null {
  if (pk.length < 8) return null;
  const s = [0, 1, 2].map((k) => pk.reduce((x, p) => x + p[k], 0) / pk.length) as P3;
  const nv = new THREE.Vector3();  // Normale aus dem Umlauf (Newell)
  pk.forEach((p, i) => { const q = pk[(i + 1) % pk.length]; nv.x += (p[1] - q[1]) * (p[2] + q[2]); nv.y += (p[2] - q[2]) * (p[0] + q[0]); nv.z += (p[0] - q[0]) * (p[1] + q[1]); });
  if (nv.length() < 1e-9) return null;
  nv.normalize();
  const versuche: [P3, boolean][] = [[nv.toArray() as P3, true]];
  for (const a of ACHSEN) if (Math.abs(nv.dot(new THREE.Vector3(...a))) > 0.9) versuche.unshift([a, false]);
  for (const [n, eben] of versuche) {
    const N = new THREE.Vector3(...n), U = new THREE.Vector3(Math.abs(n[0]) > 0.9 ? 0 : 1, Math.abs(n[0]) > 0.9 ? 1 : 0, 0).cross(N).normalize(), V = N.clone().cross(U);
    const q = pk.map((p) => { const d = new THREE.Vector3(p[0] - s[0], p[1] - s[1], p[2] - s[2]); return [d.dot(U), d.dot(V), d.dot(N)]; });
    // Ausgleichskreis nach Kåsa: x² + y² = 2ax + 2by + c, lineare Gleichungen 3 × 3
    const M = new THREE.Matrix3(), e = M.elements.fill(0), re = new THREE.Vector3();
    for (const [x, y] of q) { const z = x * x + y * y; e[0] += x * x; e[1] += x * y; e[2] += x; e[4] += y * y; e[5] += y; e[8]++; re.x += x * z; re.y += y * z; re.z += z; }
    e[3] = e[1]; e[6] = e[2]; e[7] = e[5];
    if (Math.abs(M.determinant()) < 1e-12) continue;
    const l = re.applyMatrix3(M.invert()), a = l.x / 2, b = l.y / 2, r = Math.sqrt(Math.max(0, l.z + a * a + b * b));
    if (!(r > 0.05) || q.some(([x, y]) => Math.abs(Math.hypot(x - a, y - b) - r) > Math.max(0.01, r * 0.006))) continue;
    if (eben && q.some((p) => Math.abs(p[2]) > Math.max(0.01, r * 0.01))) continue;
    // ringsum besetzt, keine Lücke über 60°
    const w = q.map(([x, y]) => Math.atan2(y - b, x - a)).sort((x, y) => x - y);
    if (w.some((x, i) => (i ? x - w[i - 1] : x + 2 * Math.PI - w[w.length - 1]) > Math.PI / 3)) continue;
    const m = new THREE.Vector3(...s).addScaledVector(U, a).addScaledVector(V, b);
    return { m: m.toArray() as P3, r, n, punkte: pk };
  }
  return null;
}

export function merkmale(obj: THREE.Object3D): Merkmale {
  const aus: Merkmale = { ecken: [], kreise: [] };
  obj.updateWorldMatrix(true, true);
  const mm = new THREE.Matrix4().makeScale(1000, 1000, 1000);
  obj.traverse((o: any) => {
    if (!o.isMesh) return;
    const { punkte, zuege } = linienzuege(o.geometry, mm.clone().multiply(o.matrixWorld), 1e3, false);
    const P = (i: number): P3 => [punkte[i * 3], punkte[i * 3 + 1], punkte[i * 3 + 2]], ecken = new Set<number>(), rund = new Set<number>();
    for (const z of zuege) {
      const zu = z.length > 3 && z[0] === z[z.length - 1];
      const k = zu ? kreisAus(z.slice(0, -1).map(P)) : null;
      if (k) { z.forEach((i) => rund.add(i)); aus.kreise.push(k); continue; }
      const n = zu ? z.length - 1 : z.length;
      for (let i = 0; i < n; i++) {
        if (!zu && (i === 0 || i === n - 1)) { ecken.add(z[i]); continue; }
        const a = P(z[(i + n - 1) % n]), b = P(z[i]), c = P(z[(i + 1) % n]);  // Ecke, wenn die Kante um mehr als 20° abknickt
        const u = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), v = new THREE.Vector3(c[0] - b[0], c[1] - b[1], c[2] - b[2]);
        if (u.angleTo(v) > 0.35) ecken.add(z[i]);
      }
    }
    for (const i of ecken) if (!rund.has(i)) aus.ecken.push(P(i));
  });
  return aus;
}

/** Nächste Ecke oder runde Kante am Mauszeiger. treffer: Punkt auf dem Teil, jePx: mm je Bildpunkt dort. */
export function fange(m: Merkmale, treffer: P3, zeige: (p: P3) => [number, number], maus: [number, number], jePx: number, tol = 12): Fang | null {
  const nah = jePx * tol * 2.5; let best: Fang | null = null, bd = tol;
  const px = (p: P3) => { const [x, y] = zeige(p); return Math.hypot(x - maus[0], y - maus[1]); };
  for (const p of m.ecken) if (abst(p, treffer) < nah) { const d = px(p); if (d < bd) { bd = d; best = { typ: "ecke", p }; } }
  for (const k of m.kreise) for (let i = 0; i < k.punkte.length; i++) {
    const a = k.punkte[i], b = k.punkte[(i + 1) % k.punkte.length];
    const [ax, ay] = zeige(a), [bx, by] = zeige(b), dx = bx - ax, dy = by - ay;
    const t = Math.min(1, Math.max(0, ((maus[0] - ax) * dx + (maus[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
    const q: P3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const d = Math.hypot(ax + dx * t - maus[0], ay + dy * t - maus[1]) + 1;  // bei Gleichstand gewinnt die Ecke
    if (d < bd && abst(q, treffer) < nah) { bd = d; best = { typ: "kreis", p: k.m, kreis: k }; }
  }
  return best;
}

/** Hängt das Maß noch an vorhandenen Ecken oder Kreisen? Nach einer Änderung am Teil sonst nicht mehr verwenden. */
export function gueltig(mass: Mass, je: (nummer: string) => Merkmale[]): boolean {
  const punkt = (p: P3, nr: string) => je(nr).some((m) => m.ecken.some((e) => abst(e, p) < 0.02) || m.kreise.some((k) => abst(k.m, p) < 0.02));
  if (mass.art === "durchmesser") return je(mass.ta).some((m) => m.kreise.some((k) => abst(k.m, mass.a) < 0.02 && Math.abs(k.r - mass.r!) < 0.01));
  return punkt(mass.a, mass.ta) && punkt(mass.b!, mass.tb ?? mass.ta);
}

export function wert(m: Mass): number {
  if (m.art === "durchmesser") return 2 * m.r!;
  if (m.richtung === "direkt") return abst(m.a, m.b!);
  const i = { x: 0, y: 1, z: 2 }[m.richtung as "x" | "y" | "z"];
  return Math.abs(m.a[i] - m.b![i]);
}
export const zahl = (v: number) => String(+v.toFixed(2)).replace(".", KOMMA);
export const masstext = (m: Mass) => (m.art === "durchmesser" ? "Ø" : "") + zahl(wert(m));
