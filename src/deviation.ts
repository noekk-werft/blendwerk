import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MeshBVH, HitPointInfo } from "three-mesh-bvh";

/** Alle Dreiecke eines Objekts in Weltkoordinaten, Punkte verschweißt (nur Positionen). */
export function worldGeometry(o: THREE.Object3D): THREE.BufferGeometry | null {
  o.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  o.traverse((m: any) => {
    if (!m.isMesh || !m.geometry?.attributes?.position) return;
    const src: THREE.BufferGeometry = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", src.attributes.position.clone());
    g.applyMatrix4(m.matrixWorld);
    parts.push(g);
  });
  if (!parts.length) return null;
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts);
  return merged ? mergeVertices(merged, 1e-4) : null;
}

/** Vorzeichenbehafteter Abstand jedes Punkts von B zur Oberfläche von A (+ = außerhalb von A). */
export function signedDeviation(ga: THREE.BufferGeometry, gb: THREE.BufferGeometry): Float32Array {
  const bvh = new MeshBVH(ga);
  const ia = ga.index!, pa = ga.attributes.position, pb = gb.attributes.position;
  const d = new Float32Array(pb.count);
  const p = new THREE.Vector3(), nrm = new THREE.Vector3(), diff = new THREE.Vector3(), tri = new THREE.Triangle();
  const hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 } as HitPointInfo;
  for (let i = 0; i < pb.count; i++) {
    p.fromBufferAttribute(pb, i);
    if (!bvh.closestPointToPoint(p, hit)) continue;
    const f = hit.faceIndex * 3;
    tri.setFromAttributeAndIndices(pa, ia.getX(f), ia.getX(f + 1), ia.getX(f + 2)).getNormal(nrm);
    d[i] = (nrm.dot(diff.subVectors(p, hit.point)) >= 0 ? 1 : -1) * hit.distance;
  }
  return d;
}

const NEUTRAL = new THREE.Color(0.82, 0.83, 0.85), PLUS = new THREE.Color(0.9, 0.26, 0.22), MINUS = new THREE.Color(0.2, 0.45, 0.95);
export function devColor(v: number, scale: number, tol: number, out: THREE.Color) {
  if (Math.abs(v) <= tol) return out.copy(NEUTRAL);
  const t = Math.min(1, Math.abs(v) / scale);
  return out.copy(NEUTRAL).lerp(v > 0 ? PLUS : MINUS, 0.25 + 0.75 * t);
}
