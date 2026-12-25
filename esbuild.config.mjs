import esbuild from "esbuild";
import fs from "fs";
import path from "path";
import { builtinModules } from "module";

const watch = process.argv[2] === "watch";
const listFile = "deploy-vaults.txt";
// --ohne-vault: nur bauen, zum Ausprobieren im Beispielprojekt
const vaults = process.argv.includes("--ohne-vault") ? [] : (fs.existsSync(listFile) ? fs.readFileSync(listFile, "utf8").split("\n") : []).map((v) => v.trim()).filter(Boolean);
const deploy = () => {
  for (const vault of vaults) {
    const out = path.join(vault, ".obsidian", "plugins", "blendwerk");
    fs.mkdirSync(out, { recursive: true });
    for (const f of ["main.js", "manifest.json", "styles.css"]) fs.copyFileSync(f, path.join(out, f));
  }
};
// Lizenzhinweise der eingebauten Bibliotheken, die MIT-Lizenz verlangt sie in jeder Kopie
const rechte = ["three", "three-mesh-bvh"].map((n) => `${n}\n\n${fs.readFileSync(`node_modules/${n}/LICENSE`, "utf8").trim()}`).join("\n\n");
const ctx = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*", ...builtinModules],
  format: "cjs",
  target: "es2020",
  outfile: "main.js",
  banner: { js: `/*\nBlendwerk, GPL-3.0-or-later, https://github.com/noekk-werft/blendwerk\n\nContains:\n\n${rechte}\n*/` },
  minify: !watch,
  sourcemap: watch ? "inline" : false,
  logLevel: "info",
  plugins: [{ name: "deploy", setup(b) { b.onEnd(deploy); } }],
});
if (watch) await ctx.watch(); else { await ctx.rebuild(); await ctx.dispose(); }
