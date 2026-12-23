import * as THREE from "three";
import { huelle, netze } from "./meshes";

export type ExplosionsArt = "stecken" | "montage" | "radial";

/** Tiefenbild eines Teils längs einer Achse: je Rasterpunkt kleinster und größter Wert, dazu das belegte Feld */
interface Tiefen { min: Float32Array; max: Float32Array; zahl: number; u0: number; u1: number; v0: number; v1: number }
const RASTER = 112, ACHSEN = ["x", "y", "z"] as const;

function tiefenbild(g: THREE.Object3D, achse: number, box: THREE.Box3): Tiefen {
  const t: Tiefen = { min: new Float32Array(RASTER * RASTER).fill(Infinity), max: new Float32Array(RASTER * RASTER).fill(-Infinity), zahl: 0, u0: RASTER, u1: -1, v0: RASTER, v1: -1 };
  const a = ACHSEN[achse], u = ACHSEN[(achse + 1) % 3], v = ACHSEN[(achse + 2) % 3], gr = box.getSize(new THREE.Vector3());
  const fu = RASTER / Math.max(gr[u], 1e-9), fv = RASTER / Math.max(gr[v], 1e-9), p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  netze(g, (m) => {
    const pos = m.geometry.attributes.position, idx = m.geometry.index, n = idx ? idx.count : pos.count;
    for (let i = 0; i + 2 < n; i += 3) {
      const e = p.map((q, k) => { q.fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(m.matrixWorld); return [(q[u] - box.min[u]) * fu - 0.5, (q[v] - box.min[v]) * fv - 0.5, q[a]]; });
      const [A, B, C] = e, det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
      if (Math.abs(det) < 1e-9) continue;  // Fläche steht längs der Achse, ihre Nachbarn decken den Rand ab
      const x0 = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]))), x1 = Math.min(RASTER - 1, Math.floor(Math.max(A[0], B[0], C[0])));
      const y0 = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]))), y1 = Math.min(RASTER - 1, Math.floor(Math.max(A[1], B[1], C[1])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const s = ((x - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (y - A[1])) / det, r = ((B[0] - A[0]) * (y - A[1]) - (x - A[0]) * (B[1] - A[1])) / det;
        if (s < -1e-6 || r < -1e-6 || s + r > 1 + 1e-6) continue;
        const z = A[2] + s * (B[2] - A[2]) + r * (C[2] - A[2]), q = y * RASTER + x;
        if (t.max[q] === -Infinity) { t.zahl++; t.u0 = Math.min(t.u0, x); t.u1 = Math.max(t.u1, x); t.v0 = Math.min(t.v0, y); t.v1 = Math.max(t.v1, y); }
        if (z < t.min[q]) t.min[q] = z;
        if (z > t.max[q]) t.max[q] = z;
      }
    }
  });
  return t;
}

/** Steckrichtungen: Das größte Teil bleibt stehen. Von den übrigen kommt immer das als Nächstes heraus, das sich am freiesten und
 *  auf dem kürzesten Weg in eine der sechs Achsrichtungen ziehen lässt. Rückgabe in der Reihenfolge des Zerlegens. */
function zerlegen(sicht: THREE.Object3D[], alle: THREE.Box3): { basis: THREE.Object3D; folge: { g: THREE.Object3D; achse: number; sinn: number }[] } {
  const gr = alle.getSize(new THREE.Vector3()), s = Math.max(gr.x, gr.y, gr.z), n = sicht.length;
  const raum = (g: THREE.Object3D) => { const d = huelle(g).getSize(new THREE.Vector3()); return d.x * d.y * d.z; };
  const basis = sicht.reduce((a, b) => (raum(b) > raum(a) ? b : a)), mitte = huelle(basis).getCenter(new THREE.Vector3());
  sicht.forEach((g) => g.updateWorldMatrix(true, true));
  // sperre/weg [Teil][Richtung][anderes Teil]: Anteil der Fläche, die das andere Teil versperrt, und Weg bis zum Freiwerden
  const sperre = new Float32Array(n * 6 * n), weg = new Float32Array(n * 6 * n), tol = s * 0.002;
  for (let achse = 0; achse < 3; achse++) {
    const bild = sicht.map((g) => tiefenbild(g, achse, alle));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const a = bild[i], b = bild[j], u0 = Math.max(a.u0, b.u0), u1 = Math.min(a.u1, b.u1), v0 = Math.max(a.v0, b.v0), v1 = Math.min(a.v1, b.v1);
      if (i === j || u0 > u1 || v0 > v1) continue;
      let plus = 0, minus = 0, wp = 0, wm = 0;
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
        const q = v * RASTER + u; if (a.max[q] === -Infinity || b.max[q] === -Infinity) continue;
        const vor = b.max[q] - a.min[q], zurueck = a.max[q] - b.min[q];
        if (vor > tol) { plus++; wp = Math.max(wp, vor); }
        if (zurueck > tol) { minus++; wm = Math.max(wm, zurueck); }
      }
      const k = (i * 6 + achse * 2) * n + j;
      sperre[k] = plus / a.zahl; weg[k] = wp; sperre[k + n] = minus / a.zahl; weg[k + n] = wm;
    }
  }
  const rest = new Set(sicht.map((_, i) => i)), fest = sicht.indexOf(basis), folge: { g: THREE.Object3D; achse: number; sinn: number }[] = [];
  const lage = sicht.map((g) => huelle(g).getCenter(new THREE.Vector3()).sub(mitte).divideScalar(s));
  while (rest.size > 1) {
    let best = Infinity, wer = -1, wohin = 0;
    for (const i of rest) if (i !== fest) for (let r = 0; r < 6; r++) {
      let zu = 0, w = 0; const k = (i * 6 + r) * n;
      for (const j of rest) { zu += sperre[k + j]; w = Math.max(w, weg[k + j]); }
      // Bei Gleichstand dahin, wo das Teil ohnehin sitzt, und lieber nach oben als nach unten
      const preis = 3 * Math.min(1, zu) + w / s - 0.05 * lage[i][ACHSEN[r >> 1]] * (r % 2 ? -1 : 1) - (r === 4 ? 0.002 : 0);
      if (preis < best - 1e-6) { best = preis; wer = i; wohin = r; }
    }
    rest.delete(wer); folge.push({ g: sicht[wer], achse: wohin >> 1, sinn: wohin % 2 ? -1 : 1 });
  }
  return { basis, folge };
}

let merker = { key: "", erg: null as ReturnType<typeof zerlegen> | null };  // der Schieberegler ruft sehr oft mit denselben Teilen auf

/** PLM-16: Teile aus der Einbaulage verschieben (Szene in Metern, Z oben). Grundlage ist userData.huelle, die Hülle in Einbaulage.
 *  Stecken: jedes Teil in der Richtung, in der es sich herausziehen lässt. Montage: nach Höhe sortiert gestapelt (unten bleibt unten).
 *  Radial: weg von der Mitte. grad 0..1. */
export function explosionslage(sicht: THREE.Object3D[], art: ExplosionsArt, grad: number) {
  const alle = new THREE.Box3(); for (const g of sicht) alle.union(huelle(g));
  for (const g of sicht) g.position.set(0, 0, 0);
  if (!grad || alle.isEmpty()) return;
  const groesse = alle.getSize(new THREE.Vector3()), mitte = alle.getCenter(new THREE.Vector3());
  if (art === "stecken") {
    const key = sicht.map((g) => g.uuid).join(); if (merker.key !== key || !merker.erg) merker = { key, erg: zerlegen(sicht, alle) };
    const { basis, folge } = merker.erg!, luft = Math.max(groesse.x, groesse.y, groesse.z) * 0.12;
    const gelegt: { h: THREE.Box3; achse: number; sinn: number; nummer: unknown; start: number; hub: number }[] = [{ h: huelle(basis).clone(), achse: -1, sinn: 0, nummer: null, start: 0, hub: 0 }];
    for (const { g, achse, sinn } of [...folge].reverse()) {  // zuletzt gelöst sitzt am dichtesten
      const h = huelle(g), a = ACHSEN[achse], quer = [ACHSEN[(achse + 1) % 3], ACHSEN[(achse + 2) % 3]], start = sinn > 0 ? h.min[a] : h.max[a];
      // Gleiche Teile auf gleicher Höhe (vier Schrauben) gehen gemeinsam
      const gleich = gelegt.find((b) => b.achse === achse && b.sinn === sinn && !!g.userData.nummer && b.nummer === g.userData.nummer && Math.abs(b.start - start) < 1e-4);
      let hub = gleich?.hub ?? 0;
      if (!gleich) for (const b of gelegt) {
        if ((b.achse >= 0 && (b.achse !== achse || b.sinn !== sinn)) || quer.some((q) => b.h.min[q] >= h.max[q] || b.h.max[q] <= h.min[q])) continue;
        hub = Math.max(hub, (sinn > 0 ? b.h.max[a] - start : start - b.h.min[a]) + luft);
      }
      g.position[a] = hub * sinn * grad;
      gelegt.push({ h: h.clone().translate(new THREE.Vector3().setComponent(achse, hub * sinn)), achse, sinn, nummer: g.userData.nummer, start, hub });
    }
  } else if (art === "montage") {
    // Was von oben durch ein größeres Teil hindurchgeht (Schraube im Deckel), kommt darüber, auch wenn es tiefer hinabreicht
    const flaeche = (h: THREE.Box3) => (h.max.x - h.min.x) * (h.max.y - h.min.y), hoehe = new Map(sicht.map((g) => {
      const h = huelle(g), durch = sicht.map(huelle).filter((b) => h.min.z < b.min.z && h.max.z > b.max.z + 1e-5 && flaeche(h) < flaeche(b) && h.intersectsBox(b));
      return [g, Math.max(h.min.z, ...durch.map((b) => b.min.z + 1e-6))] as const;
    }));
    const reihe = [...sicht].sort((a, b) => hoehe.get(a)! - hoehe.get(b)! || huelle(a).max.z - huelle(b).max.z || String(a.userData.nummer).localeCompare(String(b.userData.nummer)));
    let hub = 0, vorher: THREE.Box3 | null = null, nummer: unknown = null;
    for (const g of reihe) {
      const h: THREE.Box3 = huelle(g);
      // Gleiche Teile auf gleicher Höhe (vier Schrauben) gehen gemeinsam hoch
      const gleich = vorher && !!g.userData.nummer && g.userData.nummer === nummer && Math.abs(vorher.min.z - h.min.z) < 1e-4;
      if (vorher && !gleich) hub += Math.max(groesse.z * 0.25, vorher.max.z - h.min.z + groesse.z * 0.1);  // über das vorige Teil hinweg plus Luft
      g.position.z = hub * grad; vorher = h; nummer = g.userData.nummer;
    }
  } else {
    const s = Math.max(groesse.x, groesse.y, groesse.z);
    sicht.forEach((g, i) => {
      const d = huelle(g).getCenter(new THREE.Vector3()).sub(mitte);
      if (d.length() < s * 0.02) d.set(Math.cos(i * 2.4), Math.sin(i * 2.4), 0.5);  // Teil sitzt mittig: eigene Richtung
      g.position.copy(d.normalize().multiplyScalar(s * 0.8 * grad));
    });
  }
}
