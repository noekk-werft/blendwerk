# Blendwerk

**Parts, assemblies and drawings for Blender projects, managed in Obsidian.** · [Deutsch](README.de.md)

You design in Blender. Blendwerk gives every part a number and a note in Obsidian, and keeps both in step: when you save in Blender, dimensions, volume, weight and preview are updated in the note. In Obsidian you see how the parts belong together, look at the assembly in 3D and print parts lists and drawings.

![Structure tree and exploded 3D view in Obsidian](docs/images/3d-view.png)

- **Structure tree and 3D view** of the whole assembly, with exploded view, clash check, markers and dimensions
- **Drawings as PDF:** exploded drawing with item numbers, three-view drawing with dimensions, hidden edges and a section
- **Parts list as PDF and CSV** with weight and price. The material price of printed parts is calculated from their weight.
- **The same part several times:** every position has its own location, the part is designed only once
- **Baselines:** freeze an assembly and see later what is new, changed or removed
- **Compare versions of a part in 3D**, straight from the saved Blender files, with the deviation in colour and hatched cut faces
- **English, French, German and Dutch**

| Drawing | Section and dimensions | Parts list |
|---|---|---|
| ![Exploded drawing](docs/images/exploded-drawing.png) | ![Three-view drawing](docs/images/three-view.png) | ![Parts list](docs/images/parts-list.png) |

| In Blender | Comparing two versions |
|---|---|
| ![Tab Blendwerk in Blender](docs/images/blender.png) | ![Deviation between two versions](docs/images/compare.png) |

## Installation

Windows only for now. The plugin alone is not enough, because the work in the background is done by Python scripts and a Blender extension. The installation package sets up everything in one go.

1. Download **Blendwerk.zip** from the [latest release](https://github.com/noekk-werft/blendwerk/releases/latest) and extract it.
2. Double-click **Installieren**. If Windows warns about an unknown app, click **More info**, then **Run anyway**.
3. Choose the language, your Obsidian vault and Blender. An empty folder works as a new vault.
4. Close Blender and Obsidian and click **Set up**.
5. Open the vault in Obsidian and trust it when asked about community plugins.

If you installed the plugin from the Obsidian directory first, do the same steps afterwards. Settings, **Blendwerk**, **Check** shows whether everything is ready.

| Program | Used for | |
|---|---|---|
| Obsidian 1.9 or later | notes, tree, 3D view | required |
| Blender 4.2 or later | design (tested with 5.3) | required |
| Python 3.10 or later | scripts in the background | required |
| Microsoft Edge | creates the PDFs, comes with Windows | required |
| Git and Git LFS | keeps every saved version of your Blender files | optional |
| GitHub CLI | additional private copy on GitHub | optional |

Missing programs are installed through Windows (winget) when you click **Set up**. To update, install the new package in the same way. Projects, settings and notes stay.

## First steps

1. In Obsidian click the tree icon on the left, then **New project**, and choose the folder with your Blender files.
2. In Blender select an object, press `N`, open the tab **Blendwerk** and click **Assign part number**. Save.
3. In Obsidian add the part to the assembly with **Add part**.
4. Click **3D view**, **Create parts list** or, in the 3D view, **Drawing**.

The package contains a handbook with all functions, as a PDF and as a note in the vault (button **Handbook**).

Folders, field names and status values in the vault are German in every language, because the scripts rely on them.

## What Blendwerk accesses

- **Files outside the vault.** The plugin reads and writes `%USERPROFILE%\Blendwerk` (scripts, settings, Python environment), reads STL and GLB files in your project folders for the comparison, and uses the temporary folder for PDFs. The scripts read your Blender files. They never save them, only Blender itself does.
- **Notes in the vault.** The plugin goes through the list of notes to find parts, assemblies and links by their tags.
- **Other programs.** The plugin starts Python, Blender (without a window) and Microsoft Edge (for PDFs), and Outlook if you ask for an e-mail draft. Nothing is sent by itself. After saving in Blender, the extension starts the sync and, if set up, Git.
- **Network.** The plugin itself makes no network requests. The installation downloads Python packages and missing programs. If you turn on the GitHub copy for a project, Git sends its files to your own private repository.
- **No** account, payment, advertising or telemetry.

## Reporting bugs

Something does not work, or you have an idea? Please use the [issues](https://github.com/noekk-werft/blendwerk/issues). They are public, so remove names and private paths first.

## Development

| Folder | Content |
|---|---|
| `src/`, `test/`, `manifest.json`, `styles.css` | Obsidian plugin (TypeScript, three.js) |
| `tools/` | Python scripts: sync, parts list, drawings, baselines, 3D export |
| `blender/blendwerk/` | Blender extension |
| `setup/` | Installation window, handbook and note templates in every language |

```
npm ci --include=dev
npm run build                     plugin, copied to the vaults listed in deploy-vaults.txt
npm run lint                      rules of the Obsidian directory
npm test
python tools/test_lo.py           links and positions, needs Blender
python tools/plm_paket.py         builds out/Blendwerk.zip
python tools/test_einrichten.py   installs the package in an empty environment and runs through everything
                                  --ohne-git: without Git and GitHub, --sprache en: in English (also fr, nl)
```

The source contains the German text, each language is a dictionary. To add one, copy `en.json` in the three `lang` folders, add the language in `src/i18n.ts`, `src/setup.ts`, `tools/plm_sprache.py`, `blender/blendwerk/sprache.py` and `setup/Installieren.ps1`, translate `setup/vault_en` and the handbook, then check with `node scripts/i18n.cjs pruefen` and `python tools/plm_sprache.py`.

## Licence

[GPL-3.0-or-later](LICENSE). The plugin contains [three.js](https://github.com/mrdoob/three.js) and [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh), both under the MIT licence.

Blendwerk is an independent project and not affiliated with Obsidian or the Blender Foundation.
