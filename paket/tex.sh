#!/bin/bash
# Holt Tectonic für Apple Silicon und füllt seinen Paketspeicher, damit Nonius ohne Netz setzt.
set -euo pipefail
cd "$(dirname "$0")/.."
FASSUNG="tectonic@0.17.0"
SUMME="a3f1cac7c5678f01661a92212f58480ae3b0634115d880dbc59e2953ded45667"
echo "Tectonic: $FASSUNG"
rm -rf vendor/tex vendor/holen && mkdir -p vendor/tex vendor/holen
gh release download "$FASSUNG" -R tectonic-typesetting/tectonic -p 'tectonic-*-aarch64-apple-darwin.tar.gz' -D vendor/holen
echo "$SUMME  $(ls vendor/holen/*.tar.gz)" | shasum -a 256 -c -
tar -xzf vendor/holen/*.tar.gz -C vendor/tex tectonic
vendor/tex/tectonic --version
# Nur Bibliotheken von macOS selbst sind erlaubt, sonst fehlt auf dem Rechner etwas
if otool -L vendor/tex/tectonic | tail -n +2 | grep -vE '^\s+/(usr/lib|System)/'; then echo 'Fremde Bibliothek nötig'; exit 1; fi
echo '--- Speicher füllen'
NONIUS_TEX="$PWD/vendor" NONIUS_TEXDATEN="$PWD/vendor/holen" npx vitest run test/format.test.ts --maxConcurrency=1
mv vendor/holen/tex-pakete vendor/tex/pakete
echo "$FASSUNG $(date +%F)" > vendor/tex/pakete/stand.txt
rm -rf vendor/holen
du -sh vendor/tex vendor/tex/pakete
echo '--- Gegenprobe ohne Netz'
rm -rf vendor/probe
NONIUS_OHNE_NETZ=1 NONIUS_TEX="$PWD/vendor" NONIUS_TEXDATEN="$PWD/vendor/probe" npx vitest run test/format.test.ts --maxConcurrency=1
rm -rf vendor/probe
