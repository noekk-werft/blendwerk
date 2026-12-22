import * as THREE from "three";
import { netze } from "./meshes";

/** PLM-25: verdeckte Kanten einer Ansicht als Linienzüge. Knicke über 35° und Umrisse gewölbter Flächen,
 *  davon die Abschnitte, vor denen laut Tiefenpuffer Material liegt. Koordinaten wie im Kamerasystem (Meter). */
export interface Puffer { d: Float32Array; w: number; h: number; links: number; unten: number; pxProM: number }

const KNICK = Math.cos((35 * Math.PI) / 180);

/** Harte Kanten (Knick über 35°, offene Ränder) als Linienzüge, mit umriss auch die Umrisse gewölbter Flächen in Blickrichtung Z.
 *  raster: Punkte, die gerundet auf 1/raster gleich sind, gelten als derselbe. zuege enthält Punktnummern, geschlossen = erster gleich letzter. */
export function linienzuege(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, raster: number, umriss: boolean): { punkte: number[]; zuege: number[][]; offen: number } {
  const a = geometry.attributes.position, idx = geometry.index, n = idx ? idx.count : a.count;
  const p = new THREE.Vector3(), punkte: number[] = [], gleich = new Map<string, number>(), nr = new Int32Array(a.count);
  for (let k = 0; k < a.count; k++) {  // GLB teilt Punkte an harten Kanten auf, hier wieder zusammenführen
    p.fromBufferAttribute(a, k).applyMatrix4(matrix);
    const s = `${Math.round(p.x * raster)},${Math.round(p.y * raster)},${Math.round(p.z * raster)}`;
    let v = gleich.get(s); if (v === undefined) { v = punkte.length / 3; gleich.set(s, v); punkte.push(p.x, p.y, p.z); }
    nr[k] = v;
  }
  const zahl = punkte.length / 3, kanten = new Map<number, number[]>(), normalen: number[] = [];
  for (let t = 0; t + 2 < n; t += 3) {
    const [i, j, k] = [0, 1, 2].map((o) => nr[idx ? idx.getX(t + o) : t + o]);
    if (i === j || j === k || i === k) continue;
    const u = [0, 1, 2].map((o) => punkte[j * 3 + o] - punkte[i * 3 + o]), v = [0, 1, 2].map((o) => punkte[k * 3 + o] - punkte[i * 3 + o]);
    let nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    const l = Math.hypot(nx, ny, nz); if (l < 1e-18) continue;
    nx /= l; ny /= l; nz /= l;
    const f = normalen.length / 3; normalen.push(nx, ny, nz);
    for (const [e, g] of [[i, j], [j, k], [k, i]]) {
      const key = e < g ? e * zahl + g : g * zahl + e, liste = kanten.get(key);
      if (liste) liste.push(f); else kanten.set(key, [f]);
    }
  }
  const nachbarn = new Map<number, number[]>(); let offen = 0;
  for (const [key, f] of kanten) {
    if (f.length % 2) offen++;
    let zeigen = f.length !== 2;
    if (!zeigen) {
      const [q, r] = f, dot = normalen[q * 3] * normalen[r * 3] + normalen[q * 3 + 1] * normalen[r * 3 + 1] + normalen[q * 3 + 2] * normalen[r * 3 + 2];
      const zq = normalen[q * 3 + 2], zr = normalen[r * 3 + 2];
      zeigen = dot < KNICK || (umriss && ((zq > 1e-4 && zr < -1e-4) || (zq < -1e-4 && zr > 1e-4)));
    }
    if (!zeigen) continue;
    const g = key % zahl, e = (key - g) / zahl;
    for (const [x, y] of [[e, g], [g, e]]) { const l = nachbarn.get(x); if (l) l.push(y); else nachbarn.set(x, [y]); }
  }
  // Kanten zu Linienzügen verketten, damit die Strichelung durchläuft
  const benutzt = new Set<number>(), schl = (e: number, g: number) => (e < g ? e * zahl + g : g * zahl + e);
  const zug = (start: number, naechster: number) => {
    const z = [start]; let vor = start, jetzt = naechster; benutzt.add(schl(vor, jetzt));
    for (;;) {
      z.push(jetzt);
      const nb = nachbarn.get(jetzt)!, weiter = nb.length === 2 ? nb.find((k) => k !== vor) : undefined;
      if (weiter === undefined || benutzt.has(schl(jetzt, weiter))) break;
      benutzt.add(schl(jetzt, weiter)); vor = jetzt; jetzt = weiter;
    }
    return z;
  };
  const zuege: number[][] = [];
  for (const nurEnden of [true, false]) for (const [v, nb] of nachbarn) {
    if (nurEnden && nb.length === 2) continue;
    for (const k of nb) if (!benutzt.has(schl(v, k))) zuege.push(zug(v, k));
  }
  return { punkte, zuege, offen };
}

/** Zahl der Kanten, an denen die Oberfläche nicht geschlossen ist (0 = Volumenkörper) */
export function offeneRaender(obj: THREE.Object3D): number {
  let n = 0; obj.updateWorldMatrix(true, true);
  netze(obj, (o) => { n += linienzuege(o.geometry, o.matrixWorld, 1e6, false).offen; });
  return n;
}

export function verdeckteKanten(meshes: { geometry: THREE.BufferGeometry; zuSicht: THREE.Matrix4 }[], b: Puffer, tol: number, minLaenge: number): number[][] {
  const aus: number[][] = [], schritt = 1.5 / b.pxProM;
  // Verdeckt, wenn an der Stelle und ringsum etwas näher liegt. Das Umfeld verhindert Strichel direkt an sichtbaren Kanten.
  const vorne = (x: number, y: number, z: number) => {
    const px = Math.round((x - b.links) * b.pxProM), py = Math.round((y - b.unten) * b.pxProM);
    for (const [ax, ay] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const xx = px + ax, yy = py + ay;
      if (xx < 0 || yy < 0 || xx >= b.w || yy >= b.h) return false;
      const i = (yy * b.w + xx) * 4;
      if (!b.d[i + 3] || b.d[i + 2] <= z + tol) return false;
    }
    return true;
  };
  // Deckungsgleiche Kanten (z. B. Ober- und Unterkante einer Bohrung) nur einmal, sonst füllen sich die Lücken der Strichelung
  const bw = (b.w >> 1) + 1, bh = (b.h >> 1) + 1, belegt = new Uint8Array(bw * bh);
  const zelle = (x: number, y: number) => [Math.round((x - b.links) * b.pxProM) >> 1, Math.round((y - b.unten) * b.pxProM) >> 1];
  for (const m of meshes) {
    const { punkte, zuege } = linienzuege(m.geometry, m.zuSicht, 1e6, true);
    for (const z of zuege) {
      let teil: number[] = [], lang = 0; const spur: number[][] = [];
      const ende = () => { if (teil.length >= 4 && lang >= minLaenge) aus.push(teil); teil = []; lang = 0; };
      for (let s = 0; s + 1 < z.length; s++) {
        const A = z[s] * 3, B = z[s + 1] * 3, dx = punkte[B] - punkte[A], dy = punkte[B + 1] - punkte[A + 1], dz = punkte[B + 2] - punkte[A + 2];
        const l = Math.hypot(dx, dy), teile = Math.max(1, Math.ceil(l / schritt));
        for (let q = 0; q < teile; q++) {
          const f0 = q / teile, f1 = (q + 1) / teile, fm = (f0 + f1) / 2;
          const mx = punkte[A] + dx * fm, my = punkte[A + 1] + dy * fm;
          if (!vorne(mx, my, punkte[A + 2] + dz * fm)) { ende(); continue; }
          const c = zelle(mx, my); if (belegt[c[1] * bw + c[0]]) { ende(); continue; }
          spur.push(c);
          if (!teil.length) teil.push(punkte[A] + dx * f0, punkte[A + 1] + dy * f0);
          // innerhalb einer geraden Kante den Endpunkt nur verschieben
          if (q > 0 && teil.length >= 4) teil.length -= 2;
          teil.push(punkte[A] + dx * f1, punkte[A + 1] + dy * f1); lang += l / teile;
        }
      }
      ende();
      for (const [cx, cy] of spur) for (let yy = Math.max(0, cy - 1); yy <= Math.min(bh - 1, cy + 1); yy++) for (let xx = Math.max(0, cx - 1); xx <= Math.min(bw - 1, cx + 1); xx++) belegt[yy * bw + xx] = 1;
    }
  }
  return aus;
}
