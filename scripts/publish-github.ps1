param(
  [string]$RepoName = "mediquiz",
  [switch]$Public
)

$ErrorActionPreference = "Stop"
$gh = (Get-Command gh -ErrorAction SilentlyContinue).Source
if (-not $gh) {
  $candidate = "C:\Program Files\GitHub CLI\gh.exe"
  if (Test-Path $candidate) { $gh = $candidate } else { throw "GitHub CLI no está instalado." }
}

& $gh auth status *> $null
if ($LASTEXITCODE -ne 0) {
  throw "GitHub no está autorizado. Ejecuta: gh auth login --hostname github.com --git-protocol https --web --scopes repo"
}

$git = (Get-Command git -ErrorAction SilentlyContinue).Source
if (-not $git) {
  $candidate = "C:\Program Files\Git\cmd\git.exe"
  if (Test-Path $candidate) { $git = $candidate } else { throw "Git no está instalado." }
}

if (-not (Test-Path ".git")) {
  & $git init -b main | Out-Null
  & $git config user.name "MEDIQUIZ Builder"
  & $git config user.email "builder@mediquiz.local"
  & $git add .
  & $git commit -m "MEDIQUIZ: primera versión" | Out-Null
}

$visibility = if ($Public) { "--public" } else { "--private" }
$remote = & $git remote get-url origin 2>$null
if ($LASTEXITCODE -eq 0 -and $remote) {
  Write-Host "Remote existente: $remote"
  & $git push -u origin main
} else {
  & $gh repo create $RepoName $visibility --source=. --remote=origin --push --description "MEDIQUIZ: app de estudio de claves de medicamentos"
}

Write-Host ""
Write-Host "Repositorio publicado. Siguiente paso: Render → New → Blueprint → seleccionar el repo."
Write-Host "Configura ADMIN_EMAIL, ADMIN_PASSWORD y APP_URL; el disco persistente está en render.yaml."
