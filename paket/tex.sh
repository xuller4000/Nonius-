#!/bin/bash
# Holt Tectonic für Apple Silicon und füllt seinen Paketspeicher, damit Nonius ohne Netz setzt.
set -euo pipefail
cd "$(dirname "$0")/.."
FASSUNG="${TECTONIC:-$(gh api 'repos/tectonic-typesetting/tectonic/releases?per_page=60' --jq '[.[] | select(.prerelease | not) | select(any(.assets[]; .name | test("^tectonic-[0-9.]+-aarch64-apple-darwin.tar.gz$")))][0].tag_name')}"
echo "Tectonic: $FASSUNG"
rm -rf vendor/tex vendor/holen && mkdir -p vendor/tex vendor/holen
gh release download "$FASSUNG" -R tectonic-typesetting/tectonic -p 'tectonic-*-aarch64-apple-darwin.tar.gz' -D vendor/holen
shasum -a 256 vendor/holen/*.tar.gz
tar -xzf vendor/holen/*.tar.gz -C vendor/tex tectonic
vendor/tex/tectonic --version
# Nur Bibliotheken von macOS selbst sind erlaubt, sonst fehlt auf dem Rechner etwas
if otool -L vendor/tex/tectonic | tail -n +2 | grep -vE '^\s+/(usr/lib|System)/'; then echo 'Fremde Bibliothek nötig'; exit 1; fi
echo '--- Speicher füllen'
NONIUS_TEX=vendor NONIUS_TEXDATEN="$PWD/vendor/holen" npx vitest run test/format.test.ts --maxConcurrency=1
mv vendor/holen/tex-pakete vendor/tex/pakete
echo "$FASSUNG $(date +%F)" > vendor/tex/pakete/stand.txt
rm -rf vendor/holen
du -sh vendor/tex vendor/tex/pakete
echo '--- Gegenprobe ohne Netz'
rm -rf vendor/probe
NONIUS_OHNE_NETZ=1 NONIUS_TEX=vendor NONIUS_TEXDATEN="$PWD/vendor/probe" npx vitest run test/format.test.ts --maxConcurrency=1
rm -rf vendor/probe
