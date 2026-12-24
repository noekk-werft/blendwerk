// Prüft das Übereinanderlegen zweier Stände ohne Obsidian:  npm test
import * as THREE from "three";
import { ausrichten, Lage } from "../src/align";

function check(name: string, ok: boolean, detail: unknown) {
  console.log(`${ok ? "OK  " : "FEHL"} ${name}: ${JSON.stringify(detail)}`);
  if (!ok) process.exitCode = 1;
}
const pos = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g).attributes.position.array;
const quader = (x: number, y: number, z: number, ort = [0, 0, 0]) => new THREE.BoxGeometry(x, y, z).translate(x / 2 + ort[0], y / 2 + ort[1], z / 2 + ort[2]);
const winkel = (h: number) => { const f = new THREE.Shape([[0, 0], [40, 0], [40, 5], [5, 5], [5, h], [0, h]].map(([x, y]) => new THREE.Vector2(x, y))); return new THREE.ExtrudeGeometry(f, { depth: 12, bevelEnabled: false }); };
const nah = (l: Lage | null, s: number[], g = false) => !!l && l.gedreht === g && l.schub.every((v, i) => Math.abs(v - s[i]) < 0.02);

check("gleich bleibt liegen", ausrichten(pos(quader(10, 20, 30)), pos(quader(10, 20, 30))) === null, null);
let l = ausrichten(pos(quader(10, 20, 30)), pos(quader(10, 20, 30, [3.217, -4, 100])));
check("nur verschoben", nah(l, [-3.217, 4, -100]), l);
l = ausrichten(pos(quader(102, 155, 417, [-375, -100, 143])), pos(quader(102, 155, 490, [-371, -104, 49])));
check("verschoben und höher: gleiche Unterkante", nah(l, [-4, 4, 94]), l);
l = ausrichten(pos(winkel(30)), pos(winkel(34)));
check("Schenkel länger, Ursprung gleich", l === null, l);
l = ausrichten(pos(winkel(30)), pos(winkel(30).rotateZ(Math.PI / 2).translate(7, 0, 2)));
const ecke = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return [g.boundingBox!.min, g.boundingBox!.max].flatMap((v) => v.toArray()); };
const zurueck = (q: Lage) => { const [x, y, z] = q.dreh; return winkel(30).rotateZ(Math.PI / 2).translate(7, 0, 2).applyMatrix4(new THREE.Matrix4().set(x[0], x[1], x[2], q.schub[0], y[0], y[1], y[2], q.schub[1], z[0], z[1], z[2], q.schub[2], 0, 0, 0, 1)); };
check("um 90 Grad gedreht", !!l && l.gedreht && ecke(zurueck(l)).every((v, i) => Math.abs(v - ecke(winkel(30))[i]) < 0.02), l);
const dose = (h: number, ort: number) => { const k = quader(100, 70, h, [ort, 0, 0]), s = new THREE.CylinderGeometry(3, 3, 5, 48).rotateX(Math.PI / 2).translate(20 + ort, 20, h - 5); return new Float32Array([...pos(k), ...pos(s)]); };
l = ausrichten(dose(26, 0), dose(28, 5));
check("Rand höher, feine Teile wandern mit: Unterkante bleibt", nah(l, [-5, 0, 0]), l);
const kugel = new THREE.SphereGeometry(20, 60, 40), t0 = Date.now();
l = ausrichten(pos(kugel), pos(kugel.clone().scale(1.05, 1, 1)));
check("runde Form, leicht geändert, bleibt liegen", l === null, l);
l = ausrichten(pos(kugel), pos(kugel.clone().translate(1.234, 0, 0)));
check("runde Form verschoben", nah(l, [-1.234, 0, 0]), l);
console.log(`     ${Date.now() - t0} ms`);
