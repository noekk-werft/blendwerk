import * as THREE from "three";
import { ausgleich, quer } from "./circle";
import { netze } from "./meshes";
import type { Kreis, Mass, P3 } from "./snap";

/** PLM-57: Rundungen ohne scharfe Kante. Das Teil wird an der angeklickten Stelle geschnitten, in der Schnittlinie liegt der Bogen. Alles in mm, Z oben. */
export interface Linie { p: P3[]; zu: boolean }
interface Stueck { a: THREE.Vector3; b: THREE.Vector3; ka: string; kb: string; /** Winkel zwischen Flächennormale und Ebenennormale */ h: number; /** Dreieck */ f: number }
interface Fund { k: Kreis; fehler: number }
const weite = (x: Fund) => x.k.w ?? 360;

const ACHSEN: P3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const V = (p: P3) => new THREE.Vector3(...p);
/** So weit darf eine Rundung vom Kreis abweichen */
const grenze = (r: number) => Math.min(0.06, Math.max(0.008, r * 0.003));
/** Unter diesem Winkel in Grad ist der Radius nicht sicher, bei wenigen Stücken erst recht */
const mindestens = (stuecke: number) => (stuecke < 7 ? 60 : 40);
/** So viel darf sich die Neigung der Fläche gegen die Schnittebene entlang des Bogens ändern, im Bogenmaß */
const SCHWANKUNG = 0.08;

function zurStrecke(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a), t = Math.min(1, Math.max(0, p.clone().sub(a).dot(d) / (d.lengthSq() || 1)));
  return p.distanceTo(d.multiplyScalar(t).add(a));
}

/** Von der Strecke i aus nach beiden Seiten verlängern, solange alle Punkte auf einem Kreis liegen */
function wachse(q: number[][], i: number, zu: boolean) {
  const n = q.length, P = (k: number) => q[((k % n) + n) % n], unten = zu ? -Infinity : 0, oben = zu ? Infinity : n - 1;
  const passt = (a: number, b: number) => {
    if (a < unten || b > oben || b - a >= n) return null;
    const l = Array.from({ length: b - a + 1 }, (_, k) => P(a + k)), sx = l.reduce((x, p) => x + p[0], 0) / l.length, sy = l.reduce((x, p) => x + p[1], 0) / l.length;
    const g = ausgleich(l.map((p) => [p[0] - sx, p[1] - sy])); if (!g || !(g[2] > 0.05)) return null;
    const x = g[0] + sx, y = g[1] + sy, r = g[2], fehler = Math.max(...l.map((p) => Math.abs(Math.hypot(p[0] - x, p[1] - y) - r)));
    // Stücke über 35° sind Ecken, keine Rundung
    return fehler <= grenze(r) && l.every((p, k) => !k || Math.hypot(p[0] - l[k - 1][0], p[1] - l[k - 1][1]) <= 0.62 * r) ? { a, b, x, y, r, fehler } : null;
  };
  let g = passt(i - 1, i + 2) ?? passt(i, i + 3) ?? passt(i - 2, i + 1); if (!g) return null;
  for (let links = 1, rechts = 1; links || rechts;) {
    if (links) { const w = passt(Math.max(unten, g.a - links, g.b - n + 1), g.b); if (w && w.a < g.a) { g = w; links *= 2; } else links >>= 1; }
    if (rechts) { const w = passt(g.a, Math.min(oben, g.b + rechts, g.a + n - 1)); if (w && w.b > g.b) { g = w; rechts *= 2; } else rechts >>= 1; }
  }
  const e = P(g.a), f = P(g.b);
  return { ...g, voll: zu && g.b - g.a === n - 1 && Math.hypot(e[0] - f[0], e[1] - f[1]) <= 0.62 * g.r };
}

/** Doppelte Punkte und Punkte mitten auf einer geraden Strecke weglassen */
function schlank(p: THREE.Vector3[], zu: boolean) {
  const l = p.filter((x, i) => !i || x.distanceTo(p[i - 1]) > 0.002); if (zu && l.length > 1 && l[0].distanceTo(l[l.length - 1]) <= 0.002) l.pop();
  const n = l.length;
  return l.filter((x, i) => (!zu && (i === 0 || i === n - 1)) || x.clone().sub(l[(i + n - 1) % n]).angleTo(l[(i + 1) % n].clone().sub(x)) > 0.003);
}

/** Kreis um die Stelle p im ebenen Linienzug mit der Normalen n */
function kreisUm(roh: THREE.Vector3[], zu: boolean, p: THREE.Vector3, n: P3): Fund | null {
  const l = schlank(roh, zu), z = l.length; if (z < 4) return null;
  let i = 0, nah = Infinity; for (let k = 0; k < (zu ? z : z - 1); k++) { const d = zurStrecke(p, l[k], l[(k + 1) % z]); if (d < nah) { nah = d; i = k; } }
  const { U, V: W } = quer(n), q = l.map((x) => { const d = x.clone().sub(p); return [d.dot(U), d.dot(W)]; }), g = wachse(q, i, zu); if (!g) return null;
  const phi = (k: number) => { const c = q[((k % z) + z) % z]; return Math.atan2(c[1] - g.y, c[0] - g.x); };
  let um = 0; for (let k = g.a; k < g.b; k++) { const d = phi(k + 1) - phi(k); um += d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d; }
  const w = (Math.abs(um) * 180) / Math.PI; if (!g.voll && w < mindestens(g.b - g.a)) return null;
  // Spirale oder Freiform: die beiden Hälften haben verschiedene Radien, einen einzelnen gibt es nicht
  const halb = (g.a + g.b) >> 1, teilradius = (a: number, b: number) => ausgleich(Array.from({ length: b - a + 1 }, (_, k) => { const c = q[(((a + k) % z) + z) % z]; return [c[0] - g.x, c[1] - g.y]; }))?.[2] ?? 0;
  if (!g.voll && g.b - g.a >= 7 && [teilradius(g.a, halb), teilradius(halb, g.b)].some((x) => Math.abs(x / g.r - 1) > 0.03)) return null;
  const m = p.clone().addScaledVector(U, g.x).addScaledVector(W, g.y), h = phi(g.a) + um / 2, mitte = m.clone().addScaledVector(U, Math.cos(h) * g.r).addScaledVector(W, Math.sin(h) * g.r);
  const punkte = Array.from({ length: g.b - g.a + 1 }, (_, k) => l[(((g.a + k) % z) + z) % z].toArray());
  return { k: { m: m.toArray(), r: g.r, n, punkte, ...(g.voll ? {} : { w: +w.toFixed(1), mitte: mitte.toArray() }) }, fehler: g.fehler };
}

/** Bogen an einer scharfen Kante, die nicht gleichmäßig unterteilt ist, zum Beispiel an einer Spirale. i: Strecke im Linienzug */
export function bogenAnKante({ p, zu }: Linie, i: number, stelle: P3): Kreis | null {
  const n = p.length, P = p.map(V), da = (k: number) => zu || (k >= 0 && k < n), idx = (k: number) => ((k % n) + n) % n;
  const N = new THREE.Vector3(), fenster = Array.from({ length: 12 }, (_, k) => i - 5 + k).filter(da).map(idx);
  fenster.forEach((k, j) => N.add(P[k].clone().sub(P[i]).cross(P[fenster[(j + 1) % fenster.length]].clone().sub(P[i])))); if (N.length() < 1e-6) return null;
  N.normalize(); const achse = ACHSEN.find((a) => Math.abs(N.dot(V(a))) > 0.9999); if (achse) N.copy(V(achse));
  const eben = (k: number) => da(k) && Math.abs(P[idx(k)].clone().sub(P[i]).dot(N)) <= 0.02;
  let a = i, b = i; while (b - a < n - 1 && eben(b + 1)) b++; while (b - a < n - 1 && eben(a - 1)) a--;
  return kreisUm(Array.from({ length: b - a + 1 }, (_, k) => P[idx(a + k)]), zu && b - a === n - 1, V(stelle), N.toArray())?.k ?? null;
}

export class Flaeche {
  private netze: { g: THREE.BufferGeometry; m: THREE.Matrix4 }[] = []; private ecken: Float64Array | null = null; private geprueft = new Map<string, boolean>();
  constructor(obj: THREE.Object3D) { const mm = new THREE.Matrix4().makeScale(1000, 1000, 1000); netze(obj, (o) => { this.netze.push({ g: o.geometry, m: mm.clone().multiply(o.matrixWorld) }); }); }

  /** Neun Zahlen je Dreieck, erst beim ersten Bedarf */
  private dreiecke(): Float64Array {
    if (this.ecken) return this.ecken;
    const zahl = this.netze.map(({ g }) => { const n = g.index?.count ?? g.attributes.position.count; return n - (n % 3); }), e = new Float64Array(zahl.reduce((a, b) => a + b, 0) * 3), p = new THREE.Vector3(); let o = 0;
    this.netze.forEach(({ g, m }, k) => { for (let i = 0; i < zahl[k]; i++) { p.fromBufferAttribute(g.attributes.position, g.index ? g.index.getX(i) : i).applyMatrix4(m); e[o++] = p.x; e[o++] = p.y; e[o++] = p.z; } });
    return (this.ecken = e);
  }
  private punkt(f: number, k: number) { const e = this.dreiecke(), i = f * 9 + k * 3; return new THREE.Vector3(e[i], e[i + 1], e[i + 2]); }
  private normale(f: number) { const a = this.punkt(f, 0); return this.punkt(f, 1).sub(a).cross(this.punkt(f, 2).sub(a)).normalize(); }

  /** Schnitt mit der Ebene durch p. Sie liegt um ein Hunderttausendstel daneben, damit sie keinen Punkt genau trifft. */
  private schnitt(p: THREE.Vector3, n: THREE.Vector3): Stueck[] {
    const e = this.dreiecke(), d = n.dot(p) + 1.3e-5, aus: Stueck[] = [], name = (q: THREE.Vector3) => `${Math.round(q.x * 1e3)},${Math.round(q.y * 1e3)},${Math.round(q.z * 1e3)}`;
    for (let i = 0; i < e.length; i += 9) {
      const s = [0, 3, 6].map((k) => e[i + k] * n.x + e[i + k + 1] * n.y + e[i + k + 2] * n.z - d);
      if ((s[0] < 0) === (s[1] < 0) && (s[1] < 0) === (s[2] < 0)) continue;
      const f = i / 9, c = [0, 1, 2].map((k) => this.punkt(f, k)), k = c.map(name), enden: [THREE.Vector3, string][] = [];
      for (const [x, y] of [[0, 1], [1, 2], [2, 0]]) {
        if ((s[x] < 0) === (s[y] < 0)) continue;
        const [u, v] = k[x] < k[y] ? [x, y] : [y, x]; enden.push([c[u].clone().lerp(c[v], s[u] / (s[u] - s[v])), k[u] + "|" + k[v]]);
      }
      aus.push({ a: enden[0][0], b: enden[1][0], ka: enden[0][1], kb: enden[1][1], h: Math.acos(Math.min(1, Math.max(-1, this.normale(f).dot(n)))), f });
    }
    return aus;
  }

  /** Bogen in der Ebene durch p. Nur so weit, wie die Fläche gleich gegen die Ebene geneigt ist: Schräg durch eine Rundung geschnitten entsteht kein Kreis. */
  private bogen(p: THREE.Vector3, n: THREE.Vector3): Fund | null {
    const st = this.schnitt(p, n); let start: Stueck | null = null, nah = 0.5;
    const an = new Map<string, Stueck[]>(); for (const s of st) { const d = zurStrecke(p, s.a, s.b); if (d < nah) { nah = d; start = s; } for (const k of [s.ka, s.kb]) { const l = an.get(k); if (l) l.push(s); else an.set(k, [s]); } }
    if (!start) return null;
    const s0: Stueck = start; let zu = false;
    const lauf = (von: string) => {
      const l: THREE.Vector3[] = []; let s = s0, k = von;
      for (let i = 0; i < 5000; i++) {
        const nb = an.get(k)!; if (nb.length !== 2) break;
        const t = nb[0] === s ? nb[1] : nb[0]; if (t === s0) { zu = true; break; }
        if (Math.abs(t.h - s0.h) > SCHWANKUNG && t.a.distanceTo(t.b) > 0.01) break;
        l.push(t.ka === k ? t.b : t.a); k = t.ka === k ? t.kb : t.ka; s = t;
      }
      return l;
    };
    const vor = lauf(s0.kb); return kreisUm([...(zu ? [] : lauf(s0.ka).reverse()), s0.a, s0.b, ...vor], zu, p, n.toArray());
  }

  /** Alle Rundungen an der Stelle: in den drei Hauptrichtungen und quer zur Rundung selbst */
  rundungen(stelle: P3): Kreis[] {
    const p = V(stelle); let f = -1, nah = 0.2;
    for (const a of ACHSEN) for (const s of this.schnitt(p, V(a))) { const d = zurStrecke(p, s.a, s.b); if (d < nah) { nah = d; f = s.f; } }
    if (f < 0) return [];
    // Durch einen Netzpunkt ist der Schnitt am genauesten, dazwischen liegt die Fläche etwas tiefer
    const nf = this.normale(f), ecke = [0, 1, 2].map((k) => this.punkt(f, k)).sort((a, b) => a.distanceTo(p) - b.distanceTo(p))[0], orte = ecke.distanceTo(p) < 3 ? [p, ecke] : [p];
    const bei = (n: THREE.Vector3, ...hier: THREE.Vector3[]) => {
      const l = hier.map((o) => this.bogen(o, n)).filter((x) => x !== null), lang = Math.max(0, ...l.map(weite));
      return l.filter((x) => weite(x) > lang * 0.9).sort((x, y) => x.fehler - y.fehler)[0] ?? null;
    };
    const roh: Fund[] = [], ebenen: THREE.Vector3[] = [];
    const suche = (n: THREE.Vector3) => { if (ebenen.some((e) => Math.abs(e.dot(n)) > 0.9995)) return; ebenen.push(n); const b = Math.abs(nf.dot(n)) < 0.985 ? bei(n, ...orte) : null; if (b) roh.push(b); };
    for (const a of ACHSEN) suche(V(a));
    for (const x of [...roh]) suche(V(x.k.n).cross(p.clone().sub(V(x.k.m))).normalize());
    const kante = this.weicheKante(f); if (kante) suche(kante);
    // Den wahren Radius zeigt nur ein Schnitt senkrecht zur Fläche. Ein Umfang über einer Verrundung hinge vom Klick ab: an ihr entlang bis zur äußersten Stelle gehen.
    const gerade = (x: Fund) => Math.abs(nf.dot(V(x.k.n))) <= 0.06, funde: Fund[] = [];
    for (const x of roh) {
      const n = V(x.k.n); if (roh.some((y) => weite(y) > weite(x) * 1.3 && Math.abs(n.dot(V(y.k.n))) >= 0.1)) continue;  // nur schräg durch eine größere Rundung geschnitten
      let b: Fund | null = gerade(x) ? x : null;
      for (const y of roh.filter((y) => y !== x && gerade(y) && Math.abs(n.dot(V(y.k.n))) < 0.1)) {
        const m = V(y.k.m), d = n.clone().cross(V(y.k.n)).normalize(); if (d.dot(p.clone().sub(m)) < 0) d.negate();
        if (!y.k.mitte || d.angleTo(V(y.k.mitte).sub(m)) <= ((y.k.w! / 2 + 2) * Math.PI) / 180) b = bei(n, m.addScaledVector(d, y.k.r)) ?? b;
      }
      if (b) funde.push(b);
    }
    // Es bleiben höchstens die beiden Hauptrichtungen, die quer zueinander liegen. An einer Kugel sagt die zweite nichts Neues.
    const aus: Fund[] = [];
    for (const x of funde.sort((x, y) => weite(y) - weite(x))) if (aus.every((y) => Math.abs(V(x.k.n).dot(V(y.k.n))) < 0.1 && (Math.abs(x.k.r - y.k.r) > x.k.r * 0.01 || V(x.k.m).distanceTo(V(y.k.m)) > x.k.r * 0.05))) aus.push(x);
    return aus.map((x) => this.zurAnsicht(x.k, aus.find((y) => y !== x)?.k, p, bei));
  }

  /** Läuft die Verrundung um einen Umfang herum, dieselbe Stelle dort nehmen, wo sie in einer der drei Ansichten liegt: Nur so kommt der Radius auf die Zeichnung. */
  private zurAnsicht(k: Kreis, umfang: Kreis | undefined, p: THREE.Vector3, bei: (n: THREE.Vector3, hier: THREE.Vector3) => Fund | null): Kreis {
    if (!umfang || ACHSEN.some((a) => Math.abs(V(a).dot(V(k.n))) > 0.9995)) return k;
    const n = V(umfang.n), m = V(umfang.m), ab = p.clone().sub(m), h = ab.dot(n), quer = ab.addScaledVector(n, -h), r = quer.length();
    const orte = ACHSEN.map(V).filter((a) => Math.abs(a.dot(n)) < 0.001).flatMap((a) => [1, -1].map((s) => ({ a, d: a.clone().cross(n).multiplyScalar(s) }))).sort((x, y) => x.d.angleTo(quer) - y.d.angleTo(quer));
    for (const { a, d } of orte) { const f = bei(a, m.clone().addScaledVector(n, h).addScaledVector(d, r)); if (f && Math.abs(f.k.r - k.r) < k.r * 0.01) return f.k; }
    return k;
  }

  /** Richtung der Kante zum am stärksten geneigten Nachbarn: Längsrichtung einer Rundung */
  private weicheKante(f: number): THREE.Vector3 | null {
    const e = this.dreiecke(), c = [0, 1, 2].map((k) => this.punkt(f, k)), nf = this.normale(f); let bester: THREE.Vector3 | null = null, w = 0.01;
    for (let i = 0; i < e.length; i += 9) {
      const da = c.filter((q) => [0, 3, 6].some((k) => Math.abs(e[i + k] - q.x) < 1e-3 && Math.abs(e[i + k + 1] - q.y) < 1e-3 && Math.abs(e[i + k + 2] - q.z) < 1e-3));
      if (da.length !== 2) continue;
      const v = nf.angleTo(this.normale(i / 9)); if (v > w && v < 0.61) { w = v; bester = da[1].clone().sub(da[0]).normalize(); }
    }
    return bester;
  }

  /** Liegt der Bogen des Maßes noch auf der Fläche oder einer Kante? */
  traegt(m: Mass, zuege: Linie[]): boolean {
    const key = JSON.stringify([m.a, m.b, m.r, m.n]), alt = this.geprueft.get(key); if (alt !== undefined) return alt;
    const n = V(m.n!), a = V(m.a), U = m.b ? V(m.b).sub(a).normalize() : quer(m.n!).U, W = n.clone().cross(U), halb = (((m.w ?? 360) / 2) * 0.9 * Math.PI) / 180, tol = Math.max(0.05, m.r! * 0.003);
    // Auf dem Bogen liegen nur die Punkte des Netzes, dazwischen verläuft die Linie gerade und etwas weiter innen
    const winkel: number[] = [], nimm = (q: THREE.Vector3) => { const d = q.clone().sub(a); if (Math.abs(d.dot(n)) <= tol && Math.abs(d.length() - m.r!) <= tol) winkel.push(Math.atan2(d.dot(W), d.dot(U))); };
    for (const s of this.schnitt(a, n)) { nimm(s.a); nimm(s.b); } for (const z of zuege) for (const q of z.p) nimm(V(q));
    const gut = Array.from({ length: 11 }, (_, i) => (i / 5 - 1) * halb).every((t) => winkel.some((x) => { const d = Math.abs(x - t) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d) <= 0.32; }));
    this.geprueft.set(key, gut); return gut;
  }
}
