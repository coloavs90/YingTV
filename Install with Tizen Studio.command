#!/bin/bash
# Advanced: builds YingTV with Tizen Studio and installs it with your own Tizen Studio certificate.
# Most people should use "Install on TV.command" instead (no Tizen Studio needed).
cd "$(dirname "$0")"
TOOLS="$HOME/tizen-studio/tools"
TIZEN="$TOOLS/ide/bin/tizen"; SDB="$TOOLS/sdb"
command -v tizen >/dev/null && TIZEN="$(command -v tizen)"
command -v sdb >/dev/null && SDB="$(command -v sdb)"

if [ ! -x "$TIZEN" ] || [ ! -x "$SDB" ]; then
  echo "Tizen Studio isn't installed yet. Follow Part 2 of INSTALL.md first."; read -p "Press Return to close."; exit 1
fi

read -p "Type your TV's IP address (for example 192.168.1.50) and press Return: " IP
read -p "Certificate profile name [YingTV]: " PROFILE
PROFILE="${PROFILE:-YingTV}"

echo; echo "Connecting to the TV..."
"$SDB" connect "$IP" || { echo "Could not reach the TV. Is Developer Mode on, and is the TV on?"; read -p "Press Return to close."; exit 1; }

echo; echo "Building..."
./build.sh "$PROFILE" || { read -p "Build failed. Press Return to close."; exit 1; }

echo; echo "Installing..."
if "$TIZEN" install -n YingTV.wgt -s "$IP:26101" -- "$PWD/dist"; then
  echo; echo "Done! On the TV, open Apps and look for YingTV."
else
  echo; echo "Install failed. See 'If something goes wrong' in INSTALL.md."
fi
read -p "Press Return to close."
