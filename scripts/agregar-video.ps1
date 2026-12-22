# Agrega un video nuevo a la sección /videos/ de jesusprospero.pe y lo publica.
# Uso (desde la carpeta del repositorio):
#   .\scripts\agregar-video.ps1 -YouTube <id o enlace> [-Instagram <url>] [-TikTok <url>] [-X <url>] [-Facebook <url>] [-NoPublicar]
param(
  [Parameter(Mandatory = $true)][string]$YouTube,
  [string]$Instagram = "",
  [string]$TikTok = "",
  [string]$X = "",
  [string]$Facebook = "",
  [switch]$NoPublicar
)
$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo
$env:Path = "$env:TEMP\jpnode\node-v20.20.2-win-x64;$env:Path"
$git = "C:\Users\Jesus Huaman\PortableGit\cmd\git.exe"

if ($YouTube -match '(?:shorts/|v=|youtu\.be/)([\w-]{11})') { $id = $Matches[1] } else { $id = $YouTube }
$tmp = Join-Path $env:TEMP "jp-video-$id"
New-Item -ItemType Directory -Force $tmp | Out-Null
yt-dlp --skip-download --no-warnings --write-info-json --extractor-args "youtube:lang=es" -o "$tmp\%(id)s" "https://www.youtube.com/shorts/$id"
python -I scripts/videos_desde_youtube.py $tmp

# Enlaces de las otras redes
python -I scripts/videos_desde_youtube.py --enlaces $id "instagram=$Instagram" "tiktok=$TikTok" "x=$X" "facebook=$Facebook"
$v = (Get-Content (Join-Path $repo "src\_data\videos.json") -Raw -Encoding UTF8 | ConvertFrom-Json) | Where-Object { $_.id -eq $id }

npx @11ty/eleventy --quiet
if ($LASTEXITCODE -ne 0) { throw "Eleventy falló: no se publica" }
Write-Host "Página: https://jesusprospero.pe/videos/$($v.slug)/"

if (-not $NoPublicar) {
  [IO.File]::WriteAllText("$env:TEMP\jp-commit-msg.txt", "Agrega video: $($v.titulo)`n", (New-Object Text.UTF8Encoding($false)))
  & $git add src/_data/videos.json
  & $git commit -q -F "$env:TEMP\jp-commit-msg.txt"
  & $git pull -q --rebase --autostash
  & $git push -q
  Write-Host "Publicado. Cloudflare lo despliega en 1,5 a 3 minutos."
}
