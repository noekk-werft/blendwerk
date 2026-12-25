import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MeshBVH } from "three-mesh-bvh";
import { netze } from "./meshes";

/** PLM-15: Raumanalyse wie im DMU Navigator. Je Teilepaar: überschneiden sie sich (Schnittlinien),
 *  liegt eines ganz im anderen, oder wie groß ist der kleinste Abstand (Spiel)? Szene in Metern, Ausgabe in mm. */
export interface Paar {
  a: string; b: string;                // Positionen im Baum
  art: "Überschneidung" | "Berührung" | "Einschluss" | "Abstand";
  mm: number;                          // Abstand bzw. Länge der Schnittlinien in mm
  tiefe?: number;                      // größte Eindringtiefe in mm (Überschneidung)
  linien: THREE.Vector3[];             // Schnittlinien als Punktpaare (Welt)
  p1?: THREE.Vector3; p2?: THREE.Vector3; // nächstgelegene Punkte
}

const IDENT = new THREE.Matrix4();

/** Dreiecke eines Teils in Weltkoordinaten; punkte: seine Ecken, möglichst jede nur einmal */
interface Huelle { geo: THREE.BufferGeometry; bvh: MeshBVH; punkte: THREE.BufferAttribute[]; lage: THREE.Matrix4 }

function weltBvh(o: THREE.Object3D): Huelle | null {
  o.updateMatrixWorld(true);
  const da = o.userData.plmBvh as Huelle | undefined; if (da?.lage.equals(o.matrixWorld)) return da;
  const teile: THREE.BufferGeometry[] = [], punkte: THREE.BufferAttribute[] = [];
  netze(o, (m) => {
    if (!m.geometry?.attributes?.position) return;
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", src.attributes.position.clone()); g.applyMatrix4(m.matrixWorld);
    teile.push(g); punkte.push(new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count * 3), 3).copy(m.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(m.matrixWorld));
  });
  if (!teile.length) return null;
  const geo = teile.length === 1 ? teile[0] : mergeGeometries(teile);
  if (!geo) return null;
  const bvh = new MeshBVH(geo); geo.boundsTree = bvh;  // sonst vergleicht die Abstandssuche jedes Dreieck mit jedem
  const r = { geo, bvh, punkte, lage: o.matrixWorld.clone() };
  o.userData.plmBvh = r;
  return r;
}

/** Liegt Punkt p innerhalb der (geschlossenen) Hülle? Strahl zählen, ungerade = innen. */
function innen(bvh: MeshBVH, p: THREE.Vector3) {
  const ray = new THREE.Ray(p, new THREE.Vector3(0.5773, 0.5774, 0.5775).normalize());
  return bvh.raycast(ray, THREE.DoubleSide).length % 2 === 1;
}

/** Größte Eindringtiefe: Punkte von B, die in A liegen (nur im Bereich der Schnittlinien), Abstand zur Oberfläche von A.
 *  Bei sehr feinen Netzen gleichmäßig verteilt nur jeder n-te Punkt, erst wenn dabei nichts eindringt, auch die übrigen.
 *  mitten: statt der Ecken die Mitten der Dreiecke. Zwei gleich breite Leisten schieben sich ineinander, ohne dass eine Ecke im Innern liegt. */
function tiefe(A: Huelle, B: Huelle, box: THREE.Box3, mitten = false) {
  const p = new THREE.Vector3(), hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }, drin: number[] = [];
  const nimm = () => { if (box.containsPoint(p)) drin.push(p.x, p.y, p.z); };
  if (mitten) { const d = B.geo.attributes.position, q = new THREE.Vector3(); for (let i = 0; i + 2 < d.count; i += 3) { p.set(0, 0, 0); for (let e = 0; e < 3; e++) p.add(q.fromBufferAttribute(d, i + e)); p.divideScalar(3); nimm(); } }
  else for (const pos of B.punkte) for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); nimm(); }
  const anzahl = drin.length / 3, schritt = Math.max(1, Math.ceil(anzahl / GENUG)); let max = 0;
  for (let von = 0; von < schritt && von * GENUG < 200000 && max < SPUERBAR; von++) for (let i = von; i < anzahl; i += schritt) {
    p.fromArray(drin, i * 3);
    if (!A.bvh.closestPointToPoint(p, hit) || hit.distance <= max || hit.distance < 1e-6) continue;
    if (innen(A.bvh, p)) max = hit.distance;
  }
  return max;
}
const GENUG = 20000, SPUERBAR = 1e-5;  // Punkte je Durchgang, 0,01 mm in Metern

/** weiter wird vor jedem Paar gefragt (Nummer, Anzahl) und kann Luft holen lassen, damit die Oberfläche nicht stehen bleibt. false bricht ab, das Ergebnis reicht dann bis dahin. */
export async function pruefe(teile: { pos: string; obj: THREE.Object3D }[], bisMm: number, weiter?: (nr: number, von: number) => boolean | Promise<boolean>): Promise<Paar[]> {
  const grenze = bisMm / 1000, aus: Paar[] = [];
  const boxen = teile.map((t) => new THREE.Box3().setFromObject(t.obj)), nah: [number, number][] = [];
  for (let i = 0; i < teile.length; i++) for (let j = i + 1; j < teile.length; j++) if (boxen[i].clone().expandByScalar(grenze).intersectsBox(boxen[j])) nah.push([i, j]);
  for (const [nr, [i, j]] of nah.entries()) {
    if (weiter && !(await weiter(nr + 1, nah.length))) break;
    const A = weltBvh(teile[i].obj), B = weltBvh(teile[j].obj);
    if (!A || !B) continue;
    const linien: THREE.Vector3[] = [], kontakt: THREE.Vector3[] = []; const seg = new THREE.Line3(); let laenge = 0, flaechen = 0;
    const warn = console.warn; console.warn = () => {};  // three-mesh-bvh meldet jede plane Berührung einzeln
    try {
      A.bvh.bvhcast(B.bvh, IDENT, {
        intersectsTriangles: (t1, t2) => {
          if (!t1.intersectsTriangle(t2, seg)) return false;
          if (seg.start.lengthSq() === 0 && seg.end.lengthSq() === 0) {  // in einer Ebene: Flächen liegen aufeinander
            flaechen++; if (kontakt.length < 40000) kontakt.push(t1.a.clone(), t1.b.clone(), t1.b.clone(), t1.c.clone(), t1.c.clone(), t1.a.clone());
          } else { laenge += seg.distance(); if (linien.length < 40000) linien.push(seg.start.clone(), seg.end.clone()); }
          return false;
        },
      });
    } finally { console.warn = warn; }
    if (laenge > 1e-7) {
      // Schnittlinien gibt es auch, wenn Kanten nur auf einer Fläche aufsitzen: erst die Eindringtiefe entscheidet
      const box = new THREE.Box3().setFromPoints(linien).expandByScalar(Math.max(grenze, 0.005));
      let t = Math.max(tiefe(A, B, box), tiefe(B, A, box)) * 1000;
      if (t < SPUERBAR * 1000) t = Math.max(tiefe(A, B, box, true), tiefe(B, A, box, true)) * 1000;
      if (t >= SPUERBAR * 1000) { aus.push({ a: teile[i].pos, b: teile[j].pos, art: "Überschneidung", mm: laenge * 1000, tiefe: t, linien: linien.concat(kontakt) }); continue; }
    }
    if (flaechen || linien.length) { aus.push({ a: teile[i].pos, b: teile[j].pos, art: "Berührung", mm: 0, linien: kontakt.concat(linien) }); continue; }
    const pb = new THREE.Vector3().fromBufferAttribute(B.geo.attributes.position, 0), pa = new THREE.Vector3().fromBufferAttribute(A.geo.attributes.position, 0);
    if (innen(A.bvh, pb) || innen(B.bvh, pa)) { aus.push({ a: teile[i].pos, b: teile[j].pos, art: "Einschluss", mm: 0, linien: [] }); continue; }
    const h1 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }, h2 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
    const r = A.bvh.closestPointToGeometry(B.geo, IDENT, h1, h2, 0, grenze);
    if (r && h1.distance <= grenze) aus.push({ a: teile[i].pos, b: teile[j].pos, art: "Abstand", mm: h1.distance * 1000, linien: [], p1: h1.point.clone(), p2: h2.point.clone() });
  }
  const rang = { "Überschneidung": 0, "Einschluss": 1, "Berührung": 2, "Abstand": 3 };
  return aus.sort((x, y) => rang[x.art] - rang[y.art] || (x.art === "Abstand" ? x.mm - y.mm : (y.tiefe ?? y.mm) - (x.tiefe ?? x.mm)));
}

/** Markierungen für ein Paar: rote Schnittlinien bzw. gelbe Abstandslinie mit Punkten. */
export function markierung(p: Paar, groesse: number): THREE.Group {
  const g = new THREE.Group();
  if (p.linien.length) {
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p.linien), new THREE.LineBasicMaterial({ color: p.art === "Berührung" ? 0xff8c00 : 0xff1a1a, depthTest: false }));
    l.renderOrder = 20; g.add(l);
  }
  if (p.p1 && p.p2) {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([p.p1, p.p2]), new THREE.LineBasicMaterial({ color: 0xd4a000, depthTest: false }));
    l.renderOrder = 20; g.add(l);
    for (const q of [p.p1, p.p2]) {
      const k = new THREE.Mesh(new THREE.SphereGeometry(groesse * 0.006, 12, 8), new THREE.MeshBasicMaterial({ color: 0xd4a000, depthTest: false }));
      k.position.copy(q); k.renderOrder = 21; g.add(k);
    }
  }
  return g;
}
