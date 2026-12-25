---
tags: [plm, doku]
stand: 2026-12-25
---

# Blendwerk

Zo werk je dagelijks met Blendwerk. Overzicht en lijst van onderdelen: [[PLM]].

<!-- teil: Aan de slag -->

## In het kort

![[Blendwerk-Handleiding_Ablauf.svg]]

1. In **Blender** ontwerp je en wijs je onderdeelnummers toe. Bij elke keer opslaan loopt de synchronisatie vanzelf.
2. In **Obsidian** vind je de notities bij onderdelen en samenstellingen. De structuurboom is het beginpunt voor al het andere.
3. **Git** bewaart elke opgeslagen versie, desgewenst ook bij GitHub.

## Begrippen

| Begrip | Betekenis | Map |
|---|---|---|
| **CI** | Een samenstelling, bijvoorbeeld een behuizing met deksel en schroeven | `Baugruppen` |
| **LO** | De inbouwplaats: welk onderdeel waar in welke samenstelling zit. Elke inbouwplaats heeft een eigen LO met een nummer, bijvoorbeeld `XY-LO-0001`. | `Verknüpfungen` |
| **DS** | Een onderdeel, zelf ontworpen of gekocht | `Teile` |
| **Onderdeelnummer** | Project, soort en volgnummer: `XY-DS-0001`. Het verandert nooit. | Notitie en Blender |
| **Revisie** | De stand van een onderdeel: `v1`, `v2` enzovoort | Notitie en Blender |
| **Baseline** | Een vastgelegde stand van een samenstelling met al haar revisies | `Baselines` |

Een onderdeel verschijnt pas in de stuklijst en in de 3D-weergave als een koppeling het met de samenstelling verbindt.

Het voorbeeld toont een kist met een deksel en vier gelijke beugels. Elke beugel heeft een eigen LO met een eigen positie, maar is maar één keer ontworpen:

![[Blendwerk-Handleiding_Begriffe.svg]]

> [!note] Duitse namen in de kluis
> Mappen, veldnamen en statuswaarden zijn in elke taal Duits, omdat de scripts ermee werken. De belangrijkste: `Teile` zijn onderdelen, `Baugruppen` samenstellingen, `Verknüpfungen` koppelingen, `Stücklisten` stuklijsten en `Zeichnungen` tekeningen. De status `aktiv` betekent actief, `offen` nog niet beslist en `entfallen` vervallen.

<!-- teil: Installatie -->

## Installeren

Je hebt een Windows-computer met internetverbinding nodig. De installatie brengt al het andere mee of downloadt het.

1. Pak **Blendwerk.zip** uit: rechtsklik, **Alles uitpakken**.
2. Dubbelklik in de uitgepakte map op **Installieren**. Waarschuwt Windows voor een onbekende app, klik dan op **Meer informatie** en daarna op **Toch uitvoeren**.
3. Kies rechtsboven **Nederlands** of **Nederlands (België)** en daarna de Obsidian-kluis. Heb je er nog geen, neem dan een lege map.
4. Blender wordt vanzelf gevonden. Vul de naam voor het titelblok in.
5. Sluit Blender en Obsidian en klik op **Installeren**. Ontbrekende programma's worden gedownload. Windows vraagt daarvoor om toestemming.
6. Open Obsidian. Kies bij een nieuwe map **Open map als kluis**. Vraagt Obsidian naar de community-plug-ins, vertrouw dan de kluis.

![[Blendwerk-Handleiding_Installation.png|480]]

Links in de balk verschijnen het boompictogram en het kubuspictogram. Obsidian is klaar.

| Programma | Waarvoor | Nodig |
|---|---|---|
| **Obsidian** vanaf 1.9 | Notities, structuurboom, 3D-weergave | ja |
| **Blender** vanaf 4.2 | Ontwerpen. Getest met 5.3. | ja |
| **Python** vanaf 3.10 | Werkt onzichtbaar op de achtergrond | ja |
| **Microsoft Edge** | Maakt de pdf's, hoort bij Windows | ja |
| **Git** | Bewaart elke opgeslagen versie | aanbevolen |
| **GitHub-programma** | Stuurt de back-up ook naar het internet | nee |

**Bijwerken:** installeer de nieuwe ZIP op dezelfde manier. Projecten, instellingen en notities blijven zoals ze zijn.

**Controleren:** in de instellingen van Obsidian, onder **Blendwerk**, laat **Controleren** zien of alles klaar is.

> [!note] Alles blijft op je computer
> Blendwerk heeft geen account en geen cloud nodig. GitHub is optioneel en per project te kiezen. Ook Git is er alleen om oude versies te bewaren. Zonder Git ontbreken alleen de back-up en het wijzigingslog.

> [!tip] Taal wijzigen
> In Obsidian onder Instellingen, Blendwerk, **Sprache / Language**. De taal geldt ook voor Blender (opnieuw starten), stuklijsten en tekeningen. **Nederlands (België)** gebruikt dezelfde teksten en schrijft de datum zoals in België gebruikelijk is. Bestaande notities blijven zoals ze zijn.

> [!note]- Aanmelden bij GitHub
> Alleen nodig als de back-up ook naar GitHub moet, en dan één keer per computer. Blendwerk toont de knop **Aanmelden bij GitHub** zodra het nodig is: bij het maken van een project, of na een rechtsklik en **Ook bij GitHub bewaren**. Er gaat een venster open dat stap voor stap zegt wat je moet doen. Het aanmelden zelf gebeurt in de browser.

## Blender koppelen

De installatie schakelt de extensie **Blendwerk** in Blender in. Zo zie je of ze werkt:

1. Open Blender, zet de muis boven de 3D-weergave en druk op `N`.
2. In de zijbalk staat het tabblad **Blendwerk**.

![[Blendwerk-Handleiding_Blender.svg]]

Ontbreekt het tabblad, zoek dan onder **Edit**, **Preferences**, **Add-ons** (in het Nederlands **Bewerken**, **Instellingen**) naar **Blendwerk** en vink het aan. Wat je daar verder kunt instellen en wat de knoppen in het tabblad doen, staat onder [[#Het tabblad Blendwerk in Blender]].

Heb je meerdere versies van Blender, dan is de extensie alleen ingeschakeld in de versie die je hebt gekozen. Start voor een andere versie de installatie nog een keer en kies die versie.

## Een project toevoegen

1. Klik in de structuurboom op **Meer**, **Nieuw project**.
2. Klik op **Kiezen** en kies de map met de Blender-bestanden. Het venster stelt een naam en een code voor, allebei kun je ze wijzigen. De code staat vooraan in elk onderdeelnummer en ligt daarna vast.
3. Vink submappen uit die niet in de back-up horen, bijvoorbeeld privéfoto's.
4. Klik op **Project maken**. Het project is daarna ook in Blender te kiezen.
5. Wijs de onderdeelnummers toe in Blender, zie [[#Nieuw onderdeel uit Blender]].

| Schakelaar | Wat hij doet |
|---|---|
| **Samenstelling maken** | Maakt meteen een samenstelling. Het venster stelt de naam voor, die nog in geen enkel project mag bestaan. |
| **Bij elke keer opslaan in Blender een back-up maken** | Bewaart elke versie van de Blender-bestanden zodra er onderdeelnummers in staan. Andere bestanden in de map gaan maar één keer mee, bij het maken van het project. |
| **Back-up ook naar GitHub sturen** | Daarnaast naar een privérepository. Ben je nog niet aangemeld, dan helpt een knop je daarbij. Tot die tijd staat de back-up alleen op de computer. Je kunt dit altijd nog doen met een rechtsklik in de structuurboom, **Ook bij GitHub bewaren**. |

> [!note]- Voor gevorderden: hetzelfde in PowerShell
> In de map met de scripts, zie [[#Waar alles staat]]:
>
> ```
> python plm_projekt.py --kuerzel XY --name "Naam" --ordner "C:\Projecten\Map" --sichern --github --baugruppe "Naam"
> ```

## Een project archiveren

Is een project klaar of ligt het stil, dan kun je het uit de lijsten halen: klik in de structuurboom op **Meer**, **Projecten archiveren** en daarna naast het project op **Archiveren**. In hetzelfde venster haal je het met **Terughalen** weer terug.

- Het project staat niet meer in de keuzelijst van de samenstellingen, bij **Onderdeel toevoegen**, **Nieuw onderdeel** en **Projectmap**, en in Blender niet meer bij **Onderdeelnummer toewijzen**.
- Bestanden, notities, onderdeelnummers, vastgelegde standen en de back-up blijven zoals ze zijn. Er wordt niets verplaatst of verwijderd, en de code van het project blijft bezet.
- Zit een van de samenstellingen in een ander project, dan werkt ze daar gewoon verder, ook in de stuklijst, de 3D-weergave en de tekeningen. Het venster noemt deze projecten.
- Ontbreekt er iets in de back-up, dan zegt het venster dat eerst. **Toch archiveren** kan altijd.

**Meer**, **Gearchiveerde projecten tonen** haalt ze tijdelijk terug in beeld, tot je het vinkje weghaalt of Obsidian opnieuw start. Overzichten zoals `Teile.base` tonen nog steeds alle onderdelen.

Open je in Blender een bestand van een gearchiveerd project, dan staat dat op het tabblad **Blendwerk**, met de knop **Project terughalen**. Opslaan en back-ups gaan gewoon door, en bij de eerste keer opslaan herinnert een melding je eraan. Wijs je er een nieuw onderdeelnummer toe, dan wordt het project vanzelf weer actief.

<!-- teil: Onderdelen en samenstellingen -->

## Stap voor stap naar je eerste samenstelling

De hele weg één keer, met een lamp die uit een voet en een kap bestaat en later op een bureau komt te staan. De hoofdstukken hierna leggen elke stap uitgebreid uit.

1. **Map maken.** Elk ding krijgt een eigen map met zijn Blender-bestand, hier “Lamp”.
2. **Project maken.** Klik in Obsidian in de structuurboom op **Meer**, **Nieuw project**, kies de map en klik op **Project maken**. De samenstelling “Lamp” wordt meteen mee gemaakt.
3. **Bestand openen.** Kies in de structuurboom de samenstelling “Lamp” en klik op **In Blender openen**.
4. **Onderdelen nummeren.** Selecteer in Blender de voet, druk op `N` en klik op het tabblad **Blendwerk** op **Onderdeelnummer toewijzen**. Vul als benaming "Lampvoet" in, de lamp is bij **Toevoegen aan** al gekozen. Doe hetzelfde met de kap.
5. **Opslaan.** De synchronisatie loopt vanzelf. Na enkele seconden staan beide onderdelen met maten en voorbeeldafbeelding in Obsidian.
6. **Bekijken.** Klik in de structuurboom op **3D-weergave**. Is er sinds de vorige keer iets gewijzigd, dan staat bovenaan een melding met de knop **Opnieuw genereren**.
7. **Koopdelen toevoegen.** Snoer en schroeven voeg je in de structuurboom toe met **Meer**, **Nieuw onderdeel**.
8. **Samenvoegen.** Het bureau is een eigen project. Kies het, klik op **Onderdeel toevoegen** en neem de lamp. Vul haar positie in en klik in de 3D-weergave op **Opnieuw genereren**.

> [!tip] Waar krijgt een onderdeel zijn nummer?
> Alles wat je in Blender ontwerpt, krijgt het in Blender. **Nieuw onderdeel** in de structuurboom is alleen voor onderdelen zonder Blender-model, anders heb je het onderdeel dubbel.

## Nieuw onderdeel uit Blender

1. Sla het Blender-bestand op en selecteer het object.
2. Open in de zijbalk (toets `N`) het tabblad **Blendwerk** en klik op **Onderdeelnummer toewijzen**.
3. Vul de benaming in en kies de samenstelling bij **Toevoegen aan**. Het project is al gekozen als het bestand in de projectmap staat. De notitie in Obsidian ontstaat vanzelf, en het onderdeel staat meteen in de structuurboom.
4. Sla nog een keer op. De synchronisatie vult maten, volume, voorbeeldafbeelding en de positie in de samenstelling in.
5. Kies in de structuurboom met een rechtsklik **Eigenschappen wijzigen** en daar het materiaal, bijvoorbeeld `PETG`. Bij de volgende synchronisatie komt het gewicht erbij.

Met **Nog niet toevoegen** blijft het onderdeel los. De structuurboom toont het dan onder **Nog in geen enkele samenstelling**, met een knop om het toe te voegen.

## Een koopdeel maken

Pomp, slang, schroeven: onderdelen zonder Blender-model maak je in de structuurboom.

1. Kies de samenstelling en klik op **Meer**, **Nieuw onderdeel**.
2. Vul de benaming in en desgewenst fabrikant, leverancier, artikelnummer en prijs. Zet bij materiaal per meter **Prijs geldt per** op meter.
3. **Maken** wijst het volgende onderdeelnummer toe en maakt de notitie. Daarna vraagt het venster naar aantal en eenheid en zet het onderdeel in de samenstelling.

## Hetzelfde onderdeel meerdere keren gebruiken

Vier gelijke beugels zijn één onderdeel met vier inbouwplaatsen. Het onderdeelnummer blijft hetzelfde, en elke inbouwplaats krijgt een eigen LO met positie en rotatie.

1. Selecteer het onderdeel in Blender, dupliceer het met `Alt+D` en schuif het naar de nieuwe plaats.
2. Sla op. De synchronisatie maakt een LO voor de kopie. Het eerste exemplaar moet al bij de samenstelling horen.
3. Klik in de 3D-weergave op **Opnieuw genereren** en alle inbouwplaatsen verschijnen.

Staan de gelijke objecten al in het bestand, dan gaat het in één stap:

1. Selecteer alle gelijke objecten en klik op **Onderdeelnummer toewijzen**.
2. Het vakje **… gelijke objecten: één onderdeel met … inbouwplaatsen** is al aangevinkt. Objecten met een andere vorm noemt het venster, die krijgen geen nummer.
3. Sla op.

Heeft een van de geselecteerde objecten al een nummer, dan heet de knop **Als extra inbouwplaats van …**. Ook **Onderdeelnummer toewijzen** meldt het als er al een gelijk onderdeel met een nummer is, en stelt een extra inbouwplaats voor. De objecten blijven op hun plaats en delen daarna één vorm: wijzig je er één, dan wijzigen ze allemaal.

- De structuurboom toont het onderdeel één keer, met het aantal **inbouwplaatsen**. Klik erop om ze uit te klappen. De stuklijst telt ze op tot één positie.
- Verschuif je een kopie in Blender, dan wijzigt bij het opslaan alleen de positie in haar LO. Het onderdeel zelf krijgt geen nieuwe revisie.
- Verwijder je een kopie in Blender, dan blijft haar LO staan met de status **vervallen** en telt nergens meer mee.
- Moet een kopie een ander onderdeel worden, klik dan op het tabblad **Blendwerk** op **Er een eigen onderdeel van maken** en wijs daarna een nieuw onderdeelnummer toe.
- Bij onderdelen zonder Blender-bestand vul je de positie zelf in bij **Onderdeel toevoegen**. Dat is niet verplicht. Voor 15 schroeven zonder vaste plaats is één LO met aantal 15 genoeg.

## Een samenstelling uit een ander project inbouwen

Elk ding mag een eigen project zijn, met eigen map, code en back-up. Een overkoepelend project voegt de kant-en-klare samenstellingen samen, bijvoorbeeld een bureau met daarin de lamp en de lade.

1. Kies in de structuurboom de bovenliggende samenstelling en klik op **Onderdeel toevoegen**. Het venster toont alle projecten als boom: de pijl klapt een samenstelling uit, een klik op de naam voegt ze toe. Het zoekveld bovenaan vindt benamingen en onderdeelnummers in alle projecten.
2. Kies de samenstelling uit het andere project en vul onder **Inbouwpositie zelf invullen** in waar haar nulpunt zit. Later wijzig je de positie met een rechtsklik, **Eigenschappen wijzigen**.

- Stuklijst, 3D-weergave en tekeningen werken de samenstelling uit tot het laatste onderdeel. Een wijziging eraan is overal te zien waar ze is ingebouwd.
- **Stand vastleggen** noteert ook de back-upstand van de ingebouwde projecten.
- Het nulpunt van het Blender-bestand is het referentiepunt. Meestal is het midden van de onderkant het handigst.
- Een benaming bestaat over alle projecten heen maar één keer. Noem een onderdeel dus liever “Lampvoet” dan “Voet”.
- Iets eruit halen doe je met een rechtsklik in de structuurboom, **Uit … verwijderen**. Het onderdeel zelf blijft bestaan.

## Naar een ander project verplaatsen

Past een onderdeel of een samenstelling beter bij een ander project, kies dan in de structuurboom met een rechtsklik **Naar een ander project verplaatsen**. Zijn er meerdere onderdelen geselecteerd, dan geldt het voor allemaal. Het venster toont de nieuwe nummers voordat er iets wijzigt.

- Het onderdeel krijgt het volgende vrije nummer in het andere project. Het oude nummer wordt nooit opnieuw gebruikt en staat als `alte_nummer` (oud nummer) in de notitie.
- Een samenstelling neemt desgewenst haar eigen onderdelen mee. Wat ook in een andere samenstelling zit, blijft in zijn project.
- Benaming, inbouwplaatsen, maten, 3D-weergave en geschiedenis blijven behouden. Vastgelegde standen wijzigen niet, en een vergelijking ermee toont het nieuwe nummer alleen als wijziging.
- Het Blender-bestand blijft staan waar het staat en gaat ook verder mee in de back-up van het vorige project. Open je het, dan biedt het tabblad **Blendwerk** de nieuwe nummers aan met **Nummers overnemen**. Sla daarna op. Tot dan vindt Blendwerk het onderdeel ook onder het oude nummer.
- Verhuist het onderdeel later terug, dan krijgt het zijn vorige nummer weer.

## Opslaan in Blender

Elke keer dat je een bestand met onderdeelnummers opslaat, gebeurt er dit op de achtergrond:

- Maten en volume worden gemeten en in de notitie van het onderdeel gezet. Wat je zelf hebt geschreven, blijft staan.
- De voorbeeldafbeelding wordt vernieuwd.
- De versie wordt in Git bewaard en, als dat voor het project zo is ingesteld, naar GitHub gestuurd.
- Is een onderdeel gewijzigd, dan staat dat in zijn notitie onder **Wijzigingslog**. De kolom **Reden** kun je zelf invullen, ze blijft behouden.

Zelf starten kan ook: tabblad **Blendwerk**, **Nu synchroniseren**. Het resultaat staat in [[Abgleich]].

## Het tabblad Blendwerk in Blender

Toets `N`, tabblad **Blendwerk**. Bovenaan staan onderdeelnummer, revisie en benaming van het geselecteerde onderdeel. Een knop verschijnt alleen als er iets voor te doen is.

| Knop | Wat hij doet |
|---|---|
| **Onderdeelnummer toewijzen** | Vraagt naar project, soort, benaming, revisie en samenstelling, zie [[#Nieuw onderdeel uit Blender]] |
| **Als extra inbouwplaats van …** | Maakt van gelijke objecten inbouwplaatsen van hetzelfde onderdeel, zie [[#Hetzelfde onderdeel meerdere keren gebruiken]] |
| **Er een eigen onderdeel van maken** | Maakt een kopie los van het origineel |
| **Revisie overnemen** | Vult de nieuwe revisie uit Obsidian in, zie [[#Nieuwe revisie]] |
| **Overnemen**, **Verwerpen** | Een nieuwe positie uit Obsidian aannemen of vergeten, zie [[#Een positie in Obsidian wijzigen]] |
| **Objecten hernoemen** | Haalt de namen van de inbouwplaatsen uit Obsidian, zie [[#Inbouwplaatsen een naam geven]] |
| **Nummers overnemen** | Vult na het verplaatsen de nieuwe nummers in, zie [[#Naar een ander project verplaatsen]] |
| **Project terughalen** | Alleen in bestanden van een gearchiveerd project, zie [[#Een project archiveren]] |
| **Origineel openen**, **Bijwerken** | Alleen in de hele samenstelling, zie [[#Hele samenstelling in Blender]] |
| **Nu synchroniseren** | Dezelfde synchronisatie die anders bij het opslaan loopt |

Wat een knop uit Obsidian in het bestand zet, maak je met `Ctrl+Z` ongedaan. Daarna sla je zelf op.

In Blender staan onder **Edit**, **Preferences**, **Add-ons**, **Blendwerk** deze instellingen:

| Instelling | Wat ze doet |
|---|---|
| **Synchroniseren na het opslaan** | Uitgeschakeld loopt de synchronisatie alleen nog met de knop |
| **Na het opslaan een back-up maken (commit en push met Git)** | De back-up van elke versie |
| **Voorbeeldafbeeldingen opnieuw renderen** | De afbeeldingen in de notities |
| **Map met scripts**, **Python** | Leeg laten, dan geldt wat de installatie heeft ingevuld |

## Hele samenstelling in Blender

Kies de samenstelling in de structuurboom en klik op **In Blender openen**. Staan de onderdelen in meerdere Blender-bestanden, dan zet Blendwerk ze samen in één weergave, elk onderdeel op zijn inbouwpositie en met zijn materialen. Staat alles in één bestand, dan gaat dat open.

- **Iets wijzigen:** de gezamenlijke weergave is om te bekijken, wijzigen doe je in het origineel. Klik op het onderdeel en daarna in het tabblad **Blendwerk** op **Origineel openen**. Het is daar al geselecteerd.
- **De wijziging ophalen:** **Bijwerken** stelt de weergave opnieuw samen uit de opgeslagen bestanden. Wat je alleen hier hebt verplaatst, gaat terug. Bij de volgende keer **In Blender openen** gebeurt dat vanzelf.
- **Je eigen versie:** je kunt licht en een camera toevoegen, een afbeelding renderen en opslaan. Voordat Blendwerk de weergave opnieuw samenstelt, bewaart het jouw versie met de datum in de naam.
- **Eén bestand:** klik met rechts op de samenstelling, **Eén Blender-bestand openen …**, of klik met rechts op het onderdeel zelf.

## Nieuwe revisie

Blendwerk houdt de geschiedenis van een onderdeel op twee manieren bij:

| | Bewaarde versie | Revisie |
|---|---|---|
| **Ontstaat** | elke keer dat je in Blender opslaat, vanzelf | als jij het bepaalt |
| **Waarvoor** | terugkijken en vergelijken | een toestand met een naam, bijvoorbeeld voor het printen |
| **Heet** | datum en tijd | `v1`, `v2` enzovoort |
| **Te zien in** | wijzigingslog, vergelijking in 3D | notitie, structuurboom, stuklijst, tekening |

Zo maak je een nieuwe revisie:

1. Klik in de structuurboom met rechts op het onderdeel of de samenstelling en kies **Nieuwe revisie …**.
2. Het venster stelt de volgende voor, van `v2` wordt het `v3`. Vul onder **Reden** in wat er gewijzigd is.
3. Onder **Ingebouwd in** staan de samenstellingen met dit onderdeel. Met vinkje geldt daar meteen de nieuwe revisie, zonder blijft de vorige staan.
4. Klik op **Overnemen**. In de notitie staat onder **Revisies** nu een regel met datum en reden.
5. In Blender wacht in het tabblad **Blendwerk** de knop **Revisie overnemen**. Klik erop en sla op.

Andersom kan ook: verhoog in Blender bij het object onder **Object Properties**, **Custom Properties** het veld `revision` en sla op. De notitie en de inbouwplaatsen gaan dan mee.

- Vastgelegde standen houden de revisie van toen.
- Staan er in Blender en Obsidian verschillende revisies, dan noemt [[Abgleich]] ze. Blendwerk zet geen van beide terug.
- Geëxporteerde bestanden hebben de revisie in hun naam, bijvoorbeeld `Behuizing_v5.stl`. Ontbreekt ze, dan meldt [[Abgleich]] dat.

## Een onderdeel hernoemen

Wijzig in Blender bij het object onder **Object Properties**, **Custom Properties** het veld `benennung` (benaming) en sla op. De synchronisatie hernoemt de notitie en past alle verwijzingen aan. Zit het onderdeel er meerdere keren in, dan is één object wijzigen genoeg. Moet maar één inbouwplaats anders heten, zie [[#Inbouwplaatsen een naam geven]].

- Heb je de naam sinds de laatste synchronisatie in Blender én in Obsidian gewijzigd, dan overschrijft Blendwerk niets. Beide namen staan dan in [[Abgleich]]. Vul aan beide kanten dezelfde naam in.
- Hernoem je alleen de notitie in Obsidian, dan blijft dat zo. Blendwerk wijzigt je Blender-bestand niet en noemt het verschil in [[Abgleich]].
- Vastgelegde standen en stuklijsten die al klaar zijn, houden de oude naam.

## Structuurboom

Openen met het boompictogram links in de balk.

![[Blendwerk-Handleiding_Strukturbaum.svg]]

Bovenaan kies je samenstelling en diepte (1), daaronder staan de knoppen (2). Zit een onderdeel er meerdere keren in, dan klapt **inbouwplaatsen** de afzonderlijke LO's uit (3). **Alles uitklappen** en **Alles inklappen** staan direct boven de boom. Het tandwiel rechtsboven opent de instellingen van Blendwerk.

| Knop | Wat hij doet |
|---|---|
| **Diepte** | Tot welk niveau de boom is uitgeklapt |
| **Onderdeel toevoegen** | Een onderdeel of deelsamenstelling met aantal en eenheid toevoegen |
| **In Blender openen** | De gekozen samenstelling in Blender bekijken, zie [[#Hele samenstelling in Blender]] |
| **3D-weergave** | De hele samenstelling in 3D. Elke regel van de boom krijgt dan een vakje om haar te tonen of te verbergen |
| **Stuklijst** | Pdf en CSV |

Onder **Meer** staat wat je minder vaak nodig hebt:

| Regel | Wat hij doet |
|---|---|
| **Nieuw onderdeel** | Een koopdeel of een onderdeel zonder model met een nieuw nummer maken |
| **Nieuw project** | Een map met Blender-bestanden toevoegen, zie [[#Een project toevoegen]] |
| **Stand vastleggen** | De huidige stand bewaren |
| **Standen vergelijken** | Twee standen naast elkaar zetten |
| **Projectmap** | De map van een project in de Verkenner openen. Is ze verhuisd, verplaats dan eerst de hele map in de Verkenner en kies hier daarna **Projectmap wijzigen**. Blendwerk controleert of de Blender-bestanden er staan en past de verwijzingen in de notities aan |
| **Projecten archiveren** | Projecten die klaar zijn of stilliggen uit de lijsten halen en weer terughalen, zie [[#Een project archiveren]] |
| **Gearchiveerde projecten tonen** | Toont ze tijdelijk. De regel verschijnt alleen als er gearchiveerde projecten zijn |
| **Samenstelling van de open notitie tonen** | Springt naar de samenstelling waarvan de notitie open is |
| **Onbesliste onderdelen tonen** | Onderdelen tonen of verbergen die genoteerd zijn, maar nog niet vaststaan |
| **Handleiding** | Opent deze handleiding. Als pdf vind je ze in de instellingen onder **Blendwerk**. |

Onder de boom staat **Nog in geen enkele samenstelling** als het project losse onderdelen heeft. **Toevoegen** zet ze in de gekozen samenstelling.

Een onderdeel met de status **open** is genoteerd, maar nog niet beslist. Het telt niet mee in de stuklijst en staat daar apart.

### Rechtsklik op een onderdeel of een samenstelling

| Regel | Wat hij doet |
|---|---|
| **In Blender openen** | Bij een onderdeel gaat zijn Blender-bestand open, met het onderdeel geselecteerd. Een samenstelling gaat als geheel open, zie [[#Hele samenstelling in Blender]]. Is het bestand al open, dan wordt de draaiende Blender gebruikt |
| **Eén Blender-bestand openen …** | Alleen bij samenstellingen uit meerdere bestanden. Een venster vraagt welk bestand |
| **Projectmap openen** | Toont de map van het project in de Verkenner |
| **Ook bij GitHub bewaren** | Maakt achteraf de privékopie bij GitHub. Staat er alleen zolang de back-up alleen op de computer staat |
| **Eigenschappen wijzigen** | Gegevens van het onderdeel en van de inbouwplaats, zie [[#Eigenschappen wijzigen]] |
| **Nieuwe revisie …** | De volgende revisie met reden vastleggen, zie [[#Nieuwe revisie]] |
| **Naar een ander project verplaatsen** | Een nieuw nummer in een ander project, zie [[#Naar een ander project verplaatsen]] |
| **In 3D verbergen**, **In 3D tonen** | Alleen zolang de 3D-weergave van deze samenstelling open is. Geldt voor alle geselecteerde regels |
| **Versies vergelijken (3D)** | Eerdere vormen van het onderdeel bekijken, zie [[#Versies van een onderdeel in 3D vergelijken]] |
| **Notitie openen** | De notitie van het onderdeel of van de inbouwplaats |
| **Onderdeelnummer kopiëren**, **Benaming kopiëren** of allebei | Zet de tekst op het klembord |

Zit een onderdeel er meerdere keren in, klap dan eerst **inbouwplaatsen** uit en klik daarna met rechts op de afzonderlijke regel.

### Eigenschappen wijzigen

Wat bij het onderdeel staat, geldt overal waar het voorkomt. Wat bij de inbouwplaats staat, geldt alleen daar.

| Veld | Hoort bij | Betekenis |
|---|---|---|
| **Naam** | Inbouwplaats | Eigen naam van deze plek, zie [[#Inbouwplaatsen een naam geven]] |
| **Aantal**, **Eenheid** | Inbouwplaats | st., mm, cm, m, g of ml. Met een ingevulde positie geldt een inbouwplaats voor precies één stuk |
| **Status** | Inbouwplaats | **actief** is ingebouwd, **open** is genoteerd en telt apart, **vervallen** is verwijderd en telt nergens meer mee |
| **Opmerking** | Inbouwplaats | Vrije tekst |
| **Locatie**, **Rotatie** | Inbouwplaats | In mm en graden, zie [[#Een positie in Obsidian wijzigen]] |
| **Status** | Onderdeel, samenstelling | Vrije tekst, bijvoorbeeld “in bewerking” of “actueel” |
| **Materiaal** | Onderdeel | Keuze uit de **Materialen** in de instellingen. Daarmee berekent Blendwerk gewicht en materiaalprijs |
| **Fabrikant**, **Leverancier**, **Artikelnummer** | Koopdeel | Gegevens voor de bestelling |
| **Prijs**, **Prijs geldt per** | Koopdeel | Per stuk of per meter |

Aantal, eenheid, status, opmerking en inbouwpositie kun je ook meteen bij **Onderdeel toevoegen** invullen.

### Onderdelen selecteren en verwijderen

Een klik selecteert een onderdeel, een dubbelklik opent de notitie. Met `Ctrl` komen er meer onderdelen bij, met `Shift` alles ertussenin. Is de 3D-weergave van dezelfde samenstelling open, dan zijn de onderdelen ook daar gemarkeerd, en omgekeerd.

`Ctrl+C` kopieert onderdeelnummer en benaming van de geselecteerde onderdelen, één onderdeel per regel. In Excel geplakt zijn dat twee kolommen.

Haal onderdelen eruit met een rechtsklik en **Uit … verwijderen** of met de toets `Del`. Blendwerk vraagt het eerst. Het onderdeel, zijn notitie en het Blender-bestand blijven bestaan, en de volgende synchronisatie haalt het onderdeel niet terug. Met **Onderdeel toevoegen** zet je het er weer in.

### Inbouwplaatsen een naam geven

Hetzelfde onderdeel zit vaak op meerdere plaatsen, bijvoorbeeld een ruit links en een ruit rechts. Het onderdeel heet dan neutraal **Ruit**, en elke inbouwplaats krijgt een eigen naam:

1. Klap **inbouwplaatsen** uit, rechtsklik op de regel, **Eigenschappen wijzigen**.
2. Vul bij **Naam** bijvoorbeeld `Ruit links` in en klik op **Opslaan**. De boom en de 3D-weergave tonen de naam meteen.
3. Moet het object in Blender ook zo heten: druk op `N`, tabblad **Blendwerk**, **Objecten hernoemen**, en sla daarna op.

Zonder eigen naam toont de inbouwplaats de naam van het object in Blender. Hernoem je het object in Blender, dan verandert de naam mee.

### Een positie in Obsidian wijzigen

1. **Eigenschappen wijzigen**, vul positie of rotatie in, **Opslaan**. In de boom staat nu **nieuwe positie**.
2. Druk in Blender op `N`, tabblad **Blendwerk**: daar wacht de nieuwe positie.
3. **Overnemen** verplaatst het object, **Verwerpen** vergeet de nieuwe positie. `Ctrl+Z` maakt het verplaatsen ongedaan.
4. Sla op in Blender. Pas dan geldt de nieuwe positie ook in Obsidian.

Onderdelen zonder Blender-model krijgen de positie meteen.

<!-- teil: Bekijken, controleren, afdrukken -->

## 3D-weergave

De onderdelenlijst bij de 3D-weergave is de structuurboom in de zijbalk. Hij gaat mee open en toont voor elke regel de kleur van het onderdeel en een vakje:

- Het vakje van een samenstelling schakelt alles wat erin zit, dat van een inbouwplaats alleen die ene.
- **Alle onderdelen** boven de boom toont of verbergt alles.
- Een klik op het model selecteert het onderdeel ook in de boom, een klik in de boom markeert het in het model. Dubbelklik op de naam opent de notitie.

Is de boom gesloten, dan haalt **Meer**, **Structuurboom tonen** hem terug. De assen rechtsonder draaien de weergave.

| Muis in de weergave | Wat ze doet |
|---|---|
| Slepen met de linkerknop | Draaien |
| Wiel | Dichterbij en verder weg |
| Slepen met de rechterknop | Verschuiven |
| Klik op een onderdeel | Selecteren |

| Knop | Wat hij doet |
|---|---|
| **Alleen selectie** | Alleen de geselecteerde onderdelen tonen |
| **Weergave**, **Passend maken** | Richting (iso, voor, boven enzovoort) en uitsnede |
| **Explosie** | Onderdelen uit elkaar trekken: automatisch in de richting waarin elk onderdeel eruit gaat, naar boven of straalsgewijs |
| **Maat toevoegen** | Eigen maten voor de tekening, zie [[#Maten toevoegen]] |
| **Tekening** | Tekening als pdf |
| **Opnieuw genereren** | De modellen opnieuw uit Blender halen |
| **Meer**, **Echte kleuren** | De materialen uit Blender in plaats van één kleur per onderdeel. Een klik gaat dan door glas heen naar het onderdeel erachter |
| **Meer**, **Botsingen controleren** | Overlappingen en kleinste spelingen van de zichtbare onderdelen, zie [[#Botsingen controleren]] |
| **Meer**, **Markering plaatsen** | Tekst bij een plek op het model, zie [[#Markeringen en opgeslagen weergaven]] |
| **Meer**, **Weergave opslaan** | De afbeelding met haar markeringen in een notitie zetten |

> [!important] Na wijzigingen in Blender
> De 3D-weergave toont de modellen zoals ze de laatste keer zijn gegenereerd. Passen ze niet meer bij de notities of de Blender-bestanden, dan staat bovenaan een melding. Klik eerst op **Opnieuw genereren** en controleer of teken daarna.

**Echte kleuren** toont kleuren, afbeeldingen, kleurattributen en doorzichtigheid. Van berekende patronen zoals ruis blijft alleen de gemiddelde kleur over, en onderdelen zonder materiaal houden hun onderdeelkleur. De gekleurde punten in de structuurboom verdwijnen zolang. Blendwerk onthoudt je keuze.

### Botsingen controleren

**Meer**, **Botsingen controleren** vergelijkt alle zichtbare onderdelen op hun inbouwpositie. Onderaan verschijnt een lijst, een klik op een regel toont de plek in het model:

- **Rood:** de onderdelen overlappen elkaar. Erbij staat hoe diep.
- **Oranje:** vlakken raken elkaar precies.
- **Geel:** de kleinste afstand tussen twee onderdelen.

**Afstanden tonen tot (mm)** bepaalt hoe dicht twee onderdelen bij elkaar moeten liggen om in de lijst te staan. Grote samenstellingen duren even: verberg eerst wat niet gecontroleerd hoeft te worden. **Annuleren** stopt de controle en toont wat tot dan toe gevonden is.

### Markeringen en opgeslagen weergaven

1. Klik op **Meer**, **Markering plaatsen**, daarna op een plek op het model, en vul de tekst in, bijvoorbeeld “wand hier te dun”. Plaats verdere markeringen op dezelfde manier.
2. Klik in de balk op **Stoppen met markeringen plaatsen**.
3. Kies **Meer**, **Weergave opslaan**. De afbeelding komt met de markeringen, een **Titel** en naar wens een **Opmerking** in de notitie van het onderdeel of de samenstelling, onder **Weergaven**.

Markeringen blijven zolang de weergave open is. Sla eerst op wat je wilt houden. **Meer**, **Markeringen wissen** verwijdert ze allemaal.

## Maten toevoegen

Klik op **Maat toevoegen** en daarna op het model. De klik springt naar hoeken en ronde randen.

| Kliks | Resultaat |
|---|---|
| Twee hoeken | Afstand, naar keuze breedte, diepte, hoogte of rechtstreeks |
| Twee ronde randen | Hartafstand van de gaten |
| Twee keer dezelfde ronde rand | Diameter |
| Twee keer dezelfde boog, bijvoorbeeld een ronde hoek | Straal, bijvoorbeeld R5. Is de boog groter dan een halve cirkel, dan de diameter |
| Twee keer een zachte afronding zonder scherpe rand | Straal of diameter. Komen daar twee afrondingen samen, bijvoorbeeld de buitenvorm en een randafronding, dan vraagt een venster welke je bedoelt |
| Een boog, daarna een andere plek | Afstand vanaf het middelpunt van de boog |

Een afronding heeft in Blender minstens drie segmenten nodig om als boog herkend te worden. Spiralen, kegels en vrije vormen hebben niet één straal, daar verschijnt een aanwijzing in plaats van een maat. Loopt een afronding helemaal rond, dan staat haar straal daar waar de tekening hem toont. Ligt een zachte afronding schuin in de ruimte, dan staat haar maat alleen in de 3D-weergave en niet op de tekening.

De maten worden bij het onderdeel opgeslagen. Wijzigt het onderdeel op die plek, dan wordt de maat rood en verschijnt ze niet meer op de tekening. Verwijder haar en voeg haar opnieuw toe.

## Tekeningen

**Tekening** in de 3D-weergave. Verborgen onderdelen blijven weg. De pdf's staan in de map `Zeichnungen`.

**Explosietekening:** richting en afstand zoals je ze net hebt ingesteld. De positienummers komen overeen met de stuklijst, die op hetzelfde blad staat.

![[Blendwerk-Handleiding_Explosionszeichnung.png|420]]

**Drie aanzichten:** vooraanzicht, bovenaanzicht en zijaanzicht van links (projectiemethode 1), voor één onderdeel of de hele samenstelling. De schaal wordt vanzelf gekozen. Naar keuze komen er verborgen lijnen, je eigen maten en een doorsnede A-A bij.

![[Blendwerk-Handleiding_Dreitafel.png|420]]

Voor het maken vraagt een venster:

| Keuze | Betekenis |
|---|---|
| **Soort tekening** | Drie aanzichten of de afbeelding uit de 3D-weergave. Staat de schuifregelaar **Explosie** op 0, dan wordt dat een samenstellingstekening |
| **Tekenen** | De hele samenstelling of één onderdeel |
| **Vooraanzicht** | Welke zijde linksboven als hoofdaanzicht staat |
| **Verborgen randen** | Als streeplijn meetekenen |
| **Doorsnede A-A** | Voor- of zijaanzicht doorgesneden. **Plaats van de doorsnede** verschuift het snijvlak |
| **Eigen maten** | De maten uit **Maat toevoegen** erbij zetten |
| **Blad** | A4 staand of A3 liggend |
| **Weergave** | Lijntekening of kleur per onderdeel |

De keuzes van **Tekenen** tot **Eigen maten** zijn er alleen bij de drie aanzichten.

> [!note] Zelfde dag, zelfde bestand
> Een tweede tekening van dezelfde soort op dezelfde dag vervangt de eerste. Wil je ze allebei houden, hernoem dan eerst de eerste.

De opmaak volgt de Duitse DIN-normen, maar is niet aan de hand van de normtekst gecontroleerd. Algemene toleranties en oppervlakken staan niet op het blad.

## Stuklijst

**Stuklijst** in de structuurboom zet een A4-blad met kader en titelblok in `Stücklisten`. Daarna kun je het openen en afdrukken, een e-mailconcept in Outlook maken of de CSV openen. Er wordt niets vanzelf verstuurd.

- Kies bij het afdrukken de schaal **Werkelijke grootte**.
- Het gewicht geldt voor een massief onderdeel. De vulling kent alleen de slicer.
- De materiaalprijs van geprinte onderdelen berekent Blendwerk zodra in de instellingen onder **Blendwerk**, **Materialen** de prijs per kilogram staat. Daar voeg je ook andere materialen toe. Een eigen prijs in de notitie van een onderdeel gaat voor.
- Ontbreken prijs of gewicht, dan staat in de regel onder de tabel van hoeveel posities ze bekend zijn.

## Standen vastleggen en vergelijken

**Meer**, **Stand vastleggen** noteert welke onderdelen in welke revisie bij de samenstelling horen, bijvoorbeeld voor het printen. Met de vakjes neem je onbesliste onderdelen mee of laat je er een paar weg. Zo ontstaan varianten van dezelfde samenstelling.

**Meer**, **Standen vergelijken** vraagt naar **A (oud)** en **B (nieuw)**. Voor B is er ook **huidige stand**, dus de samenstelling zoals ze nu is. Het resultaat toont de verschillen, met een Excel-bestand ernaast:

- **Groen:** nieuw
- **Geel:** gewijzigd
- **Rood:** vervallen

## Versies van een onderdeel in 3D vergelijken

Klik in de structuurboom met rechts op een onderdeel en kies **Versies vergelijken (3D)**. Of open de vergelijking met het kubuspictogram links in de balk en zoek met **Onderdeel kiezen** een onderdeel. A is de vorige versie, B de nieuwste, in de lijsten staan ze allemaal.

De versies komen uit de back-up van het project: elke keer opslaan in Blender telt, maar alleen versies met een andere vorm staan in de lijst. Alleen verschuiven of draaien geeft geen nieuwe versie. De eerste keer leest Blendwerk alle bestanden uit de back-up, dat kan een minuut duren. Daarna gaat het snel.

- **Naast elkaar**, **Over elkaar** met overvloeiregelaar of **Afwijking van B ten opzichte van A**. Bij de afwijking is B kleiner dan A waar het blauw is en groter waar het rood is. **Schaal ± mm** bepaalt vanaf welke afwijking de kleur vol is, leeg betekent automatisch.
- **Doorsnede** langs X, Y of Z. De schuifregelaar verplaatst de doorsnede, **omkeren** toont de andere helft. De snijvlakken zijn gearceerd, zo zie je wanddikte en vol materiaal. Over elkaar is grijs wat allebei hebben, oranje zit alleen in A en blauw alleen in B. Is een model niet gesloten, dan blijft de doorsnede daar open en staat er linksonder een aanwijzing.
- **Meten** en **Markering** zoals in de 3D-weergave, ook op het snijvlak. **Weergave opslaan** zet de afbeelding in de notitie van het onderdeel, **Meer**, **Markeringen wissen** haalt de markeringen weg.
- Is het nulpunt van het onderdeel tussen de versies verschoven, dan legt Blendwerk B op A. Hoeveel dat was, staat onderaan in de regel.
- Onder de versies staan in beide lijsten ook de STL- en GLB-bestanden uit de projectmappen. Zo vergelijk je bijvoorbeeld de huidige versie met wat je hebt geprint. Blendwerk verplaatst geen bestanden. **Meer**, **Bestanden opnieuw zoeken** vindt nieuwe.

> [!note] Verhuisde onderdelen
> Zit een onderdeel intussen in een ander Blender-bestand van hetzelfde project, dan blijft zijn geschiedenis bij elkaar. Hetzelfde geldt na **Naar een ander project verplaatsen**. Heb je het nummer zelf gewijzigd, vul dan het vorige als `alte_nummer` (oud nummer) in de notitie van het onderdeel in. Dan staan ook de versies uit die tijd erbij.

<!-- teil: Hulp -->

## Als er iets niet werkt

| Wat je ziet | Meestal ligt het hieraan |
|---|---|
| Een onderdeel ontbreekt in de stuklijst of de boom | Het hoort niet bij de samenstelling: klik in de structuurboom onder **Nog in geen enkele samenstelling** op **Toevoegen**, of op **Onderdeel toevoegen** |
| Een onderdeel ontbreekt alleen in de 3D-weergave | Geen model met dit onderdeelnummer in Blender, of verborgen omdat er nog niet over beslist is |
| De 3D-weergave toont een oude stand | Klik op **Opnieuw genereren** |
| De 3D-weergave blijft leeg | De onderdelen hebben geen model. Wijs in Blender het onderdeelnummer aan het object toe, sla op en klik op **Opnieuw genereren** |
| In de vergelijking staat maar één versie | De vorm is sinds de eerste back-up niet gewijzigd, of het project heeft geen back-up. Heb je het nummer zelf gewijzigd, dan ontbreekt misschien `alte_nummer` in de notitie |
| Een onderdeel is per ongeluk twee keer gemaakt | Klik in de structuurboom met rechts op het overbodige en kies **Uit … verwijderen**. Het telt dan nergens meer mee |
| Een kopie uit Blender ontbreekt | Het eerste exemplaar hoort nog niet bij de samenstelling, of je hebt na het opslaan niet op **Opnieuw genereren** geklikt |
| Een eigen maat ontbreekt op de tekening | Het onderdeel is gewijzigd, geen enkel aanzicht toont de maat op ware lengte, of de schakelaar **Eigen maten** staat uit |
| De pdf wordt niet gemaakt | Het bestand is nog open in een ander programma |
| Het gewicht ontbreekt | Het materiaal ontbreekt of staat niet in de instellingen onder **Blendwerk**, **Materialen** |
| Een melding zegt dat de Blendwerk-scripts ontbreken | Start de installatie nog een keer |
| Het tabblad **Blendwerk** ontbreekt in Blender | Zie [[#Blender koppelen]] |
| **nieuwe positie** verdwijnt niet | In Blender nog niet overgenomen of daarna niet opgeslagen |
| Een onderdeel is in de hele samenstelling in Blender niet te bewerken | Dat is de bedoeling. Klik op het onderdeel, tabblad **Blendwerk**, **Origineel openen** |
| **Revisie overnemen** verdwijnt niet | In Blender nog niet aangeklikt of daarna niet opgeslagen |
| Na een update ontbreekt een nieuwe knop | Laad Obsidian opnieuw met `Ctrl+R` |

## Instellingen

Het tandwiel rechtsboven in de structuurboom opent ze. Of in Obsidian onder **Instellingen**, **Blendwerk**.

| Instelling | Wat ze doet |
|---|---|
| **Sprache / Language** | Voor Obsidian, Blender, stuklijsten en tekeningen |
| **Handleiding** | **Openen** of **Als pdf** om af te drukken |
| **Installatie** | **Controleren** toont of Blender, Python en de back-up klaar zijn |
| **Materialen** | Naam, dichtheid en prijs per kilogram. **Bewerken** wijzigt ze en vult ze aan |
| **Extra zoekmappen** | Extra mappen met STL- en GLB-bestanden voor de vergelijking in 3D, één pad per regel |
| **Map met scripts**, **Python** | Ingevuld door de installatie. Leegmaken herstelt dat |

## Toetsen en opdrachten

| Toets | Waar | Wat ze doet |
|---|---|---|
| `Ctrl` en klik | Structuurboom | Meer onderdelen selecteren |
| `Shift` en klik | Structuurboom | Alle onderdelen ertussen selecteren |
| Dubbelklik | Structuurboom | Notitie openen |
| `Ctrl+C` | Structuurboom | Onderdeelnummer en benaming kopiëren |
| `Del` | Structuurboom | Uit de samenstelling verwijderen, na een vraag |
| `N` | Blender | Zijbalk met het tabblad **Blendwerk** |
| `Ctrl+P` | Obsidian | Alle opdrachten. Typ `Blendwerk` om die van Blendwerk te zien |

Met `Ctrl+P` bereik je ook zonder structuurboom:

- **Handleiding openen**, **Handleiding als pdf**, **Installatie controleren**
- **Nieuw project toevoegen**, **Nieuw onderdeel maken (koopdeel)**, **Structuurboom van de samenstelling**
- **Revisies vergelijken** en, in een notitie met links naar STL- of GLB-bestanden, **Revisies uit deze notitie vergelijken**
- als de notitie van een samenstelling open is: **Samenstelling in 3D tonen**, **Stuklijst van de samenstelling maken**, **Stand van de samenstelling vastleggen**, **Standen van de samenstelling vergelijken**
- als de notitie van een onderdeel open is: **Versies van dit onderdeel vergelijken (3D)**

Eigen sneltoetsen geef je in Obsidian op onder **Instellingen**, **Sneltoetsen**.

## Waar alles staat

| Wat | Plaats |
|---|---|
| Notities, pdf's, 3D-modellen | Obsidian, `Projekte/PLM` |
| Scripts en instellingen | De map staat in de instellingen van Obsidian onder **Blendwerk**, meestal `%USERPROFILE%\Blendwerk\werkzeuge`. De instellingen staan in `plm_config.json`. |
| Hele samenstellingen voor Blender | `%USERPROFILE%\Blendwerk\baugruppen`. Mag weg, Blendwerk stelt ze opnieuw samen. Versies die je zelf hebt opgeslagen, staan daar ook. |
| Back-up op de computer | Map `repos` naast de scripts. Verwijder ze niet bij het opruimen, alle oude versies zitten erin. |
| Back-up op het internet | GitHub, per project een privérepository `plm-…` |

De namen in het titelblok staan in `plm_config.json` onder `schriftfeld`.
