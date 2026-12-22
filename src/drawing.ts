import * as THREE from "three";
import { verdeckteKanten } from "./hidden";
import { tr } from "./i18n";

/** PLM-24: Strichzeichnung der Baugruppe für plm_zeichnung.py. Parallelprojektion in der gerade eingestellten Blickrichtung.
 *  Ein Durchgang schreibt je Bildpunkt Normale, Tiefe und Teil in einen Float-Puffer, daraus entstehen die Kanten:
 *  dicke Umrisse zwischen Teilen und zum Hintergrund, dünne Linien an Knicken und Tiefensprüngen. */
export interface ZeichenTeil { pos: string; name: string; nummer: string; farbe: number; obj: THREE.Object3D }
export interface Zeichnung { bild: string; breite: number; hoehe: number; anker: { pos: string; name: string; nummer: string; x: number; y: number }[]; verdeckt: string[];
  /** Hüllmaß der Ansicht in Metern und verdeckte Kanten ab der linken oberen Ecke der Hülle */ hx: number; hy: number; linien: number[][] }
export type Stil = "linien" | "weiss" | "farbig";
/** Für maßstäbliche Ansichten (PLM-25): feste Auflösung und Strichbreiten; verdeckt = kürzeste verdeckte Kante in Metern, 0 = keine */
export interface ZeichenOpt { pxProM?: number; rand?: number; dick?: number; duenn?: number; verdeckt?: number;
  /** PLM-27: Schnitt quer zur Blickrichtung, 0 = vorderster, 1 = hinterster Punkt. Davor liegendes Material entfällt, Schnittflächen werden schraffiert. */ schnitt?: number }

const KNICK = Math.cos((35 * Math.PI) / 180);

/** Wo liegt die Schnittebene im Material? Hinter der Ebene werden je Teil Rückseiten und Vorderseiten gezählt:
 *  mehr Rückseiten heißt, der Bildpunkt liegt im Inneren. Das stimmt auch, wenn sich Körper eines Teils durchdringen. */
function schnittflaechen(r: THREE.WebGLRenderer, szene: THREE.Scene, cam: THREE.Camera, gruppen: THREE.Group[], schnitt: { value: number }, w: number, h: number, setze: (q: number, teil: number) => void) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { schnitt }, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: "varying float z; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); z = m.z; gl_Position = projectionMatrix * m; }",
    fragmentShader: "varying float z; uniform float schnitt; void main() { if (z > schnitt) discard; gl_FragColor = gl_FrontFacing ? vec4(0.0, 1.0 / 255.0, 0.0, 0.0) : vec4(1.0 / 255.0, 0.0, 0.0, 0.0); }",
  });
  const ziel = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }), z = new Uint8Array(w * h * 4);
  szene.overrideMaterial = mat;
  try {
    gruppen.forEach((g, i) => {
      gruppen.forEach((o) => (o.visible = o === g));
      r.setRenderTarget(ziel); r.clear(); r.render(szene, cam); r.readRenderTargetPixels(ziel, 0, 0, w, h, z);
      for (let q = 0; q < w * h; q++) if (z[q * 4] > z[q * 4 + 1]) setze(q, i);
    });
  } finally { gruppen.forEach((o) => (o.visible = true)); szene.overrideMaterial = null; mat.dispose(); ziel.dispose(); }
}

export function zeichne(teile: ZeichenTeil[], richtung: THREE.Vector3, oben: THREE.Vector3, stil: Stil, maxPx = 2600, opt: ZeichenOpt = {}): Zeichnung {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  cam.up.copy(oben); cam.position.copy(richtung).normalize(); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
  const sicht = cam.matrixWorld.clone().invert(), box = new THREE.Box3(), p = new THREE.Vector3();
  const szene = new THREE.Scene(), weg: THREE.Material[] = [], netze: { geometry: THREE.BufferGeometry; zuSicht: THREE.Matrix4 }[] = [];
  const schnitt = { value: 1e9 }, gruppen: THREE.Group[] = [];
  teile.forEach((t, i) => {
    const gr0 = new THREE.Group(); gruppen.push(gr0); szene.add(gr0);
    t.obj.updateWorldMatrix(true, true);
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { teil: { value: i + 1 }, schnitt },
      vertexShader: "varying vec3 v; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); v = m.xyz; gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec3 v; uniform float teil; uniform float schnitt; void main() { if (v.z > schnitt) discard; vec3 n = normalize(cross(dFdx(v), dFdy(v))); if (n.z < 0.0) n = -n; gl_FragColor = vec4(n.xy, v.z, teil); }",
    });
    weg.push(mat);
    t.obj.traverse((o: any) => {
      if (!o.isMesh) return;
      const m = new THREE.Mesh(o.geometry, mat); m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); m.frustumCulled = false; gr0.add(m);
      const zuSicht = sicht.clone().multiply(o.matrixWorld), a = o.geometry.attributes.position;
      netze.push({ geometry: o.geometry, zuSicht });
      for (let k = 0; k < a.count; k++) box.expandByPoint(p.fromBufferAttribute(a, k).applyMatrix4(zuSicht));
    });
  });
  if (box.isEmpty()) throw new Error(tr("keine sichtbare Geometrie"));
  const gr = box.getSize(new THREE.Vector3()), rand = opt.rand ?? Math.max(gr.x, gr.y) * 0.01;
  const bw = gr.x + 2 * rand, bh = gr.y + 2 * rand, s = opt.pxProM ?? maxPx / Math.max(bw, bh);
  if (opt.pxProM) maxPx = Math.round(Math.max(bw, bh) * s);
  const w = Math.max(2, Math.round(bw * s)), h = Math.max(2, Math.round(bh * s)), tiefe = Math.max(gr.z, rand);
  cam.left = box.min.x - rand; cam.right = box.max.x + rand; cam.bottom = box.min.y - rand; cam.top = box.max.y + rand;
  cam.near = -box.max.z - tiefe * 0.01; cam.far = -box.min.z + tiefe * 0.01; cam.updateProjectionMatrix();

  if (opt.schnitt !== undefined) schnitt.value = box.max.z - gr.z * (opt.schnitt + 1e-5);  // knapp daneben, falls Flächen genau in der Ebene liegen

  const r = new THREE.WebGLRenderer({ antialias: false });
  const ziel = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const d = new Float32Array(w * h * 4);
  try {
    r.setClearColor(0x000000, 0); r.setRenderTarget(ziel); r.clear(); r.render(szene, cam);
    r.readRenderTargetPixels(ziel, 0, 0, w, h, d);
    if (opt.schnitt !== undefined) schnittflaechen(r, szene, cam, gruppen, schnitt, w, h, (q, teil) => {
      d[q * 4] = 0; d[q * 4 + 1] = 0; d[q * 4 + 2] = schnitt.value; d[q * 4 + 3] = teil + 1.5;  // ,5 kennzeichnet Schnittfläche
    });
  } finally { ziel.dispose(); weg.forEach((m) => m.dispose()); r.dispose(); r.forceContextLoss(); }

  // Kanten: 2 = Umriss, 1 = Knick oder Tiefensprung im selben Teil
  const kante = new Uint8Array(w * h), nz = (i: number) => Math.sqrt(Math.max(0, 1 - d[i] * d[i] - d[i + 1] * d[i + 1]));
  const sprung = Math.max(gr.x, gr.y) * 0.004;
  // Tiefenunterschied, den eine streifend gesehene Fläche von einem Bildpunkt zum nächsten höchstens hat
  const neigung = (i: number) => Math.min(12, Math.hypot(d[i], d[i + 1]) / Math.max(nz(i), 0.01)) * 1.5 / s;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const q = y * w + x, i = q * 4, id = d[i + 3];
    for (const dq of [1, w]) {
      const j = (q + dq) * 4, jd = d[j + 3];
      if (id !== jd) { kante[q] = 2; break; }
      if (!id) continue;
      if (d[i] * d[j] + d[i + 1] * d[j + 1] + nz(i) * nz(j) < KNICK) kante[q] = 1;
      else {  // Tiefensprung: Tiefe weicht von der Fortsetzung der Fläche ab
        const v = (q - dq) * 4;
        if (d[v + 3] === id && Math.abs(d[j + 2] - 2 * d[i + 2] + d[v + 2]) > sprung
          && Math.max(Math.abs(d[j + 2] - d[i + 2]), Math.abs(d[i + 2] - d[v + 2])) > sprung + Math.max(neigung(i), neigung(j), neigung(v))) kante[q] = 1;
      }
    }
  }
  const flaeche = new Uint8Array(w * h);
  for (let q = 0; q < w * h; q++) if (d[q * 4 + 3] % 1) { flaeche[q] = 1; d[q * 4 + 3] = Math.floor(d[q * 4 + 3]); }
  // Einzelne Knickpunkte ohne Nachbarn sind Rechenrauschen, keine Kante
  for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) {
    const q = y * w + x; if (kante[q] !== 1) continue;
    let n = 0; for (let yy = -3; yy <= 3; yy++) for (let xx = -3; xx <= 3; xx++) if (kante[q + yy * w + xx]) n++;
    if (n < 4) kante[q] = 0;
  }
  const dick = opt.dick ?? Math.max(1, Math.round(maxPx / 900)), duenn = opt.duenn ?? Math.max(0, Math.round(maxPx / 2400));
  const schwarz = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = kante[y * w + x]; if (!k) continue;
    const rad = k === 2 ? dick : duenn;
    for (let yy = Math.max(0, y - rad); yy <= Math.min(h - 1, y + rad); yy++) for (let xx = Math.max(0, x - rad); xx <= Math.min(w - 1, x + rad); xx++)
      if ((xx - x) ** 2 + (yy - y) ** 2 <= rad * rad + 0.5) schwarz[yy * w + xx] = 1;
  }

  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d")!, bild = ctx.createImageData(w, h), L = new THREE.Vector3(-0.4, 0.6, 0.7).normalize();
  const rgb = teile.map((t) => [(t.farbe >> 16) & 255, (t.farbe >> 8) & 255, t.farbe & 255]);
  const sum = teile.map(() => [0, 0, 0]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = y * w + x, i = q * 4, id = Math.round(d[i + 3]), o = ((h - 1 - y) * w + x) * 4;  // WebGL liest von unten
    if (id) { const t = sum[id - 1]; t[0] += x; t[1] += y; t[2]++; }
    if (schwarz[q]) { bild.data[o + 3] = 255; continue; }
    if (!id) continue;
    if (flaeche[q]) {  // Schraffur unter 45°, benachbarte Teile in anderer Richtung und Weite
      const weite = (opt.pxProM ? 24 : 30) + ((id - 1) >> 1) % 3 * 8, lage = (id - 1) % 2 ? x - y + h : x + y;
      if (lage % weite < 2) { bild.data[o + 3] = 255; continue; }
      for (let k = 0; k < 3; k++) bild.data[o + k] = stil === "farbig" ? 255 - (255 - rgb[id - 1][k]) * 0.35 : 255;
      bild.data[o + 3] = 255; continue;
    }
    const hell = Math.max(0, d[i] * L.x + d[i + 1] * L.y + nz(i) * L.z);
    for (let k = 0; k < 3; k++) bild.data[o + k] = stil === "farbig" ? Math.min(255, rgb[id - 1][k] * (0.62 + 0.5 * hell)) : stil === "weiss" ? 255 : 208 + 47 * hell;
    bild.data[o + 3] = 255;
  }
  ctx.putImageData(bild, 0, 0);

  // Ankerpunkt je Teil: der sichtbare Bildpunkt, der dem Schwerpunkt der sichtbaren Fläche am nächsten liegt
  const best = teile.map(() => [Infinity, 0, 0]), rk = Math.max(2, Math.round(maxPx / 200));
  for (let y = rk; y < h - rk; y += 2) for (let x = rk; x < w - rk; x += 2) {
    const q = y * w + x, id = Math.round(d[q * 4 + 3]); if (!id) continue;
    const t = sum[id - 1], e = (x - t[0] / t[2]) ** 2 + (y - t[1] / t[2]) ** 2, b = best[id - 1];
    if (e >= b[0]) continue;
    // möglichst nicht direkt am Rand des Teils
    const innen = [q - rk, q + rk, q - rk * w, q + rk * w].every((n) => d[n * 4 + 3] === id);
    const wert = innen ? e : e + w * w;
    if (wert < b[0]) { b[0] = wert; b[1] = x; b[2] = y; }
  }
  const anker: Zeichnung["anker"] = [], verdeckt: string[] = [];
  teile.forEach((t, i) => { if (best[i][0] === Infinity) verdeckt.push(t.name); else anker.push({ pos: t.pos, name: t.name, nummer: t.nummer, x: best[i][1] / w, y: 1 - best[i][2] / h }); });
  const linien = opt.verdeckt && opt.schnitt === undefined ? verdeckteKanten(netze, { d, w, h, links: cam.left, unten: cam.bottom, pxProM: s }, Math.max(gr.x, gr.y, gr.z) * 0.002, opt.verdeckt)
    .map((l) => l.map((v, i) => (i % 2 ? box.max.y - v : v - box.min.x))) : [];
  return { bild: c.toDataURL("image/png"), breite: w, hoehe: h, anker, verdeckt, hx: gr.x, hy: gr.y, linien };
}
