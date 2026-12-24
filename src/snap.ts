import * as THREE from "three";
import { ausgleich, quer } from "./circle";
import { linienzuege } from "./hidden";
import { KOMMA } from "./i18n";
import { netze } from "./meshes";
import { Flaeche, Linie } from "./surface";

/** PLM-26: Ecken und runde Kanten eines Teils erkennen, Maße daran festmachen. Alles in mm, Einbaulage, Z oben. */
export type P3 = [number, number, number];
/** w und mitte nur beim offenen Bogen (PLM-57): Öffnungswinkel in Grad und der Punkt in der Mitte des Bogens */
export interface Kreis { m: P3; r: number; n: P3; punkte: P3[]; w?: number; mitte?: P3 }
export interface Merkmale { ecken: P3[]; kreise: Kreis[]; /** alle scharfen Kanten */ zuege: Linie[]; flaeche: Flaeche }
/** Abstand zweier Punkte (längs einer Achse oder direkt), Durchmesser oder Radius. ta/tb: Teilenummern, an denen das Maß hängt.
 *  Am offenen Bogen sind b und w die Mitte des Bogens und sein Öffnungswinkel. weich: Rundung ohne scharfe Kante (PLM-57). */
export interface Mass { art: "abstand" | "durchmesser" | "radius"; richtung?: "x" | "y" | "z" | "direkt"; a: P3; b?: P3; r?: number; n?: P3; w?: number; weich?: boolean; ta: string; tb?: string }
export type Fang = { typ: "ecke"; p: P3 } | { typ: "kreis"; p: P3; kreis: Kreis };
/** Rundung ohne scharfe Kante: alle Bögen an der Stelle, am Teil selbst */
export interface Rundung { typ: "rund"; p: P3; masse: Mass[] }
/** Radius bis zum Halbkreis, darüber wie am vollen Kreis der Durchmesser */
export const alsRadius = (k: Kreis) => k.w !== undefined && k.w <= 181;
export const kreismass = (k: Kreis, ta: string): Mass => ({ art: alsRadius(k) ? "radius" : "durchmesser", a: k.m, r: k.r, n: k.n, ...(k.w ? { b: k.mitte, w: k.w } : {}), ta });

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
  const versuche: [P3, boolean][] = [[nv.toArray(), true]];
  for (const a of ACHSEN) if (Math.abs(nv.dot(new THREE.Vector3(...a))) > 0.9) versuche.unshift([a, false]);
  for (const [n, eben] of versuche) {
    const { N, U, V } = quer(n);
    const q = pk.map((p) => { const d = new THREE.Vector3(p[0] - s[0], p[1] - s[1], p[2] - s[2]); return [d.dot(U), d.dot(V), d.dot(N)]; });
    const k = ausgleich(q); if (!k) continue;
    const [a, b, r] = k;
    if (!(r > 0.05) || q.some(([x, y]) => Math.abs(Math.hypot(x - a, y - b) - r) > Math.max(0.01, r * 0.006))) continue;
    if (eben && q.some((p) => Math.abs(p[2]) > Math.max(0.01, r * 0.01))) continue;
    // ringsum besetzt, keine Lücke über 60°
    const w = q.map(([x, y]) => Math.atan2(y - b, x - a)).sort((x, y) => x - y);
    if (w.some((x, i) => (i ? x - w[i - 1] : x + 2 * Math.PI - w[w.length - 1]) > Math.PI / 3)) continue;
    const m = new THREE.Vector3(...s).addScaledVector(U, a).addScaledVector(V, b);
    return { m: m.toArray(), r, n, punkte: pk };
  }
  return null;
}

/** PLM-57: ebene Kreisbögen in einem Linienzug, zum Beispiel abgerundete Ecken. Ein Bogen besteht aus mindestens drei gleich langen Strecken mit
 *  gleichem Knick, am Anfang und Ende darf er angeschnitten sein. innen: Nummern der Punkte im Bogen, das sind keine Ecken. */
export function boegen(roh: P3[], zu: boolean): { kreis: Kreis; innen: number[] }[] {
  const alle = roh.map((p) => new THREE.Vector3(...p)), z = alle.length, winkel = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => b.clone().sub(a).angleTo(c.clone().sub(b));
  // Punkte mitten auf einer geraden Strecke stören nur
  const nr = roh.map((_, i) => i).filter((i) => (!zu && (i === 0 || i === z - 1)) || winkel(alle[(i + z - 1) % z], alle[i], alle[(i + 1) % z]) > 0.003);
  const P = nr.map((i) => alle[i]), n = P.length, ns = zu ? n : n - 1; if (ns < 3) return [];
  const s = Array.from({ length: ns }, (_, i) => P[(i + 1) % n].clone().sub(P[i])), l = s.map((v) => v.length());
  const t = s.map((v, i) => { const w = s[(i + 1) % ns]; return { w: v.angleTo(w), n: v.clone().cross(w).normalize() }; });
  const gleich = (i: number, o: number) => t[i].w > 0.003 && t[i].w < 0.8 && Math.abs(l[(i + 1) % ns] - l[i]) <= l[i] * 0.005 + 0.0005 && Math.abs(t[i].w - t[o].w) <= Math.max(0.002, t[o].w * 0.02) && t[i].n.dot(t[o].n) > 0.999;
  let los = 0;
  if (zu) { while (los < ns && gleich((los + ns - 1) % ns, (los + ns - 1) % ns)) los++; if (los === ns) return []; }  // nicht mitten in einem Bogen anfangen
  const aus: { kreis: Kreis; innen: number[] }[] = [];
  for (let i = 0; i < ns - 2;) {
    const a = (los + i) % ns; let anz = 1;
    while (i + anz < ns && gleich((a + anz - 1) % ns, a)) anz++;
    if (anz < 3) { i++; continue; }
    const kreis = bogenAus(P, zu, a, anz, l[a], t[a].n);
    if (kreis) aus.push({ kreis: kreis.k, innen: kreis.innen.map((j) => nr[j]) });
    i += anz - (kreis ? 0 : 1);
  }
  return aus;
}

/** Kreis durch die Punkte a bis a + anz eines Linienzugs, an beiden Enden um ein kürzeres Stück verlängert, wenn es noch auf dem Kreis liegt */
function bogenAus(P: THREE.Vector3[], zu: boolean, a: number, anz: number, lang: number, normale: THREE.Vector3): { k: Kreis; innen: number[] } | null {
  const n = P.length, nummern = Array.from({ length: anz + 1 }, (_, i) => (a + i) % n), achse = ACHSEN.find((x) => Math.abs(normale.dot(new THREE.Vector3(...x))) > 0.99999);
  const vorz = achse && normale.dot(new THREE.Vector3(...achse)) < 0 ? -1 : 1, { N, U, V } = quer(achse ? (achse.map((x) => x * vorz) as P3) : normale.toArray());
  const s = nummern.reduce((x, i) => x.add(P[i]), new THREE.Vector3()).divideScalar(nummern.length);
  const flach = (i: number) => { const d = P[i].clone().sub(s); return [d.dot(U), d.dot(V), d.dot(N)]; };
  const g = ausgleich(nummern.map(flach)); if (!g || !(g[2] > 0.05)) return null;
  const [x, y, r] = g, tol = Math.max(0.003, r * 0.001), drauf = (i: number) => { const q = flach(i); return Math.abs(Math.hypot(q[0] - x, q[1] - y) - r) <= tol && Math.abs(q[2]) <= tol; };
  if (!nummern.every(drauf)) return null;
  const phi = (i: number) => { const q = flach(i); return Math.atan2(q[1] - y, q[0] - x); }, um = (i: number, j: number) => (phi(j) - phi(i) + 4 * Math.PI) % (2 * Math.PI);
  const vor = nummern[0] - 1, nach = nummern[anz] + 1, kurz = (i: number, j: number) => P[i].distanceTo(P[j]) < lang * 1.005 && um(i, j) < Math.PI / 3;
  if (zu || vor >= 0) { const i = (vor + n) % n; if (!nummern.includes(i) && drauf(i) && kurz(i, nummern[0])) nummern.unshift(i); }
  if (zu || nach < n) { const i = nach % n, e = nummern[nummern.length - 1]; if (!nummern.includes(i) && drauf(i) && kurz(e, i)) nummern.push(i); }
  const w = nummern.slice(1).reduce((x, i, j) => x + um(nummern[j], i), 0); if (w < 0.5) return null;  // unter etwa 30° ist der Radius nicht sicher
  const m = s.clone().addScaledVector(U, x).addScaledVector(V, y), h = phi(nummern[0]) + w / 2;
  const mitte = m.clone().addScaledVector(U, Math.cos(h) * r).addScaledVector(V, Math.sin(h) * r);
  return { k: { m: m.toArray(), r, n: N.toArray(), punkte: nummern.map((i) => P[i].toArray()), w: +((w * 180) / Math.PI).toFixed(1), mitte: mitte.toArray() }, innen: nummern.slice(1, -1) };
}

export function merkmale(obj: THREE.Object3D): Merkmale {
  obj.updateWorldMatrix(true, true);
  const aus: Merkmale = { ecken: [], kreise: [], zuege: [], flaeche: new Flaeche(obj) };
  const mm = new THREE.Matrix4().makeScale(1000, 1000, 1000);
  netze(obj, (o) => {
    const { punkte, zuege } = linienzuege(o.geometry, mm.clone().multiply(o.matrixWorld), 1e3, false);
    const P = (i: number): P3 => [punkte[i * 3], punkte[i * 3 + 1], punkte[i * 3 + 2]], ecken = new Set<number>(), rund = new Set<number>();
    for (const z of zuege) {
      const zu = z.length > 3 && z[0] === z[z.length - 1];
      aus.zuege.push({ p: (zu ? z.slice(0, -1) : z).map(P), zu });
      const k = zu ? kreisAus(z.slice(0, -1).map(P)) : null;
      if (k) { z.forEach((i) => rund.add(i)); aus.kreise.push(k); continue; }
      const n = zu ? z.length - 1 : z.length;
      for (const b of boegen(z.slice(0, n).map(P), zu)) { aus.kreise.push(b.kreis); b.innen.forEach((i) => rund.add(z[i])); }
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
  for (const k of m.kreise) for (let i = 0; i < k.punkte.length - (k.w ? 1 : 0); i++) {
    const a = k.punkte[i], b = k.punkte[(i + 1) % k.punkte.length];
    const [ax, ay] = zeige(a), [bx, by] = zeige(b), dx = bx - ax, dy = by - ay;
    const t = Math.min(1, Math.max(0, ((maus[0] - ax) * dx + (maus[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
    const q: P3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const d = Math.hypot(ax + dx * t - maus[0], ay + dy * t - maus[1]) + 1;  // bei Gleichstand gewinnt die Ecke
    if (d < bd && abst(q, treffer) < nah) { bd = d; best = { typ: "kreis", p: k.m, kreis: k }; }
  }
  return best;
}

/** Nächste scharfe Kante am Mauszeiger, egal welche Form sie hat */
export function kanteBei(m: Merkmale, treffer: P3, zeige: (p: P3) => [number, number], maus: [number, number], jePx: number, tol = 12): { linie: Linie; i: number; p: P3 } | null {
  let best: { linie: Linie; i: number; p: P3 } | null = null, bd = tol;
  for (const linie of m.zuege) for (let i = 0; i < linie.p.length - (linie.zu ? 0 : 1); i++) {
    const a = linie.p[i], b = linie.p[(i + 1) % linie.p.length], v = [0, 1, 2].map((k) => b[k] - a[k]), t = Math.min(1, Math.max(0, v.reduce((s, x, k) => s + x * (treffer[k] - a[k]), 0) / (v.reduce((s, x) => s + x * x, 0) || 1)));
    const q = a.map((x, k) => x + v[k] * t) as P3; if (abst(q, treffer) > jePx * tol * 2.5) continue;
    const [x, y] = zeige(q), d = Math.hypot(x - maus[0], y - maus[1]); if (d < bd) { bd = d; best = { linie, i, p: q }; }
  }
  return best;
}

/** Hängt das Maß noch an vorhandenen Ecken oder Kreisen? Nach einer Änderung am Teil sonst nicht mehr verwenden. */
export function gueltig(mass: Mass, je: (nummer: string) => Merkmale[]): boolean {
  const punkt = (p: P3, nr: string) => je(nr).some((m) => m.ecken.some((e) => abst(e, p) < 0.02) || m.kreise.some((k) => abst(k.m, p) < 0.02 || (k.w && k.punkte.some((q) => abst(q, p) < 0.02))));
  if (mass.weich) return je(mass.ta).some((m) => m.flaeche.traegt(mass, m.zuege));
  if (mass.art !== "abstand") return je(mass.ta).some((m) => m.kreise.some((k) => abst(k.m, mass.a) < 0.02 && Math.abs(k.r - mass.r!) < 0.01 && (!mass.b || (!!k.mitte && abst(k.mitte, mass.b) < 0.05))));
  return punkt(mass.a, mass.ta) && punkt(mass.b!, mass.tb ?? mass.ta);
}

export function wert(m: Mass): number {
  if (m.art !== "abstand") return m.art === "radius" ? m.r! : 2 * m.r!;
  if (m.richtung === "direkt") return abst(m.a, m.b!);
  const i = { x: 0, y: 1, z: 2 }[m.richtung as "x" | "y" | "z"];
  return Math.abs(m.a[i] - m.b![i]);
}
export const zahl = (v: number) => String(+v.toFixed(2)).replace(".", KOMMA);
export const masstext = (m: Mass) => ({ abstand: "", durchmesser: "Ø", radius: "R" }[m.art] ?? "") + zahl(wert(m));
