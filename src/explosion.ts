import * as THREE from "three";
import { huelle } from "./meshes";

/** PLM-16: Teile aus der Einbaulage verschieben (Szene in Metern, Z oben). Grundlage ist userData.huelle, die Hülle in Einbaulage.
 *  Montage: nach Höhe sortiert gestapelt (unten bleibt unten), Radial: weg von der Mitte. grad 0..1. */
export function explosionslage(sicht: THREE.Object3D[], art: "montage" | "radial", grad: number) {
  const alle = new THREE.Box3(); for (const g of sicht) alle.union(huelle(g));
  for (const g of sicht) g.position.set(0, 0, 0);
  if (!grad || alle.isEmpty()) return;
  const groesse = alle.getSize(new THREE.Vector3()), mitte = alle.getCenter(new THREE.Vector3());
  if (art === "montage") {
    // Was von oben durch ein größeres Teil hindurchgeht (Schraube im Deckel), kommt darüber, auch wenn es tiefer hinabreicht
    const flaeche = (h: THREE.Box3) => (h.max.x - h.min.x) * (h.max.y - h.min.y), hoehe = new Map(sicht.map((g) => {
      const h = huelle(g), durch = sicht.map(huelle).filter((b) => h.min.z < b.min.z && h.max.z > b.max.z + 1e-5 && flaeche(h) < flaeche(b) && h.intersectsBox(b));
      return [g, Math.max(h.min.z, ...durch.map((b) => b.min.z + 1e-6))] as const;
    }));
    const reihe = [...sicht].sort((a, b) => hoehe.get(a)! - hoehe.get(b)! || huelle(a).max.z - huelle(b).max.z || String(a.userData.nummer).localeCompare(String(b.userData.nummer)));
    let hub = 0, vorher: THREE.Box3 | null = null, nummer: unknown = null;
    for (const g of reihe) {
      const h: THREE.Box3 = huelle(g);
      // Gleiche Teile auf gleicher Höhe (vier Schrauben) gehen gemeinsam hoch
      const gleich = vorher && !!g.userData.nummer && g.userData.nummer === nummer && Math.abs(vorher.min.z - h.min.z) < 1e-4;
      if (vorher && !gleich) hub += Math.max(groesse.z * 0.25, vorher.max.z - h.min.z + groesse.z * 0.1);  // über das vorige Teil hinweg plus Luft
      g.position.z = hub * grad; vorher = h; nummer = g.userData.nummer;
    }
  } else {
    const s = Math.max(groesse.x, groesse.y, groesse.z);
    sicht.forEach((g, i) => {
      const d = huelle(g).getCenter(new THREE.Vector3()).sub(mitte);
      if (d.length() < s * 0.02) d.set(Math.cos(i * 2.4), Math.sin(i * 2.4), 0.5);  // Teil sitzt mittig: eigene Richtung
      g.position.copy(d.normalize().multiplyScalar(s * 0.8 * grad));
    });
  }
}
