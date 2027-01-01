#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Choose your Android SDK directory}"
b="$PWD/build/local"; t="$ANDROID_HOME/build-tools/${BUILD_TOOLS_VERSION:-35.0.0}"
android="$ANDROID_HOME/platforms/android-35/android.jar"
umask 077
keys="${MITHAQ_KEYS:-$HOME/.mithaq-keys}"
mkdir -p "$keys"; keys=$(cd "$keys"; pwd)
rm -rf "$b/class" "$b/gen"
mkdir -p "$b/gen" "$b/class"
cd app/src/main
"$t/aapt2" compile --dir res -o "$b/res.zip"
"$t/aapt2" link -I "$android" -o "$b/base.apk" --manifest AndroidManifest.xml --rename-manifest-package sy.mithaq.app --java "$b/gen" -A assets -0 woff2 "$b/res.zip"
files=()
while IFS= read -r -d '' f; do files+=("$f"); done < <(find java "$b/gen" -name '*.java' -print0)
java -m jdk.compiler/com.sun.tools.javac.Main -source 8 -target 8 -Xlint:-options -encoding UTF-8 -classpath "$android" -d "$b/class" "${files[@]}"
cd "$b"
"$t/d8" --min-api 26 --lib "$android" --output . $(find class -name '*.class')
zip -q -0 base.apk classes.dex
"$t/zipalign" -f -p 4 base.apk aligned.apk
if ! [ -f "$keys/local-sign.p12" ]; then
 openssl rand -hex 24 >"$keys/sign.pass"
 keytool -genkeypair -dname "CN=Mithaq Personal" -alias local -keyalg RSA -keysize 3072 -validity 12000 -storetype PKCS12 -keystore "$keys/local-sign.p12" -storepass:file "$keys/sign.pass"
fi
"$t/apksigner" sign --ks "$keys/local-sign.p12" --ks-pass "file:$keys/sign.pass" --out Mithaq.apk aligned.apk
"$t/apksigner" verify --verbose --print-certs Mithaq.apk
echo "$b/Mithaq.apk"
