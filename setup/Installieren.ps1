# PLM-30: Einrichtungsfenster. Prüft Python, Blender, Git und den Obsidian-Vault, lädt Fehlendes über winget nach
# und lässt plm_einrichten.py die Arbeit machen. Start per Doppelklick auf Installieren.cmd.
# -Test <Bild.png> baut das Fenster nur auf, speichert ein Bild davon und zeigt, was gefunden wurde.
# -Sprache de|en|fr|fr-BE|nl|nl-BE, sonst nach der Windows-Sprache. Übersetzungen: lang\<kürzel>.json, mit Land gelten die Texte der Grundsprache
param([string]$Test = "", [string]$Sprache = "")
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$Paket = $PSScriptRoot
$Sprachen = [ordered]@{ de = "Deutsch"; en = "English"; fr = "Français"; "fr-BE" = "Français (Belgique)"; nl = "Nederlands"; "nl-BE" = "Nederlands (België)" }
if (-not $Sprache) {
  $Sprache = (Get-UICulture).TwoLetterISOLanguageName
  if ($Sprachen.Contains("$Sprache-BE") -and (Get-Culture).Name -like "*-BE") { $Sprache += "-BE" }
  if (-not $Sprachen.Contains($Sprache)) { $Sprache = "en" }
}
$Grund = $Sprache.Substring(0, 2)
$Woerter = @{}
if (Test-Path "$PSScriptRoot\lang\$Grund.json") {
  (Get-Content "$PSScriptRoot\lang\$Grund.json" -Raw -Encoding UTF8 | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $Woerter[$_.Name] = $_.Value }
}
function T([string]$Text) { if ($Woerter.ContainsKey($Text)) { $Woerter[$Text] } else { $Text } }

function Aktualisiere-Pfad {
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}

# Startet ein Programm und wartet, ohne dass das Fenster einfriert. Jede Ausgabezeile geht an $Zeile, zurück kommt der Rückgabewert.
function Starte([string]$Programm, [string]$Argumente, [scriptblock]$Zeile) {
  $i = New-Object Diagnostics.ProcessStartInfo $Programm, $Argumente
  $i.UseShellExecute = $false; $i.CreateNoWindow = $true; $i.RedirectStandardOutput = $true
  $i.StandardOutputEncoding = [Text.Encoding]::UTF8
  try { $p = [Diagnostics.Process]::Start($i) } catch { return 1 }
  while ($true) {
    $lesen = $p.StandardOutput.ReadLineAsync()
    while (-not $lesen.Wait(80)) { [Windows.Forms.Application]::DoEvents() }
    if ($null -eq $lesen.Result) { break }
    if ($Zeile) { $null = & $Zeile $lesen.Result }
  }
  $p.WaitForExit()
  return $p.ExitCode
}

function Finde-Python {
  # Der Eintrag unter WindowsApps ist oft nur ein Verweis auf den Store, deshalb zählt er nicht
  $orte = @(Get-Command python.exe -All -ErrorAction SilentlyContinue | ForEach-Object Source | Where-Object { $_ -notlike "*\WindowsApps\*" })
  $orte += @(Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe", "$env:LOCALAPPDATA\Python\pythoncore-3*\python.exe", "$env:ProgramFiles\Python3*\python.exe" -ErrorAction SilentlyContinue | ForEach-Object FullName)
  foreach ($o in $orte) {
    if ((& $o -c "import sys; print(sys.version_info >= (3, 10))" 2>$null) -eq "True") { return $o }
  }
}

function Finde-Blender {
  $alle = Get-ChildItem "$env:ProgramFiles\Blender Foundation\Blender *\blender.exe", "${env:ProgramFiles(x86)}\Steam\steamapps\common\Blender\blender.exe" -ErrorAction SilentlyContinue
  @($alle | ForEach-Object {
    $v = if ($_.Directory.Name -match "(\d+\.\d+)" -or $_.VersionInfo.ProductVersion -match "(\d+\.\d+)") { [version]$Matches[1] } else { [version]"0.0" }
    [pscustomobject]@{ V = $v; P = $_.FullName }
  } | Where-Object { $_.V -ge [version]"4.2" } | Sort-Object V -Descending | ForEach-Object P)
}

function Finde-Vaults {
  # Zuerst ein Vault, in dem das Blendwerk schon liegt, dann der gerade geöffnete, dann der zuletzt benutzte
  try {
    $j = Get-Content "$env:APPDATA\obsidian\obsidian.json" -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json
    @($j.vaults.PSObject.Properties.Value | Where-Object { Test-Path -LiteralPath $_.path } |
      Sort-Object { Test-Path -LiteralPath (Join-Path $_.path "Projekte\PLM") }, { [bool]$_.open }, ts -Descending | ForEach-Object path)
  } catch { @() }
}

$f = New-Object Windows.Forms.Form -Property @{ Text = (T "Blendwerk einrichten"); ClientSize = "640,610"; FormBorderStyle = "FixedDialog"; MaximizeBox = $false
  StartPosition = "CenterScreen"; Font = (New-Object Drawing.Font "Segoe UI", 10); BackColor = "White" }
function Beschrifte($t, $y, $h = 24, $grau = $false) {
  $l = New-Object Windows.Forms.Label -Property @{ Text = $t; Left = 17; Top = $y; Width = 603; Height = $h }
  if ($grau) { $l.ForeColor = "DimGray" }
  $f.Controls.Add($l); return $l
}
function Auswahl($titel, $hinweis, $y, $werte, $waehlen) {
  $null = Beschrifte $titel $y
  $c = New-Object Windows.Forms.ComboBox -Property @{ Left = 20; Top = ($y + 24); Width = 480 }
  foreach ($w in $werte) { $null = $c.Items.Add($w) }
  if ($c.Items.Count) { $c.SelectedIndex = 0 }
  $k = New-Object Windows.Forms.Button -Property @{ Text = (T "Auswählen"); Left = 510; Top = ($y + 23); Width = 110; Height = 28; Tag = $c }
  $k.Add_Click($waehlen)
  $f.Controls.AddRange(@($c, $k)); $null = Beschrifte $hinweis ($y + 53) 22 $true
  return $c
}
$titel = Beschrifte (T "Blendwerk einrichten") 14 34; $titel.Font = New-Object Drawing.Font "Segoe UI Semibold", 16
$wahl = New-Object Windows.Forms.ComboBox -Property @{ Left = 455; Top = 18; Width = 165; DropDownStyle = "DropDownList" }
$Sprachen.Values | ForEach-Object { $null = $wahl.Items.Add($_) }; $wahl.SelectedIndex = [Math]::Max(0, @($Sprachen.Keys).IndexOf($Sprache))
$wahl.Add_SelectedIndexChanged({ $script:neu = @($Sprachen.Keys)[$wahl.SelectedIndex]; $f.Close() })
$f.Controls.Add($wahl); $titel.Width = 430; $wahl.BringToFront()
$vault = Auswahl (T "Obsidian-Vault") (T "Der Ordner mit Deinen Notizen. Ein leerer Ordner geht auch, daraus wird ein neuer Vault.") 58 (Finde-Vaults) {
  $d = New-Object Windows.Forms.FolderBrowserDialog -Property @{ Description = (T "Ordner des Obsidian-Vaults wählen") }
  if ($d.ShowDialog() -eq "OK") { $this.Tag.Text = $d.SelectedPath }
}
$blender = Auswahl "Blender" (T "Ab Version 4.2. Bleibt das Feld leer, wird Blender mitinstalliert.") 138 (Finde-Blender) {
  $d = New-Object Windows.Forms.OpenFileDialog -Property @{ Filter = "Blender|blender.exe" }
  if ($d.ShowDialog() -eq "OK") { $this.Tag.Text = $d.FileName }
}
$null = Beschrifte (T "Dein Name") 218
$name = New-Object Windows.Forms.TextBox -Property @{ Left = 20; Top = 242; Width = 480; Text = (Get-Culture).TextInfo.ToTitleCase($env:USERNAME) }
$f.Controls.Add($name); $null = Beschrifte (T "Steht auf Zeichnungen und Stücklisten im Schriftfeld.") 271 22 $true

$python = Finde-Python
$obsidian = $vault.Items.Count -gt 0 -or @("$env:LOCALAPPDATA\Programs\Obsidian\Obsidian.exe", "$env:LOCALAPPDATA\Obsidian\Obsidian.exe", "$env:ProgramFiles\Obsidian\Obsidian.exe" | Where-Object { Test-Path $_ }).Count -gt 0
$git = [bool](Get-Command git.exe -ErrorAction SilentlyContinue); $gh = [bool](Get-Command gh.exe -ErrorAction SilentlyContinue)
$fehlt = @(); if (-not $python) { $fehlt += "Python" }; if (-not $obsidian) { $fehlt += "Obsidian" }
$zeile = if ($fehlt) { (T "Fehlt und wird mitinstalliert: ") + ($fehlt -join ", ") } else { (T "Python und Obsidian sind vorhanden.") }
$null = Beschrifte $zeile 304
function Haken($t, $x, $an, $aktiv) {
  $h = New-Object Windows.Forms.CheckBox -Property @{ Text = $t; Left = $x; Top = 330; Width = 300; Height = 26; Checked = $an; Enabled = $aktiv }
  $f.Controls.Add($h); return $h
}
$hGit = Haken $(if ($git) { (T "Git ist vorhanden") } else { (T "Git installieren (Sicherung, freiwillig)") }) 20 $true (-not $git)
$hGh = Haken $(if ($gh) { (T "GitHub-Programm ist vorhanden") } else { (T "GitHub-Programm installieren (freiwillig)") }) 325 $gh (-not $gh)

$log = New-Object Windows.Forms.TextBox -Property @{ Left = 20; Top = 364; Width = 600; Height = 180; Multiline = $true; ReadOnly = $true; ScrollBars = "Vertical"; BackColor = "WhiteSmoke" }
$log.Text = (T "Bitte Blender und Obsidian schließen und dann auf Einrichten klicken.")
$los = New-Object Windows.Forms.Button -Property @{ Text = (T "Einrichten"); Left = 380; Top = 560; Width = 120; Height = 34 }
$zu = New-Object Windows.Forms.Button -Property @{ Text = (T "Schließen"); Left = 510; Top = 560; Width = 110; Height = 34 }
$zu.Add_Click({ $f.Close() }); $f.Controls.AddRange(@($log, $los, $zu)); $f.AcceptButton = $los
function Schreibe($t) { $log.AppendText($t + "`r`n"); [Windows.Forms.Application]::DoEvents() }
function Hole($id, $was) {
  if (-not (Get-Command winget.exe -ErrorAction SilentlyContinue)) { Schreibe ((T "{0} lässt sich hier nicht automatisch installieren, weil winget fehlt.") -f $was); return }
  Schreibe ((T "{0} wird geladen und installiert. Das kann einige Minuten dauern …") -f $was)
  $null = Starte "winget.exe" "install --id $id -e --silent --accept-source-agreements --accept-package-agreements" $null
  Aktualisiere-Pfad
}

$los.Add_Click({
  $log.Clear()
  $v = $vault.Text.Trim().TrimEnd("\")
  if (-not $v) { Schreibe (T "Bitte oben den Obsidian-Vault auswählen."); return }
  $offen = @(Get-Process blender, Obsidian -ErrorAction SilentlyContinue | ForEach-Object ProcessName | Select-Object -Unique)
  if ($offen) { Schreibe ((T "Noch geöffnet: {0}. Bitte schließen und noch einmal auf Einrichten klicken.") -f ($offen -join ", ")); return }
  $los.Enabled = $false; $zu.Enabled = $false; $f.UseWaitCursor = $true
  try {
    if (-not $script:python) { Hole "Python.Python.3.13" "Python"; $script:python = Finde-Python }
    if (-not $script:python) { Schreibe (T "Python wurde nicht gefunden. Bitte von python.org installieren und noch einmal starten."); return }
    if (-not $script:obsidian) { Hole "Obsidian.Obsidian" "Obsidian"; $script:obsidian = $true }
    if (-not $blender.Text.Trim()) { Hole "BlenderFoundation.Blender" "Blender"; $blender.Text = [string](Finde-Blender | Select-Object -First 1) }
    if (-not $blender.Text.Trim()) { Schreibe (T "Blender wurde nicht gefunden. Bitte von blender.org installieren und noch einmal starten."); return }
    if ($hGit.Checked -and $hGit.Enabled) { Hole "Git.Git" "Git" }
    if ($hGh.Checked -and $hGh.Enabled) { Hole "GitHub.cli" (T "Das GitHub-Programm") }
    $null = New-Item -ItemType Directory -Force -Path $v
    $arg = '"{0}\werkzeuge\plm_einrichten.py" --paket "{0}" --vault "{1}" --blender "{2}" --name "{3}" --sprache {4}' -f $Paket, $v, $blender.Text.Trim(), ($name.Text.Trim() -replace '["\\]', ""), $Sprache
    Schreibe (T "Blendwerk wird eingerichtet …")
    $rc = Starte $script:python $arg {
      param($z)
      $art, $t = $z -split "\|", 2
      $zeichen = @{ OK = [string][char]0x2713; HINWEIS = (T "Hinweis:"); FEHLER = (T "Fehler:") }[$art]
      if ($zeichen) { Schreibe "$zeichen $t" }
    }
    if ($rc -eq 0) {
      Schreibe ("`r`n" + (T "Fertig. So geht es weiter:"))
      Schreibe (T '1. Obsidian öffnen. Bei einem neuen Ordner „Ordner als Vault öffnen“ wählen.')
      Schreibe (T "2. Fragt Obsidian nach den Community-Plugins, dem Vault vertrauen.")
      Schreibe (T '3. Links auf das Baum-Symbol klicken und „Neues Projekt“ wählen.')
    } else { Schreibe ("`r`n" + (T "Die Einrichtung ist nicht vollständig. Du kannst sie jederzeit noch einmal starten.")) }
  } finally { $los.Enabled = $true; $zu.Enabled = $true; $f.UseWaitCursor = $false }
})
if ($Test) {
  $f.Show(); [Windows.Forms.Application]::DoEvents()
  $b = New-Object Drawing.Bitmap $f.Width, $f.Height; $f.DrawToBitmap($b, (New-Object Drawing.Rectangle 0, 0, $f.Width, $f.Height)); $b.Save($Test)
  "Python: $python"; "Blender: $($blender.Text)"; "Vault: $($vault.Text)"; $f.Close()
} else {
  $null = $f.ShowDialog()
  if ($neu) { & $PSCommandPath -Sprache $neu }
}
