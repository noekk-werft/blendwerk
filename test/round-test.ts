// PLM-57: Rundungen ohne scharfe Kante. Schnitt an der angeklickten Stelle, Bogen darin, Gültigkeit nach einer Änderung.
import * as THREE from "three";
import { Kreis, P3, gueltig, kanteBei, kreismass, masstext, merkmale } from "../src/snap";
import { bogenAnKante } from "../src/surface";

let fehler = 0;
const ok = (name: string, gut: boolean, info: unknown = "") => { console.log((gut ? "OK   " : "FEHLER ") + name + (info === "" ? "" : ": " + JSON.stringify(info))); if (!gut) fehler++; };
const teil = (g: THREE.BufferGeometry) => merkmale(new THREE.Mesh(g.scale(0.001, 0.001, 0.001)));
const text = (k: Kreis[]) => k.map((x) => masstext(kreismass(x, "T")));

// Klotz 60 × 40 × 30 mm, senkrechte Ecken mit R 8 verrundet
const eckig = (r: number) => { const f = new THREE.Shape(); f.moveTo(r, 0); f.lineTo(60 - r, 0); f.absarc(60 - r, r, r, -Math.PI / 2, 0); f.lineTo(60, 40 - r); f.absarc(60 - r, 40 - r, r, 0, Math.PI / 2); f.lineTo(r, 40); f.absarc(r, 40 - r, r, Math.PI / 2, Math.PI); f.lineTo(0, r); f.absarc(r, r, r, Math.PI, Math.PI * 1.5); return teil(new THREE.ExtrudeGeometry(f, { depth: 30, bevelEnabled: false, curveSegments: 12 })); };
const klotz = eckig(8), s = Math.SQRT1_2, ecke: P3 = [52 + 8 * s, 8 - 8 * s, 15], k = klotz.flaeche.rundungen(ecke);
ok("verrundete Ecke: genau R8 in der Draufsicht", text(k).join() === "R8" && Math.abs(k[0].n[2]) > 0.9999, text(k));
ok("Mitte genau", !!k[0] && Math.hypot(k[0].m[0] - 52, k[0].m[1] - 8) < 0.01, k[0]?.m);
ok("ebene Fläche: nichts", klotz.flaeche.rundungen([30, 0, 15]).length === 0 && klotz.flaeche.rundungen([30, 20, 30]).length === 0);
ok("neben dem Teil: nichts", klotz.flaeche.rundungen([30, -5, 15]).length === 0);
const mass = { ...kreismass(k[0], "T"), weich: true };
ok("Maß gültig am unveränderten Teil", gueltig(mass, () => [klotz]));
ok("Maß ungültig nach Änderung auf R 10", !gueltig(mass, () => [eckig(10)]));

const kugel = teil(new THREE.SphereGeometry(20, 64, 32)).flaeche.rundungen([20 * Math.cos(0.7), 20 * Math.sin(0.7) * 0.6, 20 * Math.sin(0.7) * 0.8]);
ok("Kugel: ein Maß, Ø40", kugel.length === 1 && Math.abs(kugel[0].r - 20) < 0.1, text(kugel));
const ring = teil(new THREE.TorusGeometry(30, 5, 48, 128)), aussen = ring.flaeche.rundungen([35, 0, 0]);
ok("Ring außen: Ø70 und Ø10", text(aussen).sort().join() === "Ø10,Ø70", text(aussen));
const schraeg = ring.flaeche.rundungen([(30 + 5 * s) * s, (30 + 5 * s) * s, 5 * s]).map((x) => +x.r.toFixed(1)).sort((a, b) => a - b);
ok("Ring schräg angeklickt: 5 und der größte Umlaufkreis 35", schraeg.join() === "5,35", schraeg);
const lage = ring.flaeche.rundungen([(30 + 5 * s) * 0.6, (30 + 5 * s) * 0.8, 5 * s]).find((x) => x.r < 6)!;
ok("Querschnitt rückt in eine Ansicht", !!lage && Math.max(...lage.n.map(Math.abs)) > 0.9999 && Math.hypot(...lage.m) - 30 < 0.05, lage && [lage.n, lage.m]);
const kegel = teil(new THREE.CylinderGeometry(10, 20, 40, 64)).flaeche.rundungen([0, 5, 13.75]);
ok("Kegel: nichts, der Umfang hängt vom Klick ab", kegel.length === 0, text(kegel));
const wanne = new THREE.CylinderGeometry(12, 12, 40, 72); wanne.rotateX(0.4);
const w = teil(wanne).flaeche.rundungen([12, 0, 0]);
ok("Schräger Zylinder: Ø24 quer zur Achse, keine Ellipse", w.length === 1 && Math.abs(w[0].r - 12) < 0.03, text(w));
const ei = new THREE.SphereGeometry(20, 96, 48); ei.scale(1, 0.6, 1);
const e = teil(ei).flaeche.rundungen([20 * s, 12 * s, 0]).filter((x) => Math.abs(x.n[2]) > 0.99);
ok("Ellipse ist keine Rundung über 40°", e.length === 0, text(e));

// Rinne entlang einer Spirale: ungleich unterteilt, deshalb kein Kreis unter den runden Kanten
const f = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const t = (i + 0.35 * Math.sin(i * 2.1)) * (Math.PI / 40); f[i ? "lineTo" : "moveTo"](25 * Math.cos(t), 25 * Math.sin(t)); }
const scheibe = teil(new THREE.ExtrudeGeometry(f, { depth: 5, bevelEnabled: false })), st: P3 = [0, 25, 5];
const kb = kanteBei(scheibe, st, (p) => [p[0] * 10, p[1] * 10], [2, 251], 0.1), b = kb && bogenAnKante(kb.linie, kb.i, kb.p);
ok("ungleich unterteilte Kante: R 25", !scheibe.kreise.some((x) => Math.abs(x.r - 25) < 1) && !!b && Math.abs(b.r - 25) < 0.05 && Math.abs(b.w! - 180) < 2, [scheibe.kreise.length, b && b.r, b && b.w]);
ok("Maß an der Kante gültig", !!b && gueltig({ ...kreismass(b, "T"), weich: true }, () => [scheibe]));

if (fehler) { console.log(fehler + " Fehler"); process.exit(1); }
console.log("alles in Ordnung");
