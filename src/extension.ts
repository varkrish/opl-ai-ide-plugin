import * as vscode from "vscode";

import {
  getJobs,
  getMigrationStatus,
  startMigration,
  getMigrationChanges,
  refineJob,
  createJob,
  getBackendUrl,
  getHealth,
  type JobSummary,
  type MigrationStatus,
  type MigrationChanges,
} from "./crewClient";
import { JobsTreeProvider } from "./jobsTreeProvider";
import { MigrationTreeProvider } from "./migrationTreeProvider";
import { openChatPanel, getChatPanel } from "./chatPanel";

let jobsProvider: JobsTreeProvider;
let migrationProvider: MigrationTreeProvider;

/**
 * Detect which editor environment the extension is running in.
 * - "cursor": Cursor IDE (no vscode.chat API, no workbench.action.chat.open)
 * - "che": Red Hat Dev Spaces / Eclipse Che (web-based, no vscode.chat API)
 * - "vscode": Standard VS Code (full API support, Copilot chat available)
 */
function detectEditorEnvironment(): "cursor" | "che" | "vscode" {
  // Che / DevSpaces set CHE_API or DEVWORKSPACE_NAMESPACE env vars
  if (process.env.CHE_API || process.env.DEVWORKSPACE_NAMESPACE) {
    return "che";
  }
  // Cursor sets CURSOR_CHANNEL or the appName includes "Cursor"
  const appName = vscode.env.appName ?? "";
  if (
    appName.toLowerCase().includes("cursor") ||
    process.env.CURSOR_CHANNEL !== undefined
  ) {
    return "cursor";
  }
  return "vscode";
}

/** Check if the VS Code Chat Participant API is available at runtime. */
function hasChatParticipantApi(): boolean {
  return typeof vscode.chat?.createChatParticipant === "function";
}

function setupChatPanel(context: vscode.ExtensionContext): void {
  const result = openChatPanel(context, async (msg) => {
    const panel = getChatPanel();
    if (!panel) return;
    const post = (m: { type: string; role?: string; text?: string; jobs?: JobSummary[] }) => panel.webview.postMessage(m);
    if (msg.type === "send" && msg.text) {
      post({ type: "addMessage", role: "user", text: msg.text });
      const action = (msg as { action?: string }).action || "chat";
      if (action === "newProject") {
        try {
          const result = await createJob(msg.text);
          const jobId = (result as { job_id: string }).job_id;
          post({ type: "addMessage", role: "assistant", text: `Job created: ${jobId}. You can chat or refine from here.` });
          jobsProvider.refresh();
          const jobs = await getJobs().catch(() => []);
          post({ type: "setJobs", jobs });
        } catch (e: unknown) {
          const err = e instanceof Error ? e.message : String(e);
          post({ type: "addMessage", role: "assistant", text: `Error: ${err}` });
        }
        return;
      }
      const jobId = msg.jobId || (await getJobs().catch(() => []))[0]?.id;
      if (!jobId) {
        post({ type: "addMessage", role: "assistant", text: "No job selected. Use Action: New project and describe your project, or create a job from the web UI." });
        return;
      }
      const doc = vscode.window.activeTextEditor?.document;
      const workspaceFolder = doc && vscode.workspace.getWorkspaceFolder(doc.uri);
      const filePath =
        action === "refineProject" ? undefined : workspaceFolder ? vscode.workspace.asRelativePath(doc!.uri) : undefined;
      try {
        await refineJob(jobId, msg.text, filePath);
        post({
          type: "addMessage",
          role: "assistant",
          text: filePath ? `Refine requested for ${filePath}. The agent is updating your code—check the file for changes.` : "Refine requested. The agent is updating your project.",
        });
      } catch (e: unknown) {
        const err = e instanceof Error ? e.message : String(e);
        post({ type: "addMessage", role: "assistant", text: `Error: ${err}` });
      }
    }
    if (msg.type === "action" && msg.action) {
      if (msg.action === "viewJobs") void vscode.commands.executeCommand("crew-ai.showPanel");
      else if (msg.action === "startMigration") void vscode.commands.executeCommand("crew-ai.startMigration");
      else if (msg.action === "refine") void vscode.commands.executeCommand("crew-ai.refineFile");
      else if (msg.action === "refineProject") void vscode.commands.executeCommand("crew-ai.refineProject");
    }
  });
  if (!result) return;
  const { panel, disposable } = result;
  if (disposable) context.subscriptions.push(disposable);
  const post = (m: { type: string; role?: string; text?: string; jobs?: JobSummary[] }) => panel.webview.postMessage(m);
  getJobs()
    .then((jobs) => post({ type: "setJobs", jobs }))
    .catch(() => post({ type: "setJobs", jobs: [] }));
}

export function activate(context: vscode.ExtensionContext): void {
  const env = detectEditorEnvironment();
  console.log(`[Crew AI Studio] Detected editor environment: ${env}`);

  jobsProvider = new JobsTreeProvider();
  migrationProvider = new MigrationTreeProvider();

  context.subscriptions.push(
    vscode.window.registerTreeDataProvider("crew-ai.jobs", jobsProvider),
    vscode.window.registerTreeDataProvider("crew-ai.migration", migrationProvider)
  );

  // --- Register all commands first (always works in every environment) ---

  // "Open Chat" — use native VS Code chat if available, otherwise fall back
  // to the built-in webview chat panel.
  // Open CrewAI Chat: always open our webview (Crew AI backend), not Copilot/native chat
  context.subscriptions.push(
    vscode.commands.registerCommand("crew-ai.openChat", () => {
      setupChatPanel(context);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("crew-ai.openChatPanel", () => {
      setupChatPanel(context);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("crew-ai.showPanel", () => {
      vscode.commands.executeCommand("workbench.view.extension.crew-ai");
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("crew-ai.startMigration", async () => {
      const jobs = await getJobs().catch(() => []);
      const migrationJobs = jobs.filter(
        (j) => j.vision.includes("[MTA]") || j.vision.includes("[MTA Migration]")
      );
      if (migrationJobs.length === 0) {
        vscode.window.showWarningMessage(
          "No migration job found. Create a migration job from the web UI first (upload MTA report + source ZIP), then run Start Migration here."
        );
        return;
      }
      const picked = await vscode.window.showQuickPick(
        migrationJobs.map((j) => ({ label: j.vision.slice(0, 60), jobId: j.id })),
        { title: "Select migration job" }
      );
      if (!picked) return;
      const goal = await vscode.window.showInputBox({
        prompt: "Migration goal (or press Enter for default)",
        value: "Analyse the MTA report and apply all migration changes",
      });
      if (goal === undefined) return;
      try {
        await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: "Starting migration..." },
          async () => {
            await startMigration(picked.jobId, goal || "Analyse the MTA report and apply all migration changes");
          }
        );
        vscode.window.showInformationMessage("Migration started. Check the Migration view for progress.");
        migrationProvider.setJobId(picked.jobId);
        migrationProvider.refresh();
        jobsProvider.refresh();
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        vscode.window.showErrorMessage(`Migration failed: ${msg}`);
      }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("crew-ai.refineFile", async (uri?: vscode.Uri) => {
      const resource = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (!resource) {
        vscode.window.showWarningMessage("Open a file or right-click a file in the explorer.");
        return;
      }
      const jobs = await getJobs().catch(() => []);
      if (jobs.length === 0) {
        vscode.window.showWarningMessage("No jobs found. Create a job from the web UI first.");
        return;
      }
      const picked = await vscode.window.showQuickPick(
        jobs.map((j) => ({ label: `${j.vision.slice(0, 50)}...`, jobId: j.id })),
        { title: "Select job" }
      );
      if (!picked) return;
      const prompt = await vscode.window.showInputBox({ prompt: "Refine prompt" });
      if (!prompt) return;
      const workspaceFolder = vscode.workspace.getWorkspaceFolder(resource);
      const relativePath = workspaceFolder ? vscode.workspace.asRelativePath(resource) : resource.fsPath;
      try {
        await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: "Refining..." },
          async () => refineJob(picked.jobId, prompt, relativePath)
        );
        vscode.window.showInformationMessage(`Refine requested for ${relativePath}`);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        vscode.window.showErrorMessage(`Refine failed: ${msg}`);
      }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("crew-ai.refineProject", async () => {
      const jobs = await getJobs().catch(() => []);
      if (jobs.length === 0) {
        vscode.window.showWarningMessage("No jobs found. Create a job from the web UI first.");
        return;
      }
      const picked = await vscode.window.showQuickPick(
        jobs.map((j) => ({ label: j.vision.slice(0, 50), jobId: j.id })),
        { title: "Select job" }
      );
      if (!picked) return;
      const prompt = await vscode.window.showInputBox({ prompt: "Project-wide refine prompt" });
      if (!prompt) return;
      try {
        await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: "Refining project..." },
          async () => refineJob(picked.jobId, prompt)
        );
        vscode.window.showInformationMessage("Refine requested.");
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        vscode.window.showErrorMessage(`Refine failed: ${msg}`);
      }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("crew-ai.newProject", async () => {
      const vision = await vscode.window.showInputBox({ prompt: "Project vision" });
      if (!vision) return;
      try {
        const result = await createJob(vision);
        vscode.window.showInformationMessage(`Job created: ${(result as { job_id: string }).job_id}`);
        jobsProvider.refresh();
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        vscode.window.showErrorMessage(`Create job failed: ${msg}`);
      }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("crew-ai.refreshJobs", () => jobsProvider.refresh())
  );
  context.subscriptions.push(
    vscode.commands.registerCommand("crew-ai.refreshMigration", () => migrationProvider.refresh())
  );

  // --- Chat Participant (VS Code + Copilot only) ---
  // Registered dynamically so editors that don't support the API still work.
  if (hasChatParticipantApi()) {
    try {
      const crewAiParticipant = vscode.chat.createChatParticipant(
        "crew-ai.crewai",
        async (request, _context, response, token) => {
          const cmd = request.command;
          if (cmd === "viewjobs") {
            response.markdown("Opening the Crew AI panel so you can see jobs and migration.");
            response.button({ command: "crew-ai.showPanel", title: "Open Crew AI Panel", arguments: [] });
            return;
          }
          if (cmd === "newproject") {
            const vision = request.prompt.trim() || "New project";
            response.progress("Creating job...");
            try {
              const result = await createJob(vision);
              const jobId = (result as { job_id: string }).job_id;
              response.markdown(`Job created: \`${jobId}\`. You can refine or run migration from the Crew AI panel.`);
              response.button({ command: "crew-ai.showPanel", title: "Open Crew AI Panel", arguments: [] });
              jobsProvider.refresh();
            } catch (e: unknown) {
              const err = e instanceof Error ? e.message : String(e);
              response.markdown(`Error: ${err}`);
            }
            return;
          }
          if (cmd === "migration") {
            response.markdown(
              "To start MTA migration, run **Crew AI: Start Migration** from the Command Palette (or use the Crew AI sidebar), then pick a migration job and goal."
            );
            response.button({ command: "crew-ai.startMigration", title: "Start Migration", arguments: [] });
            return;
          }
          const prompt = request.prompt.trim();
          if (!prompt) {
            response.markdown(
              "Send a refine instruction (e.g. \"Add error handling\"), or use a slash command: `/refine`, `/migration`, `/newproject`, `/viewjobs`."
            );
            return;
          }
          const jobs = await getJobs().catch(() => []);
          if (token.isCancellationRequested) return;
          const jobId = jobs[0]?.id;
          if (!jobId) {
            response.markdown(
              "No jobs found. Create a job from the web UI or say `/newproject` and describe your project."
            );
            response.button({ command: "crew-ai.newProject", title: "New Project", arguments: [] });
            return;
          }
          const doc = vscode.window.activeTextEditor?.document;
          const filePath =
            doc && vscode.workspace.getWorkspaceFolder(doc.uri)
              ? vscode.workspace.asRelativePath(doc.uri)
              : undefined;
          response.progress("Refining...");
          try {
            await refineJob(jobId, prompt, filePath);
            if (token.isCancellationRequested) return;
            const msg = filePath
              ? `Refine requested for \`${filePath}\`. The agent is updating your code—check the file for changes.`
              : "Refine requested. The agent is updating your project.";
            response.markdown(msg);
          } catch (e: unknown) {
            const err = e instanceof Error ? e.message : String(e);
            response.markdown(`Error: ${err}`);
          }
        }
      );
      crewAiParticipant.iconPath = vscode.Uri.joinPath(context.extensionUri, "media", "icon.svg");
      context.subscriptions.push(crewAiParticipant);
      console.log("[Crew AI Studio] Chat participant registered.");
    } catch {
      console.warn("[Crew AI Studio] Failed to register chat participant; continuing without it.");
    }
  } else {
    console.log("[Crew AI Studio] Chat participant API not available; using webview chat panel instead.");
  }

  jobsProvider.refresh();
}

export function deactivate(): void {}
