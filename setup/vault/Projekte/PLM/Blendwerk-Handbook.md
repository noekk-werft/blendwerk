---
tags: [plm, doku]
stand: 2026-12-25
---

# Blendwerk

How to work with Blendwerk day to day. Overview and list of parts: [[PLM]].

<!-- teil: Getting started -->

## In short

![[Blendwerk-Handbook_Ablauf.svg]]

1. In **Blender** you design and assign part numbers. Every time you save, the sync runs by itself.
2. In **Obsidian** you find the notes on parts and assemblies. The structure tree is the starting point for everything else.
3. **Git** keeps every saved version, on GitHub as well if you want.

## Terms

| Term | Meaning | Folder |
|---|---|---|
| **CI** | An assembly, for example an enclosure with lid and screws | `Baugruppen` |
| **LO** | The position: which part sits where in which assembly. Every position has its own LO with a number, for example `XY-LO-0001`. | `Verknüpfungen` |
| **DS** | A part, designed by you or bought | `Teile` |
| **Part number** | Project, type and running number: `XY-DS-0001`. It never changes. | Note and Blender |
| **Revision** | The state of a part: `v1`, `v2` and so on | Note and Blender |
| **Baseline** | A frozen assembly with all its revisions | `Baselines` |

A part only shows up in the parts list and the 3D view if a link connects it to the assembly.

The example shows a box with a lid and four identical brackets. Each bracket has its own LO with its own position, but it is designed only once:

![[Blendwerk-Handbook_Begriffe.svg]]

> [!note] German names in the vault
> Folders, field names and status values are German in every language, because the scripts rely on them. The most important ones: `Teile` are parts, `Baugruppen` assemblies, `Verknüpfungen` links, `Stücklisten` parts lists and `Zeichnungen` drawings. The status `aktiv` means active, `offen` undecided and `entfallen` removed.

<!-- teil: Setup -->

## Installation

You need a Windows computer with an internet connection. The installation brings everything else or downloads it.

1. Extract **Blendwerk.zip**: right-click, **Extract All**.
2. Double-click **Installieren** in the extracted folder. If Windows warns about an unknown app, click **More info** and then **Run anyway**.
3. Choose **English** at the top right, then the Obsidian vault. If you do not have one yet, take an empty folder.
4. The window finds Blender by itself. Enter the name for the title block.
5. Close Blender and Obsidian and click **Set up**. If programs are missing, the window downloads them. Windows asks for permission.
6. Open Obsidian. For a new folder choose **Open folder as vault**. If Obsidian asks about community plugins, trust the vault.

![[Blendwerk-Handbook_Installation.png|480]]

The tree icon and the cube icon appear in the ribbon on the left. Obsidian is ready.

| Program | Used for | Required |
|---|---|---|
| **Obsidian** 1.9 or later | Notes, structure tree, 3D view | yes |
| **Blender** 4.2 or later | Design. Tested with 5.3. | yes |
| **Python** 3.10 or later | Runs invisibly in the background | yes |
| **Microsoft Edge** | Creates the PDFs, comes with Windows | yes |
| **Git** | Keeps every saved version | recommended |
| **GitHub program** | Also sends the backup to the internet | no |

**Updating:** install the new ZIP in the same way. Projects, settings and notes stay as they are.

**Checking:** in the Obsidian settings under **Blendwerk**, **Check** shows whether everything is ready.

> [!note] Everything stays on your computer
> Blendwerk needs no account and no cloud. GitHub is optional and can be chosen for each project. Git, too, is only there to keep old versions. Without Git, only the backup and the change log are missing.

> [!tip] Changing the language
> Blendwerk is available in English, French, German and Dutch, French and Dutch also with the dates used in Belgium: in Obsidian under Settings, Blendwerk, **Sprache / Language**. This also applies to Blender (restart it), parts lists and drawings. Existing notes stay as they are.

> [!note]- Signing in to GitHub
> Only needed if the backup should go to GitHub as well, and only once per computer. Blendwerk shows the button **Sign in to GitHub** as soon as it is needed: when you create a project, or after a right-click and **Also back up to GitHub**. A window opens and tells you step by step what to do. Signing in itself happens in the browser.

## Connecting Blender

The installation enables the extension **Blendwerk** in Blender. To see whether it is running:

1. Open Blender, move the mouse over the 3D viewport and press `N`.
2. The sidebar shows the tab **Blendwerk**.

![[Blendwerk-Handbook_Blender.svg]]

If the tab is missing, search for **Blendwerk** under **Edit**, **Preferences**, **Add-ons** and tick the box. What else can be set there, and what the buttons in the tab do, is described under [[#The Blendwerk tab in Blender]].

If you have several versions of Blender, the extension is enabled only in the one you chose. For another version, start the installation again and choose that version.

## Adding a project

1. Click **More**, **New project** in the structure tree.
2. Click **Browse** and choose the folder with the Blender files. The window suggests a name and a short code, and you can change both. The short code comes first in every part number and stays fixed.
3. Untick subfolders that should not be backed up, for example private photos.
4. Click **Create project**. The project can then be selected in Blender as well.
5. Assign the part numbers in Blender, see [[#New part from Blender]].

| Switch | Effect |
|---|---|
| **Create assembly** | Creates an assembly. The dialog suggests the name, which must not exist in any project yet. |
| **Back up on every save in Blender** | Keeps every version of the Blender files as soon as they contain part numbers. Other files in the folder are backed up only once, when the project is created. |
| **Also send the backup to GitHub** | In addition, to a private repository. If you are not signed in yet, a button takes you through it. Until then the backup is only on the computer. You can catch up at any time with a right-click in the structure tree, **Also back up to GitHub**. |

> [!note]- For advanced users: the same in PowerShell
> In the folder with the scripts, see [[#Where things are]]:
>
> ```
> python plm_projekt.py --kuerzel XY --name "Name" --ordner "C:\Projects\Folder" --sichern --github --baugruppe "Name"
> ```

## Archiving a project

When a project is finished or on hold, you can take it out of the lists: click **More**, **Archive projects** in the structure tree and then **Archive** next to the project. In the same window, **Bring back** restores it.

- The project no longer appears in the choice of assemblies, in **Add part**, **New part** and **Project folder**, or in Blender under **Assign part number**.
- Files, notes, part numbers, frozen baselines and the backup stay as they are. Nothing is moved or deleted, and the project code stays taken.
- If one of its assemblies is installed in another project, it keeps working there, including the parts list, the 3D view and drawings. The window names these projects.
- If something is missing in the backup, the window tells you first. **Archive anyway** is always possible.

**More**, **Show archived projects** brings them into view for the time being, until you remove the check mark or restart Obsidian. Overviews such as `Teile.base` still show all parts.

If you open a file of an archived project in Blender, the **Blendwerk** tab says so and offers the button **Bring project back**. Saving and backing up go on as usual, and the first time you save, a message reminds you. If you assign a new part number there, the project becomes active again by itself.

<!-- teil: Parts and assemblies -->

## Step by step to your first assembly

The whole way once, using a lamp made of a foot and a shade that will later stand on a desk. The sections after this one explain each step in detail.

1. **Create a folder.** Every thing gets its own folder with its Blender file, here "Lamp".
2. **Create the project.** In Obsidian, click **More**, **New project** in the structure tree, choose the folder and click **Create project**. The assembly "Lamp" is created along with it.
3. **Open the file.** Select the assembly "Lamp" in the structure tree and click **Open in Blender**.
4. **Number the parts.** In Blender, select the foot, press `N` and click **Assign part number** in the tab **Blendwerk**. Enter "Lamp foot" as the name; the lamp is already selected under **Add to**. Do the same with the shade.
5. **Save.** The sync runs by itself. After a few seconds both parts are in Obsidian with dimensions and preview.
6. **Have a look.** Click **3D view** in the structure tree. If something has changed since last time, a message with the button **Regenerate** appears at the top.
7. **Add purchased parts.** Cable and screws are added with **More**, **New part** in the structure tree.
8. **Put it together.** The desk is a project of its own. Select it, click **Add part** and choose the lamp. Enter its location and click **Regenerate** in the 3D view.

> [!tip] Where does a part get its number?
> Everything you design in Blender gets it in Blender. **New part** in the structure tree is only for parts without a Blender model, otherwise you have the part twice.

## New part from Blender

1. Save the Blender file and select the object.
2. In the sidebar (key `N`) open the tab **Blendwerk** and click **Assign part number**.
3. Enter the name and choose the assembly under **Add to**. The project is already selected if the file is in its folder. The note in Obsidian is created automatically, and the part is in the structure tree right away.
4. Save again. The sync adds dimensions, volume, preview and the location in the assembly.
5. In the structure tree, right-click **Change properties** and choose the material, for example `PETG`. The next sync adds the weight.

With **Do not add yet** the part stays loose. The structure tree then shows it under **Not in any assembly yet** with a button to add it.

## Creating a purchased part

Pump, hose, screws: parts without a Blender model are created in the structure tree.

1. Choose the assembly and click **More**, **New part**.
2. Enter the name and, if you like, manufacturer, supplier, order number and price. For goods sold by length set **Price is per** to metre.
3. **Create** assigns the next part number and creates the note. The window then asks for quantity and unit and puts the part into the assembly.

## Using the same part several times

Four identical brackets are one part with four positions. The part number stays the same, and each position gets its own LO with location and rotation.

1. In Blender select the part, duplicate it with `Alt+D` and move it to its new place.
2. Save. The sync creates an LO for the copy. The first one must already be part of the assembly.
3. Click **Regenerate** in the 3D view and all positions appear.

If the identical objects are already in the file, it takes one step:

1. Select all identical objects and click **Assign part number**.
2. The checkbox **… identical objects: one part with … positions** is already ticked. The window names objects with a different shape, they get no number.
3. Save.

If one of the selected objects already has a number, the button is called **Add as a further position of …**. **Assign part number** also tells you if an identical part with a number already exists, and suggests a further position. The objects stay in their place and share one shape afterwards: change one and all of them change.

- The structure tree shows the part once with the number of **positions**. Click it to expand them. The parts list adds them up to one item.
- If you move a copy in Blender, saving only changes the location in its LO. The part itself does not get a new revision.
- If you delete a copy in Blender, its LO stays with the status **removed** and is no longer counted anywhere.
- To turn a copy into a different part, click **Make it a part of its own** in the tab **Blendwerk** and then assign a new part number.
- For parts without a Blender file you enter the location by hand when you use **Add part**. This is optional. For 15 screws without a fixed place, one LO with the quantity 15 is enough.

## Installing an assembly from another project

Every thing can be its own project, with its own folder, prefix and backup. A higher-level project puts the finished assemblies together, for example a desk that contains the lamp and the drawer.

1. In the structure tree, select the higher-level assembly and click **Add part**. The dialog shows all projects as a tree: the arrow expands an assembly, a click on the name adds it. The search box at the top finds names and part numbers in all projects.
2. Choose the other project's assembly and enter where its origin sits under **Enter the installed position by hand**. You can change the location later with a right-click, **Change properties**.

- Parts list, 3D view and drawings resolve the assembly down to the last part. A change to it shows up wherever it is installed.
- **Freeze baseline** also records the backup of the installed projects.
- The origin of the Blender file is the reference. The bottom centre is usually the easiest choice.
- Names are unique across all projects, so use “Lamp foot” rather than “Foot”.
- To take something out, right-click it in the structure tree and choose **Remove from …**. The part itself stays.

## Moving to another project

If a part or an assembly fits better in another project, right-click it in the structure tree and choose **Move to another project**. With several parts selected it applies to all of them. The dialog shows the new numbers before anything changes.

- The part gets the next free number in the other project. The old number is never assigned again and is kept in the note as `alte_nummer` (old number).
- An assembly takes its own parts along if you want. Whatever is also used in another assembly stays in its project.
- Name, positions, dimensions, 3D view and history stay. Frozen baselines do not change, and comparing with them only shows the new number as a change.
- The Blender file stays where it is and is still backed up in its previous project. When you open it, the tab **Blendwerk** offers the new numbers with **Take over numbers**, then you save. Until then Blendwerk also finds the part by its old number.
- If the part moves back later, it gets its previous number again.

## Saving in Blender

Every time you save a file with part numbers, this happens in the background:

- Dimensions and volume are measured and written to the note of the part. What you wrote yourself stays.
- The preview is renewed.
- The version is kept in Git and sent to GitHub if this is set up for the project.
- If a part has changed, the section **Change log** of its note says so. You can write in the column **Reason** yourself, and it is kept.

To start it by hand: tab **Blendwerk**, **Sync now**. The result is in [[Abgleich]].

## The Blendwerk tab in Blender

Press `N` and open the tab **Blendwerk**. At the top you see part number, revision and description of the selected part. A button only appears when there is something for it to do.

| Button | Effect |
|---|---|
| **Assign part number** | Asks for project, type, description, revision and assembly, see [[#New part from Blender]] |
| **Add as a further position of …** | Turns identical objects into positions of the same part, see [[#Using the same part several times]] |
| **Make it a part of its own** | Separates a copy from its original |
| **Apply revision** | Enters the new revision from Obsidian, see [[#New revision]] |
| **Apply**, **Discard** | Accept or forget a new location from Obsidian, see [[#Changing a location in Obsidian]] |
| **Rename objects** | Takes the names of the positions from Obsidian, see [[#Naming positions]] |
| **Take over numbers** | Enters the new numbers after a move, see [[#Moving to another project]] |
| **Bring project back** | Only in files of an archived project, see [[#Archiving a project]] |
| **Open original**, **Bring up to date** | Only in the whole assembly, see [[#Whole assembly in Blender]] |
| **Sync now** | The same sync that otherwise runs when you save |

Whatever a button brings from Obsidian into the file can be undone with `Ctrl+Z`. You save by hand afterwards.

In Blender, **Edit**, **Preferences**, **Add-ons**, **Blendwerk** offers these settings:

| Setting | Effect |
|---|---|
| **Sync after saving** | When off, the sync only runs with the button |
| **Back up after saving (commit and push with Git)** | The backup of every version |
| **Render new preview pictures** | The pictures in the notes |
| **Script folder**, **Python** | Leave empty to use what the installation has set |

## Whole assembly in Blender

Choose the assembly in the structure tree and click **Open in Blender**. If its parts are in several Blender files, Blendwerk puts them together in one view, each part in its installed position and with its materials. If everything is in one file, that file opens.

- **Changing something:** The combined view is for looking, changes are made in the original. Click the part, then **Open original** in the tab **Blendwerk**. The part is already selected there.
- **Bringing in the change:** **Bring up to date** puts the view together again from the saved files. Anything you moved only here goes back. The next **Open in Blender** does this by itself.
- **Your own version:** You can add lights and a camera, render a picture and save. Before Blendwerk puts the view together again, it keeps your version with the date in its name.
- **A single file:** Right-click the assembly, **Open a single Blender file …**, or right-click the part itself.

## New revision

Blendwerk records the history of a part in two ways:

| | Backed-up version | Revision |
|---|---|---|
| **Created** | every time you save in Blender, automatically | when you decide |
| **Purpose** | looking back and comparing | a state with a name, for example before a print |
| **Called** | date and time | `v1`, `v2` and so on |
| **Visible in** | change log, comparison in 3D | note, structure tree, parts list, drawing |

To create a new revision:

1. Right-click the part or the assembly in the structure tree and choose **New revision …**.
2. The dialog suggests the next one, `v2` becomes `v3`. Enter what has changed under **Reason**.
3. **Used in** lists the assemblies with this part. Ticked, the new revision applies there at once. Otherwise the previous one stays.
4. Click **Apply**. The note now has a line with date and reason under **Revisions**.
5. In Blender, the button **Apply revision** is waiting in the tab **Blendwerk**. Click it and save.

It also works the other way round: in Blender, raise the field `revision` of the object under **Object Properties**, **Custom Properties**, and save. The note and the positions follow.

- Frozen baselines keep the revision they had.
- If Blender and Obsidian show different revisions, [[Abgleich]] names them. Blendwerk does not reset either of them.
- Exported files carry the revision in their name, for example `Housing_v5.stl`. If it is missing, [[Abgleich]] says so.

## Renaming a part

In Blender, on the object under **Object Properties**, **Custom Properties**, change the field `benennung` (description) and save. The sync renames the note and updates all links to it. If the part is used several times, changing one object is enough. If only one position should have a different name, see [[#Naming positions]].

- If you changed the name in both Blender and Obsidian since the last sync, Blendwerk overwrites nothing. Both names are then listed in [[Abgleich]]. Enter the same name on both sides.
- If you only rename the note in Obsidian, it stays that way. Blendwerk does not change your Blender file, it lists the difference in [[Abgleich]].
- Frozen baselines and finished parts lists keep the old name.

## Structure tree

Open it with the tree icon in the ribbon on the left.

![[Blendwerk-Handbook_Strukturbaum.svg]]

At the top you choose assembly and depth (1), with the buttons below (2). If a part is used several times, **positions** expands the individual LOs (3). **Expand all** and **Collapse all** are right above the tree. The gear at the top right opens the Blendwerk settings.

| Button | Effect |
|---|---|
| **Depth** | Down to which level the tree is expanded |
| **Add part** | Add a part or subassembly with quantity and unit |
| **Open in Blender** | Look at the selected assembly in Blender, see [[#Whole assembly in Blender]] |
| **3D view** | The whole assembly in 3D. Every row of the tree then gets a checkbox to show or hide it |
| **Parts list** | PDF and CSV |

**More** contains what you need less often:

| Entry | Effect |
|---|---|
| **New part** | Create a purchased part or a part without a model with a new number |
| **New project** | Add a folder with Blender files, see [[#Adding a project]] |
| **Freeze baseline** | Keep the current state |
| **Compare baselines** | Put two baselines side by side |
| **Project folder** | Open the folder of a project in the file explorer. If it has moved: first move the whole folder in Explorer, then choose **Change project folder** here. Blendwerk checks that the Blender files are there and updates the links in the notes |
| **Archive projects** | Take finished or paused projects out of the lists and bring them back, see [[#Archiving a project]] |
| **Show archived projects** | Shows them for the time being. The entry only appears if there are archived projects |
| **Show assembly of the open note** | Jumps to the assembly whose note is open |
| **Show undecided parts** | Show or hide parts that are noted but not settled yet |
| **Handbook** | Opens these instructions. The settings under **Blendwerk** offer them as a PDF. |

Below the tree you see **Not in any assembly yet** if the project has loose parts. **Add** puts them into the selected assembly.

A part with the status **undecided** is noted but not settled yet. It does not count in the parts list and is listed there separately.

### Right-click on a part or an assembly

| Entry | Effect |
|---|---|
| **Open in Blender** | For a part, its Blender file opens with the part selected. An assembly opens as a whole, see [[#Whole assembly in Blender]]. If the file is already open, the running Blender is used |
| **Open a single Blender file …** | Only for assemblies made of several files. A dialog asks which one |
| **Open project folder** | Shows the folder of the project in the file explorer |
| **Also back up to GitHub** | Creates the private copy on GitHub later on. Only shown while the project is backed up on the computer alone |
| **Change properties** | Details of the part and of the position, see [[#Changing properties]] |
| **New revision …** | Record the next revision with a reason, see [[#New revision]] |
| **Move to another project** | A new number in another project, see [[#Moving to another project]] |
| **Hide in 3D**, **Show in 3D** | Only while the 3D view of this assembly is open. Applies to all selected rows |
| **Compare versions (3D)** | Look at earlier shapes of the part, see [[#Comparing versions of a part in 3D]] |
| **Open note** | The note of the part or of the position |
| **Copy part number**, **Copy description** or both | Puts the text on the clipboard |

If a part is used several times, expand **positions** first, then right-click the single line.

### Changing properties

What belongs to the part applies wherever it is used. What belongs to the position applies only there.

| Field | Belongs to | Meaning |
|---|---|---|
| **Name** | Position | A name for this position, see [[#Naming positions]] |
| **Quantity**, **Unit** | Position | pcs, mm, cm, m, g or ml. With a location entered, a position stands for exactly one piece |
| **Status** | Position | **active** is installed, **undecided** is noted and listed separately, **removed** is taken out and no longer counted anywhere |
| **Note** | Position | Free text |
| **Location**, **Rotation** | Position | In mm and degrees, see [[#Changing a location in Obsidian]] |
| **Status** | Part, assembly | Free text, for example “in work” or “current” |
| **Material** | Part | Chosen from the **Materials** in the settings. Blendwerk uses it to work out weight and material price |
| **Manufacturer**, **Supplier**, **Order number** | Purchased part | Details for ordering |
| **Price**, **Price is per** | Purchased part | Per piece or per metre |

Quantity, unit, status, note and installed position can also be entered right away with **Add part**.

### Select and remove parts

A click selects a part, a double-click opens its note. Hold `Ctrl` to add more parts, or `Shift` for everything in between. If the 3D view of the same assembly is open, the parts are marked there as well, and the other way round.

`Ctrl+C` copies part number and description of the selected parts, one part per line. Pasted into Excel, that gives two columns.

To take parts out, right-click and choose **Remove from …**, or press `Del`. Blendwerk asks first. The part, its note and the Blender file stay, and the next sync does not bring the part back. Use **Add part** to put it back.

### Naming positions

The same part often sits in several places, for example one pane on the left and one on the right. The part then has the neutral name **Pane**, and each position gets a name of its own:

1. Expand **positions**, right-click the row, **Change properties**.
2. Enter for example `Pane left` as **Name** and click **Save**. The tree and the 3D view show the name at once.
3. If the object in Blender should have that name too: press `N`, tab **Blendwerk**, **Rename objects**, then save.

Without a name of its own, a position shows the name of the object in Blender. If you rename the object in Blender, the name follows.

### Changing a location in Obsidian

1. **Change properties**, enter location or rotation, **Save**. The tree now shows **new location**.
2. In Blender press `N`, tab **Blendwerk**: the new location is waiting there.
3. **Apply** moves the object, **Discard** forgets the new location. `Ctrl+Z` undoes the move.
4. Save in Blender. Only then does the new location apply in Obsidian too.

Parts without a Blender model get the location at once.

<!-- teil: View, check, print -->

## 3D view

The list of parts for the 3D view is the structure tree in the sidebar. It opens together with the view and shows the colour of the part and a checkbox in front of every row:

- The checkbox of an assembly switches everything inside it, the one of a position only that position.
- **All parts** above the tree shows or hides everything.
- A click on the model also selects the part in the tree, a click in the tree marks it in the model. Double-click the name to open the note.

If the tree is closed, **More**, **Show structure tree** brings it back. The axes at the bottom right turn the view.

| Mouse in the view | Effect |
|---|---|
| Drag with the left button | Rotate |
| Wheel | Zoom in and out |
| Drag with the right button | Pan |
| Click on a part | Select it |

| Button | Effect |
|---|---|
| **Selection only** | Show only the selected parts |
| **View**, **Fit** | Direction (iso, front, top and so on) and framing |
| **Explode** | Pull the parts apart: automatically in the direction each part comes out, upwards or radially |
| **Add dimension** | Your own dimensions for the drawing, see [[#Adding dimensions]] |
| **Drawing** | Drawing as a PDF |
| **Regenerate** | Fetch the models from Blender again |
| **More**, **Real colours** | The materials from Blender instead of one colour per part. A click then goes through glass to the part behind it |
| **More**, **Check clashes** | Overlaps and smallest clearances of the visible parts, see [[#Checking clashes]] |
| **More**, **Add marker** | Text marker at a point of the model, see [[#Markers and saved views]] |
| **More**, **Save view** | Put the picture with its markers into a note |

> [!important] After changes in Blender
> The 3D view shows the models as they were last generated. If they no longer match the notes or the Blender files, a message appears at the top. Click **Regenerate** first, then check or draw.

**Real colours** shows colours, images, colour attributes and transparency. Of computed patterns such as noise only the average colour remains, and parts without a material keep their part colour. The coloured dots in the structure tree disappear while it is on. Blendwerk remembers your choice.

### Checking clashes

**More**, **Check clashes** compares all visible parts in their installed position. A list appears at the bottom, a click on a line shows the place in the model:

- **Red:** The parts overlap. The line says how deep.
- **Orange:** Faces touch exactly.
- **Yellow:** The smallest clearance between two parts.

**Show clearances up to (mm)** decides how close two parts have to be to appear in the list. Large assemblies take a while: hide what does not need checking first. **Cancel** stops the check and shows what has been found so far.

### Markers and saved views

1. Click **More**, **Add marker**, then a point on the model, and enter the text, for example “wall too thin here”. Add further markers the same way.
2. Click **Stop adding markers** in the bar.
3. Choose **More**, **Save view**. The picture goes into the note of the part or the assembly under **Views**, with its markers, a **Title** and, if you like, a **Comment**.

Markers last as long as the view is open. Save first what you want to keep. **More**, **Clear markers** removes them all.

## Adding dimensions

Click **Add dimension**, then the model. The click snaps to corners and round edges.

| Clicks | Result |
|---|---|
| Two corners | Distance, optionally width, depth, height or direct |
| Two round edges | Distance between the hole centres |
| The same round edge twice | Diameter |
| The same arc twice, for example a rounded corner | Radius, such as R5. If the arc is more than a semicircle, the diameter |
| A soft rounding without a sharp edge twice | Radius or diameter. If two roundings meet there, for example the outer contour and an edge fillet, a window asks which one |
| An arc, then another place | Distance from the centre of the arc |

A rounding needs at least three segments in Blender to be recognised as an arc. Spirals, cones and free-form shapes have no single radius, so you get a hint instead of a dimension. If a fillet runs all the way around, its radius sits where the drawing shows it. If a soft rounding lies at an angle in space, its dimension only appears in the 3D view and not on the drawing.

The dimensions are stored with the part. If the part changes at that point, the dimension turns red and no longer appears on the drawing. Delete it and add it again.

## Drawings

**Drawing** in the 3D view. Hidden parts are left out. The PDFs are in the folder `Zeichnungen`.

**Exploded drawing:** direction and distance as you have just set them. The item numbers match the parts list, which is on the same sheet.

![[Blendwerk-Handbook_Explosionszeichnung.png|420]]

**Three-view drawing:** front view, top view and side view from the left (first-angle projection), for one part or the whole assembly. The scale is chosen automatically. You can add hidden edges, your own dimensions and a section A-A.

![[Blendwerk-Handbook_Dreitafel.png|420]]

A dialog asks before the drawing is made:

| Choice | Meaning |
|---|---|
| **Drawing type** | Three-view drawing or the picture from the 3D view. If the **Explode** slider is at 0, the picture becomes an assembly drawing |
| **Draw** | The whole assembly or a single part |
| **Front view** | Which side is the main view at the top left |
| **Hidden edges** | Add them as dashed lines |
| **Section A-A** | Front or side view in section. **Section position** moves the cutting plane |
| **Own dimensions** | Include the dimensions made with **Add dimension** |
| **Sheet** | A4 portrait or A3 landscape |
| **Style** | Line drawing or coloured by part |

The choices from **Draw** to **Own dimensions** are only there for the three-view drawing.

> [!note] Same day, same file
> A second drawing of the same kind on the same day replaces the first one. To keep both, rename the first one before.

The layout follows the German DIN standards, but it has not been checked against their text. General tolerances and surface finish are not on the sheet.

## Parts list

**Parts list** in the structure tree puts an A4 sheet with border and title block into `Stücklisten`. You can then open and print it, create an e-mail draft in Outlook or open the CSV. Nothing is sent by itself.

- When printing, choose the scale **Actual size**.
- The weight applies to a solid part. Only the slicer knows the infill.
- Blendwerk calculates the material price of printed parts once the price per kilogram is in the settings under **Blendwerk**, **Materials**. You add further materials there too. A price of its own in the note of a part takes precedence.
- If a price or weight is missing, the line below the table says how many items are known.

## Freezing and comparing baselines

**More**, **Freeze baseline** records which parts belong to the assembly in which revision, for example before a print. With the check boxes you include undecided parts or leave some out. This is how variants of the same assembly are made.

**More**, **Compare baselines** asks for **A (old)** and **B (new)**. B can also be the **current state**, the assembly as it is now. The result shows the differences, with an Excel file next to it:

- **Green:** new
- **Yellow:** changed
- **Red:** removed

## Comparing versions of a part in 3D

Right-click a part in the structure tree and choose **Compare versions (3D)**. Or open the comparison with the cube icon in the ribbon on the left and find a part with **Choose part**. A is the previous version, B the latest one, the lists contain all of them.

The versions come from the backup of the project: every time you save in Blender counts, but only those that changed the shape are listed. Moving or rotating alone does not make a new version. The first time, Blendwerk reads all backed-up files, which can take a minute. After that it is quick.

- **Side by side**, **Overlaid** with a blend slider or **Deviation of B from A**. In the deviation, B is smaller than A where it is blue and larger where it is red. **Scale ± mm** sets the deviation at which the colour is full, empty means automatic.
- **Section** along X, Y or Z. The slider moves the section, **flip** shows the other half. The cut faces are hatched, so you see wall thickness and solid material. When overlaid, grey is what both have, orange is only in A and blue only in B. If a model is not closed, the cut stays open there and a note appears at the bottom left.
- **Measure** and **Marker** as in the 3D view, also on the cut face. **Save view** puts the picture into the note of the part, **More**, **Clear markers** removes the markers.
- If the origin of the part moved between the versions, Blendwerk places B on A. The line at the bottom says by how much.
- Below the versions, both lists also contain the STL and GLB files from the project folders. This lets you compare the current version with what you printed, for example. Blendwerk does not move files. **More**, **Search files again** finds new ones.

> [!note] Parts that moved
> If a part is now in a different Blender file of the same project, its history stays together. The same is true after **Move to another project**. If you changed the number by hand, enter the earlier one as `alte_nummer` (old number) in the note of the part. The versions from that time are then listed as well.

<!-- teil: Help -->

## If something does not work

| What you see | Usual reason |
|---|---|
| A part is missing in the parts list or the tree | It is not part of the assembly: click **Add** under **Not in any assembly yet** in the structure tree, or **Add part** |
| A part is missing only in the 3D view | No model with this part number in Blender, or hidden because undecided |
| The 3D view shows an old state | Click **Regenerate** |
| The 3D view stays empty | The parts have no model. Assign the part number to the object in Blender, save and click **Regenerate** |
| The comparison lists only one version | The shape has not changed since the first backup, or the project has no backup. After changing a number by hand, `alte_nummer` may be missing in the note |
| A part was created twice by mistake | Right-click the extra one in the structure tree and choose **Remove from …**. It no longer counts anywhere |
| A copy from Blender is missing | The first one is not part of the assembly yet, or you did not click **Regenerate** after saving |
| Your own dimension is missing on the drawing | The part has changed, no view shows the dimension at full length, or the switch **Own dimensions** is off |
| The PDF is not created | The file is still open in another program |
| The weight is missing | The material is missing or is not in the settings under **Blendwerk**, **Materials** |
| A message says the Blendwerk scripts are missing | Start the installation again |
| The tab **Blendwerk** is missing in Blender | See [[#Connecting Blender]] |
| **new location** does not disappear | Not applied in Blender yet, or not saved afterwards |
| A part cannot be edited in the whole assembly in Blender | That is intended. Click the part, tab **Blendwerk**, **Open original** |
| **Apply revision** does not go away | Not clicked in Blender yet, or not saved afterwards |
| A new button is missing after an update | Reload Obsidian with `Ctrl+R` |

## Settings

The gear at the top right of the structure tree opens them. Or in Obsidian under **Settings**, **Blendwerk**.

| Setting | Effect |
|---|---|
| **Sprache / Language** | For Obsidian, Blender, parts lists and drawings |
| **Handbook** | **Open** it, or **As PDF** for printing |
| **Setup** | **Check** shows whether Blender, Python and the backup are ready |
| **Materials** | Name, density and price per kilogram. **Edit** changes and adds them |
| **More search folders** | Additional folders with STL and GLB files for the comparison in 3D, one path per line |
| **Script folder**, **Python** | Set by the installation. Clearing the field restores that |

## Keys and commands

| Key | Where | Effect |
|---|---|---|
| `Ctrl` and click | Structure tree | Select further parts |
| `Shift` and click | Structure tree | Select all parts in between |
| Double-click | Structure tree | Open the note |
| `Ctrl+C` | Structure tree | Copy part number and description |
| `Del` | Structure tree | Remove from the assembly, after asking |
| `N` | Blender | Sidebar with the tab **Blendwerk** |
| `Ctrl+P` | Obsidian | All commands. Type `Blendwerk` to see those of Blendwerk |

With `Ctrl+P` you reach the following without the structure tree:

- **Open handbook**, **Handbook as PDF**, **Check setup**
- **Add new project**, **Create new part (purchased part)**, **Structure tree of the assembly**
- **Compare revisions** and, in a note with links to STL or GLB files, **Compare revisions from this note**
- while the note of an assembly is open: **Show assembly in 3D**, **Create parts list of the assembly**, **Freeze baseline of the assembly**, **Compare baselines of the assembly**
- while the note of a part is open: **Compare versions of this part (3D)**

You can assign your own shortcuts in Obsidian under **Settings**, **Hotkeys**.

## Where things are

| What | Place |
|---|---|
| Notes, PDFs, 3D models | Obsidian, `Projekte/PLM` |
| Scripts and settings | The folder is shown in the Obsidian settings under **Blendwerk**, usually `%USERPROFILE%\Blendwerk\werkzeuge`. The settings are in `plm_config.json`. |
| Whole assemblies for Blender | `%USERPROFILE%\Blendwerk\baugruppen`. May be deleted, Blendwerk puts them together again. Versions you saved yourself are there too. |
| Backup on the computer | Folder `repos` next to the scripts. Do not delete it when tidying up, all old versions are in there. |
| Backup on the internet | GitHub, one private repository `plm-…` per project |

The names in the title block are in `plm_config.json` under `schriftfeld`.
