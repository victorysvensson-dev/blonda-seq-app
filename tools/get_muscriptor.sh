#!/bin/sh
# (SEQ.3 v549) Builds muscriptor.cpp (MIT, github.com/audiohacking/muscriptor.cpp, with ggml) as static libraries for the app:
#   Shell/Vendor/Muscriptor/<platform>/libmuscriptor.a  + Shell/Vendor/Muscriptor/include
# platforms: ios (device), sim (iOS simulator, arm64), catalyst (Mac). Usage: sh tools/get_muscriptor.sh ios sim catalyst
# Not in git (build output). The model weights (MuScriptor, Kyutai x Mirelo, CC BY-NC 4.0) are not part of the app either:
# the app reads them from the core library folder (see Shell/Sources/MuscriptorBridge.swift).
# NOTE: the weights are non-commercial. SEQ.3 is only for Victory's own use; if it is ever sold, MuScriptor must come out.
set -e
REV="6199822b851b3b873baa2161110f82e115f90d19"
STAMP="$REV-fix2s"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR="$ROOT/Shell/Vendor/Muscriptor"
[ "$(uname)" = "Darwin" ] || { echo "muscriptor: only built on macOS"; exit 0; }
[ $# -gt 0 ] || set -- ios sim catalyst
need=""
for p in "$@"; do [ -f "$DIR/$p/libmuscriptor.a" ] && [ "$(cat "$DIR/$p/STAMP" 2>/dev/null)" = "$STAMP" ] || need="$need $p"; done
[ -n "$need" ] || { echo "muscriptor $REV finns redan ($*)"; [ -d "$DIR/include" ] && exit 0; }
SRC="$ROOT/.build-muscriptor/src"
if [ ! -d "$SRC/.git" ] || [ "$(git -C "$SRC" rev-parse HEAD)" != "$REV" ]; then
  rm -rf "$SRC"; mkdir -p "$(dirname "$SRC")"
  git clone -q https://github.com/audiohacking/muscriptor.cpp.git "$SRC"
  git -C "$SRC" checkout -q "$REV"
  git -C "$SRC" submodule update -q --init --recursive
  # (v549) four fixes found by comparing with the Python model on Victory's loops (tools/muscriptor-fixes.patch):
  # the conditions must reach the transformer in Python's order (self_wav, dataset, instrument), the extra mel frame is
  # zeroed as Python's mask does, a stereo WAV is read as the mean of its channels, and audio is resampled to 16 kHz with
  # julius' sinc filter as in Python (it was linear interpolation, no low-pass). Without them the C++ port heard other
  # notes than the model Victory listened to (0 notes on some loops).
  git -C "$SRC" apply "$ROOT/tools/muscriptor-fixes.patch"
fi
DT=16.4
COMMON="-DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DMUSCRIPTOR_BUILD_TESTS=OFF -DMUSCRIPTOR_METAL=ON -DGGML_METAL=ON \
 -DGGML_METAL_EMBED_LIBRARY=ON -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF -DGGML_BLAS=OFF -DGGML_ACCELERATE=ON -DGGML_BUILD_TESTS=OFF \
 -DGGML_BUILD_EXAMPLES=OFF -DCMAKE_OSX_ARCHITECTURES=arm64"
J=$(sysctl -n hw.ncpu 2>/dev/null || echo 4)
for p in $need; do
  B="$ROOT/.build-muscriptor/b-$p"; rm -rf "$B"
  case "$p" in
    ios) cmake -S "$SRC" -B "$B" $COMMON -DCMAKE_SYSTEM_NAME=iOS -DCMAKE_OSX_SYSROOT=iphoneos -DCMAKE_OSX_DEPLOYMENT_TARGET=$DT >/dev/null ;;
    # the simulator: CPU only (no ggml-metal at all) – its Metal is not what ggml needs, and with the Metal backend registered the
    # self-test's check sometimes never finished there (v549)
    sim) cmake -S "$SRC" -B "$B" $COMMON -DMUSCRIPTOR_METAL=OFF -DGGML_METAL=OFF -DGGML_METAL_EMBED_LIBRARY=OFF -DCMAKE_SYSTEM_NAME=iOS -DCMAKE_OSX_SYSROOT=iphonesimulator -DCMAKE_OSX_DEPLOYMENT_TARGET=$DT >/dev/null ;;
    catalyst) cmake -S "$SRC" -B "$B" $COMMON -DCMAKE_SYSTEM_NAME=Darwin -DCMAKE_OSX_SYSROOT=macosx -DCMAKE_SYSTEM_PROCESSOR=arm64 \
        -DCMAKE_C_FLAGS="-target arm64-apple-ios$DT-macabi" -DCMAKE_CXX_FLAGS="-target arm64-apple-ios$DT-macabi" \
        -DCMAKE_OBJC_FLAGS="-target arm64-apple-ios$DT-macabi" -DCMAKE_ASM_FLAGS="-target arm64-apple-ios$DT-macabi" >/dev/null ;;   # ASM: ggml-metal-embed.s
    *) echo "unknown platform $p"; exit 1 ;;
  esac
  cmake --build "$B" --target muscriptor_core -j "$J" >"$B.log" 2>&1 || { tail -40 "$B.log"; exit 1; }
  mkdir -p "$DIR/$p"
  libtool -static -o "$DIR/$p/libmuscriptor.a" $(find "$B" -name '*.a') 2>/dev/null
  echo "$STAMP" > "$DIR/$p/STAMP"
  echo "muscriptor: $p -> $DIR/$p/libmuscriptor.a ($(du -h "$DIR/$p/libmuscriptor.a" | cut -f1))"
done
# muscriptor's headers in their own folder (names like events.h/resample.h must not shadow anything in the app); ggml's at the top
rm -rf "$DIR/include" && mkdir -p "$DIR/include/muscriptor"
cp "$SRC"/src/*.h "$DIR/include/muscriptor/"
cp "$SRC"/third_party/ggml/include/*.h "$DIR/include/"
cp "$SRC/LICENSE" "$DIR/LICENSE-muscriptor.cpp"
cp "$SRC/third_party/ggml/LICENSE" "$DIR/LICENSE-ggml"
