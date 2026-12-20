#!/usr/bin/env bash
# Builds NotePlus without Gradle: aapt + javac + d8 + zipalign + apksigner.
# Needs: JDK 17+, Android SDK with platforms;android-34 and a build-tools version (34+).
# Usage: ANDROID_HOME=/path/to/sdk ./build.sh
set -euo pipefail
cd "$(dirname "$0")"

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
PLAT="$SDK/platforms/android-34/android.jar"
[ -f "$PLAT" ] || { echo "Missing $PLAT (install: sdkmanager 'platforms;android-34')"; exit 1; }
BT="$SDK/build-tools/$(ls "$SDK/build-tools" | sort -V | tail -1)"
D8_JAR="$BT/lib/d8.jar"
SIGNER_JAR="$BT/lib/apksigner.jar"

# aapt / zipalign: use the SDK's copies if they run on this machine, else the system ones
pick() {
  local rc=0; [ -x "$BT/$1" ] && { "$BT/$1" >/dev/null 2>&1 || rc=$?; } || rc=127
  if [ "$rc" -ne 126 ] && [ "$rc" -ne 127 ]; then echo "$BT/$1"; else command -v "$1" || true; fi
}
AAPT="$(pick aapt)"
ZIPALIGN="$(pick zipalign)"
[ -n "$AAPT" ] && [ -n "$ZIPALIGN" ] || { echo "aapt/zipalign not found"; exit 1; }

VC="${VC:-2}"
VN="${VN:-1.1.0}"
OUT=build
rm -rf "$OUT" && mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"

"$AAPT" package -f -M AndroidManifest.xml -S res -A assets -I "$PLAT" -F "$OUT/base.apk" -J "$OUT/gen" \
  --min-sdk-version 26 --target-sdk-version 34 --version-code "$VC" --version-name "$VN"
javac -nowarn --release 17 -cp "$PLAT" -d "$OUT/classes" $(find src "$OUT/gen" -name '*.java')
java -cp "$D8_JAR" com.android.tools.r8.D8 --release --min-api 26 --lib "$PLAT" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
cp "$OUT/base.apk" "$OUT/unsigned.apk"
(cd "$OUT/dex" && zip -q -j ../unsigned.apk classes.dex)
"$ZIPALIGN" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

# Signing: set KEYSTORE/KS_PASS/KS_ALIAS for your own key; otherwise a local key is created once.
KEYSTORE="${KEYSTORE:-$PWD/release.keystore}"
KS_PASS="${KS_PASS:-noteplus}"
KS_ALIAS="${KS_ALIAS:-noteplus}"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -keystore "$KEYSTORE" -storepass "$KS_PASS" -keypass "$KS_PASS" -alias "$KS_ALIAS" \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=NotePlus, O=Personal, C=GB" >/dev/null 2>&1
fi
java -jar "$SIGNER_JAR" sign --ks "$KEYSTORE" --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" --ks-key-alias "$KS_ALIAS" \
  --out "$OUT/NotePlus.apk" "$OUT/aligned.apk"
java -jar "$SIGNER_JAR" verify "$OUT/NotePlus.apk"
echo "Built $OUT/NotePlus.apk"
