#!/usr/bin/env bash
set -euo pipefail

# ASAKA ZIYO v7.0.0 (Build 700) — Production APK Signing & Certificate Pin Verification Script
# Signs the compiled unsigned release APK with the existing production RSA-4096 keystore
# and strictly verifies that the certificate SHA-256 matches v6.0.0 so in-place upgrades never break.

PINNED_SHA256="8049b7e65b87ac1e95e7006754475c497b2fb45771c1f4f58b36deefb36c6d2b"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INPUT_APK="${1:-$SCRIPT_DIR/app/build/outputs/apk/release/ASAKA_ZIYO_v7.0.0-release-unsigned.apk}"
OUTPUT_APK="${2:-$SCRIPT_DIR/app/build/outputs/apk/release/ASAKA_ZIYO_v7.0.0.apk}"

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
  TEMP_KEYSTORE="$(mktemp /tmp/asaka-prod-ks-XXXXXX.jks)"
  chmod 600 "$TEMP_KEYSTORE"
  printf '%s' "$KEYSTORE_BASE64" | base64 -d > "$TEMP_KEYSTORE"
  KEYSTORE_PATH="$TEMP_KEYSTORE"
fi

if [ -z "$KEYSTORE_PATH" ] || [ ! -f "$KEYSTORE_PATH" ]; then
  echo "ERROR: Set ANDROID_KEYSTORE_PATH or ANDROID_KEYSTORE_BASE64 for the existing production RSA-4096 keystore." >&2
  exit 1
fi
if [ -z "$KEYSTORE_PASSWORD" ]; then
  echo "ERROR: Set ANDROID_KEYSTORE_PASSWORD (and ANDROID_KEY_PASSWORD if different)." >&2
  exit 1
fi
if [ ! -f "$INPUT_APK" ]; then
  echo "ERROR: Unsigned APK not found at: $INPUT_APK" >&2
  echo "Build it first with: ./gradlew :app:assembleRelease -PallowUnsignedRelease" >&2
  exit 1
fi

APKSIGNER="${APKSIGNER_BIN:-$(command -v apksigner || true)}"
ZIPALIGN="${ZIPALIGN_BIN:-$(command -v zipalign || true)}"
if [ -z "$APKSIGNER" ] && [ -n "${ANDROID_HOME:-}" ]; then
  APKSIGNER="$(find "$ANDROID_HOME/build-tools" -maxdepth 2 -name apksigner 2>/dev/null | sort -V | tail -n 1 || true)"
  ZIPALIGN="$(find "$ANDROID_HOME/build-tools" -maxdepth 2 -name zipalign 2>/dev/null | sort -V | tail -n 1 || true)"
fi
if [ -z "$APKSIGNER" ]; then
  echo "ERROR: apksigner not found. Add Android SDK build-tools to PATH or set ANDROID_HOME." >&2
  exit 1
fi

WORK_APK="$INPUT_APK"
if [ -n "$ZIPALIGN" ] && ! "$ZIPALIGN" -c 4 "$INPUT_APK" >/dev/null 2>&1; then
  TEMP_ALIGNED="$(mktemp /tmp/asaka-v7-aligned-XXXXXX.apk)"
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

if [ "$ACTUAL_SHA256" != "$PINNED_SHA256" ]; then
  rm -f "$OUTPUT_APK"
  echo "ERROR: Signing certificate mismatch! Expected $PINNED_SHA256, got ${ACTUAL_SHA256:-none}." >&2
  echo "Refusing to keep an APK that would break in-place upgrades over v6.0.0." >&2
  exit 2
fi

echo "SUCCESS: Production-signed & verified v7.0.0 APK created:"
echo "  File: $OUTPUT_APK"
echo "  Size: $(stat -c '%s' "$OUTPUT_APK") bytes"
echo "  Cert SHA-256: $ACTUAL_SHA256"
echo "  File SHA-256: $(sha256sum "$OUTPUT_APK" | awk '{print $1}')"
