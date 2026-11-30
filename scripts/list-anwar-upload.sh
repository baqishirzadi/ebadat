#!/usr/bin/env bash
# Print Anwar tafsir JSON paths ready for Supabase public storage upload.
# Target keys: tafsir/anwar/NNN.json and tafsir/manifest.json
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ANWAR_DIR="$ROOT/data/tafsir/anwar"
MANIFEST="$ROOT/data/tafsir/manifest.json"

echo "# Upload these objects to the public tafsir bucket:"
echo "#   tafsir/manifest.json  <=  $MANIFEST"
for file in "$ANWAR_DIR"/[0-9][0-9][0-9].json; do
  base="$(basename "$file")"
  echo "tafsir/anwar/$base  <=  $file"
done
