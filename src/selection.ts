/** Gemeinsame Auswahl von Strukturbaum und 3D-Ansicht. Eine Einbaustelle heißt hier nach dem Weg der LO-Nummern bis zu ihr,
 *  z. B. „KI-LO-0003/PU-LO-0001“. So bleiben gleiche Teile an verschiedenen Stellen auseinander. */
export type Quelle = "baum" | "3d";
type Hoerer = (baugruppe: string, wege: string[], von: Quelle) => void;
const hoerer = new Set<Hoerer>();

export const glied = (lo: string, name: string) => lo || name;
/** Liefert die Funktion zum Abmelden */
export function beiAuswahl(h: Hoerer) { hoerer.add(h); return () => { hoerer.delete(h); }; }
export function melde(baugruppe: string, wege: string[], von: Quelle) { for (const h of hoerer) h(baugruppe, wege, von); }

/** PLM-53: Die Teileliste der 3D-Ansicht ist der Strukturbaum. Hier steht, was die Ansicht gerade zeigt. */
export interface Teil3d { weg: string; an: boolean; /** null: das Teil zeigt seine Farben aus Blender */ farbe: number | null; hinweis: string }
export interface Sicht { baugruppe: string; name: string; /** alles mit 3D-Modell */ teile: Teil3d[]; /** Wege ohne Modell */ ohne: string[]; schalte(wege: string[], an: boolean): void }
let sicht: Sicht | null = null;
const seher = new Set<(neu: boolean) => void>();
export const sicht3d = () => sicht;
/** neu: andere Teile als vorher, sonst hat sich nur die Sichtbarkeit geändert */
export function meldeSicht(s: Sicht | null, neu: boolean) { sicht = s; for (const h of seher) h(neu); }
export function beiSicht(h: (neu: boolean) => void) { seher.add(h); return () => { seher.delete(h); }; }
/** Liegt die Einbaustelle weg in w? Der leere Weg ist die ganze Baugruppe. */
export const liegtIn = (weg: string, w: string) => !w || weg === w || weg.startsWith(w + "/");
