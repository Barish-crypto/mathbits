param(
  [Parameter(Mandatory = $true)][string]$Job,
  [double[]]$Times = @(),
  [int]$Tiles = 8
)
# Run from C:/Project/video/server. Writes contact.png (grid), frame_<t>.png (540x960) and last.png.
$ErrorActionPreference = "Stop"
$ff = (Get-Command ffmpeg -ErrorAction SilentlyContinue).Source
if (-not $ff) {
  $ff = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter ffmpeg.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $ff) { throw "ffmpeg not found" }
$ffprobe = Join-Path (Split-Path $ff) "ffprobe.exe"
$dir = Join-Path "outputs/free" $Job
$mp4 = Join-Path $dir "final.mp4"
if (-not (Test-Path $mp4)) { throw "Missing $mp4" }

$dur = [double](& $ffprobe -v error -show_entries format=duration -of csv=p=0 $mp4)
$cols = [Math]::Min(4, $Tiles)
$rows = [Math]::Ceiling($Tiles / $cols)
& $ff -y -v error -i $mp4 -vf "fps=$Tiles/$dur,scale=270:480,tile=${cols}x${rows}" -frames:v 1 (Join-Path $dir "contact.png")
foreach ($t in $Times) {
  & $ff -y -v error -ss $t -i $mp4 -frames:v 1 -vf scale=540:960 (Join-Path $dir ("frame_{0}.png" -f ($t.ToString().Replace('.', '_'))))
}
& $ff -y -v error -sseof -0.05 -i $mp4 -frames:v 1 -vf scale=540:960 (Join-Path $dir "last.png")
"duration=$dur  wrote contact.png, last.png$(if ($Times.Count) { ', frame_*.png' }) in $dir"
