# Crew AI Studio — Deployment Guide

This guide covers building, packaging, and installing the Crew AI Studio extension so it works in **VS Code** (with Copilot), **Cursor**, and **Red Hat Dev Spaces** (Eclipse Che).

## Compatibility

| Environment        | Extension loads | Open Chat              | Chat participant (@crewai) |
|-------------------|-----------------|------------------------|----------------------------|
| VS Code + Copilot | Yes             | Native chat panel     | Yes (when API available)   |
| Cursor            | Yes             | Webview chat panel     | No (gracefully skipped)    |
| Dev Spaces (Che)  | Yes             | Webview chat panel     | No (gracefully skipped)    |

The extension detects the editor at runtime and registers the chat participant only when the `vscode.chat` API is available. No `chatParticipants` contribution is declared in `package.json`, so Cursor and Che can load the extension without errors.

---

## Prerequisites

- Node.js (e.g. 20+)
- npm
- Crew AI backend running (e.g. from `crew-coding-bots`) at `http://localhost:8080` or your configured `crew-ai.backendUrl`

---

## Build and sync (development)

After changing the extension code, build and push the result into your installed extension folder so you can test without reinstalling the VSIX:

```bash
npm run build-and-sync
```

Or run the script directly:

```bash
./scripts/build-and-sync.sh
```

This will:

1. Run `npm install` and compile TypeScript (`out/*.js`).
2. Copy `out/*.js` and `package.json` into `~/.vscode/extensions/redhat.crew-ai-studio-0.1.0/`.
3. Run `npm install --omit=dev` in that folder so `node_modules` (e.g. `axios`) is present.

Then **reload the window** (or restart VS Code) to pick up changes.

To use a different extensions directory (e.g. Cursor), set `VSCODE_EXTENSIONS_DIR`:

```bash
VSCODE_EXTENSIONS_DIR=~/.cursor/extensions npm run build-and-sync
```

---

## Build and package (VSIX)

From the extension root (`rh-ai-team`):

```bash
npm install
npm run compile
```

To produce a **VSIX that works when installed** (includes runtime dependencies so you avoid "Cannot read the extension"):

1. Install production dependencies so `node_modules` exists:
   ```bash
   npm install --omit=dev
   ```

2. Temporarily include `node_modules` in the package by commenting out its line in `.vscodeignore`:
   ```text
   # In .vscodeignore, change:
   node_modules/**
   # to:
   # node_modules/**
   ```

3. Package the extension:
   ```bash
   npx @vscode/vsce package
   ```

4. Restore `.vscodeignore` (uncomment `node_modules/**`) so future packages stay small for development.

The command outputs something like:

```text
DONE  Packaged: /path/to/rh-ai-team/crew-ai-studio-0.1.0.vsix (378 files, 544.5 KB)
```

The VSIX must include `node_modules` (e.g. `axios`) so that after install the extension can load. If `node_modules` is excluded, the installed extension will fail with **"Cannot read the extension from ..."** when VS Code tries to activate it.

---

## Install the extension

### Which VSIX file to choose

Use the VSIX in the extension repo root:

- **File:** `crew-ai-studio-0.1.0.vsix`
- **Path:** `rh-ai-team/crew-ai-studio-0.1.0.vsix` (from the repo root)

It must be the one built **with** `node_modules` included (~544 KB, 378 files). A VSIX built with the default `.vscodeignore` (without `node_modules`) is much smaller and will cause **"Cannot read the extension"** after install. To create or refresh that VSIX, see [Build and package (VSIX)](#build-and-package-vsix).

### Recommended: Install from VSIX (clean install)

1. **Uninstall** any existing Crew AI Studio extension:
   - **Extensions** view (Ctrl+Shift+X / Cmd+Shift+X)
   - Find **Crew AI Studio** (redhat.crew-ai-studio) → **Uninstall**

2. **Install from VSIX**:
   - Command Palette (Ctrl+Shift+P / Cmd+Shift+P) → **Extensions: Install from VSIX...**
   - Select the built file: `crew-ai-studio-0.1.0.vsix` (in the extension root).

3. **Reload** the window when prompted.

This avoids problems from manually editing the extension folder under `~/.vscode/extensions/`.

### Development: Run from workspace

- Open the `rh-ai-team` folder in VS Code.
- Run **Run and Debug** → **Run Extension** (F5) to launch an Extension Development Host with the extension loaded from source (no VSIX install needed).

---

## Troubleshooting

### "Cannot read the extension from ..."

- The extension directory is missing **node_modules** (e.g. `axios`). Loading the extension fails when `require("axios")` runs.
- **Fix**: Install using the VSIX built **with** `node_modules` included (see [Build and package](#build-and-package-vsix)), or ensure the installed folder has dependencies:
  ```bash
  cd ~/.vscode/extensions/redhat.crew-ai-studio-0.1.0
  npm install --omit=dev
  ```
  Then fully restart the editor (not just Reload Window).

### "command 'crew-ai.openChat' not found"

- The extension failed to activate (e.g. crashed before registering commands), often because:
  - `node_modules` was missing, or
  - A previous copy of the extension code was stale or the editor had the old version cached.
- **Fix**: Uninstall the extension, install from the VSIX built with `node_modules` included, then fully restart the editor.

### Extension works in VS Code but not in Cursor / Che

- The extension is built to run in all three; it only registers the native chat participant when the `vscode.chat` API exists.
- In Cursor and Che, **Open CrewAI Chat** opens the built-in webview chat panel instead of the native chat. Other commands (Show Panel, Start Migration, Refine, etc.) work the same.

---

## Packaging for release (optional)

- Add a `repository` field to `package.json` to avoid vsce warnings.
- Add a `LICENSE` or `LICENSE.md` if you publish publicly.
- For smaller VSIXs in CI, you can use a bundler (e.g. webpack) to bundle `axios` into the extension and keep `node_modules` in `.vscodeignore`; then the built output is self-contained and no runtime `node_modules` is required.
