#!/bin/bash
# Bouwt en ondertekent de APK. Nodig op Ubuntu/Debian:
#   apt install default-jdk-headless aapt apksigner zipalign dalvik-exchange libandroid-23-java
set -euo pipefail
cd "$(dirname "$0")"
unset JAVA_TOOL_OPTIONS
SLEUTEL=${THUIS_SLEUTEL:-sleutel/thuis.jks}          # op GitHub komen deze twee uit de geheimen van de repo
WACHTWOORD=${THUIS_WACHTWOORD_BESTAND:-sleutel/wachtwoord.txt}
VINGERAFDRUK=c6d669b009906ed672dc09937c8ee2c262fc9559f81b65cf8d4954148babdc68
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
NAAM=$(tr -d ' \n' < versie.txt)
CODE=$(( ${NAAM%%.*} * 100 + ${NAAM#*.} ))
rm -rf build && mkdir -p build/klassen build/gen update
aapt package -f -m -J build/gen -M AndroidManifest.xml -S res -I "$JAR"
javac -nowarn -Xlint:-options -encoding UTF-8 -source 8 -target 8 -bootclasspath "$JAR" -d build/klassen $(find src build/gen -name '*.java')
dalvik-exchange --dex --min-sdk-version=26 --output=build/classes.dex build/klassen
aapt package -f -M AndroidManifest.xml -S res -A assets -I "$JAR" -0 arsc --min-sdk-version 26 --target-sdk-version 34 --version-code "$CODE" --version-name "$NAAM" -F build/ruw.apk
(cd build && zip -qX ruw.apk classes.dex)
zipalign -f -p 4 build/ruw.apk build/recht.apk
apksigner sign --ks "$SLEUTEL" --ks-key-alias thuis --ks-pass "file:$WACHTWOORD" --min-sdk-version 26 --out "update/Thuis-$NAAM.apk" build/recht.apk
apksigner verify --print-certs --min-sdk-version 26 "update/Thuis-$NAAM.apk" | grep -q "$VINGERAFDRUK" || { echo "Verkeerde sleutel: bestaande apps kunnen deze versie niet installeren"; exit 1; }
python3 - "$CODE" "$NAAM" <<'P'
import json,sys
json.dump({"versionCode":int(sys.argv[1]),"versionName":sys.argv[2],"apk":f"Thuis-{sys.argv[2]}.apk","notes":open("wijzigingen.txt",encoding="utf-8").read().strip()},open("update/version.json","w",encoding="utf-8"),ensure_ascii=False,indent=1)
P
rm -f update/*.idsig
echo "Klaar: update/Thuis-$NAAM.apk (code $CODE)"
