#!/bin/sh
# Refait les zips d'installation (dist/<module>.zip) à partir de modules/<module>/
set -e
cd "$(dirname "$0")"
mkdir -p dist
for d in modules/*/; do
  m=$(basename "$d")
  rm -f "dist/$m.zip"
  (cd modules && zip -qr "../dist/$m.zip" "$m" -x "*/.DS_Store")
  echo "dist/$m.zip"
done
