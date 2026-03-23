# How Copilot Chat Works (and how to get the same “right panel” UX)

## Where Copilot’s chat appears

- Copilot Chat does **not** create its own webview panel for the main chat UI.
- It plugs into **VS Code’s built-in Chat view**, which is the panel that opens on the **right (secondary sidebar)** or as a tab.
- That Chat view is provided by VS Code; Copilot (and other extensions) add **participants** that users can @-mention inside it.

## How Copilot integrates: Chat Participant API

1. **Contribution (package.json)**  
   Extensions declare **chat participants** under `contributes.chatParticipants`:
   - `id`, `name`, `fullName`, `description`, optional `isSticky`
   - Optional `commands` for slash commands (e.g. `/teach`)

2. **Registration (extension code)**  
   On activation they call:
   - `vscode.chat.createChatParticipant(id, requestHandler)`
   - The handler receives `ChatRequest`, `ChatContext`, `ChatResponseStream`, and returns (or streams) a `ChatResult`.

3. **User flow**  
   User opens the **Chat view** (e.g. View > Chat, or `Ctrl+Alt+I` / `⌃⌘I`), types `@<name>` to pick a participant (e.g. `@crewai`), then sends messages. The participant’s handler runs and streams markdown, buttons, references, etc. via `ChatResponseStream`.

4. **Extra Copilot features**  
   Copilot also uses:
   - **Language model tools** (`contributes.languageModelTools`) for codebase search, read file, apply patch, etc.
   - **Proposed APIs** (e.g. `chatProvider`, `chatSlashCommands`, `chatParticipantAdditions`) listed in `enabledApiProposals` for deeper integration.

So the “Copilot-style” **right-side chat** is the **built-in Chat view**; Copilot’s “feature” is being a **participant** in that view (plus tools and proposed APIs).

## Two ways to get a “panel on the right” for Crew AI

### Option A: Chat Participant API (same UX as Copilot)

- Add a **chat participant** (e.g. `@crewai`) so Crew AI appears in the **same** Chat view (right/secondary panel).
- **package.json:** `contributes.chatParticipants` with one entry (id, name, fullName, description, optional commands).
- **extension.ts:** `vscode.chat.createChatParticipant(contributedId, handler)`.
- In the handler: call your backend (refine, migration, jobs), then stream replies with `response.markdown()`, `response.progress()`, `response.button()`, etc.
- **Pros:** Same panel and UX as Copilot; no custom webview for the chat surface; slash commands and follow-ups supported.
- **Cons:** Requires implementing the handler and streaming; participant must be declared in package.json.

### Option B: WebviewView in the panel (bottom, movable to right)

- Keep a **custom chat UI** but host it in a **WebviewView** inside a **panel** view container (bottom panel). Users can move the panel to the right via **View > Panel Position > Right**.
- **package.json:** `contributes.viewsContainers.panel` + `contributes.views` with `"type": "webview"` and a view id.
- **extension.ts:** `vscode.window.registerWebviewViewProvider(viewId, provider)` and in `resolveWebviewView` set `webview.html` and options.
- **Pros:** Full control over UI and messaging; no dependency on Chat Participant API.
- **Cons:** Chat appears in the panel (bottom by default), not in the dedicated “Chat” panel; different UX from Copilot.

## Recommendation

- For a **Copilot-like** experience (dedicated Chat panel on the right, @-mentions, slash commands), use **Option A (Chat Participant API)**.
- For a **custom panel** that can sit on the right after the user moves the panel, use **Option B (WebviewView in panel)**.

## References

- [Chat Participant API](https://code.visualstudio.com/api/extension-guides/chat)
- [Webview API](https://code.visualstudio.com/api/extension-guides/webview) (WebviewView in sidebar/panel)
- [chat-sample](https://github.com/microsoft/vscode-extension-samples/tree/main/chat-sample) – minimal chat participant example
- [webview-view-sample](https://github.com/microsoft/vscode-extension-samples/tree/main/webview-view-sample) – WebviewView in Explorer sidebar
- Copilot Chat repo: [microsoft/vscode-copilot-chat](https://github.com/microsoft/vscode-copilot-chat) (uses many tools + proposed APIs)
