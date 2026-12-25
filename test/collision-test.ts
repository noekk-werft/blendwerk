// PLM-15: Raumanalyse an Würfeln mit bekanntem Ergebnis, optional an echten Teilen (GLB-Ordner als Argument).
import * as THREE from "three";
import * as fs from "fs";
import * as path from "path";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { pruefe } from "../src/collision";
import { einbauen } from "../src/placement";

const mm = 0.001;
const wuerfel = (kante: number, x: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(kante * mm, kante * mm, kante * mm)); m.position.x = x * mm; const g = new THREE.Group(); g.add(m); return g; };
let fehler = 0;
const pruef = (name: string, ok: boolean, info: string) => { console.log((ok ? "OK   " : "FEHL ") + name + ": " + info); if (!ok) fehler++; };

// 10er-Würfel bei 0, zweiter 10er-Würfel mit 0,4 mm Spalt, dritter überlappt den ersten um 2 mm, kleiner Würfel im ersten
(async () => {
let r = await pruefe([{ pos: "1", obj: wuerfel(10, 0) }, { pos: "2", obj: wuerfel(10, 10.4) }], 2);
pruef("Spalt 0,4", r.length === 1 && r[0].art === "Abstand" && Math.abs(r[0].mm - 0.4) < 1e-3, JSON.stringify(r.map((p) => [p.art, +p.mm.toFixed(4)])));
r = await pruefe([{ pos: "1", obj: wuerfel(10, 0) }, { pos: "3", obj: wuerfel(8, 7) }], 2);  // Ecken 1 mm unter der Oberfläche
pruef("Überlappung 1 mm", r.length === 1 && r[0].art === "Überschneidung" && Math.abs((r[0].tiefe ?? 0) - 1) < 0.01, JSON.stringify(r.map((p) => [p.art, +(p.tiefe ?? 0).toFixed(3)])));
r = await pruefe([{ pos: "1", obj: wuerfel(10, 0) }, { pos: "6", obj: wuerfel(10, 10) }], 2);
pruef("aufeinander", r.length === 1 && r[0].art === "Berührung", JSON.stringify(r.map((p) => p.art)));
r = await pruefe([{ pos: "1", obj: wuerfel(10, 0) }, { pos: "7", obj: wuerfel(10, 6) }], 2);
pruef("gleich breite Teile ineinandergeschoben", r.length === 1 && r[0].art === "Überschneidung" && (r[0].tiefe ?? 0) > 3, JSON.stringify(r.map((p) => [p.art, p.tiefe])));
r = await pruefe([{ pos: "1", obj: wuerfel(10, 0) }, { pos: "4", obj: wuerfel(2, 0) }], 2);
pruef("Einschluss", r.length === 1 && r[0].art === "Einschluss", JSON.stringify(r.map((p) => p.art)));
r = await pruefe([{ pos: "1", obj: wuerfel(10, 0) }, { pos: "5", obj: wuerfel(10, 15) }], 2);
pruef("weit weg", r.length === 0, String(r.length));
const wander = wuerfel(8, 15); r = await pruefe([{ pos: "1", obj: wuerfel(10, 0) }, { pos: "5", obj: wander }], 2); wander.children[0].position.x = 7 * mm;
r = await pruefe([{ pos: "1", obj: wuerfel(10, 0) }, { pos: "5", obj: wander }], 2);
pruef("verschobenes Teil wird an der neuen Stelle geprüft", r.length === 1 && Math.abs((r[0].tiefe ?? 0) - 1) < 0.01, JSON.stringify(r.map((p) => [p.art, p.tiefe])));
const kugel = (x: number) => { const m = new THREE.Mesh(new THREE.SphereGeometry(10 * mm, 512, 256)); m.position.x = x * mm; const g = new THREE.Group(); g.add(m); return g; };  // rund 130.000 Ecken
const t1 = Date.now(); r = await pruefe([{ pos: "1", obj: kugel(0) }, { pos: "2", obj: kugel(15) }], 2);
pruef("feine Kugeln, 5 mm ineinander", r.length === 1 && Math.abs((r[0].tiefe ?? 0) - 5) < 0.02, `${r[0]?.tiefe?.toFixed(3)} mm in ${Date.now() - t1} ms`);
let gefragt = 0; r = await pruefe([0, 1, 2, 3].map((i) => ({ pos: String(i), obj: wuerfel(10, i * 9) })), 2, (nr) => { gefragt = nr; return nr < 3; });
pruef("Abbruch behält, was schon geprüft ist", gefragt === 3 && r.length === 2, `${gefragt}, ${r.length}`);

const dir = process.argv[2];
if (dir) {
  const teile: { pos: string; obj: THREE.Object3D }[] = [], json = path.join(dir, "baugruppe.json");
  const lade = (f: string) => {
    let b = fs.readFileSync(path.join(dir, f)); const ende = 20 + b.readUInt32LE(12), j = JSON.parse(b.subarray(20, ende).toString());
    for (const k of ["materials", "textures", "images", "samplers"]) delete j[k];  // Bilder kann Node nicht laden, für die Form zählen sie nicht
    for (const m of j.meshes ?? []) for (const p of m.primitives) { delete p.material; delete p.extensions; }
    let text = Buffer.from(JSON.stringify(j)); text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, " ")]);
    const kopf = Buffer.from(b.subarray(0, 20)); kopf.writeUInt32LE(20 + text.length + b.length - ende, 8); kopf.writeUInt32LE(text.length, 12); b = Buffer.concat([kopf, text, b.subarray(ende)]);
    return new Promise<THREE.Group>((ok, err) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, "", (x) => ok(x.scene), err));
  };
  if (fs.existsSync(json)) {  // ganze Baugruppe in Einbaulage
    const da = new Map<string, THREE.Group>();
    for (const k of JSON.parse(fs.readFileSync(json, "utf-8")).knoten as { pos: string; name: string; glb: string | null; offen: boolean; matrix?: number[] }[]) {
      if (!k.glb || k.offen) continue;
      if (!da.has(k.glb)) da.set(k.glb, await lade(k.glb));
      teile.push({ pos: `${k.pos} ${k.name}`, obj: einbauen(da.get(k.glb)!.clone(), k.matrix) });
    }
  } else for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".glb") && (!process.argv[3] || process.argv[3].split(",").some((k) => f.startsWith(k))))) {
    const g = await lade(f);
    g.rotation.x = Math.PI / 2;
    teile.push({ pos: f.replace(".glb", ""), obj: g });
  }
  const t0 = Date.now(); let t1 = t0;
  for (const p of await pruefe(teile, 2, (nr, von) => { if (Date.now() - t1 > 2000) console.log(`     Paar ${nr - 1} von ${von}: ${Date.now() - t1} ms`); t1 = Date.now(); return true; })) { const bx = new THREE.Box3().setFromPoints(p.linien.length ? p.linien : [p.p1 ?? new THREE.Vector3()]); console.log(`     ${p.a} ↔ ${p.b}: ${p.art} ${p.mm.toFixed(3)} mm, Tiefe ${(p.tiefe ?? 0).toFixed(3)}, Stelle mm ${bx.min.toArray().map((v) => (v * 1000).toFixed(1))} bis ${bx.max.toArray().map((v) => (v * 1000).toFixed(1))}`); }
  console.log(`     (${teile.length} Teile, ${Date.now() - t0} ms)`);
}
process.exit(fehler ? 1 : 0);
})();
