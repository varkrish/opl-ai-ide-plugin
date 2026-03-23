import * as vscode from "vscode";
import { getJobs, type JobSummary } from "./crewClient";

export class JobsTreeProvider implements vscode.TreeDataProvider<JobItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<JobItem | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private jobs: JobSummary[] = [];

  refresh(): void {
    getJobs()
      .then((list) => {
        this.jobs = list;
        this._onDidChangeTreeData.fire();
      })
      .catch(() => {
        this.jobs = [];
        this._onDidChangeTreeData.fire();
      });
  }

  getTreeItem(element: JobItem): vscode.TreeItem {
    const item = new vscode.TreeItem(
      element.label,
      vscode.TreeItemCollapsibleState.None
    );
    item.description = element.job.status;
    item.tooltip = element.job.vision;
    item.iconPath = new vscode.ThemeIcon(
      element.job.status === "completed" ? "pass" : element.job.status === "running" ? "sync~spin" : "circle-outline"
    );
    item.contextValue = "job";
    return item;
  }

  getChildren(_element?: JobItem): Thenable<JobItem[]> {
    return Promise.resolve(this.jobs.map((j) => new JobItem(j)));
  }
}

class JobItem {
  constructor(public readonly job: JobSummary) {}
  get label(): string {
    const v = this.job.vision;
    return v.length > 50 ? v.slice(0, 47) + "..." : v;
  }
}
