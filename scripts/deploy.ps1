# Build the site on this laptop and upload it to the private S3 bucket behind CloudFront (Windows PowerShell).
# Bucket and distribution come from the Terraform outputs in .\infra.
#
#   powershell -ExecutionPolicy Bypass -File .\scripts\deploy.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

foreach ($tool in 'node', 'npm.cmd', 'aws', 'terraform') {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool is not installed (see docs/LOCAL_SETUP.md)" }
}

function Tf($name) {
  $value = terraform -chdir=infra output -raw $name
  if ($null -eq $value) { return '' }
  return $value.Trim()
}
$Bucket = Tf 'bucket_name'
$Dist = Tf 'distribution_id'
$Url = Tf 'site_url'
if (-not $env:AWS_PROFILE) { $env:AWS_PROFILE = Tf 'aws_profile' }
if (-not $env:AWS_REGION) { $env:AWS_REGION = Tf 'aws_region' }

# Her photos, the music and the film live only on this laptop (never in git).
foreach ($d in 'public/photos', 'public/bg', 'public/audio/tracks', 'public/audio/inst') {
  if (-not (Test-Path $d) -or -not (Get-ChildItem $d -Recurse -File | Select-Object -First 1)) {
    throw "$d is empty. Copy public/ back from the project zip first (docs/LOCAL_SETUP.md, 'Media')."
  }
}
if (-not (Test-Path 'public/film/birthday-film-web.mp4')) { Write-Host "! public/film/ is missing: the site will simply hide the film button." }

aws sts get-caller-identity --query Account --output text | Out-Null
if ($LASTEXITCODE -ne 0) { throw "The AWS CLI is not signed in for profile '$($env:AWS_PROFILE)' (aws sso login / aws configure)." }

Write-Host "-> Building for $Url"
$env:SITE_URL = $Url
npm.cmd run build:check
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }

$S3 = "s3://$Bucket"
$Year = 'public,max-age=31536000,immutable'
$Week = 'public,max-age=604800'

Write-Host '-> Code (hashed names, cached for a year)'
aws s3 sync dist/assets "$S3/assets" --cache-control $Year --delete --only-show-errors

Write-Host '-> Photos, music, backgrounds and the film (cached for a week)'
function Put($folder, $pattern, $type) {
  if (Test-Path "dist/$folder") {
    aws s3 sync "dist/$folder" "$S3/$folder" --exclude '*' --include $pattern --content-type $type --cache-control $Week --only-show-errors
  }
}
Put 'photos' '*.webp' 'image/webp'
Put 'photos' '*.mp4' 'video/mp4'
Put 'bg' '*.webp' 'image/webp'
Put 'audio' '*.mp3' 'audio/mpeg'
Put 'film' '*.mp4' 'video/mp4'
Put 'video' '*.mp4' 'video/mp4'
Put 'video' '*.webp' 'image/webp'
Put 'film' '*.jpg' 'image/jpeg'
if (Test-Path 'dist/og.jpg') { aws s3 cp dist/og.jpg "$S3/og.jpg" --content-type image/jpeg --cache-control $Week --only-show-errors }
aws s3 cp dist/favicon.svg "$S3/favicon.svg" --content-type image/svg+xml --cache-control $Week --only-show-errors

Write-Host '-> index.html last (never cached)'
aws s3 cp dist/index.html "$S3/index.html" --content-type 'text/html; charset=utf-8' --cache-control 'no-cache' --only-show-errors

Write-Host '-> Removing files that are no longer part of the build'
aws s3 sync dist $S3 --delete --size-only --only-show-errors

Write-Host '-> Refreshing CloudFront'
aws cloudfront create-invalidation --distribution-id $Dist --paths '/*' --query 'Invalidation.Id' --output text

Write-Host "Deployed. Live in a minute or two: $Url"
