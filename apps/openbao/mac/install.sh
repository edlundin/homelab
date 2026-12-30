#!/bin/sh
# Builds the Mac approver, installs it in ~/Applications and runs it from login on. Run it again to update.
# Prints the Mac's public key, which belongs in approver/macs.json.
set -eu
cd "$(dirname "$0")"
app="$HOME/Applications/Agent Approver.app"
label=dev.oisd.agent-approver
plist="$HOME/Library/LaunchAgents/$label.plist"
staging=$(mktemp -d)
trap 'rm -rf "${staging:?}"' EXIT
mkdir -p "$staging/app/Contents/MacOS" "$HOME/Applications"
swiftc -O -swift-version 5 -o "$staging/app/Contents/MacOS/approver" Approver.swift
cat > "$staging/app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key><string>approver</string>
  <key>CFBundleIdentifier</key><string>dev.oisd.agent-approver</string>
  <key>CFBundleName</key><string>Agent Approver</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSMinimumSystemVersion</key><string>15.0</string>
  <key>LSUIElement</key><true/>
</dict>
</plist>
PLIST
codesign --force --sign - "$staging/app"
launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
for _ in 1 2 3 4 5 6; do launchctl print "gui/$(id -u)/$label" >/dev/null 2>&1 || break; sleep 0.5; done
rsync -a --delete "$staging/app/" "$app/"
cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key><array><string>$app/Contents/MacOS/approver</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>LimitLoadToSessionType</key><string>Aqua</string>
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/agent-approver.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/agent-approver.log</string>
</dict>
</plist>
PLIST
"$app/Contents/MacOS/approver" --public-key
launchctl bootstrap "gui/$(id -u)" "$plist"
