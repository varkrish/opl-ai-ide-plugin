#!/usr/bin/env bash
# Build the Crew AI Studio extension and sync to the installed VS Code extension folder.
# Run from repo root: ./scripts/build-and-sync.sh
# Or: npm run build-and-sync

set -e

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
EXT_ID="redhat.crew-ai-studio-0.1.0"
INSTALL_DIR="${VSCODE_EXTENSIONS_DIR:-$HOME/.vscode/extensions}/$EXT_ID"

cd "$REPO_ROOT"

echo "[1/4] Installing dependencies..."
npm install --no-audit --no-fund

echo "[2/4] Compiling TypeScript..."
./node_modules/.bin/tsc -p .

if [[ ! -d "$INSTALL_DIR" ]]; then
  echo "Installed extension folder not found: $INSTALL_DIR"
  echo "Install the extension first (e.g. from VSIX), then run this script again."
  exit 1
fi

echo "[3/4] Syncing out/ and package.json to $INSTALL_DIR..."
cp -f out/extension.js out/chatPanel.js out/crewClient.js out/jobsTreeProvider.js out/migrationTreeProvider.js "$INSTALL_DIR/out/"
cp -f package.json "$INSTALL_DIR/"

echo "[4/4] Ensuring runtime dependencies in installed extension..."
(cd "$INSTALL_DIR" && npm install --omit=dev --no-audit --no-fund)

echo "Done. Reload the window (or restart VS Code) to pick up changes."
