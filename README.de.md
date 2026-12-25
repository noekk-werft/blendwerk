# Blendwerk

**Teile, Baugruppen und Zeichnungen für Blender-Projekte, verwaltet in Obsidian.** · [English](README.md)

Du konstruierst in Blender. Blendwerk gibt jedem Teil eine Nummer und eine Notiz in Obsidian und hält beides zusammen: Beim Speichern in Blender werden Maße, Volumen, Gewicht und Vorschaubild in der Notiz erneuert. In Obsidian siehst Du, wie die Teile zusammengehören, schaust Dir die Baugruppe in 3D an und druckst Stücklisten und Zeichnungen.

![Strukturbaum und 3D-Ansicht in Obsidian](docs/images/3d-view.png)

- **Strukturbaum und 3D-Ansicht** der ganzen Baugruppe, mit Explosion, Kollisionsprüfung, Marken und Maßen
- **Zeichnungen als PDF:** Explosionszeichnung mit Positionsnummern, Dreitafelprojektion mit Maßen, verdeckten Kanten und Schnitt
- **Stückliste als PDF und CSV** mit Gewicht und Preis. Der Materialpreis der Druckteile wird aus dem Gewicht gerechnet.
- **Dasselbe Teil mehrfach:** Jede Einbaustelle hat ihre eigene Lage, konstruiert ist das Teil nur einmal
- **Stände:** eine Baugruppe einfrieren und später sehen, was neu, geändert oder entfallen ist
- **Stände eines Teils in 3D vergleichen**, direkt aus den gesicherten Blender-Dateien, Abweichungen farbig, Schnittflächen schraffiert
- **Deutsch, Englisch, Französisch und Niederländisch**

| Zeichnung | Schnitt und Maße | Stückliste |
|---|---|---|
| ![Explosionszeichnung](docs/images/exploded-drawing.png) | ![Dreitafelprojektion](docs/images/three-view.png) | ![Stückliste](docs/images/parts-list.png) |

| In Blender | Zwei Stände vergleichen |
|---|---|
| ![Reiter Blendwerk in Blender](docs/images/blender.png) | ![Abweichung zwischen zwei Ständen](docs/images/compare.png) |

Die Bilder zeigen die englische Oberfläche.

## Installation

Vorerst nur für Windows. Das Plugin allein reicht nicht, denn die Arbeit im Hintergrund machen Python-Skripte und eine Blender-Erweiterung. Das Installationspaket richtet alles in einem Zug ein.

1. **Blendwerk.zip** aus dem [neuesten Release](https://github.com/noekk-werft/blendwerk/releases/latest) laden und entpacken.
2. **Installieren** doppelklicken. Warnt Windows vor einer unbekannten App, auf **Weitere Informationen** und dann **Trotzdem ausführen** klicken.
3. Sprache, Obsidian-Vault und Blender wählen. Ein leerer Ordner wird zum neuen Vault.
4. Blender und Obsidian schließen und **Einrichten** anklicken.
5. Den Vault in Obsidian öffnen und ihm vertrauen, wenn nach den Community-Plugins gefragt wird.

Hast Du das Plugin zuerst aus dem Verzeichnis von Obsidian geladen, mach danach dieselben Schritte. In den Einstellungen unter **Blendwerk** zeigt **Prüfen**, ob alles bereit ist.

| Programm | Wofür | |
|---|---|---|
| Obsidian ab 1.9 | Notizen, Baum, 3D-Ansicht | nötig |
| Blender ab 4.2 | Konstruktion (getestet mit 5.3) | nötig |
| Python ab 3.10 | Skripte im Hintergrund | nötig |
| Microsoft Edge | erzeugt die PDFs, ist bei Windows dabei | nötig |
| Git und Git LFS | hebt jeden gespeicherten Stand der Blender-Dateien auf | freiwillig |
| GitHub-Programm | zusätzliche private Kopie bei GitHub | freiwillig |

Fehlende Programme werden beim Klick auf **Einrichten** über Windows (winget) installiert. Zum Aktualisieren das neue Paket genauso installieren. Projekte, Einstellungen und Notizen bleiben erhalten.

## Erste Schritte

1. In Obsidian links das Baum-Symbol anklicken, dann **Neues Projekt**, und den Ordner mit den Blender-Dateien wählen.
2. In Blender ein Objekt auswählen, `N` drücken, den Reiter **Blendwerk** öffnen und **Teilenummer vergeben** anklicken. Speichern.
3. In Obsidian das Teil mit **Teil hinzufügen** in die Baugruppe hängen.
4. **3D-Ansicht**, **Stückliste erstellen** oder in der 3D-Ansicht **Zeichnung (DIN)** anklicken.

Im Paket liegt ein Handbuch mit allen Funktionen, als PDF und als Notiz im Vault (Knopf **Handbuch**).

## Worauf Blendwerk zugreift

- **Dateien außerhalb des Vaults.** Das Plugin liest und schreibt `%USERPROFILE%\Blendwerk` (Skripte, Einstellungen, Python-Umgebung), liest für den Vergleich STL- und GLB-Dateien in Deinen Projektordnern und nutzt für PDFs den temporären Ordner. Die Skripte lesen Deine Blender-Dateien. Sie speichern sie nie, das macht nur Blender selbst.
- **Notizen im Vault.** Das Plugin geht die Liste der Notizen durch und findet Teile, Baugruppen und Verknüpfungen an ihren Schlagwörtern.
- **Andere Programme.** Das Plugin startet Python, Blender (ohne Fenster) und Microsoft Edge (für PDFs), außerdem Outlook, wenn Du einen Mail-Entwurf möchtest. Verschickt wird nichts von selbst. Nach dem Speichern in Blender startet die Erweiterung den Abgleich und, falls eingerichtet, Git.
- **Internet.** Das Plugin selbst stellt keine Verbindungen her. Die Installation lädt Python-Pakete und fehlende Programme. Schaltest Du für ein Projekt die Kopie bei GitHub ein, überträgt Git dessen Dateien in Dein eigenes privates Repository.
- **Kein** Konto, keine Kosten, keine Werbung, keine Nutzungsdaten.

## Fehler melden

Etwas klappt nicht, oder Du hast eine Idee? Dafür gibt es die [Issues](https://github.com/noekk-werft/blendwerk/issues). Sie sind öffentlich, also bitte vorher Namen und private Pfade entfernen.

## Entwicklung und Lizenz

Aufbau und Befehle stehen in der [englischen Fassung](README.md#development). Lizenz: [GPL-3.0-or-later](LICENSE). Das Plugin enthält [three.js](https://github.com/mrdoob/three.js) und [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh), beide unter der MIT-Lizenz.

Blendwerk ist ein unabhängiges Projekt und gehört weder zu Obsidian noch zur Blender Foundation.
