#!/usr/bin/env bash
# Installs the WebKit test browser and the system packages it needs on GitHub's Ubuntu runner.
#
# Why not just `npx playwright install --with-deps webkit`: it downloads about 190 system packages
# (140 MB) from the runner's nearest Ubuntu server, and on a bad night that server sends them so
# slowly that the step takes 12 to 18 minutes. It never quite stops, so apt's own timeout never fires.
#
# So: 1. The packages are kept in $DEBS, which the workflow caches. When they are there, they are
#        installed from disk with no download at all.
#     2. Otherwise each try gets a time limit. apt keeps what it already downloaded, so the next try
#        carries on from there, and it uses Ubuntu's main server instead of the nearby one.
set -uo pipefail

DEBS="${DEBS:?folder for the cached packages}"
ARCHIVES="${ARCHIVES:-/var/cache/apt/archives}"
MIRRORS="${MIRRORS:-/etc/apt/apt-mirrors.txt}"
LIMIT="${LIMIT:-180}" # seconds for one try; a normal one takes 25 to 50
export DEBIAN_FRONTEND=noninteractive

# `timeout` runs as root here: a normal user may not stop apt, which runs as root.
root() { sudo env "PATH=$PATH" DEBIAN_FRONTEND=noninteractive timeout -k 10 "$LIMIT" "$@"; }

from_cache() {
  compgen -G "$DEBS/*.deb" > /dev/null || return 1
  echo "Installing the system packages from the cache"
  # dpkg and not apt-get: `apt-get install --no-download` still wants to fetch these files
  root dpkg -i "$DEBS"/*.deb && return 0
  # say so, because the step still passes by downloading everything
  echo "::warning::The cached system packages did not install, so they are downloaded again"
  sudo dpkg --configure -a
  return 1
}

# One try, all under one time limit. A cached install that stopped halfway can leave packages without
# the ones they need; apt installs nothing else until that is mended, and mending it may download too.
download() {
  root bash -c '
    apt-get check || { apt-get update && apt-get install -y --fix-broken; }
    node_modules/.bin/playwright install-deps webkit'
}

from_network() {
  local try
  for try in 1 2 3; do
    echo "Downloading the system packages, try $try of 3"
    if download; then
      mkdir -p "$DEBS"
      cp "$ARCHIVES"/*.deb "$DEBS"/ || echo "No packages to keep for next time"
      return 0
    fi
    # tidy up after a try that was cut off, then leave the slow server
    sudo dpkg --configure -a
    [ -f "$MIRRORS" ] && sudo sed -i '/azure\.archive\.ubuntu\.com/d' "$MIRRORS"
  done
  return 1
}

browser() {
  local try
  for try in 1 2 3; do
    # does nothing when the browser is already there from the cache
    timeout -k 10 "$LIMIT" node_modules/.bin/playwright install webkit && return 0
    echo "The browser download failed, try $try of 3"
  done
  return 1
}

from_cache || from_network || { echo "::error::Could not install WebKit's system packages"; exit 1; }
browser || { echo "::error::Could not download WebKit"; exit 1; }
