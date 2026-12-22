param([string]$Datei, [string]$Betreff, [string]$Text, [switch]$Test)
# Legt in Outlook einen Mail-Entwurf mit Anhang an und zeigt ihn. Verschickt nichts.
# Late Binding, weil die Interop-Typbibliothek auf diesem Rechner nicht greift.
$ErrorActionPreference = 'Stop'
$F = [Reflection.BindingFlags]
$o = [Activator]::CreateInstance([Type]::GetTypeFromProgID('Outlook.Application'))
$m = $o.GetType().InvokeMember('CreateItem', $F::InvokeMethod, $null, $o, [object[]]@(0))
[void]$m.GetType().InvokeMember('Subject', $F::SetProperty, $null, $m, [object[]]@($Betreff))
[void]$m.GetType().InvokeMember('Body', $F::SetProperty, $null, $m, [object[]]@($Text))
$a = $m.GetType().InvokeMember('Attachments', $F::GetProperty, $null, $m, $null)
[void]$a.GetType().InvokeMember('Add', $F::InvokeMethod, $null, $a, [object[]]@($Datei))
if ($Test) {
  'Anhaenge: ' + $a.GetType().InvokeMember('Count', $F::GetProperty, $null, $a, $null)
  [void]$m.GetType().InvokeMember('Close', $F::InvokeMethod, $null, $m, [object[]]@(1)); exit 0
}
[void]$m.GetType().InvokeMember('Display', $F::InvokeMethod, $null, $m, $null)
