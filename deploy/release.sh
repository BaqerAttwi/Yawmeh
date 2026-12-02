#!/usr/bin/env bash
set -euo pipefail

checkout=/opt/daywell
releases=/opt/daywell-releases
current=/opt/daywell-current
env_file=/etc/daywell/daywell.env

if [[ $EUID -ne 0 || $# -ne 1 || ! $1 =~ ^[0-9a-f]{40}$ ]]; then
  echo "Usage: sudo bash deploy/release.sh <full commit SHA with passing CI>" >&2
  exit 2
fi
exec 9>/run/lock/daywell-deploy.lock
flock -n 9
revision=$1
git_at_checkout=(git -c safe.directory=/opt/daywell -C "$checkout")
"${git_at_checkout[@]}" fetch --no-tags origin main
"${git_at_checkout[@]}" merge-base --is-ancestor "$revision" FETCH_HEAD
previous=$(readlink -f "$current")
test -L "$current"
test -r "$previous/dist/index.html"

version=$(printf '%s' "$revision" | cut -c1-12)
release=$(mktemp -d "$releases/$version.XXXXXXXX")
chown daywell:daywell "$release"
"${git_at_checkout[@]}" archive "$revision" | runuser -u daywell -- tar -x -C "$release"
ln -s "$checkout/backups" "$release/backups"
runuser -u daywell -- npm --prefix "$release" ci --include=dev
runuser -u daywell -- env VITE_APP_VERSION="$version" npm --prefix "$release" run build

# Keep recently published hashed files available for tabs open during a deploy.
if [[ -d "$previous/dist/assets" ]]; then
  find "$previous/dist/assets" -maxdepth 1 -type f -mtime -2 \
    -exec runuser -u daywell -- cp -pn -t "$release/dist/assets" {} +
fi

systemd-run --wait --pipe --collect \
  --property=User=daywell \
  --property=WorkingDirectory="$release" \
  --property=EnvironmentFile="$env_file" \
  /usr/bin/node server/scripts/check-production.js

switch_release() {
  local swap
  swap=$(mktemp -d /opt/.daywell-switch.XXXXXXXX)
  ln -s "$1" "$swap/current"
  mv -Tf "$swap/current" "$current"
  rmdir "$swap"
}

healthy() {
  curl --fail --silent --show-error --max-time 2 --retry 10 --retry-connrefused \
    --retry-delay 1 --retry-max-time 12 http://127.0.0.1:3001/health
}

switch_release "$release"
if systemctl restart daywell.service && healthy; then
  printf '\nYawmeh is ready at commit %s. Previous release: %s\n' "$revision" "$previous"
else
  echo "New release failed health verification. Restoring the previous release." >&2
  switch_release "$previous"
  systemctl restart daywell.service
  healthy
  exit 1
fi
