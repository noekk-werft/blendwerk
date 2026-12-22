// Entwicklerhilfe für die Übersetzung.
//   node scripts/i18n.cjs liste [datei]     alle Texte im Quelltext, die noch nicht in tr(…) stehen
//   node scripts/i18n.cjs anwenden <json>   {"deutscher Text {0}": "english text {0}"} im Quelltext in tr(…) einpacken
//   node scripts/i18n.cjs pruefen           jeder tr("…")-Text muss in jeder Sprachdatei stehen
const ts = require("typescript"), fs = require("fs"), path = require("path");
const SRC = path.join(__dirname, "..", "src"), LANG = path.join(SRC, "lang");
const dateien = fs.readdirSync(SRC).filter((f) => f.endsWith(".ts") && f !== "i18n.ts");

const istText = (n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n);
function schluessel(n) {
  if (!ts.isTemplateExpression(n)) return n.text;
  return n.head.text + n.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join("");
}
const inT = (n) => ts.isCallExpression(n.parent) && n.parent.expression.getText() === "tr" && n.parent.arguments[0] === n;
const NUR_ANZEIGE = [...["Kaufteil", "aktiv", "offen"], "St\u00fcck"];  // auch Werte in den Notizen: nur in Auswahllisten uebersetzen
/** Stellen, an denen ein Text nur Schlüssel oder Vergleichswert ist */
function daten(n) {
  const p = n.parent; if (NUR_ANZEIGE.includes(n.text) && !ts.isPropertyAssignment(p) && !inT(n)) return true;
  if (ts.isImportDeclaration(p) || ts.isLiteralTypeNode(p) || ts.isExternalModuleReference(p)) return true;
  if (ts.isPropertyAssignment(p) && (p.name === n || ["cls", "type", "encoding"].includes(p.name.getText()))) return true;
  if (ts.isElementAccessExpression(p)) return true;
  if (ts.isBinaryExpression(p) && ["===", "!==", "=="].includes(p.operatorToken.getText())) return true;
  if (ts.isCaseClause(p)) return true;
  return false;
}
function lauf(f, tun) {
  const text = fs.readFileSync(path.join(SRC, f), "utf-8"), sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true);
  const geh = (n) => { if (istText(n) && !daten(n)) tun(n, sf, text); ts.forEachChild(n, geh); };
  geh(sf); return text;
}

const [, , befehl, arg] = process.argv;
if (befehl === "liste") {
  for (const f of dateien.filter((d) => !arg || d === arg)) {
    const da = new Set();
    lauf(f, (n) => { const k = schluessel(n); if (!inT(n) && !da.has(k) && /[A-Za-zÄÖÜäöüß]{2}/.test(k.replace(/\{\d\}/g, "")) && (/[ÄÖÜäöüß…]/.test(k) || /^[A-ZÄÖÜ(„ ]/.test(k) || /[a-zäöü]{2} [A-Za-zÄÖÜäöü]/.test(k))) da.add(k); });
    if (da.size) console.log(`## ${f}\n` + [...da].map((k) => JSON.stringify(k)).join("\n"));
  }
} else if (befehl === "anwenden") {
  const w = JSON.parse(fs.readFileSync(arg, "utf-8")), benutzt = new Set();
  for (const f of dateien) {
    const text = fs.readFileSync(path.join(SRC, f), "utf-8"), sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true);
    let n0 = 0;
    const neu = (n) => {  // Quelltext eines Knotens mit eingepackten Texten
      if (istText(n) && !daten(n) && !inT(n) && schluessel(n) in w) {
        benutzt.add(schluessel(n)); n0++;
        const args = ts.isTemplateExpression(n) ? n.templateSpans.map((s) => ", " + neu(s.expression)) : [];
        return `tr(${JSON.stringify(schluessel(n))}${args.join("")})`;
      }
      let aus = "", pos = n.getStart(sf);
      const kinder = []; ts.forEachChild(n, (k) => { kinder.push(k); });
      for (const k of kinder) { const a = k.getStart(sf); if (a < pos) continue; aus += text.slice(pos, a) + neu(k); pos = k.getEnd(); }
      return aus + text.slice(pos, n.getEnd());
    };
    let aus = text.slice(0, sf.getStart(sf)) + neu(sf) + text.slice(sf.getEnd());
    if (!n0) continue;
    if (!/from "\.\/i18n"/.test(aus)) { const i = aus.lastIndexOf("\nimport "), e = aus.indexOf("\n", i + 1); aus = i < 0 ? 'import { tr } from "./i18n";\n' + aus : aus.slice(0, e) + '\nimport { tr } from "./i18n";' + aus.slice(e); }
    fs.writeFileSync(path.join(SRC, f), aus); console.log(f, n0);
  }
  const rest = Object.keys(w).filter((k) => !benutzt.has(k)); if (rest.length) console.log("NICHT GEFUNDEN:\n" + rest.join("\n"));
} else if (befehl === "pruefen") {
  const keys = new Set(); let fehler = 0;
  for (const f of dateien) lauf(f, (n) => { if (inT(n)) keys.add(schluessel(n)); });
  for (const l of fs.readdirSync(LANG).filter((x) => x.endsWith(".json"))) {
    const w = JSON.parse(fs.readFileSync(path.join(LANG, l), "utf-8")), ph = (s) => (s.match(/\{\d\}/g) ?? []).sort().join();
    for (const k of keys) if (!(k in w)) { fehler++; console.log(`${l}: fehlt ${JSON.stringify(k)}`); } else if (ph(k) !== ph(w[k])) { fehler++; console.log(`${l}: Platzhalter ${JSON.stringify(k)}`); }
    console.log(`${l}: ${keys.size} Texte im Quelltext, ${fehler} Fehler`);
  }
  process.exit(fehler ? 1 : 0);
}
