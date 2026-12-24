import * as THREE from "three";
import { netze } from "./meshes";

/** Schnittflächen im Revisionsvergleich (Issue 5). Gefüllt wird auf der Grafikkarte: Ein Zähler je Bildpunkt (Stencil) sagt, ob hinter der
 *  Schnittebene Material liegt. Das folgt dem Regler ohne Rechenzeit, braucht aber geschlossene Körper. Offene lassen wir weg, statt etwas Falsches zu zeigen. */
export interface Koerper { geo: THREE.BufferGeometry | null; /** ein Teil des Modells hat Löcher und bleibt im Schnitt offen */ offen: boolean }

/** Ganzzahlige Schlüssel fortlaufend nummerieren, gleiche bekommen dieselbe Nummer */
class Nummern {
  anzahl = 0; private platz: Int32Array; private maske: number; private wert: Int32Array;
  constructor(max: number, private breite: number) { let n = 16; while (n < max * 2) n *= 2; this.platz = new Int32Array(n).fill(-1); this.maske = n - 1; this.wert = new Int32Array(max * breite); }
  von(...k: number[]) {
    const b = this.breite, w = this.wert; let h = 0;
    for (let i = 0; i < b; i++) h = Math.imul(h ^ k[i], 0x9e3779b1) ^ (h >>> 15);
    for (h = (h ^ (h >>> 13)) & this.maske; ; h = (h + 1) & this.maske) {
      const n = this.platz[h];
      if (n < 0) { for (let i = 0; i < b; i++) w[this.anzahl * b + i] = k[i]; return (this.platz[h] = this.anzahl++); }
      let gleich = true; for (let i = 0; i < b && gleich; i++) gleich = w[n * b + i] === k[i];
      if (gleich) return n;
    }
  }
}
const gruppen = (n: number) => {
  const v = new Int32Array(n).map((_, i) => i), wurzel = (i: number) => { while (v[i] !== i) i = v[i] = v[v[i]]; return i; };
  return { wurzel, verbinde: (a: number, b: number) => { v[wurzel(a)] = wurzel(b); } };
};

/** Geschlossene Körper aus einer Dreiecksliste (je Dreieck neun Zahlen). Haarrisse werden geschlossen, Körper mit richtigen Löchern fallen weg. */
export function geschlossen(p: ArrayLike<number>): Koerper {
  const n = Math.floor(p.length / 9) * 3; let min = Infinity, max = -Infinity;
  for (let i = 0; i < n * 3; i++) { if (p[i] < min) min = p[i]; if (p[i] > max) max = p[i]; }
  if (!n || !isFinite(max - min)) return { geo: null, offen: false };
  const stufe = Math.max(max - min, 1e-6) * 1e-6, punkte = new Nummern(n, 3), id = new Int32Array(n), ort = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const vorher = punkte.anzahl, k = id[i] = punkte.von(Math.round((p[i * 3] - min) / stufe), Math.round((p[i * 3 + 1] - min) / stufe), Math.round((p[i * 3 + 2] - min) / stufe));
    if (k === vorher) for (let j = 0; j < 3; j++) ort[k * 3 + j] = p[i * 3 + j];
  }
  // Jede Kante eines geschlossenen Körpers wird gleich oft in beide Richtungen durchlaufen
  const kanten = new Nummern(n, 2), netto = new Int32Array(n), von = new Int32Array(n), nach = new Int32Array(n), k = gruppen(punkte.anzahl), dreiecke: number[] = [];
  for (let i = 0; i < n; i += 3) {
    const e = [id[i], id[i + 1], id[i + 2]]; if (e[0] === e[1] || e[1] === e[2] || e[0] === e[2]) continue;
    dreiecke.push(...e); k.verbinde(e[0], e[1]); k.verbinde(e[1], e[2]);
    for (let j = 0; j < 3; j++) { const a = e[j], b = e[(j + 1) % 3], x = kanten.von(Math.min(a, b), Math.max(a, b)); von[x] = Math.min(a, b); nach[x] = Math.max(a, b); netto[x] += a < b ? 1 : -1; }
  }
  const kreuz = (o: number, a: number, b: number) => {
    const [x, y, z] = [0, 1, 2].map((j) => ort[a * 3 + j] - ort[o * 3 + j]), [u, v, w] = [0, 1, 2].map((j) => ort[b * 3 + j] - ort[o * 3 + j]);
    return [(y * w - z * v) / 2, (z * u - x * w) / 2, (x * v - y * u) / 2];
  };
  const flaeche = new Float64Array(punkte.anzahl), loch = new Float64Array(punkte.anzahl);
  for (let i = 0; i < dreiecke.length; i += 3) flaeche[k.wurzel(dreiecke[i])] += Math.hypot(...kreuz(dreiecke[i], dreiecke[i + 1], dreiecke[i + 2]));
  // Offene Kanten bilden Ringe, deren Fläche sagt, ob es ein Loch oder nur ein Haarriss ist
  const rand: number[] = [], r = gruppen(punkte.anzahl), ringe = new Map<number, number[]>();
  for (let x = 0; x < kanten.anzahl; x++) if (netto[x]) { rand.push(x); r.verbinde(von[x], nach[x]); }
  for (const x of rand) { const w = r.wurzel(von[x]), s = ringe.get(w) ?? [0, 0, 0]; kreuz(w, von[x], nach[x]).forEach((v, j) => { s[j] += v * netto[x]; }); ringe.set(w, s); }
  for (const [w, s] of ringe) loch[k.wurzel(w)] += Math.hypot(...s);
  const zu = (e: number) => { const w = k.wurzel(e); return loch[w] <= flaeche[w] * 1e-4; };
  const index: number[] = []; let offen = false;
  for (let i = 0; i < dreiecke.length; i += 3) if (zu(dreiecke[i])) index.push(dreiecke[i], dreiecke[i + 1], dreiecke[i + 2]); else offen = true;
  for (const x of rand) if (zu(von[x])) for (let m = Math.abs(netto[x]), w = r.wurzel(von[x]); m > 0; m--) index.push(...(netto[x] > 0 ? [nach[x], von[x]] : [von[x], nach[x]]), w);
  if (!index.length) return { geo: null, offen };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(ort.slice(0, punkte.anzahl * 3), 3)); geo.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
  return { geo, offen };
}

/** Die geschlossenen Körper eines Modells, an der Stelle, an der es in der Szene steht */
export function koerperVon(o: THREE.Object3D): Koerper {
  o.updateMatrixWorld(true);
  const teile: ArrayLike<number>[] = [];
  netze(o, (m) => { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); teile.push(g.applyMatrix4(m.matrixWorld).attributes.position.array); });
  const alle = new Float32Array(teile.reduce((s, t) => s + t.length, 0)); let i = 0;
  for (const t of teile) { alle.set(t, i); i += t.length; }
  return geschlossen(alle);
}

const BEIDSEITIG = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
/** Wo der Strahl auf eine Schnittfläche trifft: Der Punkt liegt im Material, wenn der Strahl danach öfter aus- als eintritt. */
export function schnittpunkt(ray: THREE.Raycaster, ebene: THREE.Plane, koerper: (THREE.BufferGeometry | null | undefined)[]) {
  const p = ray.ray.intersectPlane(ebene, new THREE.Vector3()); if (!p) return null;
  const weit = p.distanceTo(ray.ray.origin);
  return koerper.some((g) => !!g && ray.intersectObject(new THREE.Mesh(g, BEIDSEITIG)).reduce((s, t) => s + (t.distance > weit ? Math.sign(t.face!.normal.dot(ray.ray.direction)) : 0), 0) !== 0) ? p : null;
}

const A = 0x80, ZAEHLER = 0x7f;  // Stencil: oberstes Bit = Material von A, der Rest zählt B
const ohneTreffer = <T extends THREE.Object3D>(o: T, ordnung: number) => { o.raycast = () => {}; o.renderOrder = ordnung; return o; };
/** Füllung mit Schraffur in Modellgröße. ShaderMaterial, weil es die Schnittebene des Renderers nicht beachtet, sonst schnitte sie sich selbst weg. */
const fuellung = (farbe: number, richtung: number, stencil: THREE.ShaderMaterialParameters) => new THREE.ShaderMaterial({
  uniforms: { farbe: { value: new THREE.Color(farbe) }, richtung: { value: richtung }, deckkraft: { value: 1 }, breite: { value: 1 }, abstand: { value: 1 } }, side: THREE.DoubleSide, transparent: true, stencilWrite: true, ...stencil,
  vertexShader: "uniform float breite; varying vec2 ort; void main() { ort = position.xy * breite; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform vec3 farbe; uniform float richtung, deckkraft, abstand; varying vec2 ort;
    void main() {
      float s = (ort.x + richtung * ort.y) / (abstand * 1.4142), b = fwidth(s), d = abs(fract(s) - 0.5);
      float linie = (1.0 - smoothstep(b * 0.5, b * 1.5, d)) * (1.0 - smoothstep(0.12, 0.4, b));
      gl_FragColor = vec4(mix(mix(farbe, vec3(1.0), 0.3), farbe * 0.22, linie), deckkraft);
      #include <colorspace_fragment>
    }` });

export const GRAU = 0xb4b9c1;

/** Die Schnittflächen einer Szene: ein Modell in seiner Farbe oder zwei übereinander, dann grau, was beide haben */
export class Schnittflaechen {
  gruppe = new THREE.Group(); private platten: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = []; private stempel: THREE.Mesh[] = [];
  private nurA?: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private nurB?: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor(szene: THREE.Scene, private farben: [number] | [number, number]) { szene.add(this.gruppe); }

  leeren() { for (const m of [...this.platten, ...this.stempel]) (m.material as THREE.Material).dispose(); this.platten = []; this.stempel = []; this.gruppe.clear(); }

  /** Vor den Modellen gezeichnet (kleine renderOrder), damit durchscheinende Flächen davor richtig darüberliegen */
  setze(...koerper: (THREE.BufferGeometry | null | undefined)[]) {
    this.leeren(); let n = -20;
    const zaehle = (g: THREE.BufferGeometry | null | undefined, maske: number) => {
      if (g) for (const [side, op] of [[THREE.BackSide, THREE.IncrementWrapStencilOp], [THREE.FrontSide, THREE.DecrementWrapStencilOp]] as const)
        this.stempel.push(ohneTreffer(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side, transparent: true, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilWriteMask: maske, stencilFail: op, stencilZFail: op, stencilZPass: op })), n++));
    };
    const platte = (farbe: number, richtung: number, stencil: THREE.ShaderMaterialParameters) => { const m = ohneTreffer(new THREE.Mesh(PLATTE, fuellung(farbe, richtung, stencil)), n++); this.platten.push(m); return m; };
    zaehle(koerper[0], 0xff);
    if (this.farben.length === 1) platte(this.farben[0], 1, { stencilFunc: THREE.NotEqualStencilFunc, stencilRef: 0 });
    else {
      platte(0, 1, { colorWrite: false, depthWrite: false, depthTest: false, stencilFunc: THREE.NotEqualStencilFunc, stencilRef: A, stencilFuncMask: ZAEHLER, stencilZPass: THREE.ReplaceStencilOp });
      zaehle(koerper[1], ZAEHLER);
      this.nurB = platte(this.farben[1], -1, { stencilFunc: THREE.NotEqualStencilFunc, stencilRef: 0, stencilFuncMask: ZAEHLER });  // erst alles von B, das Gemeinsame deckt es gleich zu
      this.nurA = platte(this.farben[0], 1, { stencilFunc: THREE.EqualStencilFunc, stencilRef: A });
      platte(GRAU, 1, { stencilFunc: THREE.LessStencilFunc, stencilRef: A });
    }
    this.gruppe.add(...this.stempel, ...this.platten);
  }

  lage(ebene: THREE.Plane, huelle: THREE.Box3) {
    const mitte = ebene.projectPoint(huelle.getCenter(new THREE.Vector3()), new THREE.Vector3()), breite = huelle.getSize(new THREE.Vector3()).length() * 1.2;
    for (const m of this.platten) {
      m.position.copy(mitte); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ebene.normal); m.scale.setScalar(breite);
      m.material.uniforms.breite.value = breite; m.material.uniforms.abstand.value = breite / 90;
    }
  }

  /** Überblendregler: was es nur in A oder nur in B gibt, blendet mit seinem Modell aus */
  deckkraft(a: number, b: number) {
    for (const [m, d] of [[this.nurA, a], [this.nurB, b]] as const) if (m) { m.visible = d > 0.01; m.material.uniforms.deckkraft.value = d; }
  }
}
const PLATTE = new THREE.PlaneGeometry(1, 1);
