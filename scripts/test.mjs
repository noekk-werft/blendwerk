// Baut die Tests unter test/ nach out/ und führt sie mit Node aus.
// Argumente gehen an den Kollisionstest: <GLB-Ordner> [Teilenummern,kommagetrennt]
import esbuild from "esbuild";
import { spawnSync } from "child_process";
let status = 0;
for (const name of ["deviation-test", "align-test", "section-test", "collision-test", "dimension-test", "round-test"]) {
  await esbuild.build({ entryPoints: ["test/" + name + ".ts"], bundle: true, alias: { obsidian: "./test/obsidian.ts" }, platform: "node", format: "cjs", outfile: "out/" + name + ".cjs", logLevel: "warning" });
  const r = spawnSync(process.execPath, ["out/" + name + ".cjs", ...(name === "collision-test" ? process.argv.slice(2) : [])], { stdio: "inherit" });
  status ||= r.status ?? 1;
}
process.exit(status);
