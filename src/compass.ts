import { tr } from "./i18n";
import * as THREE from "three";

/** Gemeinsame Orientierung für alle 3D-Ansichten (Z oben wie in Blender):
 *  feste Ansichten für die Knopfleiste, ein anklickbares Achsenkreuz und ein Bodenraster. */
export const ANSICHTEN: [string, [number, number, number]][] = [
  ["Iso", [1, -1.2, 0.9]], [tr("Vorne"), [0, -1, 0]], [tr("Hinten"), [0, 1, 0]], [tr("Links"), [-1, 0, 0]], [tr("Rechts"), [1, 0, 0]], [tr("Oben"), [0, -0.001, 1]],
];

const ACHSEN: [string, THREE.Vector3, number][] = [
  ["X", new THREE.Vector3(1, 0, 0), 0xe5484d], ["Y", new THREE.Vector3(0, 1, 0), 0x46a758], ["Z", new THREE.Vector3(0, 0, 1), 0x3e8fe0],
];

function blase(text: string, farbe: number, hell: boolean) {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2);
  g.fillStyle = "#" + farbe.toString(16).padStart(6, "0"); g.globalAlpha = hell ? 0.45 : 1; g.fill(); g.globalAlpha = 1;
  if (text) { g.fillStyle = "#ffffff"; g.font = "bold 34px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 32, 34); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  s.scale.set(0.55, 0.55, 1);
  return s;
}

export class Kompass {
  scene = new THREE.Scene(); cam = new THREE.OrthographicCamera(-1.8, 1.8, 1.8, -1.8, 0.1, 20);
  blasen: THREE.Sprite[] = []; felder: { x: number; y: number; s: number }[] = [];

  constructor() {
    for (const [name, dir, farbe] of ACHSEN) {
      const linie = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), dir.clone().multiplyScalar(1.2)]), new THREE.LineBasicMaterial({ color: farbe }));
      this.scene.add(linie);
      for (const [vz, hell] of [[1, false], [-1, true]] as [number, boolean][]) {
        const b = blase(vz > 0 ? name : "", farbe, hell);
        b.position.copy(dir).multiplyScalar(1.3 * vz);
        b.userData.dir = name === "Z" ? new THREE.Vector3(0, -0.001 * vz, vz) : dir.clone().multiplyScalar(vz);
        b.userData.titel = (vz > 0 ? "+" : "-") + name;
        this.blasen.push(b); this.scene.add(b);
      }
    }
  }

  /** Vor jedem Bild aufrufen, dann je Feld zeichnen. */
  beginne() { this.felder = []; }

  /** Zeichnet das Achsenkreuz unten rechts in ein Feld (Pixel des Renderers, Ursprung unten links). */
  zeichne(r: THREE.WebGLRenderer, kamera: THREE.Camera, ziel: THREE.Vector3, fx: number, fw: number, groesse = 110) {
    const x = fx + fw - groesse - 6, y = 6;
    const d = kamera.position.clone().sub(ziel).normalize();
    this.cam.position.copy(d).multiplyScalar(6); this.cam.up.copy(kamera.up); this.cam.lookAt(0, 0, 0);
    const scissor = r.getScissorTest();
    r.setScissorTest(true); r.setViewport(x, y, groesse, groesse); r.setScissor(x, y, groesse, groesse); r.clearDepth();
    const planes = r.clippingPlanes; r.clippingPlanes = [];
    r.render(this.scene, this.cam);
    r.clippingPlanes = planes; r.setScissorTest(scissor);
    this.felder.push({ x, y, s: groesse });
  }

  /** Klick (Pixel im Canvas, Ursprung oben links): Richtung der getroffenen Achse oder null. */
  treffer(px: number, py: number, hoehe: number): THREE.Vector3 | null {
    const yu = hoehe - py;
    const f = this.felder.find((f) => px >= f.x && px <= f.x + f.s && yu >= f.y && yu <= f.y + f.s);
    if (!f) return null;
    const ndc = new THREE.Vector2(((px - f.x) / f.s) * 2 - 1, ((yu - f.y) / f.s) * 2 - 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.cam);
    const hit = ray.intersectObjects(this.blasen, false)[0];
    return hit ? (hit.object.userData.dir as THREE.Vector3).clone() : new THREE.Vector3(); // Feld getroffen, aber keine Achse
  }
}

/** Bodenraster unter der Hülle (Z oben), Kästchen 10 mm. einheit = Länge von 1 mm in Szenen-Einheiten. */
export function bodenraster(box: THREE.Box3, einheit: number, hell: boolean) {
  const r = box.getSize(new THREE.Vector3()).length() / 2;
  const schritt = 10 * einheit * (r > 500 * einheit ? 10 : 1), n = Math.max(4, Math.ceil((r * 3) / schritt));
  const g = new THREE.GridHelper(n * schritt, n, hell ? 0x9aa3b0 : 0x5a606b, hell ? 0xd0d5dc : 0x30343b);
  g.rotation.x = Math.PI / 2;
  const c = box.getCenter(new THREE.Vector3());
  g.position.set(c.x, c.y, box.min.z - 0.0005 * r);
  g.userData.schritt_mm = schritt / einheit;
  return g;
}
