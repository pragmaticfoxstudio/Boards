#!/bin/bash
# Builds Boards.app — a native macOS app (mac/main.swift) that runs the Boards
# server and shows it in its own window.
#
# By default the app is self-contained, ready to give to other people: the
# server, UI, sync server kit and a copy of Node are all inside the bundle, and
# nothing about this Mac (paths, user name) is baked in.
#
# Usage: bash scripts/make-app.sh [options]
#   --install     also copy the app to /Applications (or ~/Applications)
#   --zip         also make dist/Boards-<version>-mac-<arch>.zip to share
#   --dev         don't bundle: the app runs this project folder with your own
#                 Node, so code changes show up after ⌘R (for developing Boards)
#   --universal   build for both Apple silicon and Intel Macs. Downloads the
#                 official nodejs.org build of the same Node version for the other
#                 architecture (checked against nodejs.org's SHA-256 list, cached in
#                 ~/Library/Caches/Boards-build) and merges the two.
#   --node PATH   bundle this node binary instead of the one on PATH
#   --sign        sign with your Developer ID, notarize with Apple and staple,
#                 so people can open it without any security prompt (implies --zip
#                 and --universal).
#                 BOARDS_SIGN_ID       signing identity (default: first "Developer ID Application")
#                 BOARDS_NOTARY_PROFILE notarytool keychain profile (default: ACNOTARY);
#                 create one with: xcrun notarytool store-credentials
set -euo pipefail
PROJECT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$PROJECT/Boards.app"
VERSION="$(node -p "require('$PROJECT/package.json').version" 2>/dev/null || echo 1.0.0)"
INSTALL=0; ZIP=0; DEV=0; SIGN=0; UNIVERSAL=0; NODE_BIN=""
while [ $# -gt 0 ]; do
  case "$1" in
    --install) INSTALL=1 ;;
    --zip) ZIP=1 ;;
    --dev) DEV=1 ;;
    --sign) SIGN=1; ZIP=1; UNIVERSAL=1 ;;
    --universal) UNIVERSAL=1 ;;
    --node) NODE_BIN="$2"; shift ;;
    *) echo "unknown option: $1"; exit 1 ;;
  esac
  shift
done
[ "$SIGN" = 0 ] || [ "$DEV" = 0 ] || { echo "--sign needs a bundled build (drop --dev)"; exit 1; }
if [ "$SIGN" = 1 ]; then
  SIGN_ID="${BOARDS_SIGN_ID:-$(security find-identity -v -p codesigning | awk -F'"' '/Developer ID Application/ {print $2; exit}')}"
  NOTARY_PROFILE="${BOARDS_NOTARY_PROFILE:-ACNOTARY}"
  [ -n "$SIGN_ID" ] || { echo "No \"Developer ID Application\" certificate found in your keychain"; exit 1; }
  xcrun notarytool history --keychain-profile "$NOTARY_PROFILE" >/dev/null 2>&1 \
    || { echo "notarytool profile \"$NOTARY_PROFILE\" not found. Create it: xcrun notarytool store-credentials \"$NOTARY_PROFILE\""; exit 1; }
fi
[ -n "$NODE_BIN" ] || NODE_BIN="$(command -v node || true)"
[ -n "$NODE_BIN" ] || { echo "node not found on PATH (install Node 22+, or pass --node PATH)"; exit 1; }
NODE_BIN="$(cd "$(dirname "$NODE_BIN")" && pwd -P)/$(basename "$NODE_BIN")"
NODE_BIN="$(readlink -f "$NODE_BIN" 2>/dev/null || echo "$NODE_BIN")"
NODE_MAJOR="$("$NODE_BIN" -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 18 ] || { echo "Node 18+ is required (found $("$NODE_BIN" -v))"; exit 1; }

# ---- universal Node: add the missing architecture from nodejs.org
if [ "$UNIVERSAL" = 1 ] && [ "$DEV" = 0 ]; then
  NODE_V="$("$NODE_BIN" -v)"
  HAVE="$(lipo -archs "$NODE_BIN")"
  if ! { [[ " $HAVE " == *" arm64 "* ]] && [[ " $HAVE " == *" x86_64 "* ]]; }; then
    case "$HAVE" in
      arm64) NEED=x64 ;;
      x86_64) NEED=arm64 ;;
      *) echo "unexpected node architectures: $HAVE"; exit 1 ;;
    esac
    CACHE="$HOME/Library/Caches/Boards-build/node-$NODE_V"
    TARBALL="node-$NODE_V-darwin-$NEED.tar.gz"
    mkdir -p "$CACHE"
    if [ ! -x "$CACHE/node-$NEED" ]; then
      echo "downloading $TARBALL from nodejs.org…"
      curl -fsSL "https://nodejs.org/dist/$NODE_V/SHASUMS256.txt" -o "$CACHE/SHASUMS256.txt"
      curl -fSL --progress-bar "https://nodejs.org/dist/$NODE_V/$TARBALL" -o "$CACHE/$TARBALL"
      WANT="$(awk -v f="$TARBALL" '$2 == f {print $1}' "$CACHE/SHASUMS256.txt")"
      GOT="$(shasum -a 256 "$CACHE/$TARBALL" | cut -d' ' -f1)"
      [ -n "$WANT" ] && [ "$WANT" = "$GOT" ] || { echo "checksum mismatch for $TARBALL — not using it"; rm -f "$CACHE/$TARBALL"; exit 1; }
      echo "checksum ok ($GOT)"
      tar -xzf "$CACHE/$TARBALL" -C "$CACHE" "node-$NODE_V-darwin-$NEED/bin/node"
      mv "$CACHE/node-$NODE_V-darwin-$NEED/bin/node" "$CACHE/node-$NEED"
      rm -rf "$CACHE/node-$NODE_V-darwin-$NEED" "$CACHE/$TARBALL"
    fi
    lipo -create "$NODE_BIN" "$CACHE/node-$NEED" -output "$CACHE/node-universal"
    NODE_BIN="$CACHE/node-universal"
  fi
fi

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

DEV_KEYS=""
if [ "$DEV" = 1 ]; then
  DEV_KEYS="  <key>BoardsProjectPath</key><string>$PROJECT</string>
  <key>BoardsNodePath</key><string>$NODE_BIN</string>"
fi

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Boards</string>
  <key>CFBundleDisplayName</key><string>Boards</string>
  <key>CFBundleIdentifier</key><string>local.boards.app</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>Boards</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSPrincipalClass</key><string>NSApplication</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.productivity</string>
  <key>NSHumanReadableCopyright</key><string>Runs locally · data in ~/Library/Application Support/Boards</string>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
$DEV_KEYS
</dict></plist>
PLIST

# ---- bundle the server, UI, server kit and Node
if [ "$DEV" = 0 ]; then
  RES="$APP/Contents/Resources"
  mkdir -p "$RES/app" "$RES/node"
  cp "$PROJECT/server.js" "$PROJECT/package.json" "$RES/app/"
  cp -R "$PROJECT/lib" "$PROJECT/public" "$RES/app/"
  rsync -a --exclude 'data' --exclude 'node_modules' --exclude '.wrangler' "$PROJECT/integrations" "$RES/app/"
  cp "$NODE_BIN" "$RES/node/node"
  chmod 755 "$RES/node/node"
  echo "bundled: app code + node $("$NODE_BIN" -v) ($(lipo -archs "$NODE_BIN" 2>/dev/null || uname -m))"
fi

if xcrun --sdk macosx --find swiftc >/dev/null 2>&1; then
  echo "building native app…"
  if [ "$UNIVERSAL" = 1 ]; then
    SWIFT_TMP="$(mktemp -d)"
    for A in arm64 x86_64; do
      xcrun --sdk macosx swiftc -O -swift-version 5 -target "$A-apple-macos12.0" "$PROJECT/mac/main.swift" -o "$SWIFT_TMP/Boards-$A"
    done
    lipo -create "$SWIFT_TMP/Boards-arm64" "$SWIFT_TMP/Boards-x86_64" -output "$APP/Contents/MacOS/Boards"
    rm -rf "$SWIFT_TMP"
  else
    xcrun --sdk macosx swiftc -O -swift-version 5 -target "$(uname -m)-apple-macos12.0" "$PROJECT/mac/main.swift" -o "$APP/Contents/MacOS/Boards"
  fi
  echo "app binary: $(lipo -archs "$APP/Contents/MacOS/Boards")"
else
  [ "$DEV" = 1 ] || { echo "The Swift compiler is needed to build the shareable app. Install it with: xcode-select --install"; exit 1; }
  echo "swiftc not found — building Chrome app-mode launcher instead"
  /usr/libexec/PlistBuddy -c "Add :LSUIElement bool true" "$APP/Contents/Info.plist"
  cat > "$APP/Contents/MacOS/Boards" <<LAUNCHER
#!/bin/bash
PROJECT="$PROJECT"
NODE="$NODE_BIN"
PORT="\${BOARDS_PORT:-4747}"
URL="http://127.0.0.1:\$PORT"
SUPPORT="\$HOME/Library/Application Support/Boards"
mkdir -p "\$SUPPORT"

healthy() { curl -fsS "\$URL/api/health" 2>/dev/null | grep -q '"boards"'; }

if ! healthy; then
  [ -x "\$NODE" ] || NODE="\$(command -v node || echo /usr/local/bin/node)"
  nohup "\$NODE" "\$PROJECT/server.js" >> "\$SUPPORT/server.log" 2>&1 &
  for _ in \$(seq 1 60); do healthy && break; sleep 0.1; done
fi

if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="\$URL" --user-data-dir="\$SUPPORT/window" \\
    --no-first-run --no-default-browser-check --window-size=1440,900
else
  open "\$URL"
fi
LAUNCHER
  chmod +x "$APP/Contents/MacOS/Boards"
fi

# Icon: rasterize the SVG with a transparent background (rsvg-convert; Quick Look
# fallback paints a white square behind it), then build an .icns
TMP="$(mktemp -d)"
RSVG="$(command -v rsvg-convert || ls /opt/homebrew/bin/rsvg-convert /usr/local/bin/rsvg-convert 2>/dev/null | head -1 || true)"
if [ -n "$RSVG" ]; then
  "$RSVG" -w 1024 -h 1024 -b none "$PROJECT/public/icon.svg" -o "$TMP/icon.svg.png" 2>/dev/null || true
else
  echo "icon: rsvg-convert not found (brew install librsvg) — using Quick Look, background will be white"
  qlmanage -t -s 1024 -o "$TMP" "$PROJECT/public/icon.svg" >/dev/null 2>&1 || true
fi
if [ -f "$TMP/icon.svg.png" ]; then
  ICONSET="$TMP/AppIcon.iconset"; mkdir -p "$ICONSET"
  for s in 16 32 128 256 512; do
    sips -z $s $s "$TMP/icon.svg.png" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
    sips -z $((s*2)) $((s*2)) "$TMP/icon.svg.png" --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
  done
  iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns" && echo "icon: ok"
else
  echo "icon: skipped (could not rasterize SVG)"
fi
rm -rf "$TMP"

if [ "$SIGN" = 1 ]; then
  # Developer ID + hardened runtime: node first (it needs JIT entitlements), then the app.
  echo "signing as: $SIGN_ID"
  codesign --force --options runtime --timestamp --entitlements "$PROJECT/mac/node.entitlements" \
    --sign "$SIGN_ID" "$APP/Contents/Resources/node/node"
  codesign --force --options runtime --timestamp --sign "$SIGN_ID" "$APP"
  codesign --verify --strict --deep "$APP" && echo "signed: Developer ID"
else
  # Ad-hoc signature (the bundled node keeps its own signature from nodejs.org).
  # People opening a downloaded copy must approve it once: right-click → Open,
  # or System Settings → Privacy & Security → Open Anyway. Use --sign to avoid that.
  codesign --force --sign - "$APP" >/dev/null 2>&1 && echo "signed: ad-hoc" || echo "signing skipped"
fi
touch "$APP"
echo "Built $APP ($(du -sh "$APP" | cut -f1))"

if [ "$INSTALL" = 1 ]; then
  DEST=/Applications; [ -w "$DEST" ] || DEST="$HOME/Applications"; mkdir -p "$DEST"
  rm -rf "$DEST/Boards.app"
  cp -R "$APP" "$DEST/Boards.app"
  echo "Installed to $DEST/Boards.app"
fi

if [ "$ZIP" = 1 ]; then
  [ "$DEV" = 0 ] || { echo "--zip needs a bundled build (drop --dev)"; exit 1; }
  ARCH="$(lipo -archs "$APP/Contents/Resources/node/node" 2>/dev/null | tr ' ' '+' || uname -m)"
  case "$ARCH" in *arm64*x86_64*|*x86_64*arm64*) ARCH=universal ;; esac
  mkdir -p "$PROJECT/dist"
  OUT="$PROJECT/dist/Boards-$VERSION-mac-$ARCH.zip"
  rm -f "$OUT"
  ditto -c -k --sequesterRsrc --keepParent "$APP" "$OUT"
  if [ "$SIGN" = 1 ]; then
    echo "notarizing (usually a few minutes)…"
    xcrun notarytool submit "$OUT" --keychain-profile "$NOTARY_PROFILE" --wait | tee "$PROJECT/dist/notarize.log"
    grep -q "status: Accepted" "$PROJECT/dist/notarize.log" || {
      ID="$(awk '/^  id:/ {print $2; exit}' "$PROJECT/dist/notarize.log")"
      echo "Notarization failed. Details: xcrun notarytool log $ID --keychain-profile \"$NOTARY_PROFILE\""; exit 1; }
    xcrun stapler staple "$APP"
    rm -f "$OUT"
    ditto -c -k --sequesterRsrc --keepParent "$APP" "$OUT" # re-zip with the ticket stapled
    spctl --assess --type execute --verbose "$APP"
    if [ "$INSTALL" = 1 ]; then rm -rf "$DEST/Boards.app"; cp -R "$APP" "$DEST/Boards.app"; echo "Re-installed stapled app"; fi
  fi
  echo "Shareable zip: $OUT ($(du -h "$OUT" | cut -f1))"
fi
