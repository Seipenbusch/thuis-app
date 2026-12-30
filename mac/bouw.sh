#!/bin/bash
# Bouwt Thuis.app voor de Mac, voor Apple- en Intel-chips. Draait op macOS met de Xcode-gereedschappen.
# ./mac/bouw.sh          maakt update/Thuis-Mac-<versie>.zip
# ./mac/bouw.sh proef    maakt een testversie in build/mac
set -euo pipefail
cd "$(dirname "$0")/.."
NAAM=$(tr -d ' \n' < versie.txt)
APP=build/mac/Thuis.app
rm -rf build/mac && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" update
VLAG=""; [ "${1:-}" = proef ] && VLAG="-D PROEF"
for A in arm64 x86_64; do swiftc -O -parse-as-library $VLAG -target "$A-apple-macos12.0" -o "build/mac/Thuis-$A" mac/Thuis.swift; done
lipo -create build/mac/Thuis-arm64 build/mac/Thuis-x86_64 -output "$APP/Contents/MacOS/Thuis"
cp -R assets "$APP/Contents/Resources/web"
S=build/mac/icoon.iconset; mkdir "$S"
for M in 16 32 128 256 512; do sips -z $M $M mac/icoon.png --out "$S/icon_${M}x${M}.png" >/dev/null; sips -z $((M*2)) $((M*2)) mac/icoon.png --out "$S/icon_${M}x${M}@2x.png" >/dev/null; done
iconutil -c icns "$S" -o "$APP/Contents/Resources/icoon.icns"
cat > "$APP/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>nl.thuis.mac</string>
<key>CFBundleName</key><string>Thuis</string>
<key>CFBundleExecutable</key><string>Thuis</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleIconFile</key><string>icoon</string>
<key>CFBundleShortVersionString</key><string>$NAAM</string>
<key>CFBundleVersion</key><string>$NAAM</string>
<key>CFBundleDevelopmentRegion</key><string>nl</string>
<key>LSMinimumSystemVersion</key><string>12.0</string>
<key>LSApplicationCategoryType</key><string>public.app-category.lifestyle</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSPrincipalClass</key><string>NSApplication</string>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsArbitraryLoads</key><true/><key>NSAllowsLocalNetworking</key><true/></dict>
<key>NSLocalNetworkUsageDescription</key><string>Thuis praat via je eigen netwerk met Home Assistant.</string>
</dict></plist>
P
plutil -lint "$APP/Contents/Info.plist"
codesign --force --deep -s - "$APP"
codesign --verify --deep --strict "$APP"
[ "${1:-}" = proef ] || { rm -f "update/Thuis-Mac-$NAAM.zip"; ditto -c -k --keepParent "$APP" "update/Thuis-Mac-$NAAM.zip"; echo "Klaar: update/Thuis-Mac-$NAAM.zip"; }
