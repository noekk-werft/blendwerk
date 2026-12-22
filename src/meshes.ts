import * as THREE from "three";

export type Netz = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
export const alsNetz = (o: THREE.Object3D) => ((o as Netz).isMesh ? (o as Netz) : null);

/** Alle Netze eines Objekts besuchen */
export function netze(o: THREE.Object3D, tun: (m: Netz) => void) {
  o.traverse((x) => { const m = alsNetz(x); if (m) tun(m); });
}

/** Trefferfläche: sichtbares Netz, kein Raster und kein Drahtgitter */
export function treffbar(o: THREE.Object3D) {
  const m = alsNetz(o);
  return !!m && m.visible && !m.userData.plmRaster && !m.material?.wireframe;
}

/** Speicher der Grafikkarte freigeben (Netze, Linien, Etiketten) */
export function freigeben(o: THREE.Object3D) {
  o.traverse((x) => {
    const m = x as Partial<Netz>;
    m.geometry?.dispose(); m.material?.map?.dispose(); m.material?.dispose();
  });
}

export const huelle = (g: THREE.Object3D) => g.userData.huelle as THREE.Box3;
