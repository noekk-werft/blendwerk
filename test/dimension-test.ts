// PLM-26: runde Kanten, Ecken, Einrasten, Gültigkeit und Staffelung der Maße.
import * as THREE from "three";
import { Mass, P3, fange, gueltig, masstext, merkmale } from "../src/snap";
import { staffeln, verteile, Sicht } from "../src/dimension";
import { anEinbau, aufsTeil, einbauen, inLage } from "../src/placement";
import { explosionslage } from "../src/explosion";
import { plane } from "../src/threeview";

let fehler = 0;
const ok = (name: string, gut: boolean, info: unknown = "") => { console.log((gut ? "OK   " : "FEHLER ") + name + (info === "" ? "" : ": " + JSON.stringify(info))); if (!gut) fehler++; };

// Platte 80 × 50 × 6 mm mit zwei Bohrungen Ø 5 und Ø 8, Mitten 40 mm auseinander, Angaben in Metern wie im GLB
const form = new THREE.Shape([[0, 0], [0.08, 0], [0.08, 0.05], [0, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)));
for (const [x, r] of [[0.02, 0.0025], [0.06, 0.004]]) { const l = new THREE.Path(); l.absarc(x, 0.025, r, 0, Math.PI * 2, true); form.holes.push(l); }
const platte = new THREE.Mesh(new THREE.ExtrudeGeometry(form, { depth: 0.006, bevelEnabled: false, curveSegments: 24 }));
const m = merkmale(platte), r = m.kreise.map((k) => +(k.r * 2).toFixed(2)).sort();
ok("vier runde Kanten Ø 5 und Ø 8", r.join() === "5,5,8,8", r);
ok("acht Ecken", m.ecken.length === 8, m.ecken.length);
const k5 = m.kreise.find((k) => k.r < 3 && k.m[2] > 5)!, k8 = m.kreise.find((k) => k.r > 3 && k.m[2] > 5)!;
ok("Mitte genau", Math.hypot(k5.m[0] - 20, k5.m[1] - 25, k5.m[2] - 6) < 0.001, k5.m);

// Bohrung Ø 4 durch eine Kuppel R 51,5: Kante liegt auf der Wölbung, muss trotzdem als Kreis erkannt werden
const dom: P3[] = Array.from({ length: 24 }, (_, i) => { const x = 2 * Math.cos((i * Math.PI) / 12), y = 2 * Math.sin((i * Math.PI) / 12); return [x, y, Math.sqrt(51.5 ** 2 - x * x)]; });
const g = new THREE.BufferGeometry(), pk: number[] = [];
dom.forEach((p, i) => { const q = dom[(i + 1) % 24], mm = (v: number[]) => v.map((x) => x / 1000); pk.push(...mm(p), ...mm(q), ...mm([q[0], q[1], 40]), ...mm(p), ...mm([q[0], q[1], 40]), ...mm([p[0], p[1], 40])); });
g.setAttribute("position", new THREE.Float32BufferAttribute(pk, 3));
const dk = merkmale(new THREE.Mesh(g)).kreise.map((k) => +(2 * k.r).toFixed(2));
ok("Bohrung in gewölbter Fläche Ø 4", dk.length === 2 && dk.every((d) => d === 4), dk);
const oval = new THREE.Shape(); oval.absellipse(0, 0, 0.01, 0.008, 0, Math.PI * 2, false, 0);
ok("Ellipse ist kein Kreis", merkmale(new THREE.Mesh(new THREE.ExtrudeGeometry(oval, { depth: 0.002, bevelEnabled: false, curveSegments: 24 }))).kreise.length === 0);

const zeige = (p: P3): [number, number] => [p[0] * 10, p[1] * 10];
ok("Einrasten auf Ecke", fange(m, [79.7, 49.6, 6], zeige, [797, 496], 0.1)?.typ === "ecke");
ok("Einrasten auf runde Kante", fange(m, [22.8, 25, 6], zeige, [228, 250], 0.1)?.typ === "kreis");
ok("Nichts in der Fläche", fange(m, [40, 10, 6], zeige, [400, 100], 0.1) === null);

const loch: Mass = { art: "abstand", richtung: "x", a: k5.m, b: k8.m, ta: "T" }, d8: Mass = { art: "durchmesser", a: k8.m, r: k8.r, n: k8.n, ta: "T" };
ok("Lochabstand 40, Durchmesser Ø8", masstext(loch) === "40" && masstext(d8) === "Ø8", [masstext(loch), masstext(d8)]);
ok("gültig am unveränderten Teil", gueltig(loch, () => [m]) && gueltig(d8, () => [m]));
platte.position.x = 0.001;
ok("ungültig nach Verschieben", !gueltig(loch, () => [merkmale(platte)]) && !gueltig(d8, () => [merkmale(platte)]));

const s = (rechts: P3, oben: P3, zu: P3, links: number, hoch: number, nah: number, tief: number, b: number, h: number): Sicht => ({ rechts, oben, zu, links, hoch, nah, tief, b, h });
const sichten = [s([1, 0, 0], [0, 0, 1], [0, -1, 0], 0, 6, 0, 50, 80, 6), s([0, -1, 0], [0, 0, 1], [-1, 0, 0], -50, 6, 0, 80, 50, 6), s([1, 0, 0], [0, 1, 0], [0, 0, 1], 0, 50, 6, 6, 80, 50)];
const rand: Mass = { art: "abstand", richtung: "x", a: [0, 0, 6], b: k5.m, ta: "T" }, schief: Mass = { art: "abstand", richtung: "direkt", a: [0, 0, 0], b: [80, 50, 6], ta: "T" };
const { belegung, ohne } = verteile([loch, d8, rand, schief], sichten);
ok("Lochmaße in der Draufsicht", belegung[2].unten.length === 2 && belegung[2].kreise.length === 1, belegung.map((b) => [b.unten.length, b.rechts.length, b.kreise.length]));
ok("räumlich schräges Maß wird gemeldet", ohne.length === 1 && ohne[0] === schief);
const vorn: Mass = { art: "abstand", richtung: "z", a: [0, 0, 0], b: [0, 0, 6], ta: "T" };
ok("Höhenmaß in der Vorderansicht", verteile([vorn], sichten).belegung[0].rechts.length === 1);
const geschnitten = [{ ...sichten[0], schnitt: -25 }, sichten[1], sichten[2]];
ok("weggeschnittene Punkte wandern in die Seitenansicht", verteile([vorn], geschnitten).belegung.map((b) => b.rechts.length).join() === "0,1,0");
belegung[2].unten.push({ p: [0, 0], q: [80, 0], von: 0, bis: 80, text: "80", ebene: 0, vor: false }); staffeln(belegung[2], 1);
ok("langes Maß liegt außen", belegung[2].unten.find((a) => a.text === "80")!.ebene > belegung[2].unten.find((a) => a.text === "40")!.ebene, belegung[2].unten.map((a) => [a.text, a.ebene]));
// Auf A3 passt 2:1, mit vielen Maßlinien darunter nur noch 1:1
ok("Maßstab 1:1 auf A4, 2:1 auf A3", plane("A4", 80, 50, 6).f === 1 && plane("A3", 80, 50, 6).f === 2);
ok("Platz für Maßlinien verkleinert den Maßstab", plane("A3", 80, 50, 6, () => [0, 0, 0].map(() => ({ u: 80, r: 0 }))).f === 1);
// PLM-31: Maß an einer um 90° gedrehten Einbaustelle gilt am Teil selbst und umgekehrt
const dreh = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0.1, 0.2, 0.3), lochW = anEinbau(loch, dreh);
ok("gedrehter Einbau: Wert bleibt", masstext(lochW) === masstext(loch) && lochW.richtung === "direkt", [masstext(lochW), lochW.a]);
ok("hin und zurück", new THREE.Vector3(...aufsTeil(lochW, dreh).a).distanceTo(new THREE.Vector3(...loch.a)) < 1e-6);
const stelle = (z: number, nr: string) => { const o = einbauen(platte.clone(), new THREE.Matrix4().makeTranslation(0.2, 0, z).transpose().elements); o.userData.nummer = nr; return o; };
platte.position.set(0, 0, 0);  // oben für das Verschieben geändert
const s1 = stelle(0.01, "A"), s2 = stelle(0.01, "A"), s3 = stelle(0.05, "B");
ok("Einbaulage in der Hülle", Math.abs(s1.userData.huelle.min.x - 0.2) < 1e-6, s1.userData.huelle.min);
ok("eigene Lage nur vorübergehend", inLage([s1], true, () => new THREE.Box3().setFromObject(s1).min.x) < 1e-6 && Math.abs(new THREE.Box3().setFromObject(s1).min.x - 0.2) < 1e-6);
explosionslage([s1, s2, s3], "montage", 1);
ok("gleiche Teile gehen gemeinsam hoch", s1.position.z === s2.position.z && s3.position.z > s1.position.z, [s1.position.z, s2.position.z, s3.position.z]);
// Steckrichtung: Stift steckt von links in einer Buchse, Kappe sitzt davor, zwei Füße unten
const koerper = (geo: THREE.BufferGeometry, x: number, y: number, z: number, nr: string) => { const o = einbauen(new THREE.Mesh(geo), new THREE.Matrix4().makeTranslation(x, y, z).transpose().elements); o.userData.nummer = nr; return o; };
const ring = new THREE.Shape().absarc(0, 0, 0.03, 0, Math.PI * 2); ring.holes.push(new THREE.Path().absarc(0, 0, 0.01, 0, Math.PI * 2, true));
const buchse = koerper(new THREE.ExtrudeGeometry(ring, { depth: 0.06, bevelEnabled: false }).rotateY(Math.PI / 2), 0, 0, 0, "BUCHSE");
const stift = koerper(new THREE.CylinderGeometry(0.009, 0.009, 0.04, 32).rotateZ(Math.PI / 2), 0.015, 0, 0, "STIFT"), kappe = koerper(new THREE.CylinderGeometry(0.02, 0.02, 0.005, 32).rotateZ(Math.PI / 2), -0.0075, 0, 0, "KAPPE");
const fuss = [0.01, 0.05].map((x) => koerper(new THREE.CylinderGeometry(0.005, 0.005, 0.01, 24).rotateX(Math.PI / 2), x, 0, -0.035, "FUSS"));
explosionslage([buchse, stift, kappe, ...fuss], "stecken", 1);
const wo = [buchse, stift, kappe, ...fuss].map((o) => o.position.toArray().map((v) => +v.toFixed(3)));
ok("Basis bleibt, Stift und Kappe nach links, Kappe weiter außen", wo[0].every((v) => !v) && stift.position.x < -0.03 && kappe.position.x < stift.position.x && !stift.position.y && !stift.position.z, wo);
ok("Füße gemeinsam nach unten", fuss[0].position.z < -0.005 && fuss[0].position.z === fuss[1].position.z && !fuss[0].position.x, wo);
process.exit(fehler ? 1 : 0);
