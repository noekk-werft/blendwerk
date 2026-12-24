// Prüft die Körper für die Schnittflächen ohne Obsidian:  npm test
import * as THREE from "three";
import { geschlossen, koerperVon, schnittpunkt } from "../src/section-cap";

function check(name: string, ok: boolean, detail: unknown) {
  console.log(`${ok ? "OK  " : "FEHL"} ${name}: ${JSON.stringify(detail)}`);
  if (!ok) process.exitCode = 1;
}
const pos = (g: THREE.BufferGeometry) => [...(g.index ? g.toNonIndexed() : g).attributes.position.array];
const quader = (b: number, t: number, h: number, x = 0) => pos(new THREE.BoxGeometry(b, t, h).translate(x, 0, 0));
const umgekehrt = (p: number[]) => { const q: number[] = []; for (let i = 0; i < p.length; i += 9) q.push(...p.slice(i, i + 3), ...p.slice(i + 6, i + 9), ...p.slice(i + 3, i + 6)); return q; };
const kurz = (k: ReturnType<typeof geschlossen>) => ({ dreiecke: k.geo ? k.geo.index!.count / 3 : 0, offen: k.offen });
const wie = (name: string, p: number[], dreiecke: number, offen: boolean) => { const k = kurz(geschlossen(p)); check(name, k.dreiecke === dreiecke && k.offen === offen, k); };

wie("Quader ist geschlossen", quader(10, 20, 30), 12, false);
wie("Quader ohne Deckel bleibt offen", quader(10, 20, 30).slice(18), 0, true);
wie("Rohr ohne Enden bleibt offen", pos(new THREE.CylinderGeometry(5, 5, 20, 32, 1, true)), 0, true);
wie("offener neben geschlossenem Quader: nur der geschlossene", [...quader(10, 10, 10), ...quader(10, 10, 10, 50).slice(9)], 12, true);
// Ein Dreieck einer Seite an der Mitte einer Kante geteilt, der Nachbar nicht: Kante passt nicht, die Fläche ist trotzdem dicht
const q = quader(10, 10, 10), [a, b, c] = [q.slice(0, 3), q.slice(3, 6), q.slice(6, 9)], m = a.map((v, i) => (v + b[i]) / 2);
wie("geteilte Kante zählt nicht als Loch", [...a, ...m, ...c, ...m, ...b, ...c, ...q.slice(9)], 13 + 3, false);
check("leer", geschlossen([]).geo === null, null);

const hohl = geschlossen([...quader(20, 20, 20), ...umgekehrt(quader(10, 10, 10))]).geo, ebene = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
const treffer = (x: number, y: number, von = 50) => schnittpunkt(new THREE.Raycaster(new THREE.Vector3(x + 0.013, y + 0.027, von), new THREE.Vector3(0, 0, -Math.sign(von))), ebene, [hohl]);
check("Klick auf die Wand trifft die Schnittfläche", Math.abs(treffer(7, 1)?.z ?? 9) < 1e-9, treffer(7, 1));
check("Klick in den Hohlraum nicht", treffer(1, 2) === null, null);
check("Klick daneben nicht", treffer(15, 2) === null, null);
check("von der anderen Seite genauso", !!treffer(7, 1, -50) && !treffer(1, 2, -50), null);

const o = new THREE.Group(); o.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2))); o.position.set(5, 0, 0);
const g = koerperVon(o).geo!; g.computeBoundingBox();
check("steht, wo das Modell steht", g.boundingBox!.min.x === 4 && g.boundingBox!.max.x === 6, g.boundingBox!.min.x);
const t0 = Date.now(), kugel = kurz(geschlossen(pos(new THREE.SphereGeometry(50, 720, 360))));
check("eine halbe Million Dreiecke in unter 5 s", !kugel.offen && Date.now() - t0 < 5000, { ...kugel, ms: Date.now() - t0 });
