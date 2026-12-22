// Prüft die Abweichungsberechnung ohne Obsidian:  npm test  oder  node scripts/test.mjs a.stl b.stl
import * as THREE from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import * as fs from "fs";
import { worldGeometry, signedDeviation } from "../src/deviation";

function check(name: string, ok: boolean, detail: string) {
  console.log(`${ok ? "OK  " : "FEHL"} ${name}: ${detail}`);
  if (!ok) process.exitCode = 1;
}
const f = (v: number) => v.toFixed(3);
const range = (d: Float32Array) => { let mn = Infinity, mx = -Infinity; for (const v of d) { if (v < mn) mn = v; if (v > mx) mx = v; } return [mn, mx]; };

// Würfel 10 mm gegen 12 mm, gleiche Mitte: B liegt überall 1 mm (Ecken √3) außerhalb
const a = worldGeometry(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10)))!;
const b = worldGeometry(new THREE.Mesh(new THREE.BoxGeometry(12, 12, 12)))!;
let [mn, mx] = range(signedDeviation(a, b));
check("größer = positiv", mn > 0.99 && mx < 1.74, `min ${f(mn)}, max ${f(mx)}`);
[mn, mx] = range(signedDeviation(b, a));
check("kleiner = negativ", mx < -0.99 && mn > -1.74, `min ${f(mn)}, max ${f(mx)}`);
[mn, mx] = range(signedDeviation(a, a.clone()));
check("gleich = 0", Math.max(-mn, mx) < 1e-6, `min ${f(mn)}, max ${f(mx)}`);
// verschoben: +2 mm in X, Fläche bei +X liegt außen, Mitte der Fläche bei −X 2 mm innen (unterteilt, damit es dort Punkte gibt)
const s = worldGeometry(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10, 4, 4, 4).translate(2, 0, 0)))!;
[mn, mx] = range(signedDeviation(a, s));
check("verschoben ±2", Math.abs(mx - 2) < 1e-3 && Math.abs(mn + 2) < 1e-3, `min ${f(mn)}, max ${f(mx)}`);

const [fa, fb] = process.argv.slice(2);
if (fa && fb) {
  const load = (p: string) => { const buf = fs.readFileSync(p); return new THREE.Mesh(new STLLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer)); };
  const t0 = Date.now();
  const dd = signedDeviation(worldGeometry(load(fa))!, worldGeometry(load(fb))!);
  const abs = Float32Array.from(dd, Math.abs).sort();
  [mn, mx] = range(dd);
  console.log(`Datei: ${dd.length} Punkte in ${Date.now() - t0} ms, max +${f(mx)} mm, min ${f(mn)} mm, Median |d| ${f(abs[abs.length >> 1])} mm, 98 % ≤ ${f(abs[Math.floor(abs.length * 0.98)])} mm`);
}
