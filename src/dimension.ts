import { Mass, P3, masstext } from "./snap";

/** PLM-26: eigene Maße auf die drei Ansichten verteilen und außen anordnen. Reine Rechnung, ohne WebGL.
 *  Ansichtskoordinaten: mm am Teil, ab der linken oberen Ecke der Ansicht. */
export interface Sicht { rechts: P3; oben: P3; zu: P3; links: number; hoch: number; nah: number; tief: number; b: number; h: number; /** Schnittebene längs zu: was weiter vorn liegt, ist weggeschnitten */ schnitt?: number;
  /** zusätzlicher Abstand der ersten Maßlinie, damit die Schnittlinie A-A frei bleibt */ frei?: { u: number; r: number } }
interface Ab { p: [number, number]; q: [number, number]; von: number; bis: number; text: string; ebene: number; /** schmales Maß: Zahl vor dem Anfang statt hinter dem Ende */ vor: boolean }
export interface Belegung { unten: Ab[]; rechts: Ab[]; schraeg: Ab[]; kreise: { c: [number, number]; r: number; text: string; /** am offenen Bogen: dessen Mitte und Öffnungswinkel */ m?: [number, number]; w?: number; radius: boolean }[] }
/** Fertig auf dem Blatt: p1/p2 Enden der Maßlinie, q1/q2 Punkte am Teil; oder Kreis mit Hinweislinie bis e */
export type BlattMass = { typ: "linie"; p1: number[]; p2: number[]; q1: number[]; q2: number[]; text: string; vor?: boolean } | { typ: "kreis"; c: number[]; r: number; e: number[]; text: string; /** Radius: ohne Mittellinienkreuz */ radius?: boolean };

const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const ERSTE = 8, WEITER = 7;
export const platz = (ab: Ab[], frei = 0) => (ab.length ? frei + ERSTE + WEITER * Math.max(...ab.map((a) => a.ebene)) + 3 : 0);

export function verteile(masse: Mass[], sichten: Sicht[]): { belegung: Belegung[]; ohne: Mass[] } {
  const belegung = sichten.map((): Belegung => ({ unten: [], rechts: [], schraeg: [], kreise: [] })), ohne: Mass[] = [];
  const lage = (s: Sicht, p: P3): [number, number] => [dot(p, s.rechts) - s.links, s.hoch - dot(p, s.oben)];
  for (const m of masse) {
    const v = m.richtung === "direkt" && m.b ? ([0, 1, 2].map((i) => m.b![i] - m.a[i]) as P3) : m.richtung === "x" ? [1, 0, 0] as P3 : m.richtung === "y" ? [0, 1, 0] as P3 : [0, 0, 1] as P3;
    const l = Math.hypot(...v) || 1, e = v.map((x) => x / l) as P3;
    // Kreis in der Ansicht, die senkrecht daraufschaut; Abstand dort, wo er unverkürzt liegt und die Punkte am weitesten vorn sind
    let best = -1, bw = Infinity;
    sichten.forEach((s, i) => {
      if (m.art !== "abstand" ? Math.abs(dot(m.n!, s.zu)) < 0.9995 : Math.abs(dot(e, s.zu)) > 0.001) return;
      if (s.schnitt !== undefined && [m.a, m.b ?? m.a].some((p) => dot(p, s.zu) > s.schnitt! + 0.01)) return;
      const w = [m.a, m.b ?? m.a].reduce((x, p) => x + (s.nah - dot(p, s.zu)) / (s.tief || 1), 0) + i * 0.01;
      if (w < bw) { bw = w; best = i; }
    });
    if (best < 0) { ohne.push(m); continue; }
    const s = sichten[best], z = belegung[best], p = lage(s, m.a), text = masstext(m);
    if (m.art !== "abstand") { z.kreise.push({ c: p, r: m.r!, text, m: m.b && lage(s, m.b), w: m.w, radius: m.art === "radius" }); continue; }
    const q = lage(s, m.b!), wo = Math.abs(dot(e, s.rechts)) > 0.999 ? "unten" : Math.abs(dot(e, s.oben)) > 0.999 ? "rechts" : "schraeg";
    const i = wo === "rechts" ? 1 : 0, erst = p[i] <= q[i] ? p : q, dann = erst === p ? q : p;
    z[wo].push({ p: erst, q: dann, von: erst[i], bis: dann[i], text, ebene: 0,
      vor: wo === "rechts" || (erst[0] + dann[0]) / 2 > s.b / 2 });  // Zahl immer zur Mitte der Ansicht hin, senkrecht nach oben
  }
  return { belegung, ohne };
}

/** Platz einer Maßlinie längs ihrer Richtung in mm auf dem Blatt, mit außen liegenden Pfeilen und Zahl bei schmalen Maßen */
function raum(k: Ab, f: number): [number, number] {
  const t = k.text.length * 2.8 + 1, l = (k.bis - k.von) * f;
  if (l >= t && l >= 8) return [k.von * f, k.bis * f];
  return k.vor ? [k.von * f - 9 - t, k.bis * f + 7] : [k.von * f - 7, k.bis * f + 9 + t];
}
/** Bedarf rechts neben der Ansicht: gestaffelte Höhenmaße und überstehende Breitenmaße */
export const platzRechts = (b: Belegung, s: Sicht, f: number) => Math.max(platz(b.rechts, s.frei?.r), ...b.unten.map((a) => raum(a, f)[1] - s.b * f + 2), 0);

/** Maßlinien staffeln: kurze innen, lange außen, überlappende nie auf derselben Höhe. f = Maßstab. */
export function staffeln(b: Belegung, f: number) {
  for (const liste of [b.unten, b.rechts]) {
    liste.sort((x, y) => x.bis - x.von - (y.bis - y.von));
    liste.forEach((a, i) => {
      const [v, e] = raum(a, f);
      a.ebene = 0;
      for (const o of liste.slice(0, i)) { const [ov, oe] = raum(o, f); if (v < oe + 1 && e > ov - 1) a.ebene = Math.max(a.ebene, o.ebene + 1); }
    });
  }
}

export function aufsBlatt(b: Belegung, s: Sicht, x: number, y: number, f: number): BlattMass[] {
  const aus: BlattMass[] = [], P = (p: number[]) => [x + p[0] * f, y + p[1] * f];
  for (const a of b.unten) { const h = y + s.h * f + (s.frei?.u ?? 0) + ERSTE + WEITER * a.ebene, q1 = P(a.p), q2 = P(a.q); aus.push({ typ: "linie", p1: [q1[0], h], p2: [q2[0], h], q1, q2, text: a.text, vor: a.vor }); }
  for (const a of b.rechts) { const r = x + s.b * f + (s.frei?.r ?? 0) + ERSTE + WEITER * a.ebene, q1 = P(a.p), q2 = P(a.q); aus.push({ typ: "linie", p1: [r, q1[1]], p2: [r, q2[1]], q1, q2, text: a.text, vor: a.vor }); }
  for (const a of b.schraeg) {  // parallel versetzt, weg von der Mitte der Ansicht
    const q1 = P(a.p), q2 = P(a.q), dx = q2[0] - q1[0], dy = q2[1] - q1[1], l = Math.hypot(dx, dy) || 1;
    let nx = -dy / l, ny = dx / l;
    if (nx * ((q1[0] + q2[0]) / 2 - x - (s.b * f) / 2) + ny * ((q1[1] + q2[1]) / 2 - y - (s.h * f) / 2) < 0) { nx = -nx; ny = -ny; }
    aus.push({ typ: "linie", p1: [q1[0] + nx * ERSTE, q1[1] + ny * ERSTE], p2: [q2[0] + nx * ERSTE, q2[1] + ny * ERSTE], q1, q2, text: a.text });
  }
  // Hinweislinien der Durchmesser und Radien: schräg nach außen, bei gleicher Mitte in verschiedenen Winkeln, Zahlen nicht übereinander.
  // Am offenen Bogen trifft die Linie möglichst seine Mitte. Steht sie dort steil, weicht sie zur Seite aus, damit die Zahl neben dem Pfeil steht.
  const amBogen = (k: Belegung["kreise"][number], i: number, seite: number) => {
    const grad = Math.PI / 180, halb = Math.max(0, (k.w ?? 30) / 2 - 5) * grad, mitte = Math.atan2(k.m![1] - k.c[1], k.m![0] - k.c[0]), steil = Math.abs(Math.sin(mitte)) > 0.85;
    const rechts = Math.abs(Math.cos(mitte)) > 0.05 ? Math.cos(mitte) > 0 : seite > 0, weg = steil ? (rechts === Math.sin(mitte) > 0 ? -35 : 35) : 0;
    return { zu: mitte + Math.min(halb, Math.max(-halb, (weg + [0, 12, -12, 6, -6][i]) * grad)), steil };
  };
  const enden: number[][] = [], mitten: number[][] = [];
  for (const k of [...b.kreise].sort((p, q) => p.r - q.r)) {
    const c = P(k.c), r = k.r * f, sx = k.c[0] >= s.b / 2 ? 1 : -1, sy = k.c[1] > s.h / 2 ? 1 : -1;
    const i = mitten.filter((m) => Math.hypot(m[0] - c[0], m[1] - c[1]) < 1).length % 5, w = ([45, 15, 70, 30, 58][i] * Math.PI) / 180, b = k.m && amBogen(k, i, sx);
    const dx = b ? Math.cos(b.zu) : sx * Math.cos(w), dy = b ? Math.sin(b.zu) : sy * Math.sin(w);
    let l = r + (b && !b.steil ? 5 : 7), e = [0, 0];
    do { e = [c[0] + l * dx, c[1] + l * dy]; l += 4; } while (enden.some((o) => Math.abs(o[1] - e[1]) < 5.5 && Math.abs(o[0] - e[0]) < 16) && l < r + 60);
    enden.push(e); mitten.push(c); aus.push({ typ: "kreis", c, r, e, text: k.text, radius: k.radius });
  }
  return aus;
}
