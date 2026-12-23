// PLM-24: rendert die Explosionszeichnung in Edge ohne Fenster (WebGL). Gestartet von scripts/drawing.mjs.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { zeichne, ZeichenTeil } from "../src/drawing";
import { dreitafel, Schnitt } from "../src/threeview";
import { Mass } from "../src/snap";
import { einbauen, inLage } from "../src/placement";
import { explosionslage, type ExplosionsArt } from "../src/explosion";

declare const PLM: { teile: { pos: string; name: string; nummer: string; b64: string; matrix?: number[] }[]; art: ExplosionsArt; explosion: number; farbig: boolean; px: number; tafel?: { front: string; format: "A4" | "A3"; verdeckt: boolean; eigen: boolean; masse: Mass[]; schnitt: Schnitt | null } };
const FARBEN = [0x7fa7d9, 0xe0a458, 0x8cc084, 0xd98c8c, 0xb39ddb];
(async () => {
  const aus = document.createElement("pre"); aus.id = "ergebnis";
  try {
    const teile: ZeichenTeil[] = [];
    for (const [i, t] of PLM.teile.entries()) {
      const ab = Uint8Array.from(atob(t.b64), (c) => c.charCodeAt(0)).buffer;
      const g = await new Promise<THREE.Group>((ok, err) => new GLTFLoader().parse(ab, "", (r) => ok(r.scene), err));
      teile.push({ pos: t.pos, name: t.name, nummer: t.nummer, farbe: FARBEN[i % 5], obj: einbauen(g, t.matrix) });
      teile[i].obj.userData.nummer = t.nummer;
    }
    if (PLM.tafel) aus.textContent = JSON.stringify(inLage(teile.map((t) => t.obj), PLM.tafel.eigen, () => dreitafel(teile, PLM.tafel!.front, PLM.tafel!.format, PLM.farbig, PLM.tafel!.verdeckt, PLM.tafel!.masse, PLM.tafel!.schnitt)));
    else { explosionslage(teile.map((t) => t.obj), PLM.art, PLM.explosion);
    aus.textContent = JSON.stringify(zeichne(teile, new THREE.Vector3(1, -1.2, 0.9), new THREE.Vector3(0, 0, 1), PLM.farbig ? "farbig" : "linien", PLM.px)); }
  } catch (e) { aus.textContent = "FEHLER " + ((e as Error).stack ?? e); }
  document.body.appendChild(aus);
})();
