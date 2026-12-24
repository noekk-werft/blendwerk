import * as THREE from "three";
import type { P3 } from "./snap";

/** Zwei Achsen in der Ebene quer zu n */
export const quer = (n: P3) => { const N = new THREE.Vector3(...n), U = new THREE.Vector3(Math.abs(n[0]) > 0.9 ? 0 : 1, Math.abs(n[0]) > 0.9 ? 1 : 0, 0).cross(N).normalize(); return { N, U, V: N.clone().cross(U) }; };

/** Ausgleichskreis nach Kåsa: x² + y² = 2ax + 2by + c, lineare Gleichungen 3 × 3. Gibt a, b und den Radius. */
export function ausgleich(q: number[][]): [number, number, number] | null {
  const M = new THREE.Matrix3(), e = M.elements.fill(0), re = new THREE.Vector3();
  for (const [x, y] of q) { const z = x * x + y * y; e[0] += x * x; e[1] += x * y; e[2] += x; e[4] += y * y; e[5] += y; e[8]++; re.x += x * z; re.y += y * z; re.z += z; }
  e[3] = e[1]; e[6] = e[2]; e[7] = e[5];
  if (Math.abs(M.determinant()) < 1e-12) return null;
  const l = re.applyMatrix3(M.invert()), a = l.x / 2, b = l.y / 2;
  return [a, b, Math.sqrt(Math.max(0, l.z + a * a + b * b))];
}
