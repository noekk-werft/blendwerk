import * as THREE from "three";
import { Mass, P3 } from "./snap";
import { huelle } from "./meshes";

/** PLM-31: Einbaulage eines Teils. Aufbau: aussen (verschiebt nur die Explosion) > lage (Einbaustelle aus dem LO) > Modell.
 *  matrix: 16 Zahlen zeilenweise in Metern aus baugruppe.json, fehlt bei Teilen am Ort ihres Modells. */
export function einbauen(modell: THREE.Object3D, matrix?: number[]): THREE.Group {
  const aussen = new THREE.Group(), lage = new THREE.Group();
  if (matrix) lage.matrix.set(...(matrix as Parameters<THREE.Matrix4["set"]>));
  lage.matrixAutoUpdate = false;
  modell.rotation.x = Math.PI / 2;  // GLB ist Y-oben, zurück auf Z-oben wie in Blender
  lage.add(modell); aussen.add(lage); aussen.userData.lage = lage;
  aussen.updateMatrixWorld(true);
  aussen.userData.huelle = new THREE.Box3().setFromObject(aussen);  // Einbaulage, Grundlage der Explosion
  return aussen;
}

export const lageVon = (o: THREE.Object3D): THREE.Matrix4 => (o.userData.lage as THREE.Group | undefined)?.matrix ?? new THREE.Matrix4();

/** Rechnet mit dem Teil am Ort seines Modells (eigen) oder in Einbaulage, beides ohne Explosion, und stellt danach alles zurück. */
export function inLage<T>(objekte: THREE.Object3D[], eigen: boolean, tun: () => T): T {
  const alt = objekte.map((o) => ({ p: o.position.clone(), l: o.userData.lage as THREE.Group | undefined, m: lageVon(o).clone() }));
  try {
    objekte.forEach((o, i) => { o.position.set(0, 0, 0); if (eigen) alt[i].l?.matrix.identity(); o.updateMatrixWorld(true); });
    return tun();
  } finally { objekte.forEach((o, i) => { o.position.copy(alt[i].p); alt[i].l?.matrix.copy(alt[i].m); o.updateMatrixWorld(true); }); }
}

const mm = (m: THREE.Matrix4) => { const k = m.clone(), e = k.elements; e[12] *= 1000; e[13] *= 1000; e[14] *= 1000; return k; };
const punkt = (p: P3, m: THREE.Matrix4) => new THREE.Vector3(...p).applyMatrix4(m).toArray();
const richtung = (p: P3, m: THREE.Matrix4) => new THREE.Vector3(...p).transformDirection(m).toArray();
export const nurVerschoben = (m: THREE.Matrix4) => new THREE.Matrix4().extractRotation(m).elements.every((v, i) => Math.abs(v - (i % 5 ? 0 : 1)) < 1e-6);

/** Maß vom Bild (Einbaulage) auf das Teil selbst umrechnen, damit es für jede Einbaustelle gilt. */
export function aufsTeil(m: Mass, lage: THREE.Matrix4): Mass {
  const u = mm(lage).invert();
  return { ...m, a: punkt(m.a, u), ...(m.b ? { b: punkt(m.b, u) } : {}), ...(m.n ? { n: richtung(m.n, u) } : {}) };
}
/** Umgekehrt: Maß des Teils an einer Einbaustelle zeigen. Bei gedrehtem Einbau wird aus Breite, Tiefe, Höhe ein direktes Maß gleicher Länge. */
export function anEinbau(m: Mass, lage: THREE.Matrix4): Mass {
  const w = mm(lage); let b = m.b, r = m.richtung;
  if (b && r && r !== "direkt" && !nurVerschoben(lage)) { const i = { x: 0, y: 1, z: 2 }[r]; const c = [...m.a] as P3; c[i] = b[i]; b = c; r = "direkt"; }
  return { ...m, richtung: r, a: punkt(m.a, w), ...(b ? { b: punkt(b, w) } : {}), ...(m.n ? { n: richtung(m.n, w) } : {}) };
}
