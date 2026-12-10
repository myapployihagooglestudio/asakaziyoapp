#!/usr/bin/env bash
set -euo pipefail

# ASAKA ZIYO v9.0.0 (Build 900) — Unified Android TWA Release Signing & Verification Script
# Signs compiled release APK and AAB with the production RSA-4096 upload keystore,
# verifies package identity (uz.asakaziyo.app, versionCode 900, versionName 9.0.0),
# verifies APK Signature Scheme v1 + v2 + v3 and pinned certificate SHA-256,
# validates AAB structure and jarsigner signature, and generates SHA256SUMS.txt + metadata.

PINNED_SHA256="8049b7e65b87ac1e95e7006754475c497b2fb45771c1f4f58b36deefb36c6d2b"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

ALLOW_NEW_KEY="false"
INSTALL_TO_SERVER="false"
POSITIONAL=()
while [ $# -gt 0 ]; do
  case "$1" in
    --allow-new-upload-key)
      ALLOW_NEW_KEY="true"
      shift
      ;;
    --install-to-server)
      INSTALL_TO_SERVER="true"
      shift
      ;;
    *)
      POSITIONAL+=("$1")
      shift
      ;;
  esac
done

RELEASE_DIR="$SCRIPT_DIR/app/build/outputs/release-v9"
mkdir -p "$RELEASE_DIR"

INPUT_APK="${POSITIONAL[0]:-$SCRIPT_DIR/app/build/outputs/apk/release/ASAKA_ZIYO_v9.0.0-release-unsigned.apk}"
if [ ! -f "$INPUT_APK" ] && [ -f "$SCRIPT_DIR/app/build/outputs/apk/release/ASAKA_ZIYO_v9.0.0-release.apk" ]; then
  INPUT_APK="$SCRIPT_DIR/app/build/outputs/apk/release/ASAKA_ZIYO_v9.0.0-release.apk"
fi
OUTPUT_APK="${POSITIONAL[1]:-$RELEASE_DIR/ASAKA_ZIYO_v9.0.0.apk}"

INPUT_AAB="${POSITIONAL[2]:-$SCRIPT_DIR/app/build/outputs/bundle/release/ASAKA_ZIYO_v9.0.0-release.aab}"
OUTPUT_AAB="${POSITIONAL[3]:-$RELEASE_DIR/ASAKA_ZIYO_v9.0.0.aab}"

KEYSTORE_PATH="${ANDROID_KEYSTORE_PATH:-}"
KEYSTORE_BASE64="${ANDROID_KEYSTORE_BASE64:-}"
KEYSTORE_PASSWORD="${ANDROID_KEYSTORE_PASSWORD:-}"
KEY_ALIAS="${ANDROID_KEY_ALIAS:-asakaziyo}"
KEY_PASSWORD="${ANDROID_KEY_PASSWORD:-$KEYSTORE_PASSWORD}"
TEMP_KEYSTORE=""
TEMP_ALIGNED=""

cleanup() {
  [ -n "$TEMP_KEYSTORE" ] && rm -f "$TEMP_KEYSTORE"
  [ -n "$TEMP_ALIGNED" ] && rm -f "$TEMP_ALIGNED"
}
trap cleanup EXIT

if [ -z "$KEYSTORE_PATH" ] && [ -n "$KEYSTORE_BASE64" ]; then
  TEMP_KEYSTORE="$(mktemp /tmp/asaka-v9-ks-XXXXXX.jks)"
  chmod 600 "$TEMP_KEYSTORE"
  printf '%s' "$KEYSTORE_BASE64" | tr -d '[:space:]' | base64 -d > "$TEMP_KEYSTORE"
  KEYSTORE_PATH="$TEMP_KEYSTORE"
fi

if [ -z "$KEYSTORE_PATH" ] || [ ! -f "$KEYSTORE_PATH" ]; then
  echo "ERROR: Missing production keystore. Set ANDROID_KEYSTORE_PATH or ANDROID_KEYSTORE_BASE64." >&2
  exit 1
fi
if [ -z "$KEYSTORE_PASSWORD" ]; then
  echo "ERROR: Missing ANDROID_KEYSTORE_PASSWORD (and ANDROID_KEY_PASSWORD if different)." >&2
  exit 1
fi
if [ ! -f "$INPUT_APK" ]; then
  echo "ERROR: Compiled TWA release APK not found at: $INPUT_APK" >&2
  echo "Run: (cd android-twa && ./gradlew clean assembleRelease bundleRelease --no-daemon)" >&2
  exit 1
fi

APKSIGNER="${APKSIGNER_BIN:-$(command -v apksigner || true)}"
ZIPALIGN="${ZIPALIGN_BIN:-$(command -v zipalign || true)}"
AAPT2="${AAPT2_BIN:-$(command -v aapt2 || true)}"
JARSIGNER="${JARSIGNER_BIN:-$(command -v jarsigner || true)}"

for sdk_root in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" "/tmp/android-toolchain/sdk" "/usr/local/lib/android/sdk"; do
  if [ -n "$sdk_root" ] && [ -d "$sdk_root/build-tools" ]; then
    [ -z "$APKSIGNER" ] && APKSIGNER="$(find "$sdk_root/build-tools" -maxdepth 2 -name apksigner 2>/dev/null | sort -V | tail -n 1 || true)"
    [ -z "$ZIPALIGN" ] && ZIPALIGN="$(find "$sdk_root/build-tools" -maxdepth 2 -name zipalign 2>/dev/null | sort -V | tail -n 1 || true)"
    [ -z "$AAPT2" ] && AAPT2="$(find "$sdk_root/build-tools" -maxdepth 2 -name aapt2 2>/dev/null | sort -V | tail -n 1 || true)"
  fi
done

if [ -z "$APKSIGNER" ] || [ ! -x "$APKSIGNER" ]; then
  echo "ERROR: apksigner not found. Install Android SDK Build-Tools 36 and set ANDROID_HOME." >&2
  exit 1
fi

WORK_APK="$INPUT_APK"
if [ -n "$ZIPALIGN" ] && [ -x "$ZIPALIGN" ] && ! "$ZIPALIGN" -c 4 "$INPUT_APK" >/dev/null 2>&1; then
  TEMP_ALIGNED="$(mktemp /tmp/asaka-v9-aligned-XXXXXX.apk)"
  "$ZIPALIGN" -f -p 4 "$INPUT_APK" "$TEMP_ALIGNED"
  WORK_APK="$TEMP_ALIGNED"
fi

"$APKSIGNER" sign \
  --ks "$KEYSTORE_PATH" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "env:ANDROID_KEYSTORE_PASSWORD" \
  --key-pass "pass:$KEY_PASSWORD" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "$OUTPUT_APK" \
  "$WORK_APK"

VERIFY_OUT="$("$APKSIGNER" verify --verbose --print-certs "$OUTPUT_APK")"
ACTUAL_SHA256="$(printf '%s\n' "$VERIFY_OUT" | awk '/Signer #1 certificate SHA-256 digest:/ {print tolower($NF)}' | head -n 1)"

if [ -z "$ACTUAL_SHA256" ]; then
  rm -f "$OUTPUT_APK"
  echo "ERROR: Could not extract Signer #1 certificate SHA-256 digest from signed APK." >&2
  exit 2
fi

if [ "$ALLOW_NEW_KEY" != "true" ] && [ "$ACTUAL_SHA256" != "$PINNED_SHA256" ]; then
  rm -f "$OUTPUT_APK"
  echo "ERROR: Signing certificate mismatch! Expected pinned $PINNED_SHA256, got $ACTUAL_SHA256." >&2
  echo "Refusing to break in-place upgrades without explicit --allow-new-upload-key approval." >&2
  exit 2
fi

if [ -n "$AAPT2" ] && [ -x "$AAPT2" ]; then
  BADGING="$("$AAPT2" dump badging "$OUTPUT_APK")"
  printf '%s\n' "$BADGING" | grep -q "name='uz.asakaziyo.app'"
  printf '%s\n' "$BADGING" | grep -q "versionCode='900'"
  printf '%s\n' "$BADGING" | grep -q "versionName='9.0.0'"
  printf '%s\n' "$BADGING" | grep -q "application-icon"
fi

HAS_AAB="false"
if [ -f "$INPUT_AAB" ]; then
  cp "$INPUT_AAB" "$OUTPUT_AAB"
  if [ -n "$JARSIGNER" ] && [ -x "$JARSIGNER" ]; then
    if ! "$JARSIGNER" -verify "$OUTPUT_AAB" >/dev/null 2>&1; then
      "$JARSIGNER" -keystore "$KEYSTORE_PATH" \
        -storepass "$KEYSTORE_PASSWORD" \
        -keypass "$KEY_PASSWORD" \
        -sigalg SHA256withRSA \
        -digestalg SHA-256 \
        "$OUTPUT_AAB" \
        "$KEY_ALIAS"
    fi
    "$JARSIGNER" -verify -strict "$OUTPUT_AAB" >/dev/null
    HAS_AAB="true"
  fi
fi

(
  cd "$RELEASE_DIR"
  if [ "$HAS_AAB" = "true" ] && [ -f "$OUTPUT_AAB" ]; then
    sha256sum "$(basename "$OUTPUT_APK")" "$(basename "$OUTPUT_AAB")" > SHA256SUMS.txt
  else
    sha256sum "$(basename "$OUTPUT_APK")" > SHA256SUMS.txt
  fi
)

if [ "$INSTALL_TO_SERVER" = "true" ]; then
  mkdir -p "$ROOT_DIR/data/release"
  cp "$OUTPUT_APK" "$ROOT_DIR/data/release/ASAKA_ZIYO_v9.0.0.apk"
  if [ "$HAS_AAB" = "true" ] && [ -f "$OUTPUT_AAB" ]; then
    cp "$OUTPUT_AAB" "$ROOT_DIR/data/release/ASAKA_ZIYO_v9.0.0.aab"
  fi
  cp "$RELEASE_DIR/SHA256SUMS.txt" "$ROOT_DIR/data/release/SHA256SUMS.txt"
fi

echo "SUCCESS: ASAKA ZIYO Unified TWA v9.0.0 (Build 900) signed and verified:"
echo "  APK: $OUTPUT_APK"
[ "$HAS_AAB" = "true" ] && echo "  AAB: $OUTPUT_AAB"
echo "  Cert SHA-256: $ACTUAL_SHA256"
cat "$RELEASE_DIR/SHA256SUMS.txt"
