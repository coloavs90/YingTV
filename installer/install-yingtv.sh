#!/bin/bash
# YingTV installer for macOS and Linux.
#
# Puts YingTV on a Samsung TV in Developer Mode. The signing and installing is done by
# Apps2Samsung's command-line tool (https://github.com/Apps2Samsung/Apps2Samsung, GPL-3.0),
# which this script downloads from its GitHub release and checks against a pinned SHA-256.
# On the first install, Apps2Samsung opens a Samsung account sign-in in your browser to make
# a signing certificate for your TV; later installs reuse it.
#
#   Usage: install-yingtv.sh [--tv <ip>] [--source | --wgt <file>] [--with-jellyfin | --no-jellyfin] [--tizen-cert] [--help]
#
#   (no option)   install the latest YingTV release from GitHub
#   --source      install the app/ folder next to this script (a checkout of the repository)
#   --wgt <file>  install this unsigned YingTV .wgt
#   --tv <ip>     the TV's IP address (otherwise the network is scanned)
#   --tizen-cert  sign with a generic Tizen certificate instead (no Samsung account; older TVs only)
#   --with-jellyfin / --no-jellyfin   install the Jellyfin app too, or don't (otherwise it asks)
#
# Run it from GitHub without downloading anything first:
#   bash -c "$(curl -fsSL https://github.com/coloavs90/YingTV/releases/latest/download/install-yingtv.sh)"

set -u

# ---------- Pinned Apps2Samsung release ----------
A2S_TAG="v3.3.1"
A2S_URL="https://github.com/Apps2Samsung/Apps2Samsung/releases/download/$A2S_TAG"
a2s_sha256() {
  case "$1" in
    osx-arm64)   echo f3a63efb340a66791108ca7ff5f968cbd28c24608c0b891f73fa853ab34d3a81 ;;
    osx-x64)     echo 80fb2a81a7ea8b6e577582aaf2cbaee82e8719dc8dd2ffa88cb679ddf45b5c8d ;;
    linux-x64)   echo 385cffe090e76ae956160fc20bef339608e7564dd404e793b4f95616ae448375 ;;
    linux-arm64) echo 377de9d64156d1fed7ed71327983db5d2932710f3d28121d01360eef0474702b ;;
  esac
}

YINGTV_RELEASE="https://github.com/coloavs90/YingTV/releases/latest/download"
APP_NAME_ON_TV="YingTV"

# ---------- Small helpers ----------
if [ -t 1 ]; then B=$'\033[1m'; DIM=$'\033[2m'; RED=$'\033[31m'; GRN=$'\033[32m'; YEL=$'\033[33m'; R=$'\033[0m'
else B=; DIM=; RED=; GRN=; YEL=; R=; fi
say()  { printf '%s\n' "$*"; }
step() { printf '\n%s%s%s\n' "$B" "$*" "$R"; }
warn() { printf '%s%s%s\n' "$YEL" "$*" "$R"; }
die()  { printf '\n%s%s%s\n' "$RED" "$*" "$R" >&2; finish 1; }
# Prompts read from the terminal, so this also works when the script itself arrives on stdin.
ask()  { local a=''; printf '%s' "$1" >/dev/tty; IFS= read -r a </dev/tty || a=''; printf '%s' "$a"; }
yes_no() { case "$(ask "$1 [y/N] ")" in [yY]*) return 0 ;; *) return 1 ;; esac; }

PAUSE_AT_END=0
finish() {
  if [ "$PAUSE_AT_END" = 1 ]; then printf '\n'; ask "Press Return to close. " >/dev/null; fi
  exit "${1:-0}"
}

sha256_of() {
  if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | awk '{print $1}'
  else sha256sum "$1" | awk '{print $1}'; fi
}

download() { # url file
  curl -fL --retry 3 --progress-bar -o "$2" "$1"
}

# ---------- Options ----------
TV=''; WGT=''; SOURCE=0; CERT_FLAG='--samsung-cert'; JELLYFIN=ask
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd)"
while [ $# -gt 0 ]; do
  case "$1" in
    --tv) TV="${2:-}"; shift 2 ;;
    --wgt) WGT="${2:-}"; shift 2 ;;
    --source) SOURCE=1; shift ;;
    --tizen-cert) CERT_FLAG='--tizen-cert'; shift ;;
    --pause) PAUSE_AT_END=1; shift ;;
    --with-jellyfin) JELLYFIN=yes; shift ;;
    --no-jellyfin) JELLYFIN=no; shift ;;
    -h|--help) sed -n '2,20p' "$0" 2>/dev/null | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "Unknown option: $1 (try --help)" ;;
  esac
done

printf '%s\n' "${B}YingTV installer${R}"
say "${DIM}Signing and installing by Apps2Samsung (github.com/Apps2Samsung/Apps2Samsung)${R}"

# ---------- Where we are ----------
case "$(uname -s)" in
  Darwin) OS=osx; CACHE="$HOME/Library/Caches/YingTV-installer" ;;
  Linux)  OS=linux; CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/yingtv-installer" ;;
  *) die "This installer runs on macOS and Linux. On Windows, use install-yingtv.ps1." ;;
esac
case "$(uname -m)" in
  arm64|aarch64) ARCH=arm64 ;;
  x86_64|amd64)  ARCH=x64 ;;
  *) die "This computer's processor ($(uname -m)) isn't supported by Apps2Samsung." ;;
esac
RID="$OS-$ARCH"
# ChromeOS runs Linux apps in a container behind its own private network, so the installer can't
# search the network for TVs or see the Chromebook's real address from there.
# (YINGTV_CHROMEOS=1 forces this mode, for testing.)
CHROMEOS=0
if [ "$OS" = linux ] && { [ -e /dev/.cros_milestone ] || [ -d /opt/google/cros-containers ] || [ "${YINGTV_CHROMEOS:-}" = 1 ]; }; then
  CHROMEOS=1
fi
mkdir -p "$CACHE" || die "Couldn't create $CACHE"
if ! command -v curl >/dev/null 2>&1; then
  [ "$OS" = linux ] && die "curl is needed. Install it with:  sudo apt install curl   and run this again."
  die "curl is needed. Install it and run this again."
fi

# ---------- 1. Apps2Samsung ----------
step "1. Getting the installer tool (Apps2Samsung $A2S_TAG for $RID)"
CLI_DIR="$CACHE/apps2samsung-$A2S_TAG-$RID"
CLI="$CLI_DIR/apps2samsung-cli"
if [ -x "$CLI" ] && [ -f "$CLI_DIR/.verified" ]; then
  say "Already downloaded."
else
  ARCHIVE="Apps2Samsung.Cli-$A2S_TAG-$RID.tar.gz"
  TMP="$CACHE/$ARCHIVE.part"
  download "$A2S_URL/$ARCHIVE" "$TMP" || die "Couldn't download Apps2Samsung. Check the internet connection and try again."
  GOT="$(sha256_of "$TMP")"
  if [ "$GOT" != "$(a2s_sha256 "$RID")" ]; then
    rm -f "$TMP"
    die "The Apps2Samsung download didn't match its expected checksum, so it wasn't used."
  fi
  rm -rf "$CLI_DIR" && mkdir -p "$CLI_DIR" && tar -xzf "$TMP" -C "$CLI_DIR" && rm -f "$TMP" \
    || die "Couldn't unpack Apps2Samsung."
  [ -x "$CLI" ] || die "Apps2Samsung unpacked, but apps2samsung-cli wasn't in it."
  # macOS blocks downloaded programs until this attribute is removed (it's usually absent for curl).
  [ "$OS" = osx ] && xattr -d com.apple.quarantine "$CLI" 2>/dev/null
  touch "$CLI_DIR/.verified"
  say "${GRN}Downloaded and verified.${R}"
fi

# ---------- 2. The YingTV package ----------
step "2. Getting YingTV"
if [ -n "$WGT" ]; then
  [ -f "$WGT" ] || die "No such file: $WGT"
  PKG="$WGT"
  say "Using $PKG"
elif [ "$SOURCE" = 1 ]; then
  APP="$SCRIPT_DIR/../app"
  [ -f "$APP/config.xml" ] || die "--source needs the app/ folder next to installer/ (a copy of the YingTV repository)."
  command -v zip >/dev/null 2>&1 || die "--source needs the 'zip' command. Install it and run this again."
  PKG="$CACHE/YingTV-from-source.wgt"
  rm -f "$PKG"
  (cd "$APP" && zip -qrX "$PKG" . -x '.DS_Store' '*/.DS_Store') || die "Couldn't package the app/ folder."
  say "Packaged $(cd "$APP" && pwd)"
else
  PKG="$CACHE/YingTV-unsigned.wgt"
  download "$YINGTV_RELEASE/YingTV-unsigned.wgt" "$PKG.part" \
    && download "$YINGTV_RELEASE/YingTV-unsigned.wgt.sha256" "$PKG.sha256" \
    || die "Couldn't download the latest YingTV release. Check the internet connection and try again."
  [ "$(sha256_of "$PKG.part")" = "$(awk '{print $1; exit}' "$PKG.sha256")" ] \
    || { rm -f "$PKG.part"; die "The YingTV download didn't match its checksum, so it wasn't used."; }
  mv -f "$PKG.part" "$PKG"
  say "${GRN}Downloaded the latest release and verified it.${R}"
fi

# ---------- 3. Find the TV ----------
remove_help() {
  local name="${1:-YingTV}"
  say ""
  say "To remove the old $name yourself: on the TV, open ${B}Apps${R}, then the ${B}Settings${R} gear at the top right."
  say "Highlight ${B}$name${R} and choose ${B}Delete${R}. Then run this installer again."
}

devmode_help() {
  say ""
  say "On the TV:"
  say "  1. Open ${B}Apps${R}, then type ${B}1 2 3 4 5${R} very quickly (all within 1-2 seconds)."
  say "     No number buttons? Press ${B}123${R} first for the on-screen number pad, or use your phone or a keyboard."
  if [ "$CHROMEOS" = 1 ]; then
    say "  2. Turn ${B}Developer mode${R} on. For ${B}Host PC IP${R}, enter this ${B}Chromebook's${R} address:"
    say "     on the Chromebook, open ${B}Settings → Network${R}, click your Wi-Fi network, and use the ${B}IP address${R} shown."
    say "     (Not the 100.115.92.x address that Linux shows. That one is only inside the Chromebook.)"
  else
    say "  2. Turn ${B}Developer mode${R} on. For ${B}Host PC IP${R}, enter this computer's address: ${B}${LOCAL_IP:-see your network settings}${R}"
  fi
  say "  3. Hard-reboot the TV: ${B}hold${R} the power button for a few seconds until it turns off and back on."
  say "     (A quick press only puts it to sleep, and Developer Mode won't take effect.)"
  say "The TV and this computer must be on the same network."
}

# Reads `scan --json` into lines of: ip<TAB>ready<TAB>label<TAB>reason
parse_scan() {
  awk '
    function val(s) { sub(/^[^:]*:[ \t]*/, "", s); sub(/,[ \t]*$/, "", s); gsub(/^"|"$/, "", s); gsub(/\\"/, "\"", s); return s }
    /^[ \t]*"localIp":/ { print "LOCAL\t" val($0); next }
    /^[ \t]*"ip":/      { if (ip != "") print ip "\t" ready "\t" label "\t" reason; ip = val($0); ready = "false"; label = ""; reason = ""; next }
    /^[ \t]*"name":/    { label = (label == "" ? val($0) : val($0) " " label); next }
    /^[ \t]*"model":/   { label = (label == "" ? val($0) : label " " val($0)); next }
    /^[ \t]*"ready":/   { ready = val($0); next }
    /^[ \t]*"notReadyReason":/ { reason = val($0); if (reason == "null") reason = ""; next }
    END { if (ip != "") print ip "\t" ready "\t" label "\t" reason }
  '
}

LAST_TV_FILE="$CACHE/last-tv"
LOCAL_IP=''
if [ -z "$TV" ] && [ "$CHROMEOS" = 1 ]; then
  step "3. Your TV"
  say "On a Chromebook, the installer can't search the network for TVs, so it needs the TV's address."
  devmode_help
  say ""
  say "To find the ${B}TV's${R} address: on the TV, open ${B}Settings → All Settings → Connection → Network →"
  say "Network Status → IP Settings${R} (on 2017-2021 TVs: ${B}Settings → General → Network → Network Status${R})."
  LAST="$(cat "$LAST_TV_FILE" 2>/dev/null)"
  while [ -z "$TV" ]; do
    if [ -n "$LAST" ]; then A="$(ask $'\nThe TV\'s IP address (like 192.168.1.50) ['"$LAST"']: ')"; [ -z "$A" ] && A="$LAST"
    else A="$(ask $'\nThe TV\'s IP address (like 192.168.1.50): ')"; fi
    case "$A" in
      *[!0-9.]*|'') warn "That doesn't look like an IP address (like 192.168.1.50)." ;;
      *.*.*.*) TV="$A" ;;
      *) warn "That doesn't look like an IP address (like 192.168.1.50)." ;;
    esac
  done
elif [ -z "$TV" ]; then
  step "3. Looking for your TV"
  while [ -z "$TV" ]; do
    SCAN="$("$CLI" scan --json 2>/dev/null | parse_scan)"
    LOCAL_IP="$(printf '%s\n' "$SCAN" | awk -F'\t' '$1=="LOCAL"{print $2}')"
    LIST="$(printf '%s\n' "$SCAN" | awk -F'\t' '$1!="LOCAL" && $1!=""')"
    LAST="$(cat "$LAST_TV_FILE" 2>/dev/null)"
    if [ -z "$LIST" ]; then
      warn "No Samsung TV answered on this network."
      devmode_help
      A="$(ask $'\nPress Return to look again, or type the TV'"'"'s IP address: ')"
      case "$A" in *.*) TV="$A" ;; ?*) warn "That doesn't look like an IP address (like 192.168.1.50)." ;; esac
      continue
    fi
    say "Found:"
    N=0
    while IFS=$'\t' read -r ip ready label reason; do
      N=$((N + 1))
      if [ "$ready" = true ]; then st="${GRN}ready${R}"; else st="${YEL}not ready${R}"; fi
      printf '  %s) %-15s %s  %s\n' "$N" "$ip" "${label:-Samsung TV}" "$st"
      [ "$ready" != true ] && [ -n "$reason" ] && say "     ${DIM}$reason${R}"
    done <<EOF
$LIST
EOF
    ANYWAY=''
    if ! printf '%s\n' "$LIST" | awk -F'\t' '$2=="true"{f=1} END{exit !f}'; then
      # Usually the first run: show the address to type into the TV right away.
      warn "Your TV isn't ready to install to yet."
      devmode_help
      A="$(ask $'\nWhen the TV has restarted, press Return to look again.\n(Or type a TV'"'"'s number or IP address to try it anyway.) ')"
      [ -z "$A" ] && continue
      ANYWAY=1
    else
      DEF=1
      if [ -n "$LAST" ]; then
        I="$(printf '%s\n' "$LIST" | awk -F'\t' -v l="$LAST" '$1==l{print NR; exit}')"
        [ -n "$I" ] && DEF="$I"
      fi
      A="$(ask $'\nWhich TV? Type its number, or an IP address ['"$DEF"']: ')"
      [ -z "$A" ] && A="$DEF"
    fi
    case "$A" in
      *.*) TV="$A" ;;
      *[!0-9]*) warn "Please type a number from the list or an IP address." ; continue ;;
      *) TV="$(printf '%s\n' "$LIST" | awk -F'\t' -v n="$A" 'NR==n{print $1}')"
         [ -z "$TV" ] && { warn "There's no TV number $A."; continue; } ;;
    esac
    R_READY="$(printf '%s\n' "$LIST" | awk -F'\t' -v t="$TV" '$1==t{print $2}')"
    if [ "$R_READY" = false ] && [ -z "$ANYWAY" ]; then
      warn "That TV isn't ready to install to yet."
      devmode_help
      if ! yes_no $'\nTry installing anyway?'; then TV=''; ask $'\nPress Return to look again. ' >/dev/null; fi
    fi
  done
else
  step "3. Using the TV at $TV"
fi
printf '%s\n' "$TV" > "$LAST_TV_FILE"

# ---------- 4. Install ----------
step "4. Installing YingTV on $TV"
if [ "$CERT_FLAG" = --samsung-cert ]; then
  say "The first time, your browser opens a Samsung account sign-in. Signing in lets"
  say "Apps2Samsung make a free certificate that lets this TV install YingTV."
  say "Later installs and updates reuse it."
  if [ "$CHROMEOS" = 1 ]; then
    say "${DIM}On a Chromebook: if that sign-in page says it can't connect, open ChromeOS Settings → About ChromeOS →"
    say "Developers → Linux development environment → Port forwarding, add port ${B}4794${R}${DIM} (TCP), and run this again.${R}"
  fi
fi

# install_app <package file or catalog name> <name to show> <what removing an old copy erases>
# Runs Apps2Samsung's install, reacting to the messages it uses to ask for a retry with a flag.
# Returns 0 when installed, 1 when not (after saying why).
install_app() {
  local target="$1" name="$2" erases="$3" extra='' code out
  LOG="$CACHE/last-install.log"
  if [ "$CHROMEOS" = 1 ]; then
    # Apps2Samsung's pre-install checks compare this machine's address with the TV's. Inside
    # ChromeOS's Linux container that address is 100.115.92.x, so they wrongly report "different
    # subnets" and a Developer IP pointing elsewhere. The install goes out through the Chromebook's
    # real Wi-Fi address, so skip those checks here.
    extra='--yes'
  fi
  for _ in 1 2 3 4; do
    # shellcheck disable=SC2086
    "$CLI" install "$target" --tv "$TV" "$CERT_FLAG" $extra 2>&1 | tee "$LOG"
    code=${PIPESTATUS[0]}
    [ "$code" = 0 ] && return 0

    out="$(cat "$LOG")"
    if [ ! -f "$target" ] && printf '%s' "$out" | grep -qi -e 'more than one' -e 'several' -e 'multiple' -e 'ambiguous' -e 'which one'; then
      # A catalog name that matches more than one app (Jellyfin has several builds): show them
      # and let the person type the full name of the one they want.
      say ""
      say "More than one app in Apps2Samsung's catalog matches \"$target\":"
      "$CLI" catalog "$target" --plain 2>&1 || true
      say ""
      local pick
      pick="$(ask 'Type the name of the one to install, as listed above (or press Return to skip it): ')"
      [ -n "$pick" ] || return 1
      target="$pick"
      continue
    fi
    if printf '%s' "$out" | grep -qi -e '--allow-remove' -e 'different certificate'; then
      if printf '%s' "$extra" | grep -q -e '--allow-remove' -e '--remove-first'; then
        remove_help "$name"; return 1
      fi
      say ""
      warn "$name is already on this TV, installed with a different certificate (for example, from Tizen Studio)."
      say "To replace it, the old copy has to be removed first. That erases $erases."
      yes_no "Remove the old copy and install this one?" || { remove_help "$name"; return 1; }
      # The tool names --allow-remove when it can remove the old copy itself as part of the
      # install; for a plain certificate clash it only says so, and --remove-first does it.
      if printf '%s' "$out" | grep -q -- '--allow-remove'; then extra="$extra --allow-remove"; else extra="$extra --remove-first"; fi
    elif [ "$CERT_FLAG" != --samsung-cert ] && printf '%s' "$out" | grep -q -- '--samsung-cert'; then
      say ""
      warn "This TV doesn't accept a generic Tizen certificate."
      yes_no "Sign with a Samsung certificate instead (needs a Samsung account sign-in)?" || return 1
      CERT_FLAG='--samsung-cert'
    elif printf '%s' "$out" | grep -q -- '--new-id'; then
      say ""
      warn "The TV refused $name's usual app ID."
      yes_no "Install it under a new ID? (It shows up as a separate $name tile.)" || return 1
      extra="$extra --new-id"
    elif [ "$code" = 3 ]; then
      say ""
      warn "Apps2Samsung stopped at a check (see the message above). Usually Developer Mode is off,"
      warn "or its Host PC IP isn't this computer."
      devmode_help
      yes_no $'\nThe TV can misreport this. Try anyway?' || return 1
      extra="$extra --yes"
    else
      say ""
      say "${RED}$name didn't install.${R} The messages above say why."
      say "A full log is in: $LOG"
      say "If you're stuck, open an issue: https://github.com/coloavs90/YingTV/issues/new?template=bug-report.yml"
      return 1
    fi
  done
  say ""
  warn "$name still didn't install after several tries. The messages above say why."
  return 1
}

install_app "$PKG" YingTV "YingTV's settings (cities, units, tiles), which you'd set again in its Settings screen" || finish 1
say ""
say "${GRN}${B}Done! $APP_NAME_ON_TV is on your TV.${R}"

# ---------- 5. Jellyfin (optional) ----------
# Jellyfin's Tizen app comes from Apps2Samsung's app catalog. YingTV's built-in Jellyfin tile
# finds it once it's installed.
if [ "$JELLYFIN" = ask ]; then
  say ""
  say "YingTV has a tile for ${B}Jellyfin${R}, the free media server app. It isn't in Samsung's app store,"
  say "but this installer can put it on the TV too, with the same certificate."
  if yes_no "Install Jellyfin as well?"; then JELLYFIN=yes; else JELLYFIN=no; fi
fi
JELLYFIN_OK=0
if [ "$JELLYFIN" = yes ]; then
  step "5. Installing Jellyfin on $TV"
  # The catalog has many Jellyfin apps. The official client is listed as "Jellyfin - <build date>",
  # a name that changes with every build, so look it up; its default file is the plain Jellyfin.wgt.
  # If it can't be found, the name "jellyfin" makes install_app list the matches and ask.
  JF_NAME="$("$CLI" catalog jellyfin --plain 2>/dev/null | sed -n 's/^\(Jellyfin - [0-9][^[]*[^ []\)  *\[.*/\1/p' | head -1)"
  if install_app "${JF_NAME:-jellyfin}" Jellyfin "Jellyfin's saved servers and sign-in on this TV"; then
    JELLYFIN_OK=1
    say ""
    say "${GRN}${B}Jellyfin is on your TV too.${R} Open it and enter your Jellyfin server's address."
  else
    warn "YingTV is installed; only Jellyfin didn't. Run this again with --with-jellyfin to retry it."
  fi
fi

# Open YingTV at the end, so it's what's on screen when the installer finishes.
"$CLI" launch YngTvLnchr.YingTV --tv "$TV" >/dev/null 2>&1 || true

say ""
say "To keep it handy: on the TV, open Apps, highlight YingTV, choose Add to Home, then move it to the front."
say "Run this installer again any time to update YingTV."
[ "$JELLYFIN" = yes ] && [ "$JELLYFIN_OK" = 0 ] && finish 1
finish 0
