#!/bin/bash
# Double-click this file in Finder to install YingTV (or update it) on your Samsung TV.
# Needs: the TV in Developer Mode with this Mac's IP address (see INSTALL.md), and a Samsung account.
cd "$(dirname "$0")" || exit 1
exec bash installer/install-yingtv.sh --source --pause "$@"
