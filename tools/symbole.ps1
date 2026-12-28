# Zeichnet bilder/symbol-192.png und symbol-512.png, gleiche Form wie bilder/symbol.svg.
Add-Type -AssemblyName System.Drawing
$ziel = Join-Path $PSScriptRoot '..\bilder'
$dunkel = [Drawing.ColorTranslator]::FromHtml('#12241f')
$mond = [Drawing.ColorTranslator]::FromHtml('#f0cf7a')

function New-Punkte([double[]]$zahlen, [double]$m) {
  $punkte = New-Object 'Drawing.PointF[]' ($zahlen.Length / 2)
  for ($i = 0; $i -lt $zahlen.Length; $i += 2) { $punkte[$i / 2] = New-Object Drawing.PointF ($zahlen[$i] * $m), ($zahlen[$i + 1] * $m) }
  , $punkte
}

foreach ($groesse in 192, 512) {
  $m = $groesse / 100
  $bild = New-Object Drawing.Bitmap $groesse, $groesse
  $g = [Drawing.Graphics]::FromImage($bild)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear($dunkel)
  $hell = New-Object Drawing.SolidBrush $mond
  $schwarz = New-Object Drawing.SolidBrush $dunkel
  $g.FillEllipse($hell, [single](17 * $m), [single](15 * $m), [single](66 * $m), [single](66 * $m))
  $g.FillPolygon($schwarz, (New-Punkte @(29,30, 43,43, 57,43, 71,30, 74,55, 66,74, 56,88, 44,88, 34,74, 26,55) $m))
  $g.FillPolygon($hell, (New-Punkte @(35,55, 46,60, 38,63) $m))
  $g.FillPolygon($hell, (New-Punkte @(65,55, 54,60, 62,63) $m))
  $g.FillPolygon($hell, (New-Punkte @(46,78, 54,78, 50,83) $m))
  $g.Dispose()
  $bild.Save((Join-Path $ziel "symbol-$groesse.png"), [Drawing.Imaging.ImageFormat]::Png)
  $bild.Dispose()
}
