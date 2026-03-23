# Crew AI Studio — VS Code Extension

Connects VS Code (and Eclipse Che / Red Hat DevSpaces) to the Crew AI backend for:

- **Migration**: Start MTA migration for a job, view issues and file changes.
- **Refine**: Refine a file or project with natural language (right-click or command palette).
- **Jobs**: List jobs and create new build projects.

## Setup

1. **Backend**: Run the Crew AI Flask backend (e.g. from `crew-coding-bots`) so it serves at `http://localhost:8080` (or set `crew-ai.backendUrl` in settings).
2. **Extension**: Open this folder in VS Code, run `npm install`, then `npm run compile`. Press F5 to launch Extension Development Host.

## Settings

- **crew-ai.backendUrl** — Backend API URL (default `http://localhost:8080`).
- **crew-ai.autoDetectChe** — When true, in Che/DevSpaces the extension uses `BACKEND_SERVICE_HOST` / `BACKEND_SERVICE_PORT` if set.

## Commands

- **Crew AI: Show Panel** — Focus the Crew AI sidebar.
- **Crew AI: Start Migration** — Pick a migration job and start migration.
- **Crew AI: Refine with AI...** — Right-click a file or run from palette; enter a prompt.
- **Crew AI: Refine Project** — Project-wide refine prompt.
- **Crew AI: New Build Project** — Create a new build job (vision text).

## Packaging and deployment

```bash
npm install
npm run compile
npx @vscode/vsce package
```

Install the generated `.vsix` via: **Extensions** → **...** → **Install from VSIX**.

For full steps (including a VSIX that works in VS Code, Cursor, and Red Hat Dev Spaces, and how to avoid "Cannot read the extension"), see **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.
