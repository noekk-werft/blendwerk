import esbuild from "esbuild";
import fs from "fs";
import path from "path";
import { builtinModules } from "module";

const watch = process.argv[2] === "watch";
const listFile = "deploy-vaults.txt";
const vaults = (fs.existsSync(listFile) ? fs.readFileSync(listFile, "utf8").split("\n") : []).map((v) => v.trim()).filter(Boolean);
const deploy = () => {
  for (const vault of vaults) {
    const out = path.join(vault, ".obsidian", "plugins", "blendwerk");
    fs.mkdirSync(out, { recursive: true });
    for (const f of ["main.js", "manifest.json", "styles.css"]) fs.copyFileSync(f, path.join(out, f));
  }
};
const ctx = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*", ...builtinModules],
  format: "cjs",
  target: "es2020",
  outfile: "main.js",
  minify: !watch,
  sourcemap: watch ? "inline" : false,
  logLevel: "info",
  plugins: [{ name: "deploy", setup(b) { b.onEnd(deploy); } }],
});
if (watch) await ctx.watch(); else { await ctx.rebuild(); await ctx.dispose(); }
