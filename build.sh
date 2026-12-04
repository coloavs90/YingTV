#!/bin/bash
# Packages app/ into a signed dist/YingTV.wgt using Tizen Studio.
# Usage: ./build.sh [certificate-profile-name]     (default profile name: YingTV)
set -e
cd "$(dirname "$0")"
PROFILE="${1:-YingTV}"

TIZEN="$(command -v tizen || true)"
[ -z "$TIZEN" ] && [ -x "$HOME/tizen-studio/tools/ide/bin/tizen" ] && TIZEN="$HOME/tizen-studio/tools/ide/bin/tizen"

rm -rf dist && mkdir -p dist/build
cp -R app/ dist/build/

if [ -z "$TIZEN" ]; then
  (cd dist/build && zip -qr ../YingTV-unsigned.wgt .)
  echo "Tizen Studio was not found, so only an UNSIGNED package was made: dist/YingTV-unsigned.wgt"
  echo "Samsung TVs only install signed packages. Install Tizen Studio (see INSTALL.md) and run this again."
  exit 1
fi

"$TIZEN" package -t wgt -s "$PROFILE" -- "$PWD/dist/build"
mv dist/build/*.wgt dist/YingTV.wgt
echo "Built and signed: dist/YingTV.wgt"
