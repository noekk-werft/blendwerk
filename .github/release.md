Compare earlier versions of any part in 3D, one tree for structure and 3D view, and names for positions.

- **Compare versions (3D):** right-click a part in the structure tree. Blendwerk fetches the earlier shapes from the backed-up Blender files, exporting STL by hand is no longer necessary. Only versions in which the shape changed are listed. Parts that moved to another file or got a new number keep their history (field `alte_nummer`).
- **One tree:** the structure tree is now also the list of parts for the 3D view. Every row gets a checkbox and the colour of its part, from the whole assembly down to a single position.
- **Names for positions:** the same part can be called “Pane left” in one place and “Pane right” in another. On request, Blendwerk renames the objects in Blender too.
- **Comparing baselines:** a renumbered part is now shown as changed, no longer as removed and new.
- **Fixed:** if Blender could not read a file while generating the 3D view, the parts were missing without a message. Blendwerk now tries again and says so.

**Installation and update:** download `Blendwerk.zip`, extract it and double-click **Installieren**. Restart Obsidian and Blender afterwards. Projects, settings and notes stay. The other files are for the Obsidian directory.

---

Frühere Stände jedes Teils in 3D vergleichen, ein gemeinsamer Baum für Struktur und 3D-Ansicht, eigene Namen für Einbaustellen.

- **Stände vergleichen (3D):** Rechtsklick auf ein Teil im Strukturbaum. Blendwerk holt die früheren Formen aus den gesicherten Blender-Dateien, STL von Hand exportieren ist nicht mehr nötig. Aufgeführt sind nur Stände, in denen sich die Form geändert hat. Teile, die in eine andere Datei umgezogen sind oder eine neue Nummer haben, behalten ihren Verlauf (Feld `alte_nummer`).
- **Ein Baum:** Der Strukturbaum ist jetzt auch die Teileliste der 3D-Ansicht. Jede Zeile bekommt einen Haken und die Farbe ihres Teils, von der ganzen Baugruppe bis zur einzelnen Einbaustelle.
- **Namen für Einbaustellen:** Dasselbe Teil kann an einer Stelle „Scheibe links“ und an der anderen „Scheibe rechts“ heißen. Auf Wunsch benennt Blendwerk auch die Objekte in Blender um.
- **Stände von Baugruppen:** Ein neu nummeriertes Teil steht im Vergleich als geändert, nicht mehr als entfallen und neu.
- **Behoben:** Konnte Blender beim Erzeugen der 3D-Ansicht eine Datei nicht lesen, fehlten die Teile ohne Meldung. Blendwerk versucht es jetzt noch einmal und sagt Bescheid.

**Installation und Aktualisierung:** `Blendwerk.zip` laden, entpacken und **Installieren** doppelklicken. Danach Obsidian und Blender neu starten. Projekte, Einstellungen und Notizen bleiben. Die übrigen Dateien braucht das Verzeichnis von Obsidian.
