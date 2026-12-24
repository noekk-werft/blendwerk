/** Zwei Stände eines Teils übereinanderlegen. Zwischen zwei Ständen kann der Ursprung gewandert oder das Teil in der Datei gedreht worden sein,
 *  ein direkter Vergleich zeigt dann nur den Versatz. Gesucht wird die Verschiebung, bei der je Achse die meisten Ecken wieder auf gleicher Höhe
 *  liegen (ebene Flächen zählen dabei von selbst am meisten), und nur wenn das deutlich besser passt, dazu eine Drehung um 90 oder 180 Grad. */
export interface Lage { /** Zeilen der Drehmatrix */ dreh: number[][]; schub: number[]; gedreht: boolean }

const STUFE = 0.02, HOECHSTENS = 2500;
interface Achse { min: number; max: number; stufen: [number, number][] }
interface Treffer { d: number; guete: number; /** wo die meisten Ecken passen, auch wenn d davon abweicht */ meiste: number }

/** Verteilung der Ecken auf einer Achse: [Höhe in Stufen, Anteil der Ecken] */
function achse(p: ArrayLike<number>, i: number, vz: number): Achse {
  const m = new Map<number, number>(), n = p.length / 3; let min = Infinity, max = -Infinity;
  for (let k = i; k < p.length; k += 3) { const v = vz * p[k], s = Math.round(v / STUFE); if (v < min) min = v; if (v > max) max = v; m.set(s, (m.get(s) ?? 0) + 1); }
  let stufen = [...m].map(([s, z]): [number, number] => [s, z / n]);
  if (stufen.length > HOECHSTENS) stufen = stufen.sort((a, b) => b[1] - a[1]).slice(0, HOECHSTENS);
  return { min, max, stufen };
}

/** Beste Verschiebung von b auf a. Null gewinnt, solange nichts klar besser ist. */
function schiebe(a: Achse, b: Achse): Treffer {
  const lo = Math.floor((a.min - b.max) / STUFE) - 2, stimmen = new Float32Array(Math.ceil((a.max - b.min) / STUFE) - lo + 4);
  for (const [sa, za] of a.stufen) for (const [sb, zb] of b.stufen) stimmen[sa - sb - lo] += Math.min(za, zb);
  const guete = (k: number) => (k < 1 || k >= stimmen.length - 1 ? 0 : stimmen[k - 1] + stimmen[k] + stimmen[k + 1]);
  const unten = Math.round((a.min - b.min) / STUFE) - lo; let best = 0, wert = 0;
  for (let k = 1; k < stimmen.length - 1; k++) { const w = guete(k) + 0.02 * (1 - Math.abs(k - unten) / stimmen.length); if (w > wert) { wert = w; best = k; } }  // bei Gleichstand auf gleicher Unterkante
  const g = guete(best), g0 = guete(-lo), meiste = (best + lo) * STUFE;
  if (Math.abs(a.min - b.min) < 0.01 || Math.abs(a.max - b.max) < 0.01) return { d: 0, guete: g0, meiste };  // eine Außenseite liegt noch genau dort: der Ursprung ist geblieben
  if (g < 0.25) return { d: a.max < b.min || b.max < a.min ? (a.min + a.max - b.min - b.max) / 2 : 0, guete: g, meiste };
  if (g < 2 * g0) return { d: 0, guete: g0, meiste };
  // innerhalb der Stufe genau: Mittel der passenden Ecken
  const ziel = best + lo; let s = 0, w = 0; const inB = new Map(b.stufen);
  for (const [sa, za] of a.stufen) for (const k of [-1, 0, 1]) { const zb = inB.get(sa - ziel + k); if (zb) { const g = Math.min(za, zb); s += (ziel - k) * g; w += g; } }
  return { d: Math.round((w ? s / w : ziel) * STUFE * 1000) / 1000, guete: g, meiste };
}

/** Anteil der Ecken von b, die nach Drehung und Verschiebung auf einer Ecke von a liegen (auf 0,1 mm, höchstens 2000 Stichproben) */
function decke(a: ArrayLike<number>) {
  const R = 0.1, k = (x: number, y: number, z: number) => ((x + 40000) * 80000 + y + 40000) * 80000 + z + 40000, da = new Set<number>();
  for (let i = 0; i < a.length; i += 3) da.add(k(Math.round(a[i] / R), Math.round(a[i + 1] / R), Math.round(a[i + 2] / R)));
  return (b: ArrayLike<number>, l: { t: Treffer[]; p: number[]; v: number[] }) => {
    const schritt = 3 * Math.max(1, Math.floor(b.length / 6000)); let n = 0, gut = 0;
    for (let i = 0; i < b.length; i += schritt) {
      const [x, y, z] = l.p.map((j, m) => Math.round(((l.v[m] ? -1 : 1) * b[i + j] + l.t[m].d) / R)); let da_ = false;
      for (let q = 0; q < 27 && !da_; q++) da_ = da.has(k(x + (q % 3) - 1, y + (Math.floor(q / 3) % 3) - 1, z + Math.floor(q / 9) - 1));
      n++; if (da_) gut++;
    }
    return gut / n;
  };
}

export function ausrichten(a: ArrayLike<number>, b: ArrayLike<number>): Lage | null {
  if (!a.length || !b.length) return null;
  const A = [0, 1, 2].map((i) => achse(a, i, 1)), B = [1, -1].map((vz) => [0, 1, 2].map((i) => achse(b, i, vz)));
  const tafel = A.map((x) => [0, 1, 2].map((j) => [schiebe(x, B[0][j]), schiebe(x, B[1][j])]));
  const alle: { t: Treffer[]; p: number[]; v: number[]; gerade: boolean; guete: number }[] = [];
  for (const p of [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 1, 0], [1, 2, 0], [2, 0, 1]]) for (let z = 0; z < 8; z++) {
    const v = [z & 1, (z >> 1) & 1, (z >> 2) & 1], gerade = [[0, 1, 2], [1, 2, 0], [2, 0, 1]].some((q) => q.every((x, i) => x === p[i]));
    if ((v[0] + v[1] + v[2]) % 2 !== (gerade ? 0 : 1)) continue;  // Spiegelungen sind keine Drehungen
    const t = p.map((j, i) => tafel[i][j][v[i]]); alle.push({ t, p, v, gerade: !alle.length, guete: t[0].guete + t[1].guete + t[2].guete });
  }
  // Je Achse kann eine falsche Drehung zufällig passen: unter den besten zählt, wie viele Ecken im Raum wirklich aufeinanderliegen
  const liegt = decke(a), so = alle[0], ungedreht = Math.max(liegt(b, so), liegt(b, { ...so, t: so.t.map((x) => ({ ...x, d: x.meiste })) })); let best = so, wert = ungedreht + 0.3;
  if (ungedreht < 0.7) for (const x of alle.slice(1).filter((x) => x.guete > so.guete).sort((x, y) => y.guete - x.guete).slice(0, 8)) { const g = liegt(b, x); if (g > wert) { best = x; wert = g + 0.02; } }
  const { t, p, v } = best, schub = t.map((x) => x.d), gedreht = !best.gerade;
  if (!gedreht && schub.every((x) => Math.abs(x) < 0.005)) return null;
  return { dreh: p.map((j, i) => [0, 1, 2].map((k) => (k === j ? (v[i] ? -1 : 1) : 0))), schub, gedreht };
}
