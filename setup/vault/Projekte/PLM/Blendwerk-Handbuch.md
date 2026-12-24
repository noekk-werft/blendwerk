---
tags: [plm, doku]
stand: 2026-12-22
---

# Blendwerk

So funktioniert Blendwerk im Alltag. Übersicht und Teileliste: [[PLM]].

<!-- teil: Einstieg -->

## Kurz gesagt

![[Blendwerk-Handbuch_Ablauf.svg]]

1. In **Blender** konstruierst Du und vergibst Teilenummern. Beim Speichern läuft der Abgleich von selbst.
2. In **Obsidian** stehen die Notizen zu Teilen und Baugruppen. Der Strukturbaum ist der Startpunkt für alles Weitere.
3. **Git** hebt jeden gespeicherten Stand auf, auf Wunsch zusätzlich bei GitHub.

## Begriffe

| Begriff | Bedeutung | Liegt in |
|---|---|---|
| **CI** | Eine Baugruppe, z. B. ein Gehäuse mit Deckel und Schrauben | `Baugruppen` |
| **LO** | Die Einbaustelle: welches Teil in welcher Baugruppe an welcher Position sitzt. Jede Stelle hat ihr eigenes LO mit Nummer, zum Beispiel `XY-LO-0001`. | `Verknüpfungen` |
| **DS** | Ein Teil, selbst konstruiert oder gekauft | `Teile` |
| **Teilenummer** | Projekt, Art und laufende Nummer: `XY-DS-0001`. Sie bleibt immer gleich. | Notiz und Blender |
| **Revision** | Der Änderungsstand: `v1`, `v2` und so weiter | Notiz und Blender |
| **Stand** | Eingefrorene Baugruppe mit allen Revisionen (Baseline) | `Baselines` |

Ein Teil erscheint nur dann in Stückliste und 3D-Ansicht, wenn es über eine Verknüpfung in der Baugruppe hängt.

Das Beispiel zeigt eine Kiste mit einem Deckel und vier gleichen Winkeln. Jeder Winkel hat sein eigenes LO mit eigener Lage, konstruiert ist er nur einmal:

![[Blendwerk-Handbuch_Begriffe.svg]]

<!-- teil: Einrichten -->

## Installation

Du brauchst einen Windows-Rechner mit Internetverbindung. Alles Weitere bringt die Installation mit oder lädt es nach.

1. **Blendwerk.zip** entpacken: Rechtsklick, **Alle extrahieren**.
2. Im entpackten Ordner **Installieren** doppelklicken. Warnt Windows vor einer unbekannten App, auf **Weitere Informationen** und dann **Trotzdem ausführen** klicken.
3. Oben den Obsidian-Vault wählen. Hast Du noch keinen, nimm einen leeren Ordner.
4. Blender schlägt das Fenster selbst vor. Den Namen für das Schriftfeld eintragen.
5. Blender und Obsidian schließen und **Einrichten** anklicken. Fehlen Programme, lädt das Fenster sie nach. Windows fragt dabei nach der Erlaubnis.
6. Obsidian öffnen. Bei einem neuen Ordner **Ordner als Vault öffnen** wählen. Fragt Obsidian nach den Community-Plugins, dem Vault vertrauen.

![[Blendwerk-Handbuch_Installation.png|480]]

Links in der Leiste erscheinen das Baum-Symbol und das Würfel-Symbol. Damit ist Obsidian fertig.

| Programm | Wofür | Nötig |
|---|---|---|
| **Obsidian** ab 1.9 | Notizen, Strukturbaum, 3D-Ansicht | ja |
| **Blender** ab 4.2 | Konstruktion. Getestet mit 5.3. | ja |
| **Python** ab 3.10 | Läuft unsichtbar im Hintergrund | ja |
| **Microsoft Edge** | Erzeugt die PDFs, ist bei Windows dabei | ja |
| **Git** | Hebt jeden gespeicherten Stand auf | empfohlen |
| **GitHub-Programm** | Überträgt die Sicherung zusätzlich ins Internet | nein |

**Aktualisieren:** die neue ZIP genauso installieren. Projekte, Einstellungen und Notizen bleiben erhalten.

**Prüfen:** In den Einstellungen von Obsidian unter **Blendwerk** zeigt **Prüfen**, ob alles bereit ist.

> [!note] Alles bleibt auf Deinem Rechner
> Blendwerk braucht kein Konto und keine Cloud. GitHub ist freiwillig und je Projekt einzeln wählbar. Auch Git ist nur für die Sicherung alter Stände da, ohne Git fehlen allein die Sicherung und das Änderungsprotokoll.

> [!tip] Sprache umstellen
> Blendwerk gibt es auf Deutsch, Englisch, Französisch und Niederländisch, die beiden letzten auch mit den Datumsangaben für Belgien: in Obsidian unter Einstellungen, Blendwerk, **Sprache / Language**. Das gilt auch für Blender (dort neu starten), Stücklisten und Zeichnungen. Bestehende Notizen bleiben, wie sie sind.

> [!note]- GitHub anmelden
> Nur nötig, wenn die Sicherung auch zu GitHub soll, und nur einmal je Rechner. Blendwerk zeigt den Knopf **Bei GitHub anmelden**, sobald die Anmeldung gebraucht wird: beim neuen Projekt oder über den Rechtsklick **Auch zu GitHub sichern**. Es öffnet sich ein Fenster, das Schritt für Schritt sagt, was zu tun ist. Die Anmeldung selbst läuft im Browser.

## Blender anbinden

Die Installation schaltet in Blender die Erweiterung **Blendwerk** ein. So siehst Du, ob sie läuft:

1. Blender öffnen und mit der Maus über der 3D-Ansicht die Taste `N` drücken.
2. In der Seitenleiste steht der Reiter **Blendwerk**.

![[Blendwerk-Handbuch_Blender.svg]]

Fehlt der Reiter, unter **Bearbeiten**, **Einstellungen**, **Add-ons** nach **Blendwerk** suchen und den Haken setzen. Dort lassen sich auch der Abgleich beim Speichern, die Vorschaubilder und die Sicherung einzeln abschalten.

Hast Du mehrere Blender-Versionen, ist die Erweiterung nur in der gewählten eingeschaltet. Für eine andere Version die Installation noch einmal starten und diese auswählen.

## Neues Projekt aufnehmen

1. Im Strukturbaum **Mehr**, **Neues Projekt** anklicken.
2. **Auswählen** anklicken und den Ordner mit den Blender-Dateien wählen. Name und Kürzel schlägt das Fenster selbst vor, beides kannst Du ändern. Das Kürzel steht später vorn in jeder Teilenummer und bleibt fest.
3. Unterordner abwählen, die nicht gesichert werden sollen, zum Beispiel private Fotos.
4. **Projekt anlegen**. Das Projekt steht danach auch in Blender zur Auswahl.
5. In Blender die Teilenummern vergeben, siehe [[#Neues Teil aus Blender]].

| Schalter | Wirkung |
|---|---|
| **Baugruppe anlegen** | Legt eine Baugruppe an. Den Namen schlägt das Fenster vor, es darf ihn noch in keinem Projekt geben. |
| **Bei jedem Speichern in Blender sichern** | Hebt jeden Stand der Blender-Dateien auf, sobald sie Teilenummern enthalten. Andere Dateien im Ordner werden nur einmal beim Anlegen gesichert. |
| **Sicherung auch zu GitHub übertragen** | Zusätzlich in ein privates Repository. Fehlt die Anmeldung, führt ein Knopf hindurch. Bis dahin liegt die Sicherung nur auf dem Rechner. Nachholen geht jederzeit per Rechtsklick im Strukturbaum, **Auch zu GitHub sichern**. |

> [!note]- Für Fortgeschrittene: dasselbe in der PowerShell
> Im Ordner der Skripte, siehe [[#Wo was liegt]]:
>
> ```
> python plm_projekt.py --kuerzel XY --name "Name" --ordner "C:\Projekte\Ordner" --sichern --github --baugruppe "Name"
> ```

## Projekt archivieren

Ist ein Projekt fertig oder ruht es, nimmst Du es aus den Listen: im Strukturbaum **Mehr**, **Projekte archivieren** anklicken und hinter dem Projekt auf **Archivieren** klicken. Im selben Fenster holt **Zurückholen** es wieder.

- Das Projekt fehlt dann in der Baugruppenauswahl, bei **Teil hinzufügen**, **Neues Teil** und **Projektordner** und in Blender bei **Teilenummer vergeben**.
- Dateien, Notizen, Teilenummern, eingefrorene Stände und die Sicherung bleiben, wie sie sind. Nichts wird verschoben oder gelöscht, das Kürzel bleibt vergeben.
- Steckt eine Baugruppe daraus in einem anderen Projekt, funktioniert sie dort weiter, auch in Stückliste, 3D-Ansicht und Zeichnung. Das Fenster nennt diese Projekte.
- Fehlt noch etwas in der Sicherung, sagt es das Fenster vorher. **Trotzdem archivieren** geht immer.

**Mehr**, **Archivierte Projekte zeigen** blendet sie vorübergehend wieder ein, bis Du den Haken wegnimmst oder Obsidian neu startest. Die Übersichten wie `Teile.base` zeigen weiterhin alle Teile.

Öffnest Du in Blender eine Datei aus einem archivierten Projekt, steht das im Reiter **Blendwerk**, mit dem Knopf **Projekt zurückholen**. Speichern und Sichern laufen weiter, beim ersten Speichern erinnert ein Hinweis daran. Vergibst Du dort eine neue Teilenummer, ist das Projekt von selbst wieder aktiv.

<!-- teil: Teile und Baugruppen -->

## Schritt für Schritt zur ersten Baugruppe

Einmal der ganze Weg am Beispiel einer Lampe aus Fuß und Schirm, die später auf einem Schreibtisch steht. Die Einzelheiten zu jedem Schritt stehen in den Abschnitten danach.

1. **Ordner anlegen.** Jedes Ding bekommt einen eigenen Ordner mit seiner Blender-Datei, hier „Lampe“.
2. **Projekt anlegen.** In Obsidian im Strukturbaum **Mehr**, **Neues Projekt** anklicken, den Ordner wählen und auf **Projekt anlegen** klicken. Die Baugruppe „Lampe“ entsteht gleich mit.
3. **Datei öffnen.** Im Strukturbaum die Baugruppe „Lampe“ wählen und **In Blender öffnen** anklicken.
4. **Teile nummerieren.** In Blender den Fuß auswählen, Taste `N` drücken und im Reiter **Blendwerk** auf **Teilenummer vergeben** klicken. Als Benennung „Lampe Fuß“ eintragen, unter **Einhängen in** steht schon die Lampe. Dasselbe mit dem Schirm.
5. **Speichern.** Der Abgleich läuft von selbst. Nach ein paar Sekunden stehen beide Teile mit Maßen und Vorschaubild in Obsidian.
6. **Ansehen.** Im Strukturbaum **3D-Ansicht** anklicken. Hat sich seit dem letzten Mal etwas geändert, steht oben ein Hinweis mit dem Knopf **Neu erzeugen**.
7. **Kaufteile ergänzen.** Kabel und Schrauben kommen im Strukturbaum über **Mehr**, **Neues Teil** dazu.
8. **Zusammenstecken.** Beim Schreibtisch, der ein eigenes Projekt ist, **Teil hinzufügen** anklicken und die Lampe wählen. Als Einbaulage einen Ort eintragen und in der 3D-Ansicht **Neu erzeugen** anklicken.

> [!tip] Wo bekommt ein Teil seine Nummer?
> Alles, was Du in Blender konstruierst, bekommt sie in Blender. **Neues Teil** im Strukturbaum ist nur für Teile ohne Blender-Modell, sonst hast Du das Teil zweimal.

## Neues Teil aus Blender

1. Blender-Datei speichern und das Objekt auswählen.
2. In der Seitenleiste (Taste `N`) den Reiter **Blendwerk** öffnen und **Teilenummer vergeben** anklicken.
3. Benennung eintragen und unter **Einhängen in** die Baugruppe wählen. Das Projekt ist schon richtig vorgewählt, wenn die Datei in seinem Ordner liegt. Die Notiz in Obsidian entsteht dabei automatisch, und das Teil steht gleich im Strukturbaum.
4. Noch einmal speichern. Der Abgleich ergänzt Maße, Volumen, Vorschaubild und die Lage in der Baugruppe.
5. Im Strukturbaum mit Rechtsklick **Eigenschaften ändern** und den Werkstoff wählen, zum Beispiel `PETG`. Beim nächsten Abgleich kommt das Gewicht dazu.

Mit **Noch nicht einhängen** bleibt das Teil lose. Der Strukturbaum zeigt es dann unter **Noch in keiner Baugruppe** mit einem Knopf zum Einhängen.

## Kaufteil anlegen

Pumpe, Schlauch, Schrauben: Teile ohne Blender-Modell legst Du im Strukturbaum an.

1. Baugruppe wählen und **Mehr**, **Neues Teil** anklicken.
2. Benennung eintragen, dazu nach Bedarf Hersteller, Lieferant, Artikelnummer und Preis. Bei Meterware **Preis gilt je** auf Meter stellen.
3. **Anlegen** vergibt die nächste Teilenummer und legt die Notiz an. Danach fragt das Fenster Menge und Einheit ab und hängt das Teil in die Baugruppe.

## Dasselbe Teil mehrfach einbauen

Vier gleiche Winkel sind ein Teil mit vier Einbaustellen. Die Teilenummer bleibt dieselbe, jede Stelle bekommt ein eigenes LO mit Position und Drehung.

1. In Blender das Teil auswählen, mit `Alt+D` kopieren und an die neue Stelle setzen.
2. Speichern. Der Abgleich legt für die Kopie ein LO an. Das erste Exemplar muss dafür schon in der Baugruppe hängen.
3. In der 3D-Ansicht **Neu erzeugen** anklicken, dann erscheinen alle Stellen.

Liegen die gleichen Objekte schon in der Datei, geht es in einem Schritt:

1. Alle gleichen Objekte auswählen und **Teilenummer vergeben** anklicken.
2. Der Haken **… gleiche Objekte: ein Teil mit … Einbaustellen** ist schon gesetzt. Objekte mit anderer Form nennt das Fenster, sie bleiben ohne Nummer.
3. Speichern.

Hat eines der ausgewählten Objekte schon eine Nummer, heißt der Knopf **Als weitere Einbaustelle von …**. Auch **Teilenummer vergeben** weist darauf hin, wenn es ein gleiches Teil mit Nummer schon gibt, und schlägt die weitere Einbaustelle vor. Die Objekte bleiben an ihrem Ort und teilen sich danach eine Form: Änderst Du eines, ändern sich alle.

- Im Strukturbaum steht das Teil einmal mit der Zahl der **Einbaustellen**, ein Klick darauf klappt sie auf. Die Stückliste zählt sie zu einer Position zusammen.
- Verschiebst Du ein Exemplar in Blender, ändert sich beim Speichern nur die Lage an seinem LO. Das Teil selbst bekommt dadurch keine neue Revision.
- Löschst Du ein Exemplar in Blender, bleibt sein LO mit dem Status **entfallen** stehen und zählt nirgends mehr mit.
- Soll aus einer Kopie ein anderes Teil werden, im Reiter **Blendwerk** auf **Eigenes Teil daraus machen** klicken und danach eine neue Teilenummer vergeben.
- Bei Teilen ohne Blender-Datei trägst Du die Lage beim **Teil hinzufügen** von Hand ein. Das ist freiwillig. Für 15 Schrauben ohne feste Position reicht ein LO mit der Menge 15.

## Baugruppe aus einem anderen Projekt einbauen

Jedes Ding kann ein eigenes Projekt sein, mit eigenem Ordner, eigenem Kürzel und eigener Sicherung. Ein übergeordnetes Projekt baut die fertigen Baugruppen zusammen, zum Beispiel ein Schreibtisch die Lampe und die Schublade.

1. Im Strukturbaum die übergeordnete Baugruppe wählen und **Teil hinzufügen** anklicken. Die Auswahl zeigt alle Projekte als Baum: Der Pfeil klappt eine Baugruppe auf, ein Klick auf den Namen hängt sie ein. Das Suchfeld oben findet Namen und Teilenummern über alle Projekte.
2. Die fremde Baugruppe wählen und unter **Einbaulage von Hand eintragen** angeben, wo ihr Nullpunkt sitzt. Ändern kannst Du die Lage später per Rechtsklick, **Eigenschaften ändern**.

- Stückliste, 3D-Ansicht und Zeichnungen lösen die Baugruppe bis zum letzten Teil auf. Eine Änderung an ihr erscheint überall, wo sie eingebaut ist.
- **Stand einfrieren** hält auch die Sicherung der eingebauten Projekte fest.
- Der Nullpunkt der Blender-Datei ist der Bezug. Am einfachsten liegt er unten in der Mitte.
- Benennungen gibt es über alle Projekte nur einmal, also besser „Lampe Fuß“ als „Fuß“.
- Baust Du etwas aus, nimm im Strukturbaum den Rechtsklick **Aus … entfernen**. Das Teil selbst bleibt erhalten.

## In ein anderes Projekt umziehen

Gehört ein Teil oder eine Baugruppe besser in ein anderes Projekt, klickst Du im Strukturbaum mit der rechten Maustaste darauf und nimmst **In ein anderes Projekt umziehen**. Sind mehrere Teile ausgewählt, gilt es für alle. Das Fenster zeigt die neuen Nummern, bevor sich etwas ändert.

- Das Teil bekommt im anderen Projekt die nächste freie Nummer. Die alte wird nicht neu vergeben und steht in der Notiz als `alte_nummer`.
- Eine Baugruppe nimmt auf Wunsch ihre eigenen Teile mit. Was auch in einer anderen Baugruppe steckt, bleibt in seinem Projekt.
- Name, Einbaustellen, Maße, 3D-Ansicht und Verlauf bleiben. Eingefrorene Stände ändern sich nicht, und der Vergleich mit ihnen zeigt nur die neue Nummer als Änderung.
- Die Blender-Datei bleibt, wo sie ist, und wird weiter in ihrem bisherigen Projekt gesichert. Öffnest Du sie, bietet der Reiter **Blendwerk** mit **Nummern übernehmen** die neuen Nummern an, danach speicherst Du. Bis dahin findet Blendwerk das Teil auch unter der alten Nummer.
- Zieht das Teil später zurück, bekommt es seine frühere Nummer wieder.

## Speichern in Blender

Bei jedem Speichern einer Datei mit Teilenummern passiert im Hintergrund:

- Maße und Volumen werden gemessen und in die Teil-Notiz geschrieben. Was Du selbst geschrieben hast, bleibt stehen.
- Das Vorschaubild wird erneuert.
- Der Stand wird in Git gesichert und zu GitHub übertragen, wenn das für das Projekt eingerichtet ist.
- Hat sich ein Teil geändert, steht das im Abschnitt **Änderungsprotokoll** der Notiz. In die Spalte **Grund** kannst Du selbst etwas eintragen, das bleibt erhalten.

Von Hand starten: Reiter **Blendwerk**, **Abgleich jetzt starten**. Das Ergebnis steht in [[Abgleich]].

## Neue Revision

Die Revision steht an zwei Stellen, beide änderst Du von Hand:

1. In der Teil-Notiz das Feld `revision`.
2. In Blender am Objekt unter **Objekteigenschaften**, **Benutzerdefinierte Eigenschaften**, das Feld `revision`.

Exportierte Dateien tragen die Revision im Namen, zum Beispiel `Gehaeuse_v5.stl`. Fehlt sie, meldet es der [[Abgleich]].

## Teil umbenennen

In Blender am Objekt unter **Objekteigenschaften**, **Benutzerdefinierte Eigenschaften**, das Feld `benennung` ändern und speichern. Der Abgleich benennt die Notiz um und zieht alle Verknüpfungen und Verweise mit. Kommt das Teil mehrfach vor, reicht ein Objekt. Soll nur eine Einbaustelle anders heißen, siehe [[#Einbaustellen eigene Namen geben]].

- Hast Du den Namen seit dem letzten Abgleich in Blender und in Obsidian geändert, überschreibt Blendwerk nichts. Beide Namen stehen dann im [[Abgleich]]. Trage auf beiden Seiten denselben ein.
- Benennst Du nur die Notiz in Obsidian um, bleibt es dabei. Blendwerk ändert Deine Blender-Datei nicht, sondern nennt den Unterschied im [[Abgleich]].
- Eingefrorene Stände und fertige Stücklisten behalten den alten Namen.

## Strukturbaum

Öffnen über das Baum-Symbol in der linken Leiste.

![[Blendwerk-Handbuch_Strukturbaum.svg]]

Oben wählst Du Baugruppe und Tiefe (1), darunter liegen die Knöpfe (2). Kommt ein Teil mehrfach vor, klappt **Einbaustellen** die einzelnen LOs auf (3). **Alles aufklappen** und **Alles zuklappen** stehen direkt über dem Baum. Das Zahnrad oben rechts öffnet die Einstellungen von Blendwerk.

| Knopf | Wirkung |
|---|---|
| **Tiefe** | Bis zu welcher Ebene aufgeklappt wird |
| **Teil hinzufügen** | Teil oder Unterbaugruppe mit Menge und Einheit einhängen |
| **In Blender öffnen** | Die Blender-Datei der gewählten Baugruppe öffnen |
| **3D-Ansicht** | Die ganze Baugruppe in 3D. Jede Zeile im Baum bekommt dann einen Haken zum Ein- und Ausblenden |
| **Stückliste** | PDF und CSV |

Unter **Mehr** steht, was man seltener braucht:

| Eintrag | Wirkung |
|---|---|
| **Neues Teil** | Kaufteil oder Teil ohne Modell mit neuer Nummer anlegen |
| **Neues Projekt** | Ordner mit Blender-Dateien aufnehmen, siehe [[#Neues Projekt aufnehmen]] |
| **Stand einfrieren** | Den jetzigen Stand festhalten |
| **Stände vergleichen** | Zwei Stände gegenüberstellen |
| **Projektordner** | Den Ordner eines Projekts im Explorer öffnen. Ist er umgezogen: erst den ganzen Ordner im Explorer verschieben, dann hier **Projektordner ändern** wählen. Blendwerk prüft, ob die Blender-Dateien dort liegen, und passt die Verweise in den Notizen an |
| **Projekte archivieren** | Fertige oder ruhende Projekte aus den Listen nehmen und wieder zurückholen, siehe [[#Projekt archivieren]] |
| **Archivierte Projekte zeigen** | Blendet sie vorübergehend wieder ein. Der Eintrag erscheint erst, wenn es archivierte Projekte gibt |
| **Baugruppe der offenen Notiz zeigen** | Springt zur Baugruppe, deren Notiz gerade offen ist |
| **Offene Zuordnungen zeigen** | Vorgemerkte, noch nicht entschiedene Teile ein- und ausblenden |
| **Handbuch** | Öffnet diese Anleitung. Als PDF gibt es sie in den Einstellungen unter **Blendwerk**. |

Unter dem Baum steht **Noch in keiner Baugruppe**, wenn es im Projekt lose Teile gibt. **Einhängen** ordnet sie der gewählten Baugruppe zu.

Mit dem Status **offen** ist ein Teil vorgemerkt, aber noch nicht entschieden. Es zählt nicht in der Stückliste und steht dort getrennt.

### Rechtsklick auf ein Teil oder eine Baugruppe

| Eintrag | Wirkung |
|---|---|
| **In Blender öffnen** | Öffnet die Blender-Datei, das Teil ist ausgewählt. Ist die Datei schon offen, wird das laufende Blender benutzt. Bei einer Baugruppe aus mehreren Dateien fragt ein Fenster, welche es sein soll. |
| **Projektordner öffnen** | Zeigt den Ordner des Projekts im Explorer |
| **Auch zu GitHub sichern** | Legt die private Kopie bei GitHub nachträglich an. Erscheint nur, solange das Projekt allein auf dem Rechner gesichert ist |
| **Eigenschaften ändern** | Status, Werkstoff und bei Kaufteilen Hersteller, Lieferant und Preis. An der Einbaustelle Name, Menge, Status, Hinweis, Ort und Drehung. |
| **In ein anderes Projekt umziehen** | Neue Nummer in einem anderen Projekt, siehe [[#In ein anderes Projekt umziehen]] |
| **In 3D ausblenden**, **In 3D einblenden** | Nur wenn die 3D-Ansicht dieser Baugruppe offen ist. Gilt für alle ausgewählten Zeilen |
| **Stände vergleichen (3D)** | Frühere Formen des Teils ansehen, siehe [[#Stände eines Teils in 3D vergleichen]] |
| **Notiz öffnen** | Die Notiz des Teils oder der Einbaustelle |
| **Teilenummer kopieren**, **Benennung kopieren** oder beides | Legt den Text in die Zwischenablage |

Kommt ein Teil mehrfach vor, erst **Einbaustellen** aufklappen und dann die einzelne Zeile rechts anklicken.

### Teile auswählen und entfernen

Ein Klick wählt ein Teil aus, ein Doppelklick öffnet seine Notiz. Mit `Strg` kommen weitere Teile dazu, mit `Umschalt` alle dazwischen. Ist die 3D-Ansicht derselben Baugruppe offen, sind die Teile dort ebenfalls markiert, und umgekehrt.

`Strg+C` kopiert Teilenummer und Benennung der ausgewählten Teile, ein Teil je Zeile. In Excel eingefügt ergibt das zwei Spalten.

Zum Ausbauen rechts anklicken und **Aus … entfernen** wählen oder die Taste `Entf` drücken. Blendwerk fragt vorher nach. Teil, Notiz und Blender-Datei bleiben dabei erhalten, und der nächste Abgleich holt das Teil nicht zurück. Wieder einbauen geht über **Teil hinzufügen**.

### Einbaustellen eigene Namen geben

Dasselbe Teil sitzt oft an mehreren Stellen, zum Beispiel eine Scheibe links und eine rechts. Das Teil heißt dann neutral **Scheibe**, jede Einbaustelle bekommt ihren eigenen Namen:

1. **Einbaustellen** aufklappen, die Zeile rechts anklicken, **Eigenschaften ändern**.
2. Bei **Name** zum Beispiel `Scheibe links` eintragen und **Speichern**. Baum und 3D-Ansicht zeigen den Namen sofort.
3. Wenn das Objekt in Blender auch so heißen soll: Taste `N`, Reiter **Blendwerk**, **Objekte umbenennen**, danach speichern.

Ohne eigenen Namen steht dort der Name des Objekts aus Blender. Benennst Du das Objekt in Blender um, zieht der Name mit.

### Lage in Obsidian ändern

1. **Eigenschaften ändern**, Ort oder Drehung eintragen, **Speichern**. Im Baum steht jetzt **neue Lage**.
2. In Blender Taste `N`, Reiter **Blendwerk**: Dort wartet die neue Lage.
3. **Übernehmen** verschiebt das Objekt, **Verwerfen** vergisst die neue Lage. `Strg+Z` macht das Verschieben rückgängig.
4. In Blender speichern. Erst dann gilt die neue Lage auch in Obsidian.

Teile ohne Blender-Modell bekommen die Lage sofort.

<!-- teil: Ansehen, prüfen, drucken -->

## 3D-Ansicht

Die Teileliste zur 3D-Ansicht ist der Strukturbaum in der Seitenleiste. Er geht mit auf und zeigt vor jeder Zeile die Farbe des Teils und einen Haken:

- Ein Haken an einer Baugruppe schaltet alles darin, einer an einer Einbaustelle nur diese.
- **Alle Teile** über dem Baum blendet alles ein oder aus.
- Klick ins Bild wählt das Teil auch im Baum aus, Klick im Baum markiert es im Bild. Doppelklick auf den Namen öffnet die Notiz.

Ist der Baum zu, holt ihn **Mehr**, **Strukturbaum zeigen** zurück. Das Achsenkreuz unten rechts dreht die Ansicht.

| Knopf | Wirkung |
|---|---|
| **Nur Auswahl** | Nur die markierten Teile zeigen |
| **Blick**, **Einpassen** | Blickrichtung (Iso, Vorne, Oben und so weiter) und Bildausschnitt |
| **Explosion** | Teile auseinanderziehen: automatisch in die Richtung, in die sich jedes Teil herausziehen lässt, nach oben oder radial |
| **Maß setzen** | Eigene Maße für die Zeichnung, siehe [[#Maße setzen]] |
| **Zeichnung (DIN)** | Zeichnung als PDF |
| **Neu erzeugen** | Modelle neu aus Blender holen |
| **Mehr**, **Echte Farben** | Die Materialien aus Blender statt einer Farbe je Teil. Ein Klick geht dann durch Glas hindurch auf das Teil dahinter |
| **Mehr**, **Kollision prüfen** | Überschneidungen und kleinste Abstände der sichtbaren Teile |
| **Mehr**, **Marke setzen** | Textmarke an einer Stelle im Modell |
| **Mehr**, **Ansicht speichern** | Bild samt Marken in eine Notiz übernehmen |

> [!important] Nach Änderungen in Blender
> Die 3D-Ansicht zeigt den zuletzt erzeugten Stand. Passt er nicht mehr zu den Notizen oder den Blender-Dateien, steht oben ein Hinweis. Dann erst **Neu erzeugen** anklicken, danach prüfen oder zeichnen.

**Echte Farben** zeigt Farben, Bilder, Farbattribute und Durchsichtigkeit. Von gerechneten Mustern wie Rauschen bleibt die mittlere Farbe, Teile ohne Material behalten ihre Teilefarbe. Die Farbpunkte im Strukturbaum fallen so lange weg. Blendwerk merkt sich die Wahl.

## Maße setzen

**Maß setzen** anklicken, dann ins Modell. Der Klick rastet auf Ecken und runden Kanten ein.

| Klicks | Ergebnis |
|---|---|
| Zwei Ecken | Abstand, wahlweise Breite, Tiefe, Höhe oder direkt |
| Zwei runde Kanten | Lochabstand von Mitte zu Mitte |
| Dieselbe runde Kante zweimal | Durchmesser |
| Denselben Bogen zweimal, zum Beispiel eine abgerundete Ecke | Radius, etwa R5. Geht der Bogen über einen Halbkreis hinaus, der Durchmesser |
| Eine weiche Rundung ohne scharfe Kante zweimal | Radius oder Durchmesser. Treffen sich dort zwei Rundungen, zum Beispiel Außenkontur und Kantenverrundung, fragt ein Fenster welche |
| Einen Bogen, dann eine andere Stelle | Abstand ab der Mitte des Bogens |

Eine Rundung braucht in Blender mindestens drei Segmente, damit sie als Bogen erkannt wird. An Spiralen, Kegeln und freien Formen gibt es keinen einzelnen Radius, dort kommt ein Hinweis statt eines Maßes. Läuft eine Verrundung rundherum, sitzt ihr Radius an der Stelle, die auf der Zeichnung zu sehen ist. Liegt eine weiche Rundung schräg im Raum, steht ihr Maß nur in der 3D-Ansicht und nicht auf der Zeichnung.

Die Maße bleiben am Teil gespeichert. Ändert sich das Teil an der Stelle, wird das Maß rot und kommt nicht mehr auf die Zeichnung. Dann löschen und neu setzen.

## Zeichnungen

**Zeichnung (DIN)** in der 3D-Ansicht. Ausgeblendete Teile kommen nicht mit aufs Blatt. Die PDFs liegen in `Zeichnungen`.

**Explosionszeichnung:** Blickrichtung und Abstand so, wie Du sie gerade eingestellt hast. Die Positionsnummern entsprechen der Stückliste, die mit auf dem Blatt steht.

![[Blendwerk-Handbuch_Explosionszeichnung.png|420]]

**Dreitafelprojektion:** Vorderansicht, Draufsicht und Seitenansicht von links, für ein Teil oder die ganze Baugruppe. Der Maßstab wird automatisch gewählt. Zuschalten kannst Du verdeckte Kanten, eigene Maße und einen Schnitt A-A.

![[Blendwerk-Handbuch_Dreitafel.png|420]]

> [!note] Gleicher Tag, gleiche Datei
> Eine zweite Zeichnung derselben Art am selben Tag ersetzt die erste. Willst Du beide behalten, benenne die erste vorher um.

Der Aufbau ist an die DIN-Normen angelehnt, aber nicht gegen die Normtexte geprüft. Allgemeintoleranzen und Oberflächenangaben stehen nicht auf dem Blatt.

## Stückliste

**Stückliste** im Strukturbaum legt ein A4-Blatt mit Rahmen und Schriftfeld in `Stücklisten` ab. Danach kannst Du es öffnen und drucken, einen Mail-Entwurf in Outlook anlegen oder die CSV öffnen. Verschickt wird nichts von selbst.

- Beim Drucken die Skalierung **Tatsächliche Größe** wählen.
- Das Gewicht gilt für ein voll gedrucktes Teil. Die Füllung kennt nur der Slicer.
- Den Materialpreis der Druckteile rechnet Blendwerk selbst, sobald in den Einstellungen unter **Blendwerk**, **Materialien** der Preis je Kilogramm steht. Dort legst Du auch weitere Materialien an. Ein eigener Preis in der Teil-Notiz geht vor.
- Fehlt ein Preis oder Gewicht, steht unter der Tabelle, wie viele Positionen bekannt sind.

## Stände einfrieren und vergleichen

**Mehr**, **Stand einfrieren** hält fest, welche Teile in welcher Revision zur Baugruppe gehören, zum Beispiel vor einem Druck. Über die Haken nimmst Du offene Teile auf oder lässt welche weg. So entstehen Varianten derselben Baugruppe.

**Stände vergleichen** zeigt die Unterschiede und legt eine Excel-Datei daneben:

- **Grün:** neu
- **Gelb:** geändert
- **Rot:** entfallen

## Stände eines Teils in 3D vergleichen

Im Strukturbaum ein Teil rechts anklicken und **Stände vergleichen (3D)** wählen. Oder über das Würfel-Symbol in der linken Leiste öffnen und mit **Teil wählen** eines suchen. A ist der vorige Stand, B der neueste, in den Listen stehen alle.

Die Stände kommen aus der Sicherung des Projekts: Jedes Speichern in Blender zählt, aufgeführt wird aber nur, was die Form geändert hat. Verschieben oder Drehen allein macht keinen neuen Stand. Beim ersten Mal liest Blendwerk alle gesicherten Dateien, das kann eine Minute dauern. Danach geht es schnell.

- **Nebeneinander**, **Überlagert** mit Überblendregler oder **Abweichung B gegen A**. Bei der Abweichung ist B an blauen Stellen kleiner, an roten größer als A.
- **Schnitt** entlang X, Y oder Z. Die Schnittflächen sind schraffiert, so siehst Du Wandstärken und volles Material. Beim Überlagern ist grau, was beide haben, orange gibt es nur in A und blau nur in B. Ist ein Modell nicht geschlossen, bleibt der Schnitt dort offen, und unten links steht ein Hinweis.
- **Messen** und **Marke** wie in der 3D-Ansicht, auch auf der Schnittfläche.
- Ist der Nullpunkt des Teils zwischen den Ständen gewandert, legt Blendwerk B passend auf A. Unten steht dann, um wie viel verschoben wurde.
- Unter den Ständen stehen in beiden Listen auch die STL- und GLB-Dateien aus den Projektordnern. So vergleichst Du zum Beispiel den jetzigen Stand mit dem, was Du gedruckt hast. Dateien verschiebt Blendwerk nicht. Neue findet **Mehr**, **Dateien neu suchen**.

> [!note] Umgezogene Teile
> Liegt ein Teil inzwischen in einer anderen Blender-Datei desselben Projekts, bleibt sein Verlauf zusammen. Mit **In ein anderes Projekt umziehen** ebenfalls. Hast Du die Nummer von Hand geändert, trage die frühere in der Teil-Notiz als `alte_nummer` ein. Dann stehen auch die Stände aus der alten Zeit in der Liste.

<!-- teil: Hilfe -->

## Wenn etwas nicht klappt

| Was Du siehst | Woran es meist liegt |
|---|---|
| Teil fehlt in Stückliste oder Baum | Es hängt nicht in der Baugruppe: im Strukturbaum unter **Noch in keiner Baugruppe** auf **Einhängen** klicken, oder **Teil hinzufügen** |
| Teil fehlt nur in der 3D-Ansicht | Kein Modell mit dieser Teilenummer in Blender, oder ausgeblendet weil offen |
| 3D-Ansicht zeigt alten Stand | **Neu erzeugen** anklicken |
| 3D-Ansicht bleibt leer | Die Teile haben kein Modell. Die Teilenummer in Blender am Objekt vergeben, speichern und **Neu erzeugen** anklicken |
| Beim Vergleich steht nur ein Stand | Die Form hat sich seit der ersten Sicherung nicht geändert, oder das Projekt hat keine Sicherung. Nach einer von Hand geänderten Nummer fehlt vielleicht `alte_nummer` in der Notiz |
| Projekt oder Baugruppe fehlt in der Auswahl | Vielleicht ist das Projekt archiviert. Unter **Mehr**, **Projekte archivieren** steht es mit dem Knopf **Zurückholen** |
| Teil aus Versehen doppelt angelegt | Das überzählige im Strukturbaum mit der rechten Maustaste anklicken und **Aus … entfernen** wählen. Es zählt dann nirgends mehr mit |
| Kopie aus Blender fehlt | Das erste Exemplar hängt noch nicht in der Baugruppe, oder nach dem Speichern wurde nicht **Neu erzeugt** |
| Eigenes Maß fehlt auf der Zeichnung | Teil hat sich geändert, Maß ist in keiner Ansicht unverkürzt, oder der Schalter **Eigene Maße** ist aus |
| PDF wird nicht erzeugt | Die Datei ist noch in einem anderen Programm offen |
| Gewicht fehlt | Der Werkstoff fehlt oder steht nicht in den Einstellungen unter **Blendwerk**, **Materialien** |
| Meldung, dass die Blendwerk-Skripte fehlen | Die Installation noch einmal starten |
| Reiter **Blendwerk** fehlt in Blender | Siehe [[#Blender anbinden]] |
| **neue Lage** verschwindet nicht | In Blender noch nicht übernommen oder danach nicht gespeichert |
| Neuer Knopf fehlt nach einer Änderung am Tool | Obsidian mit `Strg+R` neu laden |

## Wo was liegt

| Was | Ort |
|---|---|
| Notizen, PDFs, 3D-Modelle | Obsidian, `Projekte/PLM` |
| Skripte und Einstellungen | Ordner steht in Obsidian in den Einstellungen unter **Blendwerk**, üblich ist `%USERPROFILE%\Blendwerk\werkzeuge`. Einstellungen in `plm_config.json`. |
| Sicherung auf dem Rechner | Ordner `repos` neben den Skripten. Beim Aufräumen nicht löschen, dort liegen alle alten Stände. |
| Sicherung im Internet | GitHub, je Projekt ein privates Repository `plm-…` |

Die Namen im Schriftfeld stehen in `plm_config.json` unter `schriftfeld`.
