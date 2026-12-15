#!/usr/bin/env bash
# Generate local responsive variants. Run from frontend or any directory.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../public/images/products"
mkdir -p responsive
for source in ./*.webp; do
  stem="$(basename "$source" .webp)"
  for width in 320 480 640; do
    magick "$source" -filter Lanczos -resize "${width}x>" -unsharp 0x0.65+0.45+0.008 -define webp:method=6 -quality 94 "responsive/${stem}-${width}.webp"
  done
done
