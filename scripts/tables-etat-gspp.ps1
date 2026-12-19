# Cree dans Neon les tables de la synchronisation du compte (19/12/2026) : GsppEtat, GsppEtatTete,
# GsppEtatJournal (et GsppSauvegarde si elle manque encore). Creation seulement.
# L'adresse de la base est saisie masquée et n'est écrite nulle part.
# Le script REFUSE s'il voit une suppression ou une modification d'une table existante.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

Write-Host ''
Write-Host 'Collez l adresse DATABASE_URL de Neon (projet gestion-scolaire), puis Entree :' -ForegroundColor Cyan
$sec = Read-Host -AsSecureString
$url = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
# Accepte aussi « psql 'postgresql://...' », « DATABASE_URL=... » ou des guillemets autour.
$m = [regex]::Match([string]$url, "postgres(ql)?://[^\s'`"]+")
if (-not $m.Success) {
  Write-Host ("Adresse invalide : le texte colle (" + ([string]$url).Length + " caracteres) ne contient pas postgresql://") -ForegroundColor Red
  Write-Host 'Dans Neon : bouton Connect, puis icone Copier a cote de l adresse. Relancez ensuite ce script.' -ForegroundColor Yellow
  exit 1
}
$url = $m.Value
# Connexion directe (sans le pooler) pour les changements de structure.
$url = $url -replace '-pooler\.', '.'

$sql = Join-Path $env:TEMP ('gspp-etat-' + [guid]::NewGuid().ToString('N') + '.sql')
try {
  $env:DATABASE_URL = $url
  npx prisma migrate diff --from-url $url --to-schema-datamodel prisma/schema.prisma --script --output $sql
  if ($LASTEXITCODE -ne 0) { throw 'Comparaison impossible avec la base.' }
  $texte = Get-Content $sql -Raw
  if (-not $texte -or $texte -match '^\s*-- This is an empty migration') { Write-Host 'Les tables existent deja : rien a faire.' -ForegroundColor Green; exit 0 }

  Write-Host ''
  Write-Host '--- Changements prevus ---' -ForegroundColor Cyan
  Write-Host $texte
  if ($texte -match '(?i)\bDROP\b|ALTER TABLE "(?!Gspp)') {
    Write-Host 'ARRET : ce changement toucherait des tables existantes. Rien n a ete modifie.' -ForegroundColor Red
    exit 1
  }
  $ok = Read-Host 'Creer ces tables dans Neon ? Tapez OUI'
  if ($ok -ne 'OUI') { Write-Host 'Annule, rien n a ete modifie.'; exit 0 }

  npx prisma db execute --url $url --file $sql
  if ($LASTEXITCODE -ne 0) { throw 'La creation a echoue.' }
  Write-Host ''
  Write-Host 'Tables creees dans Neon. Vous pouvez fermer cet onglet.' -ForegroundColor Green
}
finally {
  Remove-Item $sql -ErrorAction SilentlyContinue
  Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
  $url = $null
}
