// Explosionszeichnung ohne Obsidian erzeugen, zum Prüfen von src/drawing.ts und plm_zeichnung.py.
// node scripts/drawing.mjs <Export-Ordner der Baugruppe> [--format A4|A3] [--art stecken|montage|radial] [--grad 0..1] [--farbig] [--alles]
// Dreitafelprojektion: --tafel [--teil KI-DS-0001] [--front vorne|hinten|links|rechts] [--verdeckt] [--masse <json>] [--schnitt laengs|quer] [--lage 0..1]
import esbuild from "esbuild";
import fs from "fs";
import os from "os";
import path from "path";
import { pathToFileURL } from "url";
import { spawnSync } from "child_process";
const a = process.argv.slice(2), opt = (n, d) => (a.includes(n) ? a[a.indexOf(n) + 1] : d);
const dir = a[0], format = opt("--format", "A4"), explosion = parseFloat(opt("--grad", "1")), nurTeil = opt("--teil", ""), tafel = a.includes("--tafel");
const daten = JSON.parse(fs.readFileSync(path.join(dir, "baugruppe.json"), "utf-8"));
const alle = daten.knoten.filter((k) => k.glb && (!nurTeil || k.nummer === nurTeil) && (nurTeil || a.includes("--alles") || !k.offen))
;
const teile = (nurTeil ? alle.slice(0, 1) : alle).map((k) => ({ matrix: k.matrix, pos: k.pos, name: k.name, nummer: k.nummer, b64: fs.readFileSync(path.join(dir, k.glb)).toString("base64") }));
// i18n.ts liest die Sprache aus einer Datei, im Browser kommt sie aus BLENDWERK_SPRACHE
const ersatz = { name: "ersatz", setup(b) {
  b.onResolve({ filter: /^(fs|path|os)$/ }, (x) => ({ path: x.path, namespace: "ersatz" }));
  b.onLoad({ filter: /.*/, namespace: "ersatz" }, (x) => ({ contents: x.path === "os" ? "export const homedir = () => '';" : x.path === "path" ? "export const join = (...a) => a.join('/'); export const dirname = (p) => p;" : `export const readFileSync = () => '${JSON.stringify({ sprache: process.env.BLENDWERK_SPRACHE ?? "de" })}'; export const writeFileSync = () => {}; export const existsSync = () => false; export const mkdirSync = () => {};` }));
} };
const js = (await esbuild.build({ entryPoints: ["test/drawing-page.ts"], bundle: true, format: "iife", write: false, logLevel: "warning", alias: { obsidian: "./test/obsidian.ts" }, plugins: [ersatz] })).outputFiles[0].text;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "plm_zng_")), seite = path.join(tmp, "s.html");
const plm = JSON.stringify({ teile, art: opt("--art", "stecken"), explosion, farbig: a.includes("--farbig"), px: format === "A3" ? 3400 : 2600,
  tafel: tafel ? { front: opt("--front", "vorne"), format, eigen: !!nurTeil, verdeckt: a.includes("--verdeckt"), masse: a.includes("--masse") ? JSON.parse(fs.readFileSync(opt("--masse"), "utf-8")).masse : [],
    schnitt: a.includes("--schnitt") ? { art: opt("--schnitt"), lage: parseFloat(opt("--lage", "0.5")) } : null } : undefined });
fs.writeFileSync(seite, `<!DOCTYPE html><meta charset="utf-8"><body><script>var createEl=(t)=>document.createElement(t),PLM=${plm};</script><script>${js.replace(/<\/script/g, "<\\/script")}</script></body>`);
const edge = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const r = spawnSync(edge, ["--headless", "--enable-unsafe-swiftshader", "--virtual-time-budget=60000", "--user-data-dir=" + path.join(tmp, "prof"), "--dump-dom", pathToFileURL(seite).href],
  { encoding: "utf-8", maxBuffer: 1 << 29, timeout: 180000 });
const m = /<pre id="ergebnis">([\s\S]*?)<\/pre>/.exec(r.stdout ?? "");
if (!m || m[1].startsWith("FEHLER")) { console.error(m ? m[1] : "kein Ergebnis: " + (r.stderr ?? "").slice(-800)); process.exit(1); }
const z = JSON.parse(m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
if (tafel) {
  z.ansichten.forEach((v, i) => { const f = path.join(tmp, `a${i}.png`); fs.writeFileSync(f, Buffer.from(v.bild.split(",")[1], "base64")); v.bild = f; });
  const k = nurTeil ? daten.knoten.find((x) => x.nummer === nurTeil) : { name: daten.baugruppe, nummer: daten.nummer, revision: daten.revision };
  const job = path.join(tmp, "job.json"), notiz = path.join(dir, "../..", nurTeil ? "Teile" : "Baugruppen", k.name + ".md");
  const kopf = fs.existsSync(notiz) ? fs.readFileSync(notiz, "utf-8").split("---")[1] : "", fm = (n) => new RegExp(`^${n}: *(.*)$`, "m").exec(kopf)?.[1].trim() ?? "";
  fs.writeFileSync(job, JSON.stringify({ ...z, format, objekt: { name: k.name, nummer: k.nummer, revision: k.revision, teil: !!nurTeil, status: fm("status"), material: fm("material"), masse_g: fm("masse_g") || null } }));
  console.log("Maßstab", z.massstab, "Hülle", z.masse.map((v) => v.toFixed(2)).join(" × "), "eigene Maße", z.eigene.length, "ohne", z.ohne.length, "verdeckte Linien", z.ansichten.map((v) => v.verdeckt.length).join("/"));
  const p = spawnSync("python", [path.join(opt("--tools", "tools"), "plm_dreitafel.py"), job], { encoding: "utf-8", env: { ...process.env, PYTHONIOENCODING: "utf-8" } });
  console.log(p.stdout, p.stderr);
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); process.exit(p.status ?? 1);
}
const png = path.join(tmp, "b.png"), job = path.join(tmp, "job.json");
fs.writeFileSync(png, Buffer.from(z.bild.split(",")[1], "base64"));
fs.writeFileSync(job, JSON.stringify({ ci: daten.nummer, format, explosion: explosion > 0, bild: png, breite: z.breite, hoehe: z.hoehe, anker: z.anker }));
console.log(`${z.breite} × ${z.hoehe} px, Anker:`, z.anker.map((k) => `${k.nummer} ${k.x.toFixed(2)}/${k.y.toFixed(2)}`).join(", "), "verdeckt:", z.verdeckt.join(", ") || "keine");
const p = spawnSync("python", [path.join(opt("--tools", "tools"), "plm_zeichnung.py"), job], { encoding: "utf-8", env: { ...process.env, PYTHONIOENCODING: "utf-8" } });
console.log(p.stdout, p.stderr);
fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
