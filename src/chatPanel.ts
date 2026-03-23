import * as vscode from "vscode";

const VIEW_TYPE = "crewAiChat";

export function getChatHtml(extensionUri: vscode.Uri): string {
  const script = `
    const vscode = acquireVsCodeApi();
    const messagesEl = document.getElementById('messages');
    const inputEl = document.getElementById('input');
    const sendBtn = document.getElementById('sendBtn');
    const jobSelect = document.getElementById('jobSelect');
    const actionSelect = document.getElementById('actionSelect');

    const PLACEHOLDERS = {
      chat: 'Ask Crew AI to refine code, start migration, or describe changes...',
      newProject: 'Describe your project vision (e.g. "Java EE to Quarkus migration")...',
      refine: 'Refine prompt for current file...',
      refineProject: 'Refine prompt for the whole project...'
    };

    function addMessage(role, text) {
      const div = document.createElement('div');
      div.className = 'message ' + role;
      const label = document.createElement('div');
      label.className = 'message-label';
      label.textContent = role === 'user' ? 'You' : 'Crew AI';
      const body = document.createElement('div');
      body.className = 'message-body';
      body.textContent = text;
      div.appendChild(label);
      div.appendChild(body);
      messagesEl.appendChild(div);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function setJobs(jobs) {
      jobSelect.innerHTML = jobs.length ? jobs.map(j => '<option value="' + j.id + '">' + (j.vision.slice(0, 45) + (j.vision.length > 45 ? '...' : '')) + '</option>').join('') : '<option value="">No jobs</option>';
    }

    function updatePlaceholder() {
      const action = actionSelect.value;
      const isActionOnly = action === 'startMigration' || action === 'viewJobs';
      inputEl.placeholder = PLACEHOLDERS[action] || PLACEHOLDERS.chat;
      inputEl.style.display = isActionOnly ? 'none' : '';
      sendBtn.textContent = isActionOnly ? (action === 'viewJobs' ? 'Open Jobs' : 'Start Migration') : 'Send';
    }

    window.addEventListener('message', e => {
      const msg = e.data;
      if (msg.type === 'addMessage') addMessage(msg.role, msg.text);
      if (msg.type === 'setJobs') setJobs(msg.jobs);
      if (msg.type === 'clearInput') inputEl.value = '';
    });

    actionSelect.addEventListener('change', updatePlaceholder);
    updatePlaceholder();

    function sendOrRunAction() {
      const action = actionSelect.value;
      const text = inputEl.value.trim();
      const jobId = jobSelect.value || null;

      if (action === 'startMigration' || action === 'viewJobs') {
        vscode.postMessage({ type: 'action', action: action, jobId: jobId });
        return;
      }
      if (action === 'newProject' || action === 'refine' || action === 'refineProject') {
        if (!text) return;
        vscode.postMessage({ type: 'send', text: text, jobId: jobId, action: action });
        inputEl.value = '';
        return;
      }
      if (action === 'chat' && text) {
        vscode.postMessage({ type: 'send', text: text, jobId: jobId });
        inputEl.value = '';
      }
    }

    sendBtn.addEventListener('click', sendOrRunAction);
    inputEl.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendOrRunAction(); }
    });
  `;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    :root {
      --rh-red: #CC0000;
      --rh-red-hover: #A30000;
      --rh-red-light: rgba(204, 0, 0, 0.12);
      --rh-border: rgba(0, 0, 0, 0.12);
    }
    .vscode-dark, .vscode-high-contrast { --rh-border: rgba(255, 255, 255, 0.18); }
    * { box-sizing: border-box; }
    html { height: 100%; overflow: hidden; }
    body {
      margin: 0;
      font-family: 'Red Hat Text', 'Overpass', var(--vscode-font-family), system-ui, sans-serif;
      font-size: 13px;
      color: var(--vscode-foreground);
      background: var(--vscode-editor-background);
      height: 100%;
      min-height: 0;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .chat-header {
      flex-shrink: 0;
      padding: 10px 16px;
      border-bottom: 2px solid var(--rh-red);
      background: var(--vscode-editor-background);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .chat-header-title {
      font-size: 14px;
      font-weight: 600;
      color: var(--vscode-foreground);
      letter-spacing: 0.02em;
    }
    .chat-header-badge {
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 4px;
      background: var(--rh-red-light);
      color: var(--rh-red);
      font-weight: 600;
    }
    #messages {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 16px 16px 160px;
      min-height: 0;
      background: var(--vscode-editor-background);
    }
    .message { margin-bottom: 16px; }
    .message-label {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--vscode-descriptionForeground);
      margin-bottom: 4px;
    }
    .message.user .message-label { color: var(--rh-red); }
    .message.user .message-body {
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-input-border);
      border-radius: 8px;
    }
    .message.assistant .message-body {
      background: var(--vscode-textBlockQuote-background);
      border-left: 4px solid var(--rh-red);
      border-radius: 0 8px 8px 0;
    }
    .message-body {
      padding: 10px 12px;
      border-radius: 8px;
      white-space: pre-wrap;
      word-break: break-word;
      line-height: 1.5;
    }
    .footer {
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      padding: 12px 16px 16px;
      border-top: 1px solid var(--rh-border);
      border-radius: 8px 8px 0 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
      background: var(--vscode-sideBar-background);
      box-shadow: 0 -2px 8px rgba(0, 0, 0, 0.06);
    }
    .vscode-dark .footer { box-shadow: 0 -2px 12px rgba(0, 0, 0, 0.25); }
    .footer-row {
      display: flex;
      gap: 12px;
      align-items: center;
      flex-wrap: wrap;
    }
    .footer-row label {
      font-size: 12px;
      font-weight: 500;
      color: var(--vscode-descriptionForeground);
    }
    .footer select {
      min-width: 140px;
      padding: 8px 10px;
      font-size: 13px;
      font-family: inherit;
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border);
      border-radius: 6px;
      cursor: pointer;
    }
    .footer select:focus { outline: none; border-color: var(--rh-red); box-shadow: 0 0 0 2px var(--rh-red-light); }
    #actionSelect { min-width: 168px; }
    #jobSelect { flex: 1; min-width: 200px; max-width: 360px; }
    .input-row { display: flex; gap: 10px; align-items: flex-end; }
    #input {
      flex: 1;
      min-height: 36px;
      max-height: 80px;
      padding: 8px 12px;
      resize: none;
      font-family: inherit;
      font-size: 13px;
      line-height: 1.5;
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border);
      border-radius: 6px;
    }
    #input:focus { outline: none; border-color: var(--rh-red); box-shadow: 0 0 0 2px var(--rh-red-light); }
    #input::placeholder { color: var(--vscode-input-placeholderForeground); }
    #sendBtn {
      padding: 8px 18px;
      cursor: pointer;
      background: var(--rh-red);
      color: #fff;
      border: none;
      border-radius: 6px;
      font-weight: 600;
      font-size: 13px;
      font-family: inherit;
      flex-shrink: 0;
      transition: background 0.15s ease;
    }
    #sendBtn:hover { background: var(--rh-red-hover); }
    #sendBtn:focus { outline: none; box-shadow: 0 0 0 2px var(--rh-red-light); }
    #sendBtn:disabled { opacity: 0.6; cursor: not-allowed; }
  </style>
</head>
<body>
  <div class="chat-header">
    <span class="chat-header-title">Crew AI</span>
    <span class="chat-header-badge">Red Hat</span>
  </div>
  <div id="messages"></div>
  <div class="footer">
    <div class="footer-row">
      <label for="actionSelect">Action:</label>
      <select id="actionSelect">
        <option value="chat">Chat</option>
        <option value="newProject">New project</option>
        <option value="refine">Refine file</option>
        <option value="refineProject">Refine project</option>
        <option value="startMigration">Start Migration</option>
        <option value="viewJobs">View Jobs</option>
      </select>
      <label for="jobSelect">Job:</label>
      <select id="jobSelect"><option value="">Loading...</option></select>
    </div>
    <div class="input-row">
      <textarea id="input" placeholder="Ask Crew AI to refine code, start migration, or describe changes..." rows="1"></textarea>
      <button id="sendBtn" type="button">Send</button>
    </div>
  </div>
  <script>${script}</script>
</body>
</html>`;
}

let panel: vscode.WebviewPanel | undefined;

export type ChatMessage = { type: string; text?: string; jobId?: string; action?: string };

export function openChatPanel(
  context: vscode.ExtensionContext,
  onMessage: (msg: ChatMessage) => void
): { panel: vscode.WebviewPanel; disposable?: vscode.Disposable } | undefined {
  if (panel) {
    panel.reveal();
    return { panel };
  }

  panel = vscode.window.createWebviewPanel(
    VIEW_TYPE,
    "Crew AI Chat",
    vscode.ViewColumn.Beside,
    { enableScripts: true, retainContextWhenHidden: true }
  );

  panel.webview.html = getChatHtml(context.extensionUri);

  const disposable = panel.webview.onDidReceiveMessage(onMessage);
  panel.onDidDispose(() => {
    panel = undefined;
  });

  return { panel, disposable };
}

export function getChatPanel(): vscode.WebviewPanel | undefined {
  return panel;
}

export function postToChat(message: { type: string; [key: string]: unknown }): void {
  panel?.webview?.postMessage(message);
}
