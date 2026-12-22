import { execFile, ExecFileException } from "child_process";
import * as path from "path";

/** Ein Blendwerk-Skript starten. „-X utf8“ sorgt für lesbare Umlaute in der Ausgabe, ohne an der Umgebung etwas zu ändern. */
export function starte(s: { python: string; tools: string }, skript: string, args: string[], sekunden: number, fertig: (err: ExecFileException | null, stdout: string, stderr: string) => void) {
  execFile(s.python, ["-X", "utf8", path.join(s.tools, skript), ...args], { cwd: s.tools, timeout: sekunden * 1000, windowsHide: true, maxBuffer: 1 << 24 }, fertig);
}
