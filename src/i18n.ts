import * as fs from "fs";
import * as path from "path";
import en from "./lang/en.json";
import { text, json } from "./util";

/** Sprachen: Im Quelltext steht der deutsche Text, die Übersetzung liegt in lang/<kürzel>.json.
 *  Neue Sprache: Datei anlegen, hier eintragen. Prüfen mit: node scripts/i18n.cjs pruefen */
export const SPRACHEN: Record<string, string> = { de: "Deutsch", en: "English" };
const WOERTER: Record<string, Record<string, string>> = { en };

/** Eine Einstellung für Plugin, Skripte und Blender-Erweiterung */
export const ORT = path.join(process.env.USERPROFILE ?? "", "Blendwerk", "ort.json");
const lesen = (): Record<string, unknown> => { try { return JSON.parse(fs.readFileSync(ORT, "utf-8")) as Record<string, unknown>; } catch { return {}; } };

export const sprache: string = (() => {
  const s = (lesen().sprache as string | undefined) ?? "";
  if (s in SPRACHEN) return s;
  let o = "de"; try { o = window.localStorage.getItem("language") || "en"; } catch { /* Test ohne Fenster */ }
  return o.startsWith("de") ? "de" : "en";
})();

export function spracheSetzen(s: string) {
  fs.mkdirSync(path.dirname(ORT), { recursive: true });
  fs.writeFileSync(ORT, JSON.stringify({ ...lesen(), sprache: s }, null, 2), "utf-8");
}

export function tr(text: string, ...werte: unknown[]): string {
  const s = WOERTER[sprache]?.[text] ?? text;
  return werte.length ? s.replace(/\{(\d)\}/g, (_, i) => String(werte[+i])) : s;
}

/** Dezimalzeichen und Anzeige der gespeicherten Einheit bzw. des Status (in den Notizen bleiben die deutschen Werte) */
export const KOMMA = sprache === "de" ? "," : ".";
export const LOKAL = sprache === "de" ? "de-DE" : "en-GB";
export const wert = (v: string) => (["Stück", "aktiv", "offen", "entfallen", "in Arbeit"].includes(v) ? tr(v) : v);

/** Überschrift in allen Sprachen, weil die Notiz in einer anderen Sprache angelegt sein kann */
export const inAllen = (text: string) => [text, ...Object.values(WOERTER).map((w) => w[text]).filter(Boolean)];
