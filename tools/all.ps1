# Builds everything from the design files: textures, baked light, photos, web files.
#   powershell -File tools/all.ps1 [-Blender path\to\blender.exe] [-Designs d1,d5] [-Skip bake,day,night] [-Cpu]
#   quick look: -Size 512 -Quality 0.02 -Samples 4 -Scale 0.3
param(
  [string]$Blender = 'blender',
  [string[]]$Designs = @('d1', 'd2', 'd3', 'd4', 'd5', 'd6'),
  [string[]]$Skip = @(),
  [int]$Size = 2048,
  [int]$Samples = 256,
  [double]$Quality = 1,
  [double]$Scale = 1,
  [switch]$Cpu
)
$ErrorActionPreference = 'Stop'
$Designs = $Designs -split ','
$Skip = $Skip -split ','
Set-Location (Split-Path $PSScriptRoot)
$extra = if ($Cpu) { '--cpu' } else { '' }

function Invoke-Scene([string]$name, [string]$options) {
  $t = Get-Date
  $p = Start-Process -FilePath $Blender -ArgumentList "-b --factory-startup --python-exit-code 1 -P tools/scene.py -- $options $extra" -PassThru -NoNewWindow -RedirectStandardOutput "build\$name.log" -RedirectStandardError "build\$name.err"
  $null = $p.Handle # keeps the exit code readable
  $p.PriorityClass = 'BelowNormal'
  $p.WaitForExit()
  if ($p.ExitCode -ne 0) { throw "$name failed, see build\$name.err" }
  '{0}: {1:n0} s' -f $name, ((Get-Date) - $t).TotalSeconds
}

# The walkthroughs first, then the photos by day, then by night.
if ($Skip -notcontains 'bake') {
  foreach ($d in $Designs) {
    Invoke-Scene "bake_$d" "$d --bake --size $Size --quality $Quality"
    python tools/pack.py $d
    node tools/pack.mjs $d
  }
}
foreach ($time in 'day', 'night') {
  if ($Skip -contains $time) { continue }
  $more = if ($time -eq 'night') { '--night' } else { '--save' }
  foreach ($d in $Designs) {
    Invoke-Scene "${time}_$d" "$d --stills --samples $Samples --scale $Scale $more"
    python tools/photos.py $d
  }
}
