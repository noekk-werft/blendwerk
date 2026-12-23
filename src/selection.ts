/** Gemeinsame Auswahl von Strukturbaum und 3D-Ansicht. Eine Einbaustelle heißt hier nach dem Weg der LO-Nummern bis zu ihr,
 *  z. B. „KI-LO-0003/PU-LO-0001“. So bleiben gleiche Teile an verschiedenen Stellen auseinander. */
export type Quelle = "baum" | "3d";
type Hoerer = (baugruppe: string, wege: string[], von: Quelle) => void;
const hoerer = new Set<Hoerer>();

export const glied = (lo: string, name: string) => lo || name;
/** Liefert die Funktion zum Abmelden */
export function beiAuswahl(h: Hoerer) { hoerer.add(h); return () => { hoerer.delete(h); }; }
export function melde(baugruppe: string, wege: string[], von: Quelle) { for (const h of hoerer) h(baugruppe, wege, von); }
