import { getLanguage } from "obsidian";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import en from "./lang/en.json";
import fr from "./lang/fr.json";
import nl from "./lang/nl.json";

/** Sprachen: Im Quelltext steht der deutsche Text, die Übersetzung liegt in lang/<kürzel>.json.
 *  Neue Sprache: Datei anlegen, hier eintragen. Prüfen mit: node scripts/i18n.cjs pruefen
 *  Mit Land (nl-BE): Texte der Grundsprache, nur Datum und Zahlen richten sich nach dem Land. */
export const SPRACHEN: Record<string, string> = { de: "Deutsch", en: "English", fr: "Français", "fr-BE": "Français (Belgique)", nl: "Nederlands", "nl-BE": "Nederlands (België)" };
const WOERTER: Record<string, Record<string, string>> = { en, fr, nl };

/** Eine Einstellung für Plugin, Skripte und Blender-Erweiterung */
export const ORT = path.join(os.homedir(), "Blendwerk", "ort.json");
const lesen = (): Record<string, unknown> => { try { return JSON.parse(fs.readFileSync(ORT, "utf-8").replace(/^\uFEFF/, "")) as Record<string, unknown>; } catch { return {}; } };

export const sprache: string = (() => {
  const s = (lesen().sprache as string | undefined) ?? "";
  if (s in SPRACHEN) return s;
  const g = getLanguage().slice(0, 2);
  return g in SPRACHEN ? g : "en";
})();
/** Sprache ohne Land */
export const grund = sprache.slice(0, 2);

export function spracheSetzen(s: string) {
  fs.mkdirSync(path.dirname(ORT), { recursive: true });
  fs.writeFileSync(ORT + ".neu", JSON.stringify({ ...lesen(), sprache: s }, null, 2), "utf-8"); fs.renameSync(ORT + ".neu", ORT);
}

export function tr(text: string, ...werte: unknown[]): string {
  const s = WOERTER[grund]?.[text] ?? text;
  return werte.length ? s.replace(/\{(\d)\}/g, (_, i) => String(werte[+i])) : s;
}

/** Dezimalzeichen und Anzeige der gespeicherten Einheit bzw. des Status (in den Notizen bleiben die deutschen Werte) */
export const KOMMA = grund === "en" ? "." : ",";
export const LOKAL = sprache === "en" ? "en-GB" : sprache.includes("-") ? sprache : `${sprache}-${sprache.toUpperCase()}`;
export const wert = (v: string) => (["Stück", "aktiv", "offen", "entfallen", "in Arbeit"].includes(v) ? tr(v) : v);

/** Überschrift in allen Sprachen, weil die Notiz in einer anderen Sprache angelegt sein kann */
export const inAllen = (text: string) => [text, ...Object.values(WOERTER).map((w) => w[text]).filter(Boolean)];
