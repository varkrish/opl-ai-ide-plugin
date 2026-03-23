import * as vscode from "vscode";
import { getMigrationStatus, getMigrationChanges, type MigrationStatus, type MigrationChanges } from "./crewClient";

type MigrationTreeElement =
  | { kind: "summary"; text: string }
  | { kind: "issue"; id: string; title: string; severity: string; status: string }
  | { kind: "file"; path: string; changeType: string; insertions: number; deletions: number };

export class MigrationTreeProvider implements vscode.TreeDataProvider<MigrationTreeElement> {
  private _onDidChangeTreeData = new vscode.EventEmitter<MigrationTreeElement | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private jobId: string | null = null;
  private status: MigrationStatus | null = null;
  private changes: MigrationChanges | null = null;

  setJobId(id: string | null): void {
    this.jobId = id;
    this.status = null;
    this.changes = null;
    this._onDidChangeTreeData.fire();
  }

  refresh(): void {
    if (!this.jobId) {
      this._onDidChangeTreeData.fire();
      return;
    }
    getMigrationStatus(this.jobId).then((s) => {
      this.status = s;
      return getMigrationChanges(this.jobId!);
    }).then((c) => {
      this.changes = c ?? null;
      this._onDidChangeTreeData.fire();
    }).catch(() => {
      this._onDidChangeTreeData.fire();
    });
  }

  getTreeItem(element: MigrationTreeElement): vscode.TreeItem {
    if (element.kind === "summary") {
      const item = new vscode.TreeItem(element.text, vscode.TreeItemCollapsibleState.None);
      return item;
    }
    if (element.kind === "issue") {
      const item = new vscode.TreeItem(
        `${element.title.slice(0, 40)}...`,
        vscode.TreeItemCollapsibleState.None
      );
      item.description = `${element.severity} · ${element.status}`;
      item.tooltip = element.title;
      return item;
    }
    const item = new vscode.TreeItem(
      element.path,
      vscode.TreeItemCollapsibleState.None
    );
    item.description = `+${element.insertions} -${element.deletions} (${element.changeType})`;
    return item;
  }

  getChildren(element?: MigrationTreeElement): Thenable<MigrationTreeElement[]> {
    if (!this.jobId) {
      return Promise.resolve([{ kind: "summary", text: "Select a migration job and run Start Migration" }]);
    }
    if (element) {
      return Promise.resolve([]);
    }
    const items: MigrationTreeElement[] = [];
    if (this.status) {
      const s = this.status.summary;
      items.push({
        kind: "summary",
        text: `Completed: ${s.completed} | Failed: ${s.failed} | Pending: ${s.pending} | Running: ${s.running}`,
      });
      this.status.issues.slice(0, 20).forEach((i) => {
        items.push({
          kind: "issue",
          id: i.id,
          title: i.title,
          severity: i.severity,
          status: i.status,
        });
      });
    }
    if (this.changes && this.changes.files.length > 0) {
      items.push({ kind: "summary", text: `Files changed: ${this.changes.total_files}` });
      this.changes.files.slice(0, 15).forEach((f) => {
        items.push({
          kind: "file",
          path: f.path,
          changeType: f.change_type,
          insertions: f.insertions,
          deletions: f.deletions,
        });
      });
    }
    if (items.length === 0) {
      items.push({ kind: "summary", text: "Loading..." });
    }
    return Promise.resolve(items);
  }
}
