# Blendwerk

**Parts, assemblies and drawings for Blender projects, managed in Obsidian.**
Teile, Baugruppen und Zeichnungen für Blender-Projekte, verwaltet in Obsidian.

Every part of a Blender project gets a part number and a note. When you save in Blender, Blendwerk measures the part and updates its note. In Obsidian you see the structure tree, the assembly in 3D, parts lists, drawings and what has changed between two revisions.

Everything stays on your computer. No account, no cloud. Git (keeps every saved version) and GitHub (additional private copy) are optional.

## What is where

| Folder | Content |
|---|---|
| `src/`, `test/`, `manifest.json`, `styles.css` | Obsidian plugin (TypeScript, three.js) |
| `tools/` | Python scripts: sync, parts list, drawings, baselines, 3D export |
| `blender/blendwerk/` | Blender extension (4.2 or later) |
| `setup/` | Installation window, note templates in German and English |
| `src/lang/`, `tools/lang/`, `setup/lang/`, `blender/blendwerk/sprache.py` | Translations |

Windows only for now: the installation, the PDF export (Microsoft Edge) and the e-mail draft (Outlook) rely on it.

## Development

```
npm ci --include=dev
npm run build                     plugin, copied to the vaults listed in deploy-vaults.txt
npm test
python tools/test_lo.py           links and positions, needs Blender
python tools/plm_paket.py         builds out/Blendwerk.zip
python tools/test_einrichten.py   installs the package in an empty environment and runs through everything
                                  --ohne-git: without Git and GitHub, --sprache en: in English
```

## Languages

The source contains the German text, each language is a dictionary. To add one, copy `en.json` in the three `lang` folders, add the language in `src/i18n.ts`, `blender/blendwerk/sprache.py` and `setup/Installieren.ps1`, then check with `node scripts/i18n.cjs pruefen` and `python tools/plm_sprache.py`.

Field names, status values (`aktiv`, `offen`, `entfallen`) and folder names in the vault are data and stay German in every language.
