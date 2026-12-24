import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { netze, Netz } from "./meshes";

/** PLM-54: Jedes Netz der 3D-Ansicht hat zwei Materialien, die Farbe seines Teils und das Material aus Blender. Der Umschalter tauscht nur, geladen wird einmal. */
type Stoff = THREE.MeshStandardMaterial;
interface Grund { leucht: number; opacity: number; transparent: boolean; depthWrite: boolean }
const stoffe = new WeakMap<Netz, { teil: Stoff; echt: Stoff }>();  // nicht in userData, das würde beim Kopieren samt Bildern zu Text

function ausBlender(roh: Stoff): Stoff {
  const m = roh.emissive ? roh.clone() : new THREE.MeshStandardMaterial({ name: roh.name, color: roh.color, map: roh.map, transparent: roh.transparent, opacity: roh.opacity, vertexColors: roh.vertexColors });
  m.side = THREE.DoubleSide;
  const glas = m as THREE.MeshPhysicalMaterial;
  if (glas.transmission > 0) { m.opacity = Math.min(m.opacity, 1 - glas.transmission * 0.75); glas.transmission = 0; m.transparent = true; }  // echte Lichtbrechung braucht einen zweiten Durchgang und verschluckt andere durchsichtige Teile
  if (m.transparent) { m.depthWrite = !!m.map || m.opacity > 0.98; m.alphaTest = m.depthWrite ? 0.05 : 0; }  // Fische und Blätter mit Bild verdecken, was dahinter liegt, Glas nicht
  return m;
}

/** Nach dem Laden: beide Materialien anlegen. Ohne Material in Blender bleibt es bei der Farbe des Teils. */
export function stoffeAnlegen(o: Netz, farbe: number) {
  const teil = new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide });
  const echt = o.material.name ? ausBlender(o.material) : teil;
  for (const m of [teil, echt]) m.userData.grund = { leucht: m.emissive.getHex(), opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite } satisfies Grund;
  stoffe.set(o, { teil, echt });
}
export const faerbe = (o: Netz, echt: boolean) => { const s = stoffe.get(o); if (s) o.material = echt ? s.echt : s.teil; };
/** Hat das Teil in Blender ein Material? */
export function hatEchte(g: THREE.Object3D) { let da = false; netze(g, (o) => { const s = stoffe.get(o); da ||= !!s && s.echt !== s.teil; }); return da; }

/** Hervorheben, 0 stellt das eigene Leuchten wieder her */
export const leuchte = (m: Stoff, hex: number) => m.emissive.setHex(hex || ((m.userData.grund as Grund | undefined)?.leucht ?? 0));
/** Durchsichtigkeit wie nach dem Laden */
export function deckend(m: Stoff) { const g = m.userData.grund as Grund | undefined; m.transparent = g?.transparent ?? false; m.opacity = g?.opacity ?? 1; m.depthWrite = g?.depthWrite ?? true; }

/** Ein Klick geht durch Glas und Wasser hindurch, wenn dahinter etwas liegt */
export const ersterFester = (treffer: THREE.Intersection[]) => treffer.find((h) => { const m = (h.object as Netz).material; return !(m.transparent && !m.depthWrite && m.opacity < 0.5); }) ?? treffer[0];

/** Speicher freigeben, auch vom Material, das gerade nicht zu sehen ist */
export function entsorge(g: THREE.Object3D) {
  netze(g, (o) => {
    const s = stoffe.get(o); o.geometry.dispose();
    for (const m of s ? [s.teil, s.echt] : []) { for (const t of Object.values(m)) if (t instanceof THREE.Texture) t.dispose(); m.dispose(); }
  });
}

/** Licht für echte Farben: ein heller Raum, damit Glanz und Metall etwas zum Spiegeln haben */
export function raumlicht(renderer: THREE.WebGLRenderer) {
  const p = new THREE.PMREMGenerator(renderer), raum = new RoomEnvironment(), t = p.fromScene(raum, 0.04).texture;
  raum.dispose(); p.dispose(); return t;
}
