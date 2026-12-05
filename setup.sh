#!/usr/bin/env bash
# Tuloma Engine setup, for Linux (a VPS next to Hermes) and macOS.
# Run it again any time: it keeps what's set and fixes what isn't.
#
#   ./setup.sh             install or update, connect Blotato and Hermes, check everything
#   ./setup.sh --yes       the same without questions (also when there's no terminal, e.g. run by Hermes)
#   ./setup.sh uninstall   stop and remove the background service (keeps data, .env and Hermes' config)
#
# Settings it reads from the environment, all optional:
#   BLOTATO_API_KEY   the Blotato key; otherwise it's taken from Hermes' ~/.hermes/.env, or asked for
#   HERMES_HOME       where Hermes lives (default ~/.hermes)
#   TULOMA_MODE       service (background service, the default) or stdio (Hermes starts the engine itself)
set -euo pipefail

LABEL="com.elmastudio.tuloma-engine"
UNIT="tuloma-engine"
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
OS="$(uname -s)"
HERMES="${HERMES_HOME:-$HOME/.hermes}"
YES=0
for a in "$@"; do [[ "$a" == "--yes" || "$a" == "-y" ]] && YES=1; done

say() { printf '\n\033[1m%s\033[0m\n' "$1"; }
note() { printf '  %s\n' "$*"; }
interactive() { [[ -t 0 && -z "${SETUP_NONINTERACTIVE:-}" && "$YES" == 0 ]]; }
envget() { grep -E "^$1=" .env 2>/dev/null | head -1 | cut -d= -f2- || true; }
engine() { "$NODE" --env-file-if-exists=.env --import tsx src/cli.ts "$@"; }
as_root() { if [[ "$(id -u)" == 0 ]]; then "$@"; elif command -v sudo >/dev/null && sudo -n true 2>/dev/null; then sudo "$@"; else return 1; fi; }
has_systemd() { [[ "$OS" == Linux && -d /run/systemd/system ]] && command -v systemctl >/dev/null; }
sha256() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }

uninstall() {
  if [[ "$OS" == Darwin ]]; then
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    rm -f "$HOME/Library/LaunchAgents/$LABEL.plist"
  fi
  if has_systemd; then
    if [[ -f "/etc/systemd/system/$UNIT.service" ]]; then
      as_root systemctl disable --now "$UNIT" 2>/dev/null || true
      as_root rm -f "/etc/systemd/system/$UNIT.service" && as_root systemctl daemon-reload || true
    fi
    if [[ -f "$HOME/.config/systemd/user/$UNIT.service" ]]; then
      systemctl --user disable --now "$UNIT" 2>/dev/null || true
      rm -f "$HOME/.config/systemd/user/$UNIT.service"
      systemctl --user daemon-reload 2>/dev/null || true
    fi
  fi
}

if [[ "${1:-}" == "uninstall" ]]; then
  uninstall
  echo "Removed the background service. Data in $DIR/data, .env and Hermes' config are untouched."
  exit 0
fi

command -v curl >/dev/null || { echo "curl is needed (apt-get install curl)."; exit 1; }

# 1. Node 22+: the one on this machine, or a private copy in .runtime (no root needed)
say "1/7  Node.js"
NODE=""
for candidate in "$DIR/.runtime/node/bin/node" "$(command -v node || true)"; do
  [[ -n "$candidate" && -x "$candidate" ]] || continue
  if (( $("$candidate" -p 'process.versions.node.split(".")[0]') >= 22 )); then NODE="$candidate"; break; fi
done
if [[ -z "$NODE" ]]; then
  case "$(uname -m)" in x86_64|amd64) ARCH=x64 ;; aarch64|arm64) ARCH=arm64 ;; *) echo "No Node build for $(uname -m)."; exit 1 ;; esac
  PLATFORM="$([[ "$OS" == Darwin ]] && echo darwin || echo linux)"
  BASE="https://nodejs.org/dist/latest-v24.x"
  LINE="$(curl -fsSL "$BASE/SHASUMS256.txt" | grep -E " node-v[0-9.]+-$PLATFORM-$ARCH\.tar\.gz$")"
  FILE="${LINE##* }"; SUM="${LINE%% *}"
  note "Downloading $FILE from nodejs.org into .runtime (no system changes)"
  mkdir -p .runtime && curl -fsSL "$BASE/$FILE" -o ".runtime/$FILE"
  [[ "$(sha256 ".runtime/$FILE")" == "$SUM" ]] || { echo "Checksum mismatch for $FILE."; rm -f ".runtime/$FILE"; exit 1; }
  rm -rf .runtime/node && mkdir -p .runtime/node && tar -xzf ".runtime/$FILE" -C .runtime/node --strip-components 1 && rm -f ".runtime/$FILE"
  NODE="$DIR/.runtime/node/bin/node"
fi
export PATH="$(dirname "$NODE"):$PATH"
note "Node $("$NODE" -v) ($NODE)"

# 2. Dependencies, the browser that renders slides, and on Linux its libraries and fonts
say "2/7  Dependencies"
if ! npm ci --no-audit --no-fund --loglevel=error; then
  # No ready-made SQLite build for this machine (e.g. some ARM servers): compile it, which needs build tools.
  if [[ "$OS" == Linux ]] && command -v apt-get >/dev/null && as_root true; then
    note "Installing build tools to compile the SQLite module, then retrying"
    as_root env DEBIAN_FRONTEND=noninteractive apt-get update -qq
    as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3 make g++ >/dev/null
    npm ci --no-audit --no-fund --loglevel=error
  else
    echo "npm ci failed. If it's the SQLite module, install python3, make and a C++ compiler (as root) and run ./setup.sh again."
    exit 1
  fi
fi
[[ -f .env ]] || { cp .env.example .env; chmod 600 .env; note "Created .env"; }
export PLAYWRIGHT_BROWSERS_PATH="$DIR/.runtime/browsers"
[[ "$(envget PLAYWRIGHT_BROWSERS_PATH)" == "$PLAYWRIGHT_BROWSERS_PATH" ]] || printf '%s' "$PLAYWRIGHT_BROWSERS_PATH" | engine env-set PLAYWRIGHT_BROWSERS_PATH >/dev/null
npx playwright install chromium
if [[ "$OS" == Linux ]]; then
  if command -v apt-get >/dev/null && as_root true; then
    note "Installing Chromium's libraries and the Noto fonts for Chinese and Arabic slides"
    as_root env DEBIAN_FRONTEND=noninteractive apt-get update -qq
    as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq fontconfig fonts-noto-core fonts-noto-cjk >/dev/null
    as_root env "PATH=$PATH" "PLAYWRIGHT_BROWSERS_PATH=$PLAYWRIGHT_BROWSERS_PATH" npx playwright install-deps chromium >/dev/null
  else
    note "Skipped system packages (needs root). Once, as root:"
    note "  apt-get install -y fonts-noto-core fonts-noto-cjk && $DIR/node_modules/.bin/playwright install-deps chromium"
  fi
fi

# 3. Settings
say "3/7  Settings"
if [[ -z "$(envget ENGINE_TOKEN)" ]]; then
  "$NODE" -e 'process.stdout.write(require("crypto").randomBytes(24).toString("hex"))' | engine env-set ENGINE_TOKEN >/dev/null
  note "Created a new ENGINE_TOKEN"
else
  note "ENGINE_TOKEN is set"
fi

# 4. Blotato: from the environment, from Hermes, or asked for
say "4/7  Blotato (posting)"
if [[ -n "${BLOTATO_API_KEY:-}" ]]; then
  printf '%s' "$BLOTATO_API_KEY" | engine env-set BLOTATO_API_KEY >/dev/null; note "Took BLOTATO_API_KEY from the environment"
elif [[ -z "$(envget BLOTATO_API_KEY)" ]]; then
  if ! engine blotato-key-from-hermes 2>/dev/null | sed 's/^/  /'; then
    if interactive; then
      echo "  Paste the Blotato API key (my.blotato.com > Settings > API; the API needs a paid plan)."
      read -rsp "  Key, or Enter to skip for now: " KEY; echo
      [[ -n "$KEY" ]] && printf '%s' "$KEY" | engine env-set BLOTATO_API_KEY >/dev/null
    fi
  fi
fi
if [[ -n "$(envget BLOTATO_API_KEY)" ]]; then
  if OUT="$(engine accounts 2>&1)"; then
    echo "$OUT" | sed 's/^/  /'
    for P in Instagram TikTok; do
      if grep -q "Several $P" <<<"$OUT"; then
        VAR="BLOTATO_$(echo "$P" | tr '[:lower:]' '[:upper:]')_ACCOUNT_ID"
        if interactive; then
          read -rp "  $P account id to post to: " ID
          [[ -n "$ID" ]] && printf '%s' "$ID" | engine env-set "$VAR" >/dev/null
        else
          note "Several $P accounts: set $VAR in .env to the one Tuloma posts to."
        fi
      fi
    done
  else
    note "Blotato didn't accept the key: $OUT"
    note "Fix BLOTATO_API_KEY in .env and run ./setup.sh again."
  fi
else
  note "Skipped. The engine makes decks but can't post until BLOTATO_API_KEY is set in .env."
fi

# 5. How the engine runs: a background service, or started by Hermes over stdio
say "5/7  Running the engine"
MODE="${TULOMA_MODE:-}"
if [[ -z "$MODE" ]]; then
  MODE=stdio
  if [[ "$OS" == Darwin ]]; then MODE=service
  elif has_systemd && { [[ "$(id -u)" == 0 ]] || systemctl --user show-environment >/dev/null 2>&1; }; then MODE=service
  fi
fi
PORT="$(envget PORT)"; PORT="${PORT:-3100}"
health() { "$NODE" -e "fetch('http://127.0.0.1:$PORT/health').then(r=>r.json()).then(j=>process.exit($1)).catch(()=>process.exit(1))"; }

if [[ "$MODE" == service ]]; then
  uninstall
  if [[ "$OS" == Darwin ]]; then
    PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"; LOG="$HOME/Library/Logs/tuloma-engine.log"
    mkdir -p "$(dirname "$PLIST")" "$(dirname "$LOG")"
    cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>ProgramArguments</key>
  <array><string>$NODE</string><string>--env-file-if-exists=.env</string><string>--import</string><string>tsx</string><string>src/server.ts</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$(dirname "$NODE"):/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PLIST
    launchctl bootstrap "gui/$(id -u)" "$PLIST"
    LOGS="$LOG"
  else
    SERVICE="[Unit]
Description=Tuloma Engine
After=network-online.target
Wants=network-online.target

[Service]
WorkingDirectory=$DIR
ExecStart=$NODE --env-file-if-exists=.env --import tsx src/server.ts
Environment=PATH=$(dirname "$NODE"):/usr/local/bin:/usr/bin:/bin
Restart=always
RestartSec=10"
    if [[ "$(id -u)" == 0 ]]; then
      printf '%s\nUser=root\n\n[Install]\nWantedBy=multi-user.target\n' "$SERVICE" > "/etc/systemd/system/$UNIT.service"
      systemctl daemon-reload && systemctl enable --now "$UNIT" >/dev/null 2>&1
      LOGS="journalctl -u $UNIT -n 50"
    else
      mkdir -p "$HOME/.config/systemd/user"
      printf '%s\n\n[Install]\nWantedBy=default.target\n' "$SERVICE" > "$HOME/.config/systemd/user/$UNIT.service"
      systemctl --user daemon-reload && systemctl --user enable --now "$UNIT" >/dev/null 2>&1
      loginctl enable-linger "$(id -un)" 2>/dev/null || true
      if [[ "$(loginctl show-user "$(id -un)" -p Linger --value 2>/dev/null)" != yes ]]; then
        note "Note: the service stops when $(id -un) logs out. Once, as root: loginctl enable-linger $(id -un)"
      fi
      LOGS="journalctl --user -u $UNIT -n 50"
    fi
  fi
  for _ in $(seq 1 90); do health 0 && break; sleep 1; done
  if health 0; then
    note "Running on http://127.0.0.1:$PORT (MCP at /mcp), starts on boot, restarts on crashes. Logs: $LOGS"
    if ! health "j.words>0?0:2"; then
      printf "  Downloading the app's words, pictures and voices"
      for _ in $(seq 1 300); do health "j.words>0?0:2" && break; printf "."; sleep 2; done
      echo
    fi
  else
    note "Installed, but it hasn't answered yet. Check: $LOGS"
  fi
else
  note "No service manager here: Hermes will start the engine itself when it needs it."
  printf "  Downloading the app's words, pictures and voices... "
  engine sync >/dev/null && echo "done"
fi

# 6. Hermes
say "6/7  Hermes"
if [[ -d "$HERMES" ]]; then
  ANSWER=""
  interactive && read -rp "  Connect Hermes ($HERMES) to the engine? [Y/n] " ANSWER
  if [[ "$ANSWER" != [nN]* ]]; then
    if [[ "$MODE" == service ]]; then engine connect-hermes; else engine connect-hermes --stdio; fi
  else
    note "Skipped. Later: npm run engine -- connect-hermes"
  fi
else
  engine connect-hermes --print
fi

# 7. Check
say "7/7  Check"
engine doctor || true
