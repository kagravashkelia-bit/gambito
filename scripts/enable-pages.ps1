# Activa GitHub Pages en el repo (origen: GitHub Actions) y lanza el workflow
# de publicación. Requiere un token con permiso de administración.
# PowerShell 7: pwsh -File scripts\enable-pages.ps1
$ErrorActionPreference = 'Stop'
$repo = 'kagravashkelia-bit/gambito'

$token = $env:GH_TOKEN
if (-not $token) { $token = $env:GITHUB_TOKEN }
if (-not $token) {
  Write-Host 'Pon tu token de GitHub en la variable GH_TOKEN, por ejemplo:'
  Write-Host '  $env:GH_TOKEN = "ghp_..."'
  exit 1
}
$headers = @{
  Authorization  = "Bearer $token"
  Accept         = 'application/vnd.github+json'
  'X-GitHub-Api-Version' = '2022-11-28'
}

Write-Host 'Activando GitHub Pages (origen: GitHub Actions)...'
try {
  $r = Invoke-RestMethod -Method Post -Headers $headers `
    -Uri "https://api.github.com/repos/$repo/pages" `
    -Body (@{ build_type = 'workflow' } | ConvertTo-Json)
  Write-Host "Pages activo: $($r.html_url)"
} catch {
  Write-Host "No se pudo crear: $($_.Exception.Message)"
  Write-Host 'Si ya está activo, continúa.'
}

Write-Host 'Lanzando el workflow de publicación...'
Invoke-RestMethod -Method Post -Headers $headers `
  -Uri "https://api.github.com/repos/$repo/actions/workflows/pages.yml/dispatches" `
  -Body (@{ ref = 'main' } | ConvertTo-Json)
Write-Host 'Listo. Revisa el progreso en:'
Write-Host "  https://github.com/$repo/actions"
