#!/usr/bin/env bash
# Builds the Android app: the web app goes into the APK's assets, then Gradle makes a release APK.
#   npm run android            build android/app/build/outputs/apk/release/app-release.apk
#   npm run android -- install also install it on the connected phone (adb)
set -euo pipefail
cd "$(dirname "$0")/.."

www=android/app/src/main/assets/www
rm -rf "$www"
npx tsc --noEmit
npx vite build --mode android --outDir "$www" --emptyOutDir
rm -f "$www/og.png" # the share picture is only for links on the web

export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
(cd android && ./gradlew -q assembleRelease)

apk=android/app/build/outputs/apk/release/app-release.apk
echo "APK: $apk ($(du -h "$apk" | cut -f1 | tr -d ' '))"

if [[ "${1:-}" == install ]]; then
  "$ANDROID_HOME/platform-tools/adb" install -r "$apk"
  "$ANDROID_HOME/platform-tools/adb" shell am start -n net.ostris.playbox/.MainActivity
fi
