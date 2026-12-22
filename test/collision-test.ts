// PLM-15: Raumanalyse an Würfeln mit bekanntem Ergebnis, optional an echten Teilen (GLB-Ordner als Argument).
import * as THREE from "three";
import * as fs from "fs";
import * as path from "path";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { pruefe } from "../src/collision";

const mm = 0.001;
const wuerfel = (kante: number, x: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(kante * mm, kante * mm, kante * mm)); m.position.x = x * mm; const g = new THREE.Group(); g.add(m); return g; };
let fehler = 0;
const pruef = (name: string, ok: boolean, info: string) => { console.log((ok ? "OK   " : "FEHL ") + name + ": " + info); if (!ok) fehler++; };

// 10er-Würfel bei 0, zweiter 10er-Würfel mit 0,4 mm Spalt, dritter überlappt den ersten um 2 mm, kleiner Würfel im ersten
let r = pruefe([{ pos: "1", obj: wuerfel(10, 0) }, { pos: "2", obj: wuerfel(10, 10.4) }], 2);
pruef("Spalt 0,4", r.length === 1 && r[0].art === "Abstand" && Math.abs(r[0].mm - 0.4) < 1e-3, JSON.stringify(r.map((p) => [p.art, +p.mm.toFixed(4)])));
r = pruefe([{ pos: "1", obj: wuerfel(10, 0) }, { pos: "3", obj: wuerfel(8, 7) }], 2);  // Ecken 1 mm unter der Oberfläche
pruef("Überlappung 1 mm", r.length === 1 && r[0].art === "Überschneidung" && Math.abs((r[0].tiefe ?? 0) - 1) < 0.01, JSON.stringify(r.map((p) => [p.art, +(p.tiefe ?? 0).toFixed(3)])));
r = pruefe([{ pos: "1", obj: wuerfel(10, 0) }, { pos: "6", obj: wuerfel(10, 10) }], 2);
pruef("aufeinander", r.length === 1 && r[0].art === "Berührung", JSON.stringify(r.map((p) => p.art)));
r = pruefe([{ pos: "1", obj: wuerfel(10, 0) }, { pos: "4", obj: wuerfel(2, 0) }], 2);
pruef("Einschluss", r.length === 1 && r[0].art === "Einschluss", JSON.stringify(r.map((p) => p.art)));
r = pruefe([{ pos: "1", obj: wuerfel(10, 0) }, { pos: "5", obj: wuerfel(10, 15) }], 2);
pruef("weit weg", r.length === 0, String(r.length));

(async () => {
const dir = process.argv[2];
if (dir) {
  const teile: { pos: string; obj: THREE.Object3D }[] = [];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".glb") && (!process.argv[3] || process.argv[3].split(",").some((k) => f.startsWith(k))))) {
    const b = fs.readFileSync(path.join(dir, f));
    const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    const g: THREE.Group = await new Promise((ok, err) => new GLTFLoader().parse(ab, "", (x) => ok(x.scene), err));
    g.rotation.x = Math.PI / 2;
    teile.push({ pos: f.replace(".glb", ""), obj: g });
  }
  const t0 = Date.now();
  for (const p of pruefe(teile, 2)) { const bx = new THREE.Box3().setFromPoints(p.linien.length ? p.linien : [p.p1 ?? new THREE.Vector3()]); console.log(`     ${p.a} ↔ ${p.b}: ${p.art} ${p.mm.toFixed(3)} mm, Tiefe ${(p.tiefe ?? 0).toFixed(3)}, Stelle mm ${bx.min.toArray().map((v) => (v * 1000).toFixed(1))} bis ${bx.max.toArray().map((v) => (v * 1000).toFixed(1))}`); }
  console.log(`     (${teile.length} Teile, ${Date.now() - t0} ms)`);
}
process.exit(fehler ? 1 : 0);
})();
