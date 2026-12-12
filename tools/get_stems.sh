#!/bin/sh
# (SEQ.3 v460) onnxruntime-web 1.23.0 (Microsoft, MIT) from npm into Shell/Web/stems/rt, for the stem split on the device
# (Shell/Web/stems/seqstem.js). Not in git because of the size (24 MB). The stem model itself (HTDemucs, 174 MB) is not
# part of the app: the app downloads it the first time a song is split and keeps it (checked against its SHA-256).
set -e
VER="1.23.0"
DIR="$(cd "$(dirname "$0")/.." && pwd)/Shell/Web/stems/rt"
if [ -f "$DIR/ORT_VERSION" ] && [ "$(cat "$DIR/ORT_VERSION")" = "$VER" ]; then echo "onnxruntime-web $VER finns redan"; exit 0; fi
TMP="$(mktemp -d)"
(cd "$TMP" && npm pack "onnxruntime-web@$VER" --silent >/dev/null && tar xzf "onnxruntime-web-$VER.tgz")
mkdir -p "$DIR"
for f in ort.all.min.mjs ort-wasm-simd-threaded.jsep.mjs ort-wasm-simd-threaded.jsep.wasm; do cp "$TMP/package/dist/$f" "$DIR/"; done
cp "$TMP/package/LICENSE" "$DIR/ORT_LICENSE" 2>/dev/null || true
echo "$VER" > "$DIR/ORT_VERSION"
rm -rf "$TMP"
echo "onnxruntime-web $VER -> $DIR"
