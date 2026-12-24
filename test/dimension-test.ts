// PLM-26: runde Kanten, Ecken, Einrasten, Gültigkeit und Staffelung der Maße.
import * as THREE from "three";
import { Mass, P3, boegen, fange, gueltig, masstext, merkmale } from "../src/snap";
import { aufsBlatt, staffeln, verteile, Sicht } from "../src/dimension";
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

const dreh = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0.1, 0.2, 0.3);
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
// PLM-57: Platte 80 × 50 × 6 mit zwei runden Ecken R 5 und R 12, dazu ein Langloch und eine angeflachte Welle
const eck = new THREE.Shape(); eck.moveTo(0, 0); eck.lineTo(0.08, 0); eck.lineTo(0.08, 0.045); eck.absarc(0.075, 0.045, 0.005, 0, Math.PI / 2, false); eck.lineTo(0.012, 0.05); eck.absarc(0.012, 0.038, 0.012, Math.PI / 2, Math.PI, false); eck.closePath();
const lang = new THREE.Path(); lang.moveTo(0.03, 0.02); lang.lineTo(0.05, 0.02); lang.absarc(0.05, 0.023, 0.003, -Math.PI / 2, Math.PI / 2, false); lang.lineTo(0.03, 0.026); lang.absarc(0.03, 0.023, 0.003, Math.PI / 2, 1.5 * Math.PI, false); eck.holes.push(lang);
const er = merkmale(new THREE.Mesh(new THREE.ExtrudeGeometry(eck, { depth: 0.006, bevelEnabled: false, curveSegments: 8 }))), rs = er.kreise.map((k) => `${+k.r.toFixed(2)}/${k.w}`).sort();
ok("Bögen: runde Ecken und Langlochenden", rs.join() === "12/90,12/90,3/180,3/180,3/180,3/180,5/90,5/90", rs);
ok("Punkte im Bogen sind keine Ecken", er.ecken.length === 4, er.ecken);
const r5 = er.kreise.find((k) => Math.abs(k.r - 5) < 0.01 && k.m[2] > 5)!, r12 = er.kreise.find((k) => Math.abs(k.r - 12) < 0.01 && k.m[2] > 5)!;
ok("Mitte und Bogenmitte genau", Math.hypot(r5.m[0] - 75, r5.m[1] - 45) < 0.001 && Math.hypot(r5.mitte![0] - 75 - 5 * Math.SQRT1_2, r5.mitte![1] - 45 - 5 * Math.SQRT1_2) < 0.001, [r5.m, r5.mitte]);
ok("Einrasten auf den Bogen, nicht auf seine Sehne", fange(er, [78.5, 48.5, 6], zeige, [785, 485], 0.1)?.typ === "kreis" && fange(er, [77, 46.5, 6], zeige, [770, 465], 0.1) === null);
const mr: Mass = { art: "radius", a: r5.m, b: r5.mitte, r: r5.r, n: r5.n, w: r5.w, ta: "T" }, m12: Mass = { ...mr, a: r12.m, b: r12.mitte, r: r12.r, n: r12.n };
ok("Radius R5, gültig am Teil", masstext(mr) === "R5" && gueltig(mr, () => [er]) && !gueltig({ ...mr, r: 6 }, () => [er]) && !gueltig(mr, () => [m]), masstext(mr));
const br = verteile([mr, m12], sichten).belegung, blatt = aufsBlatt(br[2], sichten[2], 100, 100, 1).map((b) => (b.typ === "kreis" ? [b.text, b.radius, ...b.e.map((v) => +v.toFixed(1))] : []));
ok("Radien in der Draufsicht, Zahl außen an der Ecke", br[2].kreise.length === 2 && JSON.stringify(blatt) === JSON.stringify([["R5", true, 182.1, 97.9], ["R12", true, 100, 100]].map((b) => (b[0] === "R12" ? ["R12", true, +(112 - 17 * Math.SQRT1_2).toFixed(1), +(112 - 17 * Math.SQRT1_2).toFixed(1)] : b))), blatt);
const halbkreis = (mitte: P3, w: number): Mass => ({ art: "radius", a: [30, 50, 6], b: mitte, r: 7, n: [0, 0, 1], w, ta: "T" }), hin = (m: Mass) => { const b = aufsBlatt(verteile([m], sichten).belegung[2], sichten[2], 0, 0, 1)[0]; return b.typ === "kreis" ? [+(b.e[0] - 30).toFixed(1), +b.e[1].toFixed(1)] : []; };
ok("steile Hinweislinie weicht zur Seite aus, bleibt aber am Bogen", JSON.stringify([hin(halbkreis([30, 43, 6], 180)), hin(halbkreis([30, 57, 6], 180)), hin(halbkreis([30, 43, 6], 40))]) === JSON.stringify([[-8, 11.5], [-8, -11.5], [-3.6, 13.5]]), [hin(halbkreis([30, 43, 6], 180)), hin(halbkreis([30, 57, 6], 180)), hin(halbkreis([30, 43, 6], 40))]);
const rw = anEinbau(mr, dreh), rz = aufsTeil(rw, dreh);
ok("Radius an gedrehter Einbaustelle und zurück", masstext(rw) === "R5" && new THREE.Vector3(...rz.b!).distanceTo(new THREE.Vector3(...r5.mitte!)) < 1e-6 && rw.w === 90);
const kreisbogen = (von: number, bis: number, n: number, radius: number): P3[] => Array.from({ length: n + 1 }, (_, i) => { const t = ((von + ((bis - von) * i) / n) * Math.PI) / 180; return [radius * Math.cos(t), radius * Math.sin(t), 2]; });
const welle = boegen(kreisbogen(-140, 140, 28, 4), true); ok("angeflachte Welle: ein Bogen über 180°", welle.length === 1 && welle[0].kreis.w === 280 && Math.abs(welle[0].kreis.r - 4) < 1e-6, welle.map((b) => b.kreis.w));
const schnittbogen = kreisbogen(0, 90, 9, 20); schnittbogen[0] = kreisbogen(6, 90, 1, 20)[0]; schnittbogen.unshift([20, -30, 2]);
const an = boegen(schnittbogen, false); ok("angeschnittener Bogen", an.length === 1 && Math.abs(an[0].kreis.r - 20) < 1e-3 && an[0].kreis.w === 84, an.map((b) => [b.kreis.r, b.kreis.w]));
const teiler = kreisbogen(0, 90, 6, 10); teiler.splice(3, 0, [0, 1, 2].map((i) => (teiler[2][i] + teiler[3][i]) / 2) as P3);
ok("Punkt mitten auf einer Strecke stört nicht", boegen(teiler, false)[0]?.kreis.w === 90);
ok("Ellipse, Kette und flacher Bogen sind keine Bögen", ![kreisbogen(0, 360, 48, 10).slice(0, -1).map((p): P3 => [p[0], p[1] * 0.8, 2]), kreisbogen(0, 90, 2, 10), kreisbogen(0, 20, 8, 10), [[0, 0, 0], [5, 0, 0], [5, 5, 0], [0, 5, 0]] as P3[]].some((p, i) => boegen(p, i === 0 || i === 3).length));
// Auf A3 passt 2:1, mit vielen Maßlinien darunter nur noch 1:1
ok("Maßstab 1:1 auf A4, 2:1 auf A3", plane("A4", 80, 50, 6).f === 1 && plane("A3", 80, 50, 6).f === 2);
ok("Platz für Maßlinien verkleinert den Maßstab", plane("A3", 80, 50, 6, () => [0, 0, 0].map(() => ({ u: 80, r: 0 }))).f === 1);
// PLM-31: Maß an einer um 90° gedrehten Einbaustelle gilt am Teil selbst und umgekehrt
const lochW = anEinbau(loch, dreh);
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
