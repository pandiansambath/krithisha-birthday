#!/usr/bin/env bash
# Build the site on this laptop and upload it to the private S3 bucket behind CloudFront.
# Bucket and distribution come from the Terraform outputs in ./infra.
#
#   ./scripts/deploy.sh                 (macOS, Linux, WSL or Git Bash on Windows)
#   AWS_PROFILE=other ./scripts/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

need() { command -v "$1" >/dev/null 2>&1 || { echo "✗ $1 is not installed (see docs/LOCAL_SETUP.md)"; exit 1; }; }
need node
need npm
need aws
need terraform

tf() { terraform -chdir=infra output -raw "$1"; }
BUCKET="$(tf bucket_name)" || { echo "✗ No Terraform outputs. Run the infra steps in docs/AWS_DEPLOY.md first."; exit 1; }
DIST="$(tf distribution_id)"
URL="$(tf site_url)"
export AWS_PROFILE="${AWS_PROFILE:-$(tf aws_profile)}"
export AWS_REGION="${AWS_REGION:-$(tf aws_region)}"

# Her photos, the music and the film live only on this laptop (never in git).
# Refuse to publish a site without them.
for d in public/photos public/bg public/audio/tracks public/audio/inst; do
  if [ -z "$(ls -A "$d" 2>/dev/null)" ]; then
    echo "✗ $d is empty. Copy public/ back from the project zip first (docs/LOCAL_SETUP.md, 'Media')."
    exit 1
  fi
done
[ -f public/film/birthday-film-web.mp4 ] || echo "! public/film/ is missing: the site will simply hide the film button."

aws sts get-caller-identity --query Account --output text >/dev/null \
  || { echo "✗ The AWS CLI is not signed in for profile '$AWS_PROFILE' (aws sso login / aws configure)."; exit 1; }

echo "→ Building for $URL"
SITE_URL="$URL" npm run build:check

S3="s3://$BUCKET"
YEAR="public,max-age=31536000,immutable"
WEEK="public,max-age=604800"
Q="--only-show-errors"

echo "→ Code (file names carry a hash, so it caches for a year)"
aws s3 sync dist/assets "$S3/assets" --cache-control "$YEAR" --delete $Q

echo "→ Photos, music, backgrounds and the film (cached for a week)"
put() { # folder pattern content-type
  [ -d "dist/$1" ] || return 0
  aws s3 sync "dist/$1" "$S3/$1" --exclude "*" --include "$2" --content-type "$3" --cache-control "$WEEK" $Q
}
put photos "*.webp" image/webp
put photos "*.mp4" video/mp4
put bg "*.webp" image/webp
put audio "*.mp3" audio/mpeg
put film "*.mp4" video/mp4
put video "*.mp4" video/mp4
put video "*.webp" image/webp
put film "*.jpg" image/jpeg
aws s3 cp dist/og.jpg "$S3/og.jpg" --content-type image/jpeg --cache-control "$WEEK" $Q 2>/dev/null || true
aws s3 cp dist/favicon.svg "$S3/favicon.svg" --content-type image/svg+xml --cache-control "$WEEK" $Q

echo "→ index.html last (never cached, so she always gets the newest build)"
aws s3 cp dist/index.html "$S3/index.html" --content-type "text/html; charset=utf-8" --cache-control "no-cache" $Q

echo "→ Removing files that are no longer part of the build"
aws s3 sync dist "$S3" --delete --size-only $Q

echo "→ Refreshing CloudFront"
aws cloudfront create-invalidation --distribution-id "$DIST" --paths "/*" --query 'Invalidation.Id' --output text

echo "✓ Deployed. Live in a minute or two: $URL"
