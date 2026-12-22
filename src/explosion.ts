import * as THREE from "three";

/** PLM-16: Teile aus der Einbaulage verschieben (Szene in Metern, Z oben). Grundlage ist userData.huelle, die Hülle in Einbaulage.
 *  Montage: nach Höhe sortiert gestapelt (unten bleibt unten), Radial: weg von der Mitte. grad 0..1. */
export function explosionslage(sicht: THREE.Object3D[], art: "montage" | "radial", grad: number) {
  const alle = new THREE.Box3(); for (const g of sicht) alle.union(g.userData.huelle);
  for (const g of sicht) g.position.set(0, 0, 0);
  if (!grad || alle.isEmpty()) return;
  const groesse = alle.getSize(new THREE.Vector3()), mitte = alle.getCenter(new THREE.Vector3());
  if (art === "montage") {
    const reihe = [...sicht].sort((a, b) => a.userData.huelle.min.z - b.userData.huelle.min.z || a.userData.huelle.max.z - b.userData.huelle.max.z || String(a.userData.nummer).localeCompare(String(b.userData.nummer)));
    let hub = 0, vorher: THREE.Box3 | null = null, nummer: unknown = null;
    for (const g of reihe) {
      const h: THREE.Box3 = g.userData.huelle;
      // Gleiche Teile auf gleicher Höhe (vier Schrauben) gehen gemeinsam hoch
      const gleich = vorher && g.userData.nummer && g.userData.nummer === nummer && Math.abs(vorher.min.z - h.min.z) < 1e-4;
      if (vorher && !gleich) hub += Math.max(groesse.z * 0.25, vorher.max.z - h.min.z + groesse.z * 0.1);  // über das vorige Teil hinweg plus Luft
      g.position.z = hub * grad; vorher = h; nummer = g.userData.nummer;
    }
  } else {
    const s = Math.max(groesse.x, groesse.y, groesse.z);
    sicht.forEach((g, i) => {
      const d = g.userData.huelle.getCenter(new THREE.Vector3()).sub(mitte);
      if (d.length() < s * 0.02) d.set(Math.cos(i * 2.4), Math.sin(i * 2.4), 0.5);  // Teil sitzt mittig: eigene Richtung
      g.position.copy(d.normalize().multiplyScalar(s * 0.8 * grad));
    });
  }
}
